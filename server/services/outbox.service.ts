import crypto from 'crypto';
import { db } from '../db';
import { config } from '../config';
import type { OutboxEvent } from '../../src/types';

export interface CreateEventOptions {
  eventName: string;
  recordType: 'lead' | 'appointment' | 'deal' | 'customer' | 'job';
  recordId: string;
  completeRecord: Record<string, any>;
  metadata?: Record<string, any>;
}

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
  private workerId: string;
  private intervalTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private isRunning = false;

  constructor() {
    this.workerId = `worker_${process.pid}_${Math.random().toString(36).substring(2, 8)}`;
  }

  public start(pollIntervalMs = 2500) {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log(`[OutboxDispatcher] Started worker ${this.workerId} (polling every ${pollIntervalMs}ms)`);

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
    console.log(`[OutboxDispatcher] Stopped worker ${this.workerId}`);
  }

  public async triggerNow() {
    return this.processBatch();
  }

  public async processBatch(batchSize = 10, leaseSeconds = 30): Promise<number> {
    if (this.isProcessing) return 0;
    this.isProcessing = true;

    try {
      if (!config.makeWebhookUrl) {
        // No webhook URL configured, leave events pending safely
        return 0;
      }

      // Claim events concurrently using FOR UPDATE SKIP LOCKED
      const events = await db.claimOutboxEvents(batchSize, this.workerId, leaseSeconds);
      if (events.length === 0) return 0;

      for (const event of events) {
        await this.deliverEvent(event);
      }
      return events.length;
    } finally {
      this.isProcessing = false;
    }
  }

  private async deliverEvent(event: OutboxEvent) {
    const webhookUrl = config.makeWebhookUrl;
    const attempt = event.attempts;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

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
      clearTimeout(timeoutId);

      // 1. Success 2xx
      if (res.ok) {
        await db.markOutboxDelivered(event.id);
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
        await db.markOutboxRetry(event.id, nextRetry, `HTTP 429: Rate limited by Make.com. Retry-After: ${retryDelaySec}s`, 'http_429');
        return;
      }

      // 3. Client 4xx Error (Permanent Failure: 400, 401, 403, 404, 422)
      // Do NOT endlessly retry ordinary client errors. Move to dead-letter immediately.
      if (res.status >= 400 && res.status < 500) {
        let respBody = '';
        try { respBody = await res.text(); } catch {}
        const errorMsg = `HTTP ${res.status}: ${respBody.substring(0, 200) || 'Client Error'}`;
        await db.markOutboxDeadLetter(event.id, errorMsg, 'client_4xx');
        return;
      }

      // 4. Server 5xx Error (500, 502, 503, 504) -> Retry with exponential backoff
      if (res.status >= 500) {
        let respBody = '';
        try { respBody = await res.text(); } catch {}
        const errorMsg = `HTTP ${res.status}: ${respBody.substring(0, 200) || 'Server Error'}`;

        if (event.attempts >= event.maxAttempts) {
          await db.markOutboxDeadLetter(event.id, `Max attempts (${event.maxAttempts}) reached. ${errorMsg}`, 'max_attempts_exceeded');
        } else {
          const backoffSec = this.calculateBackoff(event.attempts);
          const nextRetry = new Date(Date.now() + backoffSec * 1000).toISOString();
          await db.markOutboxRetry(event.id, nextRetry, errorMsg, 'http_5xx');
        }
        return;
      }
    } catch (err: any) {
      // 5. Network Error or Abort / Timeout
      const isTimeout = err.name === 'AbortError';
      const errorType = isTimeout ? 'network_timeout' : 'network_error';
      const errorMsg = isTimeout ? 'HTTP Request Timeout (10s)' : (err.message || 'Network Error');

      if (event.attempts >= event.maxAttempts) {
        await db.markOutboxDeadLetter(event.id, `Max attempts reached. ${errorMsg}`, 'max_attempts_exceeded');
      } else {
        const backoffSec = this.calculateBackoff(event.attempts);
        const nextRetry = new Date(Date.now() + backoffSec * 1000).toISOString();
        await db.markOutboxRetry(event.id, nextRetry, errorMsg, errorType);
      }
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
