import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { config } from './config';
import { isCloudflareRuntime } from './runtime';
import {
  DEFAULT_BUSINESS_LOGO_URL,
  normalizeCostCategory,
  type Lead, type LeadStatus, type Appointment, type Deal, type Call, type Conversation, type Message,
  type Campaign, type Automation, type CostEntry, type BusinessSettings, type ActivityEvent,
  type OutboxEvent, type OutboxStatus, type InvoiceDecision,
} from '../src/types';
import { getBusinessDateString } from '../src/utils/invoiceUtils';
import { resolveLeadStatus } from '../src/utils/leadStatus';
import { isNameAndPhoneMatch } from '../src/utils/entityMatching';

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: string[];
  isActive: boolean;
  lastUsedAt?: string;
  createdAt: string;
  expiresAt?: string;
}

export interface ApiKeyLogRecord {
  id: string;
  apiKeyId?: string;
  endpoint: string;
  method: string;
  statusCode: number;
  action?: string;
  ipAddress?: string;
  payloadSummary?: string;
  createdAt: string;
}

export interface PinLockoutDbRow {
  failedAttempts: number;
  lockedUntil: string | null;
}

export class PinServiceUnavailableError extends Error {
  constructor(message = 'PIN verification service is unavailable.') {
    super(message);
    this.name = 'PinServiceUnavailableError';
  }
}

function timingSafePinEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

