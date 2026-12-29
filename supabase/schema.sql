-- ============================================================================
-- Olioceta CRM - Complete Supabase Database Schema
-- Run this in your Supabase project's SQL Editor (https://supabase.com/dashboard)
-- ============================================================================

-- Enable pgcrypto for UUIDs & hashing if needed
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Business Settings & Branding Table
CREATE TABLE IF NOT EXISTS business_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  business_name TEXT NOT NULL DEFAULT 'Sunshine Dental Care',
  logo_url TEXT DEFAULT 'https://i.postimg.cc/nhpV9fjg/oliocet-logo-removebg-preview.png',
  industry TEXT DEFAULT 'Dental Care',
  phone TEXT DEFAULT '+1 (555) 234-5678',
  address TEXT DEFAULT '1240 Oak Avenue, Suite 200, Austin, TX 78701',
  timezone TEXT DEFAULT 'America/Chicago',
  currency TEXT DEFAULT 'USD',
  pin_hash TEXT NOT NULL,
  business_hours JSONB NOT NULL DEFAULT '{
    "monday": { "open": "08:00", "close": "17:00", "closed": false },
    "tuesday": { "open": "08:00", "close": "17:00", "closed": false },
    "wednesday": { "open": "08:00", "close": "17:00", "closed": false },
    "thursday": { "open": "08:00", "close": "17:00", "closed": false },
    "friday": { "open": "08:00", "close": "15:00", "closed": false },
    "saturday": { "open": "09:00", "close": "13:00", "closed": false },
    "sunday": { "open": "00:00", "close": "00:00", "closed": true }
  }'::jsonb,
  appointment_duration INTEGER DEFAULT 30,
  buffer_time INTEGER DEFAULT 15,
  notifications JSONB NOT NULL DEFAULT '{
    "newLeads": true,
    "appointments": true,
    "deals": true,
    "failedAutomations": true,
    "dailySummary": true
  }'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);



-- 2. Transactional Outbox Table for Make.com Integration
CREATE TYPE outbox_status AS ENUM ('pending', 'processing', 'delivered', 'retry_pending', 'dead_letter');

CREATE TABLE IF NOT EXISTS webhook_outbox (
  id TEXT PRIMARY KEY DEFAULT ('evt_' || replace(gen_random_uuid()::text, '-', '')),
  event_name TEXT NOT NULL,
  event_origin TEXT NOT NULL DEFAULT 'crm_manual',
  record_type TEXT NOT NULL,
  record_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  status outbox_status NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ,
  lease_expires_at TIMESTAMPTZ,
  locked_by TEXT,
  last_error TEXT,
  error_type TEXT,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);



CREATE INDEX IF NOT EXISTS idx_outbox_queue ON webhook_outbox (status, next_retry_at, lease_expires_at)
WHERE status IN ('pending', 'processing', 'retry_pending');

