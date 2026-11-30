import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import * as demo from '../src/data/demo-data';

function hashApiKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

function escapeSql(val: any): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return val.toString();
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (Array.isArray(val)) {
    if (val.length === 0) return "'{}'";
    // If array of strings
    if (typeof val[0] === 'string') {
      const escaped = val.map(s => '"' + s.replace(/"/g, '\\"') + '"').join(',');
      return `'{${escaped}}'`;
    }
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  if (typeof val === 'object') {
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  return `'${val.toString().replace(/'/g, "''")}'`;
}

async function main() {
  const pinHash = await bcrypt.hash('123456', 10);

  const defaultKeys = [
    {
      id: 'key_vapi_voice_agent',
      name: 'Vapi Voice Agent (Inbound/Outbound)',
      rawKey: 'oli_live_vapi_agent_4f9a2b8e1c7d3a5e',
      prefix: 'oli_live_vapi_',
      scopes: ['calls:ingest', 'appointments:write', 'leads:write', 'leads:read'],
    },
    {
      id: 'key_meta_ads_webhook',
      name: 'Meta / Facebook Ads Webhook',
      rawKey: 'oli_live_meta_ads_8b3c1d9e2f4a7e6b',
      prefix: 'oli_live_meta_',
      scopes: ['leads:write'],
    },
    {
      id: 'key_make_com_scenarios',
      name: 'Make.com & Zapier Automation Scenarios',
      rawKey: 'oli_live_make_com_7d2e4a8b1c9f3e5a',
      prefix: 'oli_live_make_',
      scopes: ['automations:report', 'leads:read', 'leads:write', 'messages:ingest'],
    },
    {
      id: 'key_master_admin',
      name: 'Master Automation Key (Full Access)',
      rawKey: 'oli_live_admin_master_9e1f3a5b7c8d2e4a',
      prefix: 'oli_live_admi',
      scopes: ['all'],
    },
  ];

  let sql = `-- ============================================================================
-- Olioceta CRM - Seed Data with Default Business, Demo Dataset & Automation API Keys
-- ============================================================================

-- 1. Insert Default Business Settings (PIN: 123456)
INSERT INTO business_settings (
  id, business_name, logo_url, industry, phone, address, timezone, currency,
  pin_hash, business_hours, appointment_duration, buffer_time, notifications
) VALUES (
  'default',
  'Sunshine Dental Care',
  'https://i.postimg.cc/nhpV9fjg/oliocet-logo-removebg-preview.png',
  'Dental Care',
  '+1 (555) 234-5678',
  '1240 Oak Avenue, Suite 200, Austin, TX 78701',
  'America/Chicago',
  'USD',
  '${pinHash}',
  ${escapeSql(demo.settings.businessHours)},
  30,
  15,
  ${escapeSql(demo.settings.notifications)}
) ON CONFLICT (id) DO UPDATE SET
  business_name = EXCLUDED.business_name,
  logo_url = COALESCE(business_settings.logo_url, EXCLUDED.logo_url),
  business_hours = EXCLUDED.business_hours,
  notifications = EXCLUDED.notifications;

-- 2. Insert Default Automation API Keys
`;

  for (const k of defaultKeys) {
    const keyHash = hashApiKey(k.rawKey);
    const scopesArr = `'{${k.scopes.map(s => `"${s}"`).join(',')}}'`;
    sql += `INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes, is_active)
VALUES ('${k.id}', '${k.name}', '${k.prefix}', '${keyHash}', ${scopesArr}, TRUE)
ON CONFLICT (id) DO UPDATE SET key_hash = EXCLUDED.key_hash, scopes = EXCLUDED.scopes;\n`;
  }

  sql += `\n-- 3. Insert Leads\n`;
  for (const l of demo.leads) {
    sql += `INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  ${escapeSql(l.id)}, ${escapeSql(l.name)}, ${escapeSql(l.email)}, ${escapeSql(l.phone)},
  ${escapeSql(l.source)}, ${escapeSql(l.status)}, ${escapeSql(l.temperature)}, ${escapeSql(l.pipelineStage)},
  ${escapeSql(l.stageHistory || [l.pipelineStage])}, ${escapeSql(l.dateReceived)}, ${escapeSql(l.lastActivity)},
  ${escapeSql(l.nextAction)}, ${escapeSql(l.aiSummary)}, ${escapeSql(l.aiQualification)},
  ${escapeSql(l.customerIntent)}, ${escapeSql(l.urgency || 'medium')}, ${escapeSql(l.notes)},
  ${escapeSql(l.firstTouchSource)}, ${escapeSql(l.lastTouchSource)}
) ON CONFLICT (id) DO NOTHING;\n`;
  }

  sql += `\n-- 4. Insert Appointments\n`;
  for (const a of demo.appointments) {
    sql += `INSERT INTO appointments (
  id, lead_id, customer_name, type, date, time, duration,
  assigned_to, location, status, notes, outcome, deal_id, reminders
) VALUES (
  ${escapeSql(a.id)}, ${escapeSql(a.leadId)}, ${escapeSql(a.customerName)}, ${escapeSql(a.type)},
  ${escapeSql(a.date)}, ${escapeSql(a.time)}, ${escapeSql(a.duration)}, ${escapeSql(a.assignedTo)},
  ${escapeSql(a.location)}, ${escapeSql(a.status)}, ${escapeSql(a.notes)}, ${escapeSql(a.outcome)},
  ${escapeSql(a.dealId)}, ${escapeSql(a.reminders)}
) ON CONFLICT (id) DO NOTHING;\n`;
  }

  sql += `\n-- 5. Insert Deals\n`;
  for (const d of demo.deals) {
    sql += `INSERT INTO deals (
  id, lead_id, appointment_id, customer_name, contract_value, potential_value,
  status, loss_reason, ai_summary, created_date, closed_date, follow_up_date
) VALUES (
  ${escapeSql(d.id)}, ${escapeSql(d.leadId)}, ${escapeSql(d.appointmentId)}, ${escapeSql(d.customerName)},
  ${escapeSql(d.contractValue)}, ${escapeSql(d.potentialValue || 0)}, ${escapeSql(d.status)},
  ${escapeSql(d.lossReason)}, ${escapeSql(d.aiSummary)}, ${escapeSql(d.createdDate)},
  ${escapeSql(d.closedDate)}, ${escapeSql(d.followUpDate)}
) ON CONFLICT (id) DO NOTHING;\n`;
  }

  sql += `\n-- 6. Insert Calls\n`;
  for (const c of demo.calls) {
    sql += `INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  ${escapeSql(c.id)}, ${escapeSql(c.leadId)}, ${escapeSql(c.customerName)}, ${escapeSql(c.direction)},
  ${escapeSql(c.aiAgent)}, ${escapeSql(c.phoneNumber)}, ${escapeSql(c.date)}, ${escapeSql(c.duration)},
  ${escapeSql(c.cost)}, ${escapeSql(c.outcome)}, ${escapeSql(c.transcript)}, ${escapeSql(c.aiSummary)},
  ${escapeSql(c.customerIntent)}, ${escapeSql(c.questionsAndObjections || [])}, ${escapeSql(c.nextAction)},
  ${escapeSql(c.linkedAppointmentId)}, ${escapeSql(c.linkedDealId)}, ${escapeSql(c.recordingUrl)}
) ON CONFLICT (id) DO NOTHING;\n`;
  }

  sql += `\n-- 7. Insert Conversations & Messages\n`;
  for (const conv of demo.conversations) {
    sql += `INSERT INTO conversations (id, lead_id, customer_name, channel, last_message_date)
VALUES (${escapeSql(conv.id)}, ${escapeSql(conv.leadId)}, ${escapeSql(conv.customerName)}, ${escapeSql(conv.channel)}, ${escapeSql(conv.lastMessageDate)})
ON CONFLICT (id) DO NOTHING;\n`;
    for (const msg of conv.messages) {
      sql += `INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES (${escapeSql(msg.id)}, ${escapeSql(conv.id)}, ${escapeSql(msg.leadId)}, ${escapeSql(msg.customerName)}, ${escapeSql(msg.channel)}, ${escapeSql(msg.direction)}, ${escapeSql(msg.content)}, ${escapeSql(msg.date)}, ${escapeSql(msg.status)})
ON CONFLICT (id) DO NOTHING;\n`;
    }
  }

  sql += `\n-- 8. Insert Campaigns\n`;
  for (const camp of demo.campaigns) {
    sql += `INSERT INTO campaigns (
  id, name, status, start_date, end_date, total_customers, contacted_customers,
  responded_customers, successful_outcomes, description, fields, metrics
) VALUES (
  ${escapeSql(camp.id)}, ${escapeSql(camp.name)}, ${escapeSql(camp.status)}, ${escapeSql(camp.startDate)},
  ${escapeSql(camp.endDate)}, ${escapeSql(camp.totalCustomers)}, ${escapeSql(camp.contactedCustomers)},
  ${escapeSql(camp.respondedCustomers)}, ${escapeSql(camp.successfulOutcomes)}, ${escapeSql(camp.description)},
  ${escapeSql(camp.fields)}, ${escapeSql(camp.metrics)}
) ON CONFLICT (id) DO NOTHING;\n`;

    for (const cust of camp.customers) {
      const { id, name, phone, email, status, lastContact, outcome, notes, ...custom } = cust;
      sql += `INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  ${escapeSql(id)}, ${escapeSql(camp.id)}, ${escapeSql(name)}, ${escapeSql(phone)}, ${escapeSql(email)},
  ${escapeSql(status)}, ${escapeSql(lastContact)}, ${escapeSql(outcome)}, ${escapeSql(notes)}, ${escapeSql(custom)}
) ON CONFLICT (id) DO NOTHING;\n`;
    }
  }

  sql += `\n-- 9. Insert Automations\n`;
  for (const a of demo.automations) {
    sql += `INSERT INTO automations (
  id, name, description, status, total_executions, successful_executions, failed_executions, last_run
) VALUES (
  ${escapeSql(a.id)}, ${escapeSql(a.name)}, ${escapeSql(a.description)}, ${escapeSql(a.status)},
  ${escapeSql(a.totalExecutions)}, ${escapeSql(a.successfulExecutions)}, ${escapeSql(a.failedExecutions)},
  ${escapeSql(a.lastRun)}
) ON CONFLICT (id) DO NOTHING;\n`;

    for (const exec of a.recentExecutions) {
      sql += `INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES (${escapeSql(exec.id)}, ${escapeSql(a.id)}, ${escapeSql(exec.date)}, ${escapeSql(exec.status)}, ${escapeSql(exec.relatedCustomer)}, ${escapeSql(exec.message)})
ON CONFLICT (id) DO NOTHING;\n`;
    }
  }

  sql += `\n-- 10. Insert Cost Entries\n`;
  for (const c of demo.costs) {
    sql += `INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  ${escapeSql(c.id)}, ${escapeSql(c.category)}, ${escapeSql(c.provider)}, ${escapeSql(c.amount)},
  ${escapeSql(c.currency)}, ${escapeSql(c.date)}, ${escapeSql(c.description)}, ${escapeSql(c.usageQuantity)},
  ${escapeSql(c.usageUnit)}, ${escapeSql(c.modelName)}, ${escapeSql(c.recordType || 'actual')}
) ON CONFLICT (id) DO NOTHING;\n`;
  }

  sql += `\n-- 11. Insert Activities\n`;
  for (const act of demo.activities) {
    sql += `INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES (${escapeSql(act.id)}, ${escapeSql(act.leadId)}, ${escapeSql(act.type)}, ${escapeSql(act.description)}, ${escapeSql(act.date)}, ${escapeSql(act.metadata || {})})
ON CONFLICT (id) DO NOTHING;\n`;
  }

  const outPath = path.resolve('supabase/seed.sql');
  fs.writeFileSync(outPath, sql, 'utf8');
  console.log(`Successfully generated ${outPath} with size: ${sql.length} bytes`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