// Check if live Supabase is configured
const isValidUrl = (url: string) => {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export let supabase: SupabaseClient | null = null;
let initializedSupabaseKey = '';
let loggedMissingSupabase = false;

export function getSupabase(): SupabaseClient | null {
  const url = config.supabaseUrl.trim();
  const key = (config.supabaseServiceKey || config.supabaseAnonKey).trim();
  if (!isValidUrl(url) || !key) {
    if (!loggedMissingSupabase && !isCloudflareRuntime()) {
      loggedMissingSupabase = true;
      console.log('[Database] Supabase credentials not set or invalid in .env. Running in local development mode with in-memory persistence.');
    }
    supabase = null;
    initializedSupabaseKey = '';
    return null;
  }

  const cacheKey = `${url}|${key}`;
  if (!supabase || initializedSupabaseKey !== cacheKey) {
    try {
      supabase = createClient(url, key, {
        auth: { persistSession: false },
      });
      initializedSupabaseKey = cacheKey;
      console.log(`[Supabase] Initialized client for ${url}`);
    } catch (err) {
      console.warn('[Supabase] Failed to initialize client:', err);
      supabase = null;
      initializedSupabaseKey = '';
      return null;
    }
  }
  return supabase;
}

// ─── Local In-Memory Store (Dev & Testing Fallback — Lazily Initialized) ───
let devSeededApiKeys: ApiKeyRecord[] | null = null;
let devPin: string | null = null;

function getDevPin(): string {
  if (isCloudflareRuntime() || config.nodeEnv === 'production') {
    return '';
  }
  if (devPin === null) {
    devPin = '123456';
  }
  return devPin;
}

function createDevSeedApiKeys(): ApiKeyRecord[] {
  if (isCloudflareRuntime() || config.nodeEnv === 'production') {
    return [];
  }
  return [
    {
      id: 'key_vapi_voice_agent',
      name: 'Vapi Voice Agent (Inbound/Outbound)',
      keyPrefix: 'oli_live_vapi_',
      keyHash: hashKey('oli_live_vapi_agent_4f9a2b8e1c7d3a5e'),
      scopes: ['calls:ingest', 'appointments:write', 'leads:write', 'leads:read'],
      isActive: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'key_meta_ads_webhook',
      name: 'Meta / Facebook Ads Webhook',
      keyPrefix: 'oli_live_meta_',
      keyHash: hashKey('oli_live_meta_ads_8b3c1d9e2f4a7e6b'),
      scopes: ['leads:write'],
      isActive: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'key_make_com_scenarios',
      name: 'Make.com & Zapier Automation Scenarios',
      keyPrefix: 'oli_live_make_',
      keyHash: hashKey('oli_live_make_com_7d2e4a8b1c9f3e5a'),
      scopes: ['automations:report', 'leads:read', 'leads:write', 'messages:ingest', 'costs:ingest'],
      isActive: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'key_master_admin',
      name: 'Master Automation Key (Full Access)',
      keyPrefix: 'oli_live_admi',
      keyHash: hashKey('oli_live_admin_master_9e1f3a5b7c8d2e4a'),
      scopes: ['all'],
      isActive: true,
      createdAt: new Date().toISOString(),
    },
  ];
}

const localStore = {
  settings: {
    businessName: 'Olioceta CRM',
    logoUrl: DEFAULT_BUSINESS_LOGO_URL,
    industry: '',
    phone: '',
    email: '',
    taxId: '',
    address: '',
    timezone: 'UTC',
    currency: 'USD',
    pin: '123456',
    businessHours: {
      monday: { open: '09:00', close: '17:00', closed: false },
      tuesday: { open: '09:00', close: '17:00', closed: false },
      wednesday: { open: '09:00', close: '17:00', closed: false },
      thursday: { open: '09:00', close: '17:00', closed: false },
      friday: { open: '09:00', close: '17:00', closed: false },
      saturday: { open: '09:00', close: '13:00', closed: true },
      sunday: { open: '09:00', close: '13:00', closed: true },
    },
    appointmentDuration: 30,
    bufferTime: 10,
    notifications: {
      newLeads: true,
      appointments: true,
      deals: true,
      failedAutomations: true,
      dailySummary: false,
    },
    pinHash: '' as string | undefined,
  },
  get apiKeys(): ApiKeyRecord[] {
    if (!devSeededApiKeys) {
      devSeededApiKeys = createDevSeedApiKeys();
    }
    return devSeededApiKeys;
  },
  set apiKeys(next: ApiKeyRecord[]) {
    devSeededApiKeys = next;
  },
  apiKeyLogs: [] as ApiKeyLogRecord[],
  leads: [] as Lead[],
  appointments: [] as Appointment[],
  deals: [] as Deal[],
  calls: [] as Call[],
  conversations: [] as Conversation[],
  messages: [] as Message[],
  campaigns: [] as Campaign[],
  automations: [] as Automation[],
  costs: [] as CostEntry[],
  activities: [] as ActivityEvent[],
  outboxEvents: [] as OutboxEvent[],
};

// ─── Database Abstraction Layer ───
export const db = {
  isLiveSupabase: () => Boolean(getSupabase()),

  // Settings
  async getSettings(): Promise<BusinessSettings & { pinHash?: string }> {
    if (getSupabase()) {
      const { data, error } = await getSupabase()!.from('business_settings').select('*').eq('id', 'default').maybeSingle();
      if (error && config.nodeEnv === 'production') throw error;
      if (!error && data) {
        return {
          businessName: data.business_name,
          logoUrl:
            data.logo_url === null || data.logo_url === undefined
              ? DEFAULT_BUSINESS_LOGO_URL
              : data.logo_url,
          industry: data.industry,
          phone: data.phone,
          email: data.email || '',
          taxId: data.tax_id || '',
          address: data.address,
          timezone: data.timezone,
          currency: data.currency,
          pin: '', // Never return raw PIN
          businessHours: data.business_hours,
          appointmentDuration: data.appointment_duration,
          bufferTime: data.buffer_time,
          notifications: data.notifications,
        };
      }
    }
    return localStore.settings;
  },

  async updateSettings(patch: Partial<BusinessSettings> & { pinHash?: string }) {
    if (getSupabase()) {
      const updateData: Record<string, any> = { updated_at: new Date().toISOString() };
      if (patch.businessName !== undefined) updateData.business_name = patch.businessName;
      if (patch.logoUrl !== undefined) updateData.logo_url = patch.logoUrl ?? '';
      if (patch.industry !== undefined) updateData.industry = patch.industry;
      if (patch.phone !== undefined) updateData.phone = patch.phone;
      if (patch.email !== undefined) updateData.email = patch.email;
      if (patch.taxId !== undefined) updateData.tax_id = patch.taxId;
      if (patch.address !== undefined) updateData.address = patch.address;
      if (patch.timezone !== undefined) updateData.timezone = patch.timezone;
      if (patch.currency !== undefined) updateData.currency = patch.currency;
      if (patch.pinHash !== undefined) updateData.pin_hash = patch.pinHash;
      if (patch.businessHours !== undefined) updateData.business_hours = patch.businessHours;
      if (patch.appointmentDuration !== undefined) updateData.appointment_duration = patch.appointmentDuration;
      if (patch.bufferTime !== undefined) updateData.buffer_time = patch.bufferTime;
      if (patch.notifications !== undefined) updateData.notifications = patch.notifications;

      const { error } = await getSupabase()!.from('business_settings').upsert({ id: 'default', ...updateData });
      if (error && config.nodeEnv === 'production') throw error;
    }
    localStore.settings = { ...localStore.settings, ...patch };
    return localStore.settings;
  },

  // API Keys
  async getApiKeys(): Promise<ApiKeyRecord[]> {
    if (getSupabase()) {
      const { data, error } = await getSupabase()!.from('api_keys').select('*').order('created_at', { ascending: false });
      if (error && config.nodeEnv === 'production') throw error;
      if (!error && data) {
        return data.map(r => ({
          id: r.id,
          name: r.name,
          keyPrefix: r.key_prefix,
          keyHash: r.key_hash,
          scopes: r.scopes,
          isActive: r.is_active,
          lastUsedAt: r.last_used_at,
          createdAt: r.created_at,
          expiresAt: r.expires_at,
        }));
      }
    }
    return localStore.apiKeys;
  },

  async findApiKeyByHash(keyHash: string): Promise<ApiKeyRecord | null> {
    if (getSupabase()) {
      const { data, error } = await getSupabase()!.from('api_keys').select('*').eq('key_hash', keyHash).maybeSingle();
      if (!error && data) {
        return {
          id: data.id,
          name: data.name,
          keyPrefix: data.key_prefix,
          keyHash: data.key_hash,
          scopes: data.scopes,
          isActive: data.is_active,
          lastUsedAt: data.last_used_at,
          createdAt: data.created_at,
          expiresAt: data.expires_at,
        };
      }
    }
    return localStore.apiKeys.find(k => k.keyHash === keyHash) || null;
  },

  async createApiKey(record: ApiKeyRecord): Promise<ApiKeyRecord> {
    if (getSupabase()) {
      const { error } = await getSupabase()!.from('api_keys').insert({
        id: record.id,
        name: record.name,
        key_prefix: record.keyPrefix,
        key_hash: record.keyHash,
        scopes: record.scopes,
        is_active: record.isActive,
        created_at: record.createdAt,
      });
      if (error && config.nodeEnv === 'production') throw error;
    }
    localStore.apiKeys.unshift(record);
    return record;
  },

  async updateApiKeyUsage(id: string) {
    const now = new Date().toISOString();
    if (getSupabase()) {
      await getSupabase()!.from('api_keys').update({ last_used_at: now }).eq('id', id);
    }
    const found = localStore.apiKeys.find(k => k.id === id);
    if (found) found.lastUsedAt = now;
  },

  async toggleApiKey(id: string, isActive: boolean) {
    if (getSupabase()) {
      const { error } = await getSupabase()!.from('api_keys').update({ is_active: isActive }).eq('id', id);
      if (error && config.nodeEnv === 'production') throw error;
    }
    const found = localStore.apiKeys.find(k => k.id === id);
    if (found) found.isActive = isActive;
  },

  async deleteApiKey(id: string) {
    if (getSupabase()) {
      const { error } = await getSupabase()!.from('api_keys').delete().eq('id', id);
      if (error && config.nodeEnv === 'production') throw error;
    }
    localStore.apiKeys = localStore.apiKeys.filter(k => k.id !== id);
  },

  async logApiKeyActivity(log: ApiKeyLogRecord) {
    if (getSupabase()) {
      await getSupabase()!.from('api_key_logs').insert({
        id: log.id,
        api_key_id: log.apiKeyId,
        endpoint: log.endpoint,
        method: log.method,
        status_code: log.statusCode,
        action: log.action,
        ip_address: log.ipAddress,
        payload_summary: log.payloadSummary,
        created_at: log.createdAt,
      });
    }
    localStore.apiKeyLogs.unshift(log);
    if (localStore.apiKeyLogs.length > 200) localStore.apiKeyLogs.pop();
  },

  async getApiKeyLogs(): Promise<ApiKeyLogRecord[]> {
    if (getSupabase()) {
      const { data, error } = await getSupabase()!.from('api_key_logs').select('*').order('created_at', { ascending: false }).limit(50);
      if (!error && data) {
        return data.map(r => ({
          id: r.id,
          apiKeyId: r.api_key_id,
          endpoint: r.endpoint,
          method: r.method,
          statusCode: r.status_code,
          action: r.action,
          ipAddress: r.ip_address,
          payloadSummary: r.payload_summary,
          createdAt: r.created_at,
        }));
      }
    }
    return localStore.apiKeyLogs;
  },

  // ─── Transactional Outbox Operations ───
  async claimOutboxEvents(batchSize: number, workerId: string, leaseSeconds: number): Promise<OutboxEvent[]> {
    if (getSupabase()) {
      const { data, error } = await getSupabase()!.rpc('rpc_claim_outbox_events', {
        p_batch_size: batchSize,
        p_worker_id: workerId,
        p_lease_seconds: leaseSeconds,
      });
      if (!error && data) {
        return data.map((r: any) => ({
          id: r.id,
          eventName: r.event_name,
          eventOrigin: r.event_origin,
          recordType: r.record_type,
          recordId: r.record_id,
          payload: r.payload,
          status: r.status,
          attempts: r.attempts,
          maxAttempts: r.max_attempts,
          nextRetryAt: r.next_retry_at,
          leaseExpiresAt: r.lease_expires_at,
          lockedBy: r.locked_by,
          lastError: r.last_error,
          errorType: r.error_type,
          deliveredAt: r.delivered_at,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      }
    }

    // Local in-memory claim with atomic lease
    const now = new Date();
    const claimed: OutboxEvent[] = [];
    for (const e of localStore.outboxEvents) {
      if (claimed.length >= batchSize) break;
      const isPending = e.status === 'pending';
      const isRetryReady = e.status === 'retry_pending' && (!e.nextRetryAt || new Date(e.nextRetryAt) <= now);
      const isExpiredLease = e.status === 'processing' && e.leaseExpiresAt && new Date(e.leaseExpiresAt) <= now;

      if (isPending || isRetryReady || isExpiredLease) {
        e.status = 'processing';
        e.lockedBy = workerId;
        e.attempts++;
        e.leaseExpiresAt = new Date(now.getTime() + leaseSeconds * 1000).toISOString();
        e.updatedAt = now.toISOString();
        claimed.push({ ...e });
      }
    }
    return claimed;
  },

  async markOutboxDelivered(id: string, workerId?: string) {
    const now = new Date().toISOString();
    const sb = getSupabase();
    if (sb) {
      let query = sb.from('webhook_outbox').update({
        status: 'delivered',
        delivered_at: now,
        locked_by: null,
        lease_expires_at: null,
        updated_at: now,
      }).eq('id', id);
      if (workerId) query = query.eq('locked_by', workerId);
      const { error } = await query;
      if (error) {
        console.error('[Database] markOutboxDelivered failed:', error);
        throw error;
      }
    }
    const found = localStore.outboxEvents.find(e => e.id === id);
    if (found && (!workerId || found.lockedBy === workerId)) {
      found.status = 'delivered';
      found.deliveredAt = now;
      found.lockedBy = null;
      found.leaseExpiresAt = null;
      found.updatedAt = now;
    }
  },

  async markOutboxRetry(id: string, nextRetryAt: string, error: string, errorType: string, workerId?: string) {
    const now = new Date().toISOString();
    const sb = getSupabase();
    if (sb) {
      let query = sb.from('webhook_outbox').update({
        status: 'retry_pending',
        next_retry_at: nextRetryAt,
        last_error: error,
        error_type: errorType,
        locked_by: null,
        lease_expires_at: null,
        updated_at: now,
      }).eq('id', id);
      if (workerId) query = query.eq('locked_by', workerId);
      const { error: dbErr } = await query;
      if (dbErr) {
        console.error('[Database] markOutboxRetry failed:', dbErr);
        throw dbErr;
      }
    }
    const found = localStore.outboxEvents.find(e => e.id === id);
    if (found && (!workerId || found.lockedBy === workerId)) {
      found.status = 'retry_pending';
      found.nextRetryAt = nextRetryAt;
      found.lastError = error;
      found.errorType = errorType;
      found.lockedBy = null;
      found.leaseExpiresAt = null;
      found.updatedAt = now;
    }
  },

  async markOutboxDeadLetter(id: string, error: string, errorType: string, workerId?: string) {
    const now = new Date().toISOString();
    const sb = getSupabase();
    if (sb) {
      let query = sb.from('webhook_outbox').update({
        status: 'dead_letter',
        last_error: error,
        error_type: errorType,
        locked_by: null,
        lease_expires_at: null,
        updated_at: now,
      }).eq('id', id);
      if (workerId) query = query.eq('locked_by', workerId);
      const { error: dbErr } = await query;
      if (dbErr) {
        console.error('[Database] markOutboxDeadLetter failed:', dbErr);
        throw dbErr;
      }
    }
    const found = localStore.outboxEvents.find(e => e.id === id);
    if (found && (!workerId || found.lockedBy === workerId)) {
      found.status = 'dead_letter';
      found.lastError = error;
      found.errorType = errorType;
      found.lockedBy = null;
      found.leaseExpiresAt = null;
      found.updatedAt = now;
    }
  },

  // ─── Persistent PIN Lockout (service_role RPCs) ───
  async checkPinLockoutDb(ip: string, attemptWindowMs: number): Promise<PinLockoutDbRow> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase client is not configured.');
    const { data, error } = await sb.rpc('rpc_check_pin_lockout', {
      p_ip: ip,
      p_attempt_window_ms: attemptWindowMs,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return {
      failedAttempts: Number(row?.failed_attempts ?? 0),
      lockedUntil: row?.locked_until || null,
    };
  },

  async recordFailedPinAttemptDb(
    ip: string,
    maxAttempts: number,
    lockoutMs: number,
    attemptWindowMs: number,
  ): Promise<PinLockoutDbRow> {
    const sb = getSupabase();
    if (!sb) throw new Error('Supabase client is not configured.');
    const { data, error } = await sb.rpc('rpc_record_failed_pin_attempt', {
      p_ip: ip,
      p_max_attempts: maxAttempts,
      p_lockout_ms: lockoutMs,
      p_attempt_window_ms: attemptWindowMs,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return {
      failedAttempts: Number(row?.failed_attempts ?? 0),
      lockedUntil: row?.locked_until || null,
    };
  },

  async clearPinLockoutDb(ip: string): Promise<void> {
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.rpc('rpc_clear_pin_lockout', { p_ip: ip });
    if (error) throw error;
  },

  // ─── PIN Verification & Change (service_role pgcrypto RPCs) ───
  async verifyPinDb(pin: string): Promise<boolean> {
    const sb = getSupabase();
    if (sb) {
      let result: { data: unknown; error: any };
      try {
        result = await sb.rpc('rpc_verify_pin', { p_pin: pin });
      } catch (err: any) {
        throw new PinServiceUnavailableError(err?.message || 'PIN verification RPC failed.');
      }
      if (result.error || typeof result.data !== 'boolean') {
        throw new PinServiceUnavailableError(result.error?.message || 'PIN verification RPC returned an invalid response.');
      }
      return result.data;
    }

    if (!isCloudflareRuntime() && config.nodeEnv !== 'production') {
      const expected = getDevPin();
      return expected.length > 0 && timingSafePinEqual(pin, expected);
    }

    throw new PinServiceUnavailableError('PIN verification service is not configured.');
  },

  async changePinDb(currentPin: string, newPin: string): Promise<boolean> {
    const sb = getSupabase();
    if (sb) {
      let result: { data: unknown; error: any };
      try {
        result = await sb.rpc('rpc_change_pin', {
          p_current_pin: currentPin,
          p_new_pin: newPin,
        });
      } catch (err: any) {
        throw new PinServiceUnavailableError(err?.message || 'PIN update RPC failed.');
      }
      if (result.error || typeof result.data !== 'boolean') {
        throw new PinServiceUnavailableError(result.error?.message || 'PIN update RPC returned an invalid response.');
      }
      return result.data;
    }

    if (!isCloudflareRuntime() && config.nodeEnv !== 'production') {
      const expected = getDevPin();
      if (!expected || !timingSafePinEqual(currentPin, expected)) {
        return false;
      }
      devPin = newPin;
      return true;
    }

    throw new PinServiceUnavailableError('PIN update service is not configured.');
  },

  async getOutboxEvents(status?: OutboxStatus): Promise<OutboxEvent[]> {
    if (getSupabase()) {
      let q = getSupabase()!.from('webhook_outbox').select('*').order('created_at', { ascending: false });
      if (status) q = q.eq('status', status);
      const { data, error } = await q;
      if (!error && data) {
        return data.map((r: any) => ({
          id: r.id,
          eventName: r.event_name,
          eventOrigin: r.event_origin,
          recordType: r.record_type,
          recordId: r.record_id,
          payload: r.payload,
          status: r.status,
          attempts: r.attempts,
          maxAttempts: r.max_attempts,
          nextRetryAt: r.next_retry_at,
          leaseExpiresAt: r.lease_expires_at,
          lockedBy: r.locked_by,
          lastError: r.last_error,
          errorType: r.error_type,
          deliveredAt: r.delivered_at,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      }
    }
    if (status) return localStore.outboxEvents.filter(e => e.status === status);
    return localStore.outboxEvents;
  },

  // ─── Atomic Mutations via PostgreSQL RPC ───
  async saveLeadWithOutbox(lead: Lead, outboxEvent?: OutboxEvent): Promise<Lead> {
    if (getSupabase()) {
      const { error } = await getSupabase()!.rpc('rpc_save_lead_with_outbox', {
        p_lead: lead,
        p_outbox: outboxEvent ? {
          id: outboxEvent.id,
          eventName: outboxEvent.eventName,
          payload: outboxEvent.payload,
        } : null,
      });
      if (error) {
        console.error('[Database] rpc_save_lead_with_outbox failed:', error);
        throw error;
      }
    }

    // Update in-memory store atomically
    const idx = localStore.leads.findIndex(l => l.id === lead.id);
    if (idx !== -1) localStore.leads[idx] = { ...localStore.leads[idx], ...lead };
    else localStore.leads.unshift(lead);

    if (outboxEvent) {
      localStore.outboxEvents.unshift(outboxEvent);
    }
    return lead;
  },

  async softDeleteWithOutbox(table: 'leads' | 'appointments' | 'deals', id: string, outboxEvent?: OutboxEvent): Promise<boolean> {
    const now = new Date().toISOString();
    if (getSupabase()) {
      const { error } = await getSupabase()!.rpc('rpc_soft_delete_record_with_outbox', {
        p_table: table,
        p_id: id,
        p_outbox: outboxEvent ? {
          id: outboxEvent.id,
          eventName: outboxEvent.eventName,
          payload: outboxEvent.payload,
        } : null,
      });
      if (error) {
        console.error(`[Database] rpc_soft_delete_record_with_outbox (${table}) failed:`, error);
        throw error;
      }
    }

    if (table === 'leads') {
      const l = localStore.leads.find(x => x.id === id);
      if (l) { l.isDeleted = true; l.deletedAt = now; }
    } else if (table === 'appointments') {
      const a = localStore.appointments.find(x => x.id === id);
      if (a) { a.isDeleted = true; a.deletedAt = now; }
    } else if (table === 'deals') {
      const d = localStore.deals.find(x => x.id === id);
      if (d) { d.isDeleted = true; d.deletedAt = now; }
    }

    if (outboxEvent) {
      localStore.outboxEvents.unshift(outboxEvent);
    }
    return true;
  },

  async saveAppointmentWithOutbox(appointment: Appointment, outboxEvent?: OutboxEvent): Promise<Appointment> {
    if (getSupabase()) {
      const sanitizedAppointment = {
        ...appointment,
        leadId: appointment.leadId || null,
        dealId: appointment.dealId || null,
        reminders: appointment.reminders || [],
      };
      const { error } = await getSupabase()!.rpc('rpc_save_appointment_with_outbox', {
        p_appointment: sanitizedAppointment,
        p_outbox: outboxEvent ? {
          id: outboxEvent.id,
          eventName: outboxEvent.eventName,
          payload: outboxEvent.payload,
        } : null,
      });
      if (error) {
        console.error('[Database] rpc_save_appointment_with_outbox failed:', error);
        throw error;
      }
    }

    const nowIso = new Date().toISOString();
    const recordWithTimestamps: Appointment = {
      ...appointment,
      createdAt: appointment.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const idx = localStore.appointments.findIndex(a => a.id === appointment.id);
    if (idx !== -1) {
      localStore.appointments[idx] = {
        ...localStore.appointments[idx],
        ...recordWithTimestamps,
        createdAt: localStore.appointments[idx].createdAt || recordWithTimestamps.createdAt,
      };
    } else {
      localStore.appointments.unshift(recordWithTimestamps);
    }

    if (outboxEvent) {
      localStore.outboxEvents.unshift(outboxEvent);
    }
    return idx !== -1 ? localStore.appointments[idx] : recordWithTimestamps;
  },

  async saveDealWithOutbox(deal: Deal, outboxEvent?: OutboxEvent): Promise<Deal> {
    if (getSupabase()) {
      const sanitizedDeal = {
        ...deal,
        leadId: deal.leadId || null,
        appointmentId: deal.appointmentId || null,
      };
      const { error } = await getSupabase()!.rpc('rpc_save_deal_with_outbox', {
        p_deal: sanitizedDeal,
        p_outbox: outboxEvent ? {
          id: outboxEvent.id,
          eventName: outboxEvent.eventName,
          payload: outboxEvent.payload,
        } : null,
      });
      if (error) {
        console.error('[Database] rpc_save_deal_with_outbox failed:', error);
        throw error;
      }
    }

    const idx = localStore.deals.findIndex(d => d.id === deal.id);
    if (idx !== -1) localStore.deals[idx] = { ...localStore.deals[idx], ...deal };
    else localStore.deals.unshift(deal);

    if (outboxEvent) {
      localStore.outboxEvents.unshift(outboxEvent);
    }
    return deal;
  },

  // ─── Operational Queries (Excluding Soft-Deleted Rows) ───
  async getLeads(includeDeleted = false): Promise<Lead[]> {
    if (getSupabase()) {
      let q = getSupabase()!.from('leads').select('*').order('last_activity', { ascending: false });
      if (!includeDeleted) q = q.eq('is_deleted', false);
      const { data, error } = await q;
      if (error && config.nodeEnv === 'production') throw error;
      if (!error && data) {
        return data.map(r => ({
          id: r.id,
          name: r.name || 'Unnamed Lead',
          email: r.email || '',
          phone: r.phone || '',
          source: r.source || 'manual',
          status: r.status || 'new',
          temperature: r.temperature || 'warm',
          pipelineStage: r.pipeline_stage || 'leads',
          stageHistory: r.stage_history || [r.pipeline_stage || 'leads'],
          dateReceived: r.date_received || r.created_at || new Date().toISOString(),
          lastActivity: r.last_activity || r.date_received || new Date().toISOString(),
          nextAction: r.next_action || undefined,
          aiSummary: r.ai_summary || '',
          aiQualification: r.ai_qualification || undefined,
          customerIntent: r.customer_intent || undefined,
          urgency: r.urgency || undefined,
          notes: r.notes || [],
          firstTouchSource: r.first_touch_source || r.source || 'manual',
          lastTouchSource: r.last_touch_source || r.source || 'manual',
          isDeleted: r.is_deleted,
          deletedAt: r.deleted_at,
        }));
      }
    }
    return includeDeleted ? localStore.leads : localStore.leads.filter(l => !l.isDeleted);
  },

  async insertLead(lead: Lead): Promise<Lead> {
    return this.saveLeadWithOutbox(lead);
  },

  async updateLead(leadId: string, patch: Partial<Lead>): Promise<Lead | null> {
    const leads = await this.getLeads(true);
    const existing = leads.find(l => l.id === leadId);
    if (!existing) return null;
    const merged = { ...existing, ...patch, lastActivity: new Date().toISOString() };
    return this.saveLeadWithOutbox(merged);
  },

  async syncLeadStatusOnly(leadId: string, status: LeadStatus): Promise<void> {
    if (getSupabase()) {
      const { error } = await getSupabase()!.from('leads').update({ status }).eq('id', leadId);
      if (error) {
        console.error('[Database] syncLeadStatusOnly failed:', error);
        throw error;
      }
    }
    const localLead = localStore.leads.find(l => l.id === leadId);
    if (localLead) {
      localLead.status = status;
    }
  },

  async syncLeadLifecycleStatus(
    leadId: string,
    options?: { forceFromEntities?: boolean },
  ): Promise<Lead | null> {
    const [leads, appointments, deals] = await Promise.all([
      this.getLeads(true),
      this.getAppointments(false),
      this.getDeals(false),
    ]);
    const existing = leads.find(l => l.id === leadId);
    if (!existing || existing.isDeleted) return null;

    const nextStatus = resolveLeadStatus(existing, appointments, deals, options);
    if (existing.status !== nextStatus) {
      await this.syncLeadStatusOnly(leadId, nextStatus);
      existing.status = nextStatus;
    }
    return existing;
  },

  async syncAllLeadLifecycleStatuses(includeDeleted = false): Promise<Lead[]> {
    const [leads, appointments, deals] = await Promise.all([
      this.getLeads(includeDeleted),
      this.getAppointments(false),
      this.getDeals(false),
    ]);

    const updates: Promise<void>[] = [];
    for (const lead of leads) {
      if (lead.isDeleted) continue;
      const nextStatus = resolveLeadStatus(lead, appointments, deals);
      if (lead.status !== nextStatus) {
        lead.status = nextStatus;
        updates.push(this.syncLeadStatusOnly(lead.id, nextStatus));
      }
    }

    if (updates.length > 0) {
      await Promise.all(updates);
    }
    return leads;
  },

  async deleteLead(leadId: string): Promise<boolean> {
    return this.softDeleteWithOutbox('leads', leadId);
  },

  // Appointments
  async getAppointments(includeDeleted = false): Promise<Appointment[]> {
    if (getSupabase()) {
      let q = getSupabase()!.from('appointments').select('*').order('date', { ascending: true });
      if (!includeDeleted) q = q.eq('is_deleted', false);
      const { data, error } = await q;
      if (error && config.nodeEnv === 'production') throw error;
      if (!error && data) {
        return data.map(r => ({
          id: r.id,
          leadId: r.lead_id || '',
          customerName: r.customer_name || 'Client',
          customerPhone: r.customer_phone || '',
          customerEmail: r.customer_email || '',
          type: r.type || 'Consultation',
          date: r.date || '',
          time: r.time || '',
          duration: Number(r.duration) || 30,
          assignedTo: r.assigned_to || undefined,
          assignedTechnician: r.assigned_technician || undefined,
          location: r.location || '',
          address: r.address || r.location || '',
          status: r.status || 'upcoming',
          notes: r.notes || '',
          outcome: r.outcome || undefined,
          dealId: r.deal_id || undefined,
          reminders: r.reminders || [],
          createdAt: r.created_at || undefined,
          updatedAt: r.updated_at || undefined,
          isDeleted: r.is_deleted,
          deletedAt: r.deleted_at,
        }));
      }
    }
    return includeDeleted ? localStore.appointments : localStore.appointments.filter(a => !a.isDeleted);
  },

  async insertAppointment(appointment: Appointment): Promise<Appointment> {
    return this.saveAppointmentWithOutbox(appointment);
  },

  async updateAppointment(id: string, patch: Partial<Appointment>): Promise<Appointment | null> {
    const apts = await this.getAppointments(true);
    const existing = apts.find(a => a.id === id);
    if (!existing) return null;
    const merged = { ...existing, ...patch };
    return this.saveAppointmentWithOutbox(merged);
  },

  async deleteAppointment(id: string): Promise<boolean> {
    return this.softDeleteWithOutbox('appointments', id);
  },

  // Deals / Jobs
  async getDeals(includeDeleted = false): Promise<Deal[]> {
    if (getSupabase()) {
      let q = getSupabase()!.from('deals').select('*').order('created_date', { ascending: false });
      if (!includeDeleted) q = q.eq('is_deleted', false);
      const { data, error } = await q;
      if (error && config.nodeEnv === 'production') throw error;
      if (!error && data) {
        return data.map(r => ({
          id: r.id,
          leadId: r.lead_id || '',
          appointmentId: r.appointment_id || undefined,
          customerName: r.customer_name || 'Client',
          customerPhone: r.customer_phone || undefined,
          contractValue: Number(r.contract_value) || 0,
          potentialValue: Number(r.potential_value || 0),
          status: r.status || 'pending',
          lossReason: r.loss_reason || undefined,
          aiSummary: r.ai_summary || '',
          createdDate: r.created_date || '',
          closedDate: r.closed_date || undefined,
          followUpDate: r.follow_up_date || undefined,
          invoiceDecision: (r.invoice_decision as InvoiceDecision) || 'pending',
          invoiceDecisionAt: r.invoice_decision_at || undefined,
          isDeleted: r.is_deleted,
          deletedAt: r.deleted_at,
        }));
      }
    }
    return includeDeleted ? localStore.deals : localStore.deals.filter(d => !d.isDeleted);
  },

  async insertDeal(deal: Deal): Promise<Deal> {
    return this.saveDealWithOutbox(deal);
  },

  async updateDeal(id: string, patch: Partial<Deal>): Promise<Deal | null> {
    const deals = await this.getDeals(true);
    const existing = deals.find(d => d.id === id);
    if (!existing) return null;
    const merged = { ...existing, ...patch };
    return this.saveDealWithOutbox(merged);
  },

  async deleteDeal(id: string): Promise<boolean> {
    return this.softDeleteWithOutbox('deals', id);
  },

  // Calls
  async getCalls(): Promise<Call[]> {
    if (getSupabase()) {
      const { data, error } = await getSupabase()!.from('calls').select('*').order('date', { ascending: false });
      if (error && config.nodeEnv === 'production') throw error;
      if (!error && data) {
        return data.map(r => ({
          id: r.id,
          leadId: r.lead_id || '',
          customerName: r.customer_name || 'Caller',
          direction: r.direction || 'inbound',
          aiAgent: r.ai_agent || 'AI Voice Agent',
          phoneNumber: r.phone_number || '',
          provider: r.provider || 'vapi',
          externalCallId: r.external_call_id || undefined,
          callStatus: r.call_status || 'completed',
          date: r.date || new Date().toISOString(),
          duration: Number(r.duration) || 0,
          cost: Number(r.cost) || 0,
          outcome: r.outcome || 'answered',
          transcript: r.transcript || '',
          aiSummary: r.ai_summary || '',
          customerIntent: r.customer_intent || '',
          questionsAndObjections: r.questions_and_objections || [],
          nextAction: r.next_action || '',
          linkedAppointmentId: r.linked_appointment_id || undefined,
          linkedDealId: r.linked_deal_id || undefined,
          recordingUrl: r.recording_url || undefined,
        }));
      }
    }
    return localStore.calls;
  },

  async findCallByExternalId(externalCallId: string): Promise<Call | null> {
    if (!externalCallId) return null;
    if (getSupabase()) {
      const { data, error } = await getSupabase()!
        .from('calls')
        .select('*')
        .eq('external_call_id', externalCallId)
        .limit(1)
        .maybeSingle();
      if (!error && data) {
        return {
          id: data.id,
          leadId: data.lead_id || '',
          customerName: data.customer_name || 'Caller',
          direction: data.direction || 'inbound',
          aiAgent: data.ai_agent || 'AI Voice Agent',
          phoneNumber: data.phone_number || '',
          provider: data.provider || 'vapi',
          externalCallId: data.external_call_id || undefined,
          callStatus: data.call_status || 'completed',
          date: data.date || new Date().toISOString(),
          duration: Number(data.duration) || 0,
          cost: Number(data.cost) || 0,
          outcome: data.outcome || 'answered',
          transcript: data.transcript || '',
          aiSummary: data.ai_summary || '',
          customerIntent: data.customer_intent || '',
          questionsAndObjections: data.questions_and_objections || [],
          nextAction: data.next_action || '',
          linkedAppointmentId: data.linked_appointment_id || undefined,
          linkedDealId: data.linked_deal_id || undefined,
          recordingUrl: data.recording_url || undefined,
        };
      }
    }
    return localStore.calls.find(c => c.externalCallId === externalCallId) || null;
  },

  async insertCall(call: Call): Promise<Call> {
    if (getSupabase()) {
      const { error } = await getSupabase()!.from('calls').insert({
        id: call.id,
        lead_id: call.leadId,
        customer_name: call.customerName,
        direction: call.direction,
        ai_agent: call.aiAgent,
        phone_number: call.phoneNumber,
        provider: call.provider || 'vapi',
        external_call_id: call.externalCallId,
        call_status: call.callStatus || 'completed',
        date: call.date,
        duration: call.duration,
        cost: call.cost,
        outcome: call.outcome,
        transcript: call.transcript,
        ai_summary: call.aiSummary,
        customer_intent: call.customerIntent,
        questions_and_objections: call.questionsAndObjections,
        next_action: call.nextAction,
        linked_appointment_id: call.linkedAppointmentId,
        linked_deal_id: call.linkedDealId,
        recording_url: call.recordingUrl,
      });
      if (error && config.nodeEnv === 'production') throw error;
    }
    localStore.calls.unshift(call);
    return call;
  },

  async updateCall(id: string, patch: Partial<Call>): Promise<Call | null> {
    if (getSupabase()) {
      const updateData: Record<string, any> = {};
      if (patch.outcome !== undefined) updateData.outcome = patch.outcome;
      await getSupabase()!.from('calls').update(updateData).eq('id', id);
    }
    const idx = localStore.calls.findIndex(c => c.id === id);
    if (idx !== -1) {
      localStore.calls[idx] = { ...localStore.calls[idx], ...patch };
      return localStore.calls[idx];
    }
    return null;
  },

  // ─── WhatsApp / SMS Messages & Conversations ───
  async getConversations(): Promise<Conversation[]> {
    if (getSupabase()) {
      const { data: convData } = await getSupabase()!.from('conversations').select('*').order('last_message_date', { ascending: false });
      const { data: msgData } = await getSupabase()!.from('messages').select('*').order('date', { ascending: true });
      if (convData) {
        return convData.map(c => ({
          id: c.id,
          leadId: c.lead_id,
          customerName: c.customer_name,
          customerPhone: c.customer_phone || undefined,
          channel: c.channel,
          lastMessageDate: c.last_message_date,
          messages: (msgData || []).filter(m => m.conversation_id === c.id).map(m => ({
            id: m.id,
            leadId: m.lead_id,
            customerName: m.customer_name,
            customerPhone: m.customer_phone || undefined,
            channel: m.channel,
            direction: m.direction,
            content: m.content,
            date: m.date,
            status: m.status,
          })),
        }));
      }
    }
    return localStore.conversations;
  },

  async getMessages(conversationId?: string, leadId?: string): Promise<Message[]> {
    if (getSupabase()) {
      let q = getSupabase()!.from('messages').select('*').order('date', { ascending: true });
      if (conversationId) q = q.eq('conversation_id', conversationId);
      if (leadId) q = q.eq('lead_id', leadId);
      const { data, error } = await q;
      if (!error && data) {
        return data.map(m => ({
          id: m.id,
          leadId: m.lead_id,
          customerName: m.customer_name,
          customerPhone: m.customer_phone || undefined,
          channel: m.channel,
          direction: m.direction,
          content: m.content,
          date: m.date,
          status: m.status,
        }));
      }
    }
    let msgs = localStore.messages;
    if (conversationId) msgs = msgs.filter(m => (m as any).conversationId === conversationId);
    if (leadId) msgs = msgs.filter(m => m.leadId === leadId);
    return msgs;
  },

  async insertMessage(message: Message, conversationId?: string): Promise<Message> {
    const now = new Date().toISOString();
    let convId = conversationId;

    if (!convId) {
      // Find or create conversation using leadId or Name+Phone
      const convs = await this.getConversations();
      let conv = convs.find(c =>
        c.channel === message.channel && (
          (message.leadId && c.leadId === message.leadId) ||
          isNameAndPhoneMatch(c.customerName, c.customerPhone, message.customerName, message.customerPhone)
        )
      );
      if (!conv) {
        convId = `conv-${Date.now()}`;
        const newConv: Conversation = {
          id: convId,
          leadId: message.leadId,
          customerName: message.customerName,
          customerPhone: message.customerPhone,
          channel: message.channel,
          lastMessageDate: message.date || now,
          messages: [],
        };
        if (getSupabase()) {
          await getSupabase()!.from('conversations').insert({
            id: newConv.id,
            lead_id: newConv.leadId || null,
            customer_name: newConv.customerName,
            channel: newConv.channel,
            last_message_date: newConv.lastMessageDate,
          });
        }
        localStore.conversations.unshift(newConv);
      } else {
        convId = conv.id;
      }
    }

    if (getSupabase()) {
      await getSupabase()!.from('messages').insert({
        id: message.id,
        conversation_id: convId,
        lead_id: message.leadId || null,
        customer_name: message.customerName,
        channel: message.channel,
        direction: message.direction,
        content: message.content,
        date: message.date || now,
        status: message.status || 'sent',
      });
      await getSupabase()!.from('conversations').update({ last_message_date: message.date || now }).eq('id', convId);
    }

    const conv = localStore.conversations.find(c => c.id === convId);
    if (conv) {
      conv.lastMessageDate = message.date || now;
      if (!conv.customerPhone && message.customerPhone) conv.customerPhone = message.customerPhone;
      conv.messages.push(message);
    }
    localStore.messages.push({ ...message, conversationId: convId } as any);
    return message;
  },

  async updateMessageStatus(id: string, status: string): Promise<boolean> {
    if (getSupabase()) {
      await getSupabase()!.from('messages').update({ status }).eq('id', id);
    }
    const msg = localStore.messages.find(m => m.id === id);
    if (msg) msg.status = status as any;
    for (const c of localStore.conversations) {
      const m = c.messages.find(x => x.id === id);
      if (m) m.status = status as any;
    }
    return true;
  },

  // Automations & Executions
  async getAutomations(): Promise<Automation[]> {
    if (getSupabase()) {
      const { data: autoData } = await getSupabase()!.from('automations').select('*');
      const { data: execData } = await getSupabase()!.from('automation_executions').select('*').order('date', { ascending: false });

      if (autoData) {
        return autoData.map(a => ({
          id: a.id,
          name: a.name,
          description: a.description,
          status: a.status,
          totalExecutions: a.total_executions,
          successfulExecutions: a.successful_executions,
          failedExecutions: a.failed_executions,
          lastRun: a.last_run,
          recentExecutions: (execData || [])
            .filter(e => e.automation_id === a.id)
            .slice(0, 10)
            .map(e => ({
              id: e.id,
              date: e.date,
              status: e.status,
              relatedCustomer: e.related_customer,
              message: e.message,
            })),
        }));
      }
    }
    return localStore.automations;
  },

  async recordAutomationExecution(automationId: string, execution: { status: 'success' | 'failed'; relatedCustomer?: string; message: string }) {
    const now = new Date().toISOString();
    const execId = `exec-${Date.now()}`;

    if (getSupabase()) {
      await getSupabase()!.from('automation_executions').insert({
        id: execId,
        automation_id: automationId,
        date: now,
        status: execution.status,
        related_customer: execution.relatedCustomer,
        message: execution.message,
      });

      const auto = localStore.automations.find(a => a.id === automationId);
      if (auto) {
        const isSuccess = execution.status === 'success';
        await getSupabase()!.from('automations').update({
          total_executions: auto.totalExecutions + 1,
          successful_executions: auto.successfulExecutions + (isSuccess ? 1 : 0),
          failed_executions: auto.failedExecutions + (isSuccess ? 0 : 1),
          last_run: now,
        }).eq('id', automationId);
      }
    }

    const auto = localStore.automations.find(a => a.id === automationId);
    if (auto) {
      auto.totalExecutions++;
      if (execution.status === 'success') auto.successfulExecutions++;
      else auto.failedExecutions++;
      auto.lastRun = now;
      auto.recentExecutions.unshift({
        id: execId,
        date: now,
        status: execution.status,
        relatedCustomer: execution.relatedCustomer,
        message: execution.message,
      });
      if (auto.recentExecutions.length > 20) auto.recentExecutions.pop();
    }
  },

  // Campaigns
  async getCampaigns(): Promise<Campaign[]> {
    if (getSupabase()) {
      const { data: campData } = await getSupabase()!.from('campaigns').select('*');
      const { data: custData } = await getSupabase()!.from('campaign_customers').select('*');

      if (campData) {
        return campData.map(c => ({
          id: c.id,
          name: c.name,
          status: c.status,
          startDate: c.start_date,
          endDate: c.end_date,
          totalCustomers: c.total_customers,
          contactedCustomers: c.contacted_customers,
          respondedCustomers: c.responded_customers,
          successfulOutcomes: c.successful_outcomes,
          description: c.description,
          fields: c.fields || [],
          metrics: c.metrics || [],
          customers: (custData || [])
            .filter(cust => cust.campaign_id === c.id)
            .map(cust => ({
              id: cust.id,
              name: cust.name || 'Customer',
              phone: cust.phone || '',
              email: cust.email || '',
              status: cust.status || 'pending',
              lastContact: cust.last_contact || '',
              outcome: cust.outcome || '',
              notes: cust.notes || '',
              ...(cust.custom_data || {}),
            })),
        }));
      }
    }
    return localStore.campaigns;
  },

  // Costs
  async getCosts(): Promise<CostEntry[]> {
    if (getSupabase()) {
      const { data, error } = await getSupabase()!.from('cost_entries').select('*').order('date', { ascending: false });
      if (!error && data) {
        return data.map(r => ({
          id: r.id,
          category: normalizeCostCategory(r.category),
          provider: r.provider || 'System Provider',
          amount: Number(r.amount) || 0,
          currency: r.currency || 'USD',
          date: r.date || '',
          description: r.description || '',
          usageQuantity: r.usage_quantity !== null && r.usage_quantity !== undefined ? Number(r.usage_quantity) : undefined,
          usageUnit: r.usage_unit || undefined,
          modelName: r.model_name || undefined,
          recordType: r.record_type || 'actual',
          callId: r.call_id || undefined,
          externalCallId: r.external_call_id || undefined,
          needsReview: Boolean(r.needs_review),
          reviewReason: r.review_reason || undefined,
          durationSeconds: r.duration_seconds !== null && r.duration_seconds !== undefined ? Number(r.duration_seconds) : undefined,
          promptTokens: r.prompt_tokens !== null && r.prompt_tokens !== undefined ? Number(r.prompt_tokens) : undefined,
          completionTokens: r.completion_tokens !== null && r.completion_tokens !== undefined ? Number(r.completion_tokens) : undefined,
        }));
      }
    }
    return localStore.costs.map(c => ({ ...c, category: normalizeCostCategory(c.category) }));
  },

  async getCostsByExternalCallId(externalCallId: string): Promise<CostEntry[]> {
    if (!externalCallId) return [];
    const allCosts = await this.getCosts();
    return allCosts.filter(c => c.externalCallId === externalCallId);
  },

  async insertCost(cost: CostEntry): Promise<CostEntry> {
    const normalized: CostEntry = {
      ...cost,
      category: normalizeCostCategory(cost.category),
      currency: cost.currency || 'USD',
      amount: Number(Number(cost.amount).toFixed(4)),
    };

    if (getSupabase()) {
      const baseRow = {
        id: normalized.id,
        category: normalized.category,
        provider: normalized.provider,
        amount: normalized.amount,
        currency: normalized.currency,
        date: normalized.date,
        description: normalized.description,
        usage_quantity: normalized.usageQuantity ?? null,
        usage_unit: normalized.usageUnit ?? null,
        model_name: normalized.modelName ?? null,
        record_type: normalized.recordType || 'actual',
      };

      const extendedRow = {
        ...baseRow,
        call_id: normalized.callId ?? null,
        external_call_id: normalized.externalCallId ?? null,
        needs_review: Boolean(normalized.needsReview),
        review_reason: normalized.reviewReason ?? null,
        duration_seconds: normalized.durationSeconds ?? null,
        prompt_tokens: normalized.promptTokens ?? null,
        completion_tokens: normalized.completionTokens ?? null,
      };

      const { error } = await getSupabase()!.from('cost_entries').insert(extendedRow);
      if (error) {
        // Fallback if SQL migration has not yet added the new cost_entries columns
        if (error.message?.includes('column') || error.code === 'PGRST204') {
          console.warn('[Database] cost_entries extended columns not yet migrated; inserting base row. Run the SQL migration to persist review/token metadata.');
          const { error: baseErr } = await getSupabase()!.from('cost_entries').insert(baseRow);
          if (baseErr && config.nodeEnv === 'production') throw baseErr;
        } else if (config.nodeEnv === 'production') {
          throw error;
        }
      }
    }
    localStore.costs.unshift(normalized);
    return normalized;
  },

  // Activities
  async getActivities(leadId?: string): Promise<ActivityEvent[]> {
    if (getSupabase()) {
      let query = getSupabase()!.from('activity_events').select('*').order('date', { ascending: false });
      if (leadId) query = query.eq('lead_id', leadId);
      const { data, error } = await query;
      if (!error && data) {
        return data.map(r => ({
          id: r.id,
          leadId: r.lead_id,
          type: r.type,
          description: r.description,
          date: r.date,
          metadata: r.metadata,
        }));
      }
    }
    if (leadId) return localStore.activities.filter(a => a.leadId === leadId);
    return localStore.activities;
  },

  async insertActivity(activity: ActivityEvent): Promise<ActivityEvent> {
    if (getSupabase()) {
      const { error } = await getSupabase()!.from('activity_events').insert({
        id: activity.id,
        lead_id: activity.leadId && activity.leadId.startsWith('lead-') ? activity.leadId : null,
        type: activity.type,
        description: activity.description,
        date: activity.date,
        metadata: activity.metadata || {},
      });
      if (error) {
        console.warn('[Database] insertActivity warning:', error.message);
      }
    }
    localStore.activities.unshift(activity);
    return activity;
  },

  // ─── Deals: Invoice Decision & Concurrent-Safe Appointment -> Pending Deal ───
  async setDealInvoiceDecision(dealId: string, decision: InvoiceDecision): Promise<Deal | null> {
    const nowIso = new Date().toISOString();
    if (getSupabase()) {
      const { data, error } = await getSupabase()!
        .from('deals')
        .update({
          invoice_decision: decision,
          invoice_decision_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', dealId)
        .eq('is_deleted', false)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        leadId: data.lead_id || '',
        appointmentId: data.appointment_id || undefined,
        customerName: data.customer_name || 'Client',
        customerPhone: data.customer_phone || undefined,
        contractValue: Number(data.contract_value) || 0,
        potentialValue: Number(data.potential_value || 0),
        status: data.status || 'pending',
        lossReason: data.loss_reason || undefined,
        aiSummary: data.ai_summary || '',
        createdDate: data.created_date || '',
        closedDate: data.closed_date || undefined,
        followUpDate: data.follow_up_date || undefined,
        invoiceDecision: (data.invoice_decision as InvoiceDecision) || 'pending',
        invoiceDecisionAt: data.invoice_decision_at || undefined,
        isDeleted: data.is_deleted,
        deletedAt: data.deleted_at,
      };
    }

    const existing = localStore.deals.find(d => d.id === dealId && !d.isDeleted);
    if (!existing) return null;
    existing.invoiceDecision = decision;
    existing.invoiceDecisionAt = nowIso;
    return existing;
  },

  async ensurePendingDealForCompletedAppointment(
    appointment: Appointment,
  ): Promise<{ deal: Deal; created: boolean }> {
    const settings = await this.getSettings();
    const todayLocal = getBusinessDateString(settings.timezone);
    const nowIso = new Date().toISOString();

    const mapRow = (r: any): Deal => ({
      id: r.id,
      leadId: r.lead_id || '',
      appointmentId: r.appointment_id || undefined,
      customerName: r.customer_name || 'Client',
      customerPhone: r.customer_phone || undefined,
      contractValue: Number(r.contract_value) || 0,
      potentialValue: Number(r.potential_value || 0),
      status: r.status || 'pending',
      lossReason: r.loss_reason || undefined,
      aiSummary: r.ai_summary || '',
      createdDate: r.created_date || todayLocal,
      closedDate: r.closed_date || undefined,
      followUpDate: r.follow_up_date || undefined,
      invoiceDecision: (r.invoice_decision as InvoiceDecision) || 'pending',
      invoiceDecisionAt: r.invoice_decision_at || undefined,
      isDeleted: r.is_deleted,
      deletedAt: r.deleted_at,
    });

    const linkDealToAppointment = async (dealId: string) => {
      if (getSupabase()) {
        await getSupabase()!
          .from('appointments')
          .update({ deal_id: dealId, updated_at: nowIso })
          .eq('id', appointment.id);
      }
      const localApt = localStore.appointments.find(a => a.id === appointment.id);
      if (localApt) localApt.dealId = dealId;
      appointment.dealId = dealId;
    };

    if (getSupabase()) {
      // 1. Check existing active deal linked to this appointment
      const { data: existingRow } = await getSupabase()!
        .from('deals')
        .select('*')
        .eq('appointment_id', appointment.id)
        .eq('is_deleted', false)
        .maybeSingle();

      if (existingRow) {
        await linkDealToAppointment(existingRow.id);
        return { deal: mapRow(existingRow), created: false };
      }

      // 2. Insert new pending deal; handle 23505 race condition from uq_deals_appointment_id_active
      const newDealId = `deal-${crypto.randomUUID().replace(/-/g, '')}`;
      const { data: insertedRow, error: insertError } = await getSupabase()!
        .from('deals')
        .insert({
          id: newDealId,
          lead_id: appointment.leadId && appointment.leadId.startsWith('lead-') ? appointment.leadId : null,
          appointment_id: appointment.id,
          customer_name: appointment.customerName || 'Client',
          customer_phone: appointment.customerPhone || null,
          contract_value: 0,
          potential_value: 0,
          status: 'pending',
          ai_summary: `Pending deal created automatically from completed appointment (${appointment.type || 'Consultation'} on ${appointment.date}).`,
          created_date: todayLocal,
          invoice_decision: 'pending',
          is_deleted: false,
          updated_at: nowIso,
        })
        .select('*')
        .single();

      if (insertError) {
        if ((insertError as any).code === '23505') {
          const { data: racedRow, error: raceFetchError } = await getSupabase()!
            .from('deals')
            .select('*')
            .eq('appointment_id', appointment.id)
            .eq('is_deleted', false)
            .single();
          if (raceFetchError) throw raceFetchError;
          await linkDealToAppointment(racedRow.id);
          return { deal: mapRow(racedRow), created: false };
        }
        throw insertError;
      }

      await linkDealToAppointment(insertedRow.id);
      return { deal: mapRow(insertedRow), created: true };
    }

    // Local in-memory fallback
    const existingLocal = localStore.deals.find(
      d => d.appointmentId === appointment.id && !d.isDeleted,
    );
    if (existingLocal) {
      await linkDealToAppointment(existingLocal.id);
      return { deal: existingLocal, created: false };
    }

    const createdLocal: Deal = {
      id: `deal-${crypto.randomUUID().replace(/-/g, '')}`,
      leadId: appointment.leadId || '',
      appointmentId: appointment.id,
      customerName: appointment.customerName || 'Client',
      customerPhone: appointment.customerPhone || undefined,
      contractValue: 0,
      potentialValue: 0,
      status: 'pending',
      aiSummary: `Pending deal created automatically from completed appointment (${appointment.type || 'Consultation'} on ${appointment.date}).`,
      createdDate: todayLocal,
      invoiceDecision: 'pending',
      isDeleted: false,
    };
    localStore.deals.unshift(createdLocal);
    await linkDealToAppointment(createdLocal.id);
    return { deal: createdLocal, created: true };
  },
};