-- 3. API Keys for External Automations (Vapi, Telnyx, Make.com, Meta Ads, Webhooks)
CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY DEFAULT ('key_' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT '{"all"}',
  is_active BOOLEAN DEFAULT TRUE,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_active ON api_keys(is_active);

-- API Key Activity & Audit Log
CREATE TABLE IF NOT EXISTS api_key_logs (
  id TEXT PRIMARY KEY DEFAULT ('log_' || replace(gen_random_uuid()::text, '-', '')),
  api_key_id TEXT REFERENCES api_keys(id) ON DELETE SET NULL,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  action TEXT,
  ip_address TEXT,
  payload_summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_key_logs_created ON api_key_logs(created_at DESC);

-- 4. Leads / Customers Table
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY DEFAULT ('lead-' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'new',
  temperature TEXT NOT NULL DEFAULT 'warm',
  pipeline_stage TEXT NOT NULL DEFAULT 'leads',
  stage_history TEXT[] DEFAULT ARRAY['leads']::TEXT[],
  date_received TIMESTAMPTZ DEFAULT NOW(),
  last_activity TIMESTAMPTZ DEFAULT NOW(),
  next_action TEXT,
  ai_summary TEXT,
  ai_qualification TEXT,
  customer_intent TEXT,
  urgency TEXT DEFAULT 'medium',
  notes TEXT[] DEFAULT ARRAY[]::TEXT[],
  first_touch_source TEXT,
  last_touch_source TEXT,
  is_deleted BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);



CREATE INDEX IF NOT EXISTS idx_leads_pipeline_stage ON leads(pipeline_stage) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_leads_source ON leads(source) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_leads_phone ON leads(phone) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_leads_deleted ON leads(is_deleted);

-- 5. Appointments Table
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY DEFAULT ('apt-' || replace(gen_random_uuid()::text, '-', '')),
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  customer_email TEXT,
  type TEXT NOT NULL DEFAULT 'Consultation',
  date DATE NOT NULL,
  time TEXT NOT NULL,
  duration INTEGER DEFAULT 30,
  assigned_to TEXT,
  assigned_technician TEXT,
  location TEXT DEFAULT 'Clinic',
  address TEXT,
  status TEXT NOT NULL DEFAULT 'upcoming', -- 'upcoming', 'completed', 'cancelled', 'no_show'
  notes TEXT,
  outcome TEXT,
  deal_id TEXT,
  reminders JSONB DEFAULT '[]'::jsonb,
  is_deleted BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);



CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_appointments_lead ON appointments(lead_id) WHERE is_deleted = FALSE;

-- 6. Deals / Jobs / Revenue Table
CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY DEFAULT ('deal-' || replace(gen_random_uuid()::text, '-', '')),
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  appointment_id TEXT,
  customer_name TEXT NOT NULL,
  contract_value NUMERIC(10, 2) NOT NULL DEFAULT 0,
  potential_value NUMERIC(10, 2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  loss_reason TEXT,
  ai_summary TEXT,
  created_date DATE DEFAULT CURRENT_DATE,
  closed_date DATE,
  follow_up_date DATE,
  is_deleted BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);



CREATE INDEX IF NOT EXISTS idx_deals_status ON deals(status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS idx_deals_lead ON deals(lead_id) WHERE is_deleted = FALSE;

-- 7. Voice Agent Calls Table (Vapi, Telnyx, AI Calls)
CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY DEFAULT ('call-' || replace(gen_random_uuid()::text, '-', '')),
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'inbound',
  ai_agent TEXT NOT NULL DEFAULT 'Sara - Receptionist',
  phone_number TEXT NOT NULL,
  provider TEXT DEFAULT 'vapi',
  external_call_id TEXT,
  call_status TEXT DEFAULT 'completed',
  date TIMESTAMPTZ DEFAULT NOW(),
  duration INTEGER NOT NULL DEFAULT 0,
  cost NUMERIC(8, 4) DEFAULT 0,
  outcome TEXT NOT NULL DEFAULT 'answered',
  transcript TEXT,
  ai_summary TEXT,
  customer_intent TEXT,
  questions_and_objections TEXT[] DEFAULT ARRAY[]::TEXT[],
  next_action TEXT,
  linked_appointment_id TEXT,
  linked_deal_id TEXT,
  recording_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calls_lead ON calls(lead_id);
CREATE INDEX IF NOT EXISTS idx_calls_date ON calls(date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_calls_external_call_id ON calls(external_call_id) WHERE external_call_id IS NOT NULL;

-- 7. Conversations & Messages Table
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY DEFAULT ('conv-' || replace(gen_random_uuid()::text, '-', '')),
  lead_id TEXT REFERENCES leads(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  last_message_date TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY DEFAULT ('msg-' || replace(gen_random_uuid()::text, '-', '')),
  conversation_id TEXT REFERENCES conversations(id) ON DELETE CASCADE,
  lead_id TEXT REFERENCES leads(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  direction TEXT NOT NULL DEFAULT 'inbound',
  content TEXT NOT NULL,
  date TIMESTAMPTZ DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'sent'
);

-- 8. Campaigns & Campaign Customers Table
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY DEFAULT ('camp-' || replace(gen_random_uuid()::text, '-', '')),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  start_date DATE DEFAULT CURRENT_DATE,
  end_date DATE,
  total_customers INTEGER DEFAULT 0,
  contacted_customers INTEGER DEFAULT 0,
  responded_customers INTEGER DEFAULT 0,
  successful_outcomes INTEGER DEFAULT 0,
  description TEXT,
  fields JSONB DEFAULT '[]'::jsonb,
  metrics JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);



CREATE TABLE IF NOT EXISTS campaign_customers (
  id TEXT PRIMARY KEY DEFAULT ('cc-' || replace(gen_random_uuid()::text, '-', '')),
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  status TEXT DEFAULT 'pending',
  last_contact TIMESTAMPTZ,
  outcome TEXT,
  notes TEXT,
  custom_data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Automations & Executions Table
CREATE TABLE IF NOT EXISTS automations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  total_executions INTEGER DEFAULT 0,
  successful_executions INTEGER DEFAULT 0,
  failed_executions INTEGER DEFAULT 0,
  last_run TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);



CREATE TABLE IF NOT EXISTS automation_executions (
  id TEXT PRIMARY KEY DEFAULT ('exec-' || replace(gen_random_uuid()::text, '-', '')),
  automation_id TEXT REFERENCES automations(id) ON DELETE CASCADE,
  date TIMESTAMPTZ DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'success',
  related_customer TEXT,
  message TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auto_exec_date ON automation_executions(date DESC);

-- 10. Cost Ledger Table
CREATE TABLE IF NOT EXISTS cost_entries (
  id TEXT PRIMARY KEY DEFAULT ('cost-' || replace(gen_random_uuid()::text, '-', '')),
  category TEXT NOT NULL,
  provider TEXT NOT NULL,
  amount NUMERIC(10, 4) NOT NULL,
  currency TEXT DEFAULT 'USD',
  date DATE DEFAULT CURRENT_DATE,
  description TEXT NOT NULL,
  usage_quantity NUMERIC(12, 4),
  usage_unit TEXT,
  model_name TEXT,
  record_type TEXT DEFAULT 'actual',
  call_id TEXT REFERENCES calls(id) ON DELETE SET NULL,
  external_call_id TEXT,
  needs_review BOOLEAN DEFAULT FALSE,
  review_reason TEXT,
  duration_seconds INTEGER,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_costs_date ON cost_entries(date DESC);
CREATE INDEX IF NOT EXISTS idx_costs_external_call ON cost_entries(external_call_id) WHERE external_call_id IS NOT NULL;

-- 11. Activity Events Table
CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY DEFAULT ('act-' || replace(gen_random_uuid()::text, '-', '')),
  lead_id TEXT REFERENCES leads(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  date TIMESTAMPTZ DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_activities_lead ON activity_events(lead_id);
CREATE INDEX IF NOT EXISTS idx_activities_date ON activity_events(date DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_key_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_events ENABLE ROW LEVEL SECURITY;

-- Allow service_role key full access
DO $$
BEGIN
  -- Create permissive policies for authenticated and service_role
  DROP POLICY IF EXISTS "Full access for service role" ON business_settings;
  CREATE POLICY "Full access for service role" ON business_settings FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON api_keys;
  CREATE POLICY "Full access for service role" ON api_keys FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON api_key_logs;
  CREATE POLICY "Full access for service role" ON api_key_logs FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON leads;
  CREATE POLICY "Full access for service role" ON leads FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON appointments;
  CREATE POLICY "Full access for service role" ON appointments FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON deals;
  CREATE POLICY "Full access for service role" ON deals FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON calls;
  CREATE POLICY "Full access for service role" ON calls FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON conversations;
  CREATE POLICY "Full access for service role" ON conversations FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON messages;
  CREATE POLICY "Full access for service role" ON messages FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON campaigns;
  CREATE POLICY "Full access for service role" ON campaigns FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON campaign_customers;
  CREATE POLICY "Full access for service role" ON campaign_customers FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON automations;
  CREATE POLICY "Full access for service role" ON automations FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON automation_executions;
  CREATE POLICY "Full access for service role" ON automation_executions FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON cost_entries;
  CREATE POLICY "Full access for service role" ON cost_entries FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON activity_events;
  CREATE POLICY "Full access for service role" ON activity_events FOR ALL USING (true);

  DROP POLICY IF EXISTS "Full access for service role" ON webhook_outbox;
  CREATE POLICY "Full access for service role" ON webhook_outbox FOR ALL USING (true);
END $$;

-- ============================================================================
-- Secure PostgreSQL RPC Functions for Transactional Outbox Mutations
-- ============================================================================

-- Function 1: Claim Outbox Events Concurrently using FOR UPDATE SKIP LOCKED
CREATE OR REPLACE FUNCTION rpc_claim_outbox_events(
  p_batch_size INTEGER,
  p_worker_id TEXT,
  p_lease_seconds INTEGER
)
RETURNS SETOF webhook_outbox
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Move cut-off events that exhausted max_attempts to dead_letter (never lost, never stuck)
  UPDATE webhook_outbox
  SET
    status = 'dead_letter',
    last_error = COALESCE(last_error, '') ||
      CASE WHEN last_error IS NULL OR last_error = '' THEN '' ELSE ' | ' END ||
      'Max attempts (' || max_attempts || ') reached (delivery interrupted before completion)',
    error_type = 'lease_expired_max_attempts',
    locked_by = NULL,
    lease_expires_at = NULL,
    updated_at = NOW()
  WHERE status = 'processing'
    AND lease_expires_at <= NOW()
    AND attempts >= max_attempts;

  RETURN QUERY
  WITH claimable AS (
    SELECT id
    FROM webhook_outbox
    WHERE (
      status = 'pending'
      OR (status = 'retry_pending' AND next_retry_at <= NOW())
      OR (status = 'processing' AND lease_expires_at <= NOW() AND attempts < max_attempts)
    )
    ORDER BY created_at ASC
    LIMIT p_batch_size
    FOR UPDATE SKIP LOCKED
  )
  UPDATE webhook_outbox
  SET
    status = 'processing',
    locked_by = p_worker_id,
    lease_expires_at = NOW() + (p_lease_seconds || ' seconds')::INTERVAL,
    attempts = attempts + 1,
    updated_at = NOW()
  FROM claimable
  WHERE webhook_outbox.id = claimable.id
  RETURNING webhook_outbox.*;
END;
$$;

REVOKE ALL ON FUNCTION rpc_claim_outbox_events(INTEGER, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rpc_claim_outbox_events(INTEGER, TEXT, INTEGER) TO service_role;

-- Function 2: Atomically Save Lead and Insert Outbox Event
CREATE OR REPLACE FUNCTION rpc_save_lead_with_outbox(
  p_lead JSONB,
  p_outbox JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lead_id TEXT;
  v_result JSONB;
BEGIN
  v_lead_id := p_lead->>'id';

  INSERT INTO leads (
    id, name, email, phone, source, status, temperature, pipeline_stage,
    stage_history, date_received, last_activity, next_action, ai_summary,
    ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source,
    updated_at
  ) VALUES (
    v_lead_id,
    p_lead->>'name',
    p_lead->>'email',
    p_lead->>'phone',
    COALESCE(p_lead->>'source', 'manual'),
    COALESCE(p_lead->>'status', 'new'),
    COALESCE(p_lead->>'temperature', 'warm'),
    COALESCE(p_lead->>'pipelineStage', 'leads'),
    COALESCE((SELECT array_agg(x) FROM jsonb_array_elements_text(p_lead->'stageHistory') x), ARRAY['leads']::TEXT[]),
    COALESCE((p_lead->>'dateReceived')::TIMESTAMPTZ, NOW()),
    NOW(),
    p_lead->>'nextAction',
    p_lead->>'aiSummary',
    p_lead->>'aiQualification',
    p_lead->>'customerIntent',
    COALESCE(p_lead->>'urgency', 'medium'),
    COALESCE((SELECT array_agg(x) FROM jsonb_array_elements_text(p_lead->'notes') x), ARRAY[]::TEXT[]),
    COALESCE(p_lead->>'firstTouchSource', 'manual'),
    COALESCE(p_lead->>'lastTouchSource', 'manual'),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    email = EXCLUDED.email,
    phone = EXCLUDED.phone,
    source = EXCLUDED.source,
    status = EXCLUDED.status,
    temperature = EXCLUDED.temperature,
    pipeline_stage = EXCLUDED.pipeline_stage,
    stage_history = EXCLUDED.stage_history,
    last_activity = NOW(),
    next_action = EXCLUDED.next_action,
    ai_summary = EXCLUDED.ai_summary,
    ai_qualification = EXCLUDED.ai_qualification,
    customer_intent = EXCLUDED.customer_intent,
    urgency = EXCLUDED.urgency,
    notes = EXCLUDED.notes,
    updated_at = NOW();

  IF p_outbox IS NOT NULL THEN
    INSERT INTO webhook_outbox (
      id, event_name, event_origin, record_type, record_id, payload, status
    ) VALUES (
      p_outbox->>'id',
      p_outbox->>'eventName',
      'crm_manual',
      'lead',
      v_lead_id,
      p_outbox->'payload',
      'pending'
    );
  END IF;

  SELECT to_jsonb(l) INTO v_result FROM leads l WHERE l.id = v_lead_id;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION rpc_save_lead_with_outbox(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rpc_save_lead_with_outbox(JSONB, JSONB) TO service_role;

-- Function 3: Atomically Soft Delete with Strict Table Whitelist
CREATE OR REPLACE FUNCTION rpc_soft_delete_record_with_outbox(
  p_table TEXT,
  p_id TEXT,
  p_outbox JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Strict whitelist prevents arbitrary table mutation
  IF p_table = 'leads' THEN
    UPDATE leads SET is_deleted = TRUE, deleted_at = NOW(), updated_at = NOW() WHERE id = p_id;
  ELSIF p_table = 'appointments' THEN
    UPDATE appointments SET is_deleted = TRUE, deleted_at = NOW(), updated_at = NOW() WHERE id = p_id;
  ELSIF p_table = 'deals' THEN
    UPDATE deals SET is_deleted = TRUE, deleted_at = NOW(), updated_at = NOW() WHERE id = p_id;
  ELSE
    RAISE EXCEPTION 'Table % is not authorized for soft deletion', p_table;
  END IF;

  IF p_outbox IS NOT NULL THEN
    INSERT INTO webhook_outbox (
      id, event_name, event_origin, record_type, record_id, payload, status
    ) VALUES (
      p_outbox->>'id',
      p_outbox->>'eventName',
      'crm_manual',
      p_table,
      p_id,
      p_outbox->'payload',
      'pending'
    );
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION rpc_soft_delete_record_with_outbox(TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rpc_soft_delete_record_with_outbox(TEXT, TEXT, JSONB) TO service_role;

-- Function 4: Atomically Save Appointment and Insert Outbox Event
CREATE OR REPLACE FUNCTION rpc_save_appointment_with_outbox(
  p_appointment JSONB,
  p_outbox JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id TEXT;
  v_result JSONB;
BEGIN
  v_id := p_appointment->>'id';

  INSERT INTO appointments (
    id, lead_id, customer_name, customer_phone, customer_email, type,
    date, time, duration, assigned_to, assigned_technician, location, address,
    status, notes, outcome, reminders, updated_at
  ) VALUES (
    v_id,
    p_appointment->>'leadId',
    p_appointment->>'customerName',
    p_appointment->>'customerPhone',
    p_appointment->>'customerEmail',
    COALESCE(p_appointment->>'type', 'Consultation'),
    (p_appointment->>'date')::DATE,
    p_appointment->>'time',
    COALESCE((p_appointment->>'duration')::INTEGER, 30),
    p_appointment->>'assignedTo',
    p_appointment->>'assignedTechnician',
    COALESCE(p_appointment->>'location', 'Clinic'),
    p_appointment->>'address',
    COALESCE(p_appointment->>'status', 'upcoming'),
    p_appointment->>'notes',
    p_appointment->>'outcome',
    COALESCE(p_appointment->'reminders', '[]'::JSONB),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    customer_name = EXCLUDED.customer_name,
    customer_phone = COALESCE(EXCLUDED.customer_phone, appointments.customer_phone),
    customer_email = COALESCE(EXCLUDED.customer_email, appointments.customer_email),
    type = EXCLUDED.type,
    date = EXCLUDED.date,
    time = EXCLUDED.time,
    duration = EXCLUDED.duration,
    assigned_to = EXCLUDED.assigned_to,
    assigned_technician = EXCLUDED.assigned_technician,
    location = EXCLUDED.location,
    address = EXCLUDED.address,
    status = EXCLUDED.status,
    notes = EXCLUDED.notes,
    outcome = EXCLUDED.outcome,
    reminders = EXCLUDED.reminders,
    updated_at = NOW();

  IF p_outbox IS NOT NULL THEN
    INSERT INTO webhook_outbox (
      id, event_name, event_origin, record_type, record_id, payload, status
    ) VALUES (
      p_outbox->>'id',
      p_outbox->>'eventName',
      'crm_manual',
      'appointment',
      v_id,
      p_outbox->'payload',
      'pending'
    );
  END IF;

  SELECT to_jsonb(a) INTO v_result FROM appointments a WHERE a.id = v_id;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION rpc_save_appointment_with_outbox(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rpc_save_appointment_with_outbox(JSONB, JSONB) TO service_role;

-- Function 5: Atomically Save Deal / Job and Insert Outbox Event
CREATE OR REPLACE FUNCTION rpc_save_deal_with_outbox(
  p_deal JSONB,
  p_outbox JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id TEXT;
  v_result JSONB;
BEGIN
  v_id := p_deal->>'id';

  INSERT INTO deals (
    id, lead_id, appointment_id, customer_name, contract_value, potential_value,
    status, loss_reason, ai_summary, created_date, closed_date, follow_up_date, updated_at
  ) VALUES (
    v_id,
    p_deal->>'leadId',
    p_deal->>'appointmentId',
    p_deal->>'customerName',
    COALESCE((p_deal->>'contractValue')::NUMERIC, 0),
    COALESCE((p_deal->>'potentialValue')::NUMERIC, 0),
    COALESCE(p_deal->>'status', 'pending'),
    p_deal->>'lossReason',
    p_deal->>'aiSummary',
    COALESCE((p_deal->>'createdDate')::DATE, CURRENT_DATE),
    (p_deal->>'closedDate')::DATE,
    (p_deal->>'followUpDate')::DATE,
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    customer_name = EXCLUDED.customer_name,
    contract_value = EXCLUDED.contract_value,
    potential_value = EXCLUDED.potential_value,
    status = EXCLUDED.status,
    loss_reason = EXCLUDED.loss_reason,
    ai_summary = EXCLUDED.ai_summary,
    closed_date = EXCLUDED.closed_date,
    follow_up_date = EXCLUDED.follow_up_date,
    updated_at = NOW();

  IF p_outbox IS NOT NULL THEN
    INSERT INTO webhook_outbox (
      id, event_name, event_origin, record_type, record_id, payload, status
    ) VALUES (
      p_outbox->>'id',
      p_outbox->>'eventName',
      'crm_manual',
      'deal',
      v_id,
      p_outbox->'payload',
      'pending'
    );
  END IF;

  SELECT to_jsonb(d) INTO v_result FROM deals d WHERE d.id = v_id;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION rpc_save_deal_with_outbox(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rpc_save_deal_with_outbox(JSONB, JSONB) TO service_role;

-- ============================================================================
-- Persistent PIN Lockout Storage & Atomic RPCs (service_role only)
-- ============================================================================
CREATE TABLE IF NOT EXISTS pin_lockouts (
  ip TEXT PRIMARY KEY,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_until TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_pin_lockouts_locked_until
  ON pin_lockouts (locked_until)
  WHERE locked_until IS NOT NULL;

ALTER TABLE pin_lockouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pin_lockouts FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION rpc_check_pin_lockout(
  p_ip TEXT,
  p_attempt_window_ms INTEGER DEFAULT 900000
)
RETURNS TABLE (
  failed_attempts INTEGER,
  locked_until TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row pin_lockouts%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM pin_lockouts WHERE ip = p_ip FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 0, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until <= NOW() THEN
    DELETE FROM pin_lockouts WHERE ip = p_ip;
    RETURN QUERY SELECT 0, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_row.locked_until IS NULL
     AND v_row.last_attempt_at < NOW() - (p_attempt_window_ms || ' milliseconds')::INTERVAL THEN
    DELETE FROM pin_lockouts WHERE ip = p_ip;
    RETURN QUERY SELECT 0, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  RETURN QUERY SELECT v_row.failed_attempts, v_row.locked_until;
END;
$$;

CREATE OR REPLACE FUNCTION rpc_record_failed_pin_attempt(
  p_ip TEXT,
  p_max_attempts INTEGER DEFAULT 5,
  p_lockout_ms INTEGER DEFAULT 180000,
  p_attempt_window_ms INTEGER DEFAULT 900000
)
RETURNS TABLE (
  failed_attempts INTEGER,
  locked_until TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row pin_lockouts%ROWTYPE;
  v_next_attempts INTEGER;
  v_next_locked TIMESTAMPTZ;
BEGIN
  INSERT INTO pin_lockouts (ip, failed_attempts, last_attempt_at, locked_until)
  VALUES (p_ip, 0, NOW(), NULL)
  ON CONFLICT (ip) DO NOTHING;

  SELECT * INTO v_row FROM pin_lockouts WHERE ip = p_ip FOR UPDATE;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > NOW() THEN
    RETURN QUERY SELECT v_row.failed_attempts, v_row.locked_until;
    RETURN;
  END IF;

  IF (v_row.locked_until IS NOT NULL AND v_row.locked_until <= NOW())
     OR v_row.last_attempt_at < NOW() - (p_attempt_window_ms || ' milliseconds')::INTERVAL THEN
    v_next_attempts := 1;
  ELSE
    v_next_attempts := v_row.failed_attempts + 1;
  END IF;

  IF v_next_attempts >= p_max_attempts THEN
    v_next_locked := NOW() + (p_lockout_ms || ' milliseconds')::INTERVAL;
  ELSE
    v_next_locked := NULL;
  END IF;

  UPDATE pin_lockouts
  SET failed_attempts = v_next_attempts,
      last_attempt_at = NOW(),
      locked_until = v_next_locked
  WHERE ip = p_ip;

  RETURN QUERY SELECT v_next_attempts, v_next_locked;
END;
$$;

CREATE OR REPLACE FUNCTION rpc_clear_pin_lockout(p_ip TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM pin_lockouts WHERE ip = p_ip;
END;
$$;

REVOKE ALL ON FUNCTION rpc_check_pin_lockout(TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION rpc_record_failed_pin_attempt(TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION rpc_clear_pin_lockout(TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION rpc_check_pin_lockout(TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION rpc_record_failed_pin_attempt(TEXT, INTEGER, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION rpc_clear_pin_lockout(TEXT) TO service_role;

-- ============================================================================
-- PIN Verification & Change via pgcrypto (service_role only)
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION rpc_verify_pin(p_pin TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_hash TEXT;
  v_norm_hash TEXT;
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^\d{6}$' THEN
    RETURN FALSE;
  END IF;

  SELECT pin_hash INTO v_hash
  FROM business_settings
  WHERE id = 'default';

  IF v_hash IS NULL OR v_hash = '' THEN
    RETURN FALSE;
  END IF;

  -- pgcrypto crypt() natively supports $2a$, not $2b$/$2y$ from bcryptjs v3
  v_norm_hash := regexp_replace(v_hash, '^\$2[by]\$', '$2a$');
  RETURN COALESCE(crypt(p_pin, v_norm_hash) = v_norm_hash, FALSE);
END;
$$;

CREATE OR REPLACE FUNCTION rpc_change_pin(
  p_current_pin TEXT,
  p_new_pin TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_hash TEXT;
  v_norm_hash TEXT;
BEGIN
  IF p_new_pin IS NULL OR p_new_pin !~ '^\d{6}$' THEN
    RAISE EXCEPTION 'New PIN must be exactly 6 digits.';
  END IF;

  SELECT pin_hash INTO v_hash
  FROM business_settings
  WHERE id = 'default'
  FOR UPDATE;

  IF NOT FOUND OR v_hash IS NULL OR v_hash = '' THEN
    RETURN FALSE;
  END IF;

  v_norm_hash := regexp_replace(v_hash, '^\$2[by]\$', '$2a$');
  IF COALESCE(crypt(p_current_pin, v_norm_hash) = v_norm_hash, FALSE) = FALSE THEN
    RETURN FALSE;
  END IF;

  UPDATE business_settings
  SET pin_hash = crypt(p_new_pin, gen_salt('bf', 10)),
      updated_at = NOW()
  WHERE id = 'default';

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION rpc_verify_pin(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION rpc_change_pin(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION rpc_verify_pin(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION rpc_change_pin(TEXT, TEXT) TO service_role;

-- Safety sweep: lock down ALL existing public.rpc_* functions (including rpc_issue_invoice)
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname LIKE 'rpc\_%' ESCAPE '\'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn.sig);
  END LOOP;
END $$;

