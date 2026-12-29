import crypto from 'crypto';
import { db } from '../db';
import { config } from '../config';
import { scheduleBackground } from '../runtime';
import type { OutboxEvent } from '../../src/types';

export interface CreateEventOptions {
  eventName: string;
  recordType: 'lead' | 'appointment' | 'deal' | 'customer' | 'job';
  recordId: string;
  completeRecord: Record<string, any>;
  metadata?: Record<string, any>;
}

const DEFAULT_BATCH_SIZE = 3;
const DEFAULT_LEASE_SECONDS = 60;
const FETCH_TIMEOUT_MS = 7000;

export function buildOutboxEvent(options: CreateEventOptions): OutboxEvent {
  const eventId = `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();
  const idempotencyKey = `crm_manual:${options.recordType}:${options.recordId}:${now}`;

  return {
    id: eventId,
    eventName: options.eventName,
    eventOrigin: 'crm_manual',
    recordType: options.recordType,
    recordId: options.recordId,
    payload: {
      eventId,
      eventName: options.eventName,
      eventTimestamp: now,
      eventOrigin: 'crm_manual',
      recordType: options.recordType,
      recordId: options.recordId,
      idempotencyKey,
      completeRecord: options.completeRecord,
      metadata: options.metadata || {},
    },
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    nextRetryAt: null,
    leaseExpiresAt: null,
    lockedBy: null,
    lastError: null,
    errorType: null,
    deliveredAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

// ─── Dispatcher Worker ───
export class OutboxDispatcher {
  private workerId: string | null = null;
  private intervalTimer: NodeJS.Timeout | null = null;
  private processingUntil = 0;
  private activeRunToken = 0;
  private isRunning = false;

  private getWorkerId(): string {
    if (!this.workerId) {
      const pid = typeof process !== 'undefined' && process.pid ? process.pid : 'cf';
      this.workerId = `worker_${pid}_${Math.random().toString(36).substring(2, 8)}`;
    }
    return this.workerId;
  }

  public start(pollIntervalMs = 2500) {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log(`[OutboxDispatcher] Started worker ${this.getWorkerId()} (polling every ${pollIntervalMs}ms)`);

    this.intervalTimer = setInterval(() => {
      this.processBatch().catch(err => {
        console.error('[OutboxDispatcher] Unhandled error during poll:', err);
      });
    }, pollIntervalMs);
  }

  public stop() {
    this.isRunning = false;
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
    if (this.workerId) {
      console.log(`[OutboxDispatcher] Stopped worker ${this.workerId}`);
    }
  }

  public async triggerNow() {
    const promise = this.processBatch();
    scheduleBackground(promise);
    return promise;
  }

  public async processBatch(
    batchSize = DEFAULT_BATCH_SIZE,
    leaseSeconds = DEFAULT_LEASE_SECONDS,
  ): Promise<number> {
    const now = Date.now();
    // Expiring lock: if a previous request was cancelled/cut off, the lock
    // automatically releases once leaseSeconds elapses.
    if (now < this.processingUntil) return 0;

    const runToken = ++this.activeRunToken;
    this.processingUntil = now + leaseSeconds * 1000;

    try {
      if (!config.makeWebhookUrl) {
        // No webhook URL configured, leave events pending safely
        return 0;
      }

      const workerId = this.getWorkerId();
      // Claim events concurrently using FOR UPDATE SKIP LOCKED
      const events = await db.claimOutboxEvents(batchSize, workerId, leaseSeconds);
      if (events.length === 0) return 0;

      for (const event of events) {
        await this.deliverEvent(event, workerId);
      }
      return events.length;
    } finally {
      if (this.activeRunToken === runToken) {
        this.processingUntil = 0;
      }
    }
  }

  private async deliverEvent(event: OutboxEvent, workerId: string) {
    const webhookUrl = config.makeWebhookUrl;
    const attempt = event.attempts;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Olioceta-Event-Id': event.id,
        'X-Olioceta-Event-Type': event.eventName,
        'X-Olioceta-Event-Origin': 'crm_manual',
        'X-Olioceta-Delivery-Attempt': attempt.toString(),
        'X-Olioceta-Timestamp': event.payload.eventTimestamp,
      };

      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(event.payload),
        signal: controller.signal,
      });

      // 1. Success 2xx
      if (res.ok) {
        await db.markOutboxDelivered(event.id, workerId);
        return;
      }

      // 2. Rate Limit 429: Respect Retry-After header
      if (res.status === 429) {
        let retryDelaySec = 30;
        const retryAfterHeader = res.headers.get('retry-after');
        if (retryAfterHeader) {
          const parsedSec = parseInt(retryAfterHeader, 10);
          if (!isNaN(parsedSec) && parsedSec > 0) {
            retryDelaySec = Math.min(parsedSec, 3600);
          } else {
            const parsedDate = Date.parse(retryAfterHeader);
            if (!isNaN(parsedDate)) {
              retryDelaySec = Math.max(1, Math.min(Math.round((parsedDate - Date.now()) / 1000), 3600));
            }
          }
        }
        const nextRetry = new Date(Date.now() + retryDelaySec * 1000).toISOString();
        await db.markOutboxRetry(event.id, nextRetry, `HTTP 429: Rate limited by Make.com. Retry-After: ${retryDelaySec}s`, 'http_429', workerId);
        return;
      }

      // 3. Client 4xx Error (Permanent Failure: 400, 401, 403, 404, 422)
      if (res.status >= 400 && res.status < 500) {
        let respBody = '';
        try { respBody = await res.text(); } catch {}
        const errorMsg = `HTTP ${res.status}: ${respBody.substring(0, 200) || 'Client Error'}`;
        await db.markOutboxDeadLetter(event.id, errorMsg, 'client_4xx', workerId);
        return;
      }

      // 4. Server 5xx Error (500, 502, 503, 504) -> Retry with exponential backoff
      if (res.status >= 500) {
        let respBody = '';
        try { respBody = await res.text(); } catch {}
        const errorMsg = `HTTP ${res.status}: ${respBody.substring(0, 200) || 'Server Error'}`;

        if (event.attempts >= event.maxAttempts) {
          await db.markOutboxDeadLetter(event.id, `Max attempts (${event.maxAttempts}) reached. ${errorMsg}`, 'max_attempts_exceeded', workerId);
        } else {
          const backoffSec = this.calculateBackoff(event.attempts);
          const nextRetry = new Date(Date.now() + backoffSec * 1000).toISOString();
          await db.markOutboxRetry(event.id, nextRetry, errorMsg, 'http_5xx', workerId);
        }
        return;
      }
    } catch (err: any) {
      // 5. Network Error or Abort / Timeout
      const isTimeout = err.name === 'AbortError';
      const errorType = isTimeout ? 'network_timeout' : 'network_error';
      const errorMsg = isTimeout ? `HTTP Request Timeout (${Math.round(FETCH_TIMEOUT_MS / 1000)}s)` : (err.message || 'Network Error');

      if (event.attempts >= event.maxAttempts) {
        await db.markOutboxDeadLetter(event.id, `Max attempts reached. ${errorMsg}`, 'max_attempts_exceeded', workerId);
      } else {
        const backoffSec = this.calculateBackoff(event.attempts);
        const nextRetry = new Date(Date.now() + backoffSec * 1000).toISOString();
        await db.markOutboxRetry(event.id, nextRetry, errorMsg, errorType, workerId);
      }
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private calculateBackoff(attempt: number): number {
    // Exponential backoff with jitter: 5s, 30s, 2m, 10m, 30m
    const baseSchedule = [5, 30, 120, 600, 1800];
    const baseSec = baseSchedule[Math.min(attempt - 1, baseSchedule.length - 1)] || 30;
    const jitter = Math.floor(Math.random() * 3); // 0-2s jitter
    return baseSec + jitter;
  }
}

export const outboxDispatcher = new OutboxDispatcher();
