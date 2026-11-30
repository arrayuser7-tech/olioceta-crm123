-- ============================================================================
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
  '$2b$10$hw3ct5GkUmpiMOnhIWvsSec0TmISTkGXOftQAombVTPpFe2g2BBBi',
  '{"monday":{"open":"08:00","close":"17:00","closed":false},"tuesday":{"open":"08:00","close":"17:00","closed":false},"wednesday":{"open":"08:00","close":"17:00","closed":false},"thursday":{"open":"08:00","close":"17:00","closed":false},"friday":{"open":"08:00","close":"15:00","closed":false},"saturday":{"open":"09:00","close":"13:00","closed":false},"sunday":{"open":"00:00","close":"00:00","closed":true}}'::jsonb,
  30,
  15,
  '{"newLeads":true,"appointments":true,"deals":true,"failedAutomations":true,"dailySummary":true}'::jsonb
) ON CONFLICT (id) DO UPDATE SET
  business_name = EXCLUDED.business_name,
  logo_url = COALESCE(business_settings.logo_url, EXCLUDED.logo_url),
  business_hours = EXCLUDED.business_hours,
  notifications = EXCLUDED.notifications;

-- 2. Insert Default Automation API Keys
INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes, is_active)
VALUES ('key_vapi_voice_agent', 'Vapi Voice Agent (Inbound/Outbound)', 'oli_live_vapi_', '739710884584c459c005e08d58dfbf0b0f4610359a6f5ed3f46af4f7e419f302', '{"calls:ingest","appointments:write","leads:write","leads:read"}', TRUE)
ON CONFLICT (id) DO UPDATE SET key_hash = EXCLUDED.key_hash, scopes = EXCLUDED.scopes;
INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes, is_active)
VALUES ('key_meta_ads_webhook', 'Meta / Facebook Ads Webhook', 'oli_live_meta_', '30c7f68625a18aba7f93cb191f899848c961c142ec7a1ce975205a3a95f220b3', '{"leads:write"}', TRUE)
ON CONFLICT (id) DO UPDATE SET key_hash = EXCLUDED.key_hash, scopes = EXCLUDED.scopes;
INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes, is_active)
VALUES ('key_make_com_scenarios', 'Make.com & Zapier Automation Scenarios', 'oli_live_make_', '109b9202e0df51279ce3638aad8398ea8b792a2149685683ee3de17acb67e2d4', '{"automations:report","leads:read","leads:write","messages:ingest","costs:ingest"}', TRUE)
ON CONFLICT (id) DO UPDATE SET key_hash = EXCLUDED.key_hash, scopes = EXCLUDED.scopes;
INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes, is_active)
VALUES ('key_master_admin', 'Master Automation Key (Full Access)', 'oli_live_admi', 'ca64505e29e162057e3bc306d1067d5a3d6244b8f1b93ae83b9a07121af533c6', '{"all"}', TRUE)
ON CONFLICT (id) DO UPDATE SET key_hash = EXCLUDED.key_hash, scopes = EXCLUDED.scopes;

-- 3. Insert Leads
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-001', 'Sarah Johnson', 'sarah.j@email.com', '+1 (555) 111-2001',
  'meta_ads', 'qualified', 'hot', 'meeting_booked',
  '{"leads","contacted","responded","meeting_booked"}', '2026-11-01T09:15:00', '2026-11-08T14:30:00',
  'Consultation appointment on Nov 12', 'Interested in teeth whitening package. Responded quickly to ad. High engagement.', 'Strong intent — clicked ad, filled form, answered AI call within 2 hours.',
  'Cosmetic dentistry — teeth whitening', 'high', '{"Prefers afternoon appointments","Has dental insurance with Blue Cross"}',
  'meta_ads', 'direct_call'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-002', 'Michael Chen', 'mchen88@gmail.com', '+1 (555) 111-2002',
  'google_ads', 'contacted', 'warm', 'contacted',
  '{"leads","contacted"}', '2026-11-03T11:22:00', '2026-11-07T10:15:00',
  'Follow-up call scheduled for Nov 10', 'Looking for family dentist. Has two children. Moved to area recently.', 'Moderate intent — searched for dentists, clicked ad, submitted form.',
  'Family dental care — checkups', 'medium', '{"New to the area","Looking for Saturday appointments"}',
  'google_ads', 'whatsapp'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-003', 'Emma Rodriguez', 'emma.r@outlook.com', '+1 (555) 111-2003',
  'website', 'new', 'warm', 'leads',
  '{"leads"}', '2026-11-08T16:45:00', '2026-11-08T16:45:00',
  NULL, 'Submitted contact form requesting info about dental implants.', 'New lead — no conversation yet. Form indicates interest in implants.',
  'Dental implants consultation', 'medium', '{}',
  'website', 'website'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-004', 'James Williams', 'jwilliams@email.com', '+1 (555) 111-2004',
  'direct_call', 'responded', 'hot', 'responded',
  '{"leads","contacted","responded"}', '2026-11-02T08:30:00', '2026-11-06T11:00:00',
  'Send treatment plan options', 'Called about toothache. AI receptionist scheduled initial consultation. Very interested in same-week appointment.', 'High intent — called directly with urgent need.',
  'Emergency dental care', 'high', '{"Urgent — experiencing pain","No current dentist"}',
  'direct_call', 'direct_call'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-005', 'Lisa Thompson', 'lisa.t@yahoo.com', '+1 (555) 111-2005',
  'whatsapp', 'qualified', 'warm', 'follow_up',
  '{"leads","contacted","responded","follow_up"}', '2026-10-28T13:10:00', '2026-11-05T09:20:00',
  'Waiting for insurance verification', 'Inquired via WhatsApp about Invisalign pricing. Has had initial AI call. Interested but checking insurance coverage.', 'Qualified — engaged in multiple conversations. Price-sensitive but interested.',
  'Orthodontics — Invisalign', 'low', '{"Checking with insurance provider","Interested in payment plans"}',
  'whatsapp', 'whatsapp'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-006', 'Robert Davis', 'rdavis@email.com', '+1 (555) 111-2006',
  'meta_ads', 'converted', 'hot', 'deal_won',
  '{"leads","contacted","responded","meeting_booked","deal_won"}', '2026-10-15T10:00:00', '2026-11-04T15:30:00',
  NULL, 'Completed teeth whitening treatment. Very satisfied. Left a 5-star review.', 'Converted customer — completed treatment cycle.',
  'Teeth whitening', 'low', '{"Referred two friends","Interested in annual cleaning plan"}',
  'meta_ads', 'direct_call'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-007', 'Patricia Martinez', 'pmartinez@gmail.com', '+1 (555) 111-2007',
  'referral', 'new', 'cold', 'leads',
  '{"leads"}', '2026-11-09T08:00:00', '2026-11-09T08:00:00',
  NULL, 'Referred by Robert Davis. No contact yet.', NULL,
  'General dental checkup', 'medium', '{"Referral from lead-006 (Robert Davis)"}',
  'referral', 'referral'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-008', 'David Kim', 'dkim@email.com', '+1 (555) 111-2008',
  'google_ads', 'lost', 'cold', 'leads',
  '{"leads"}', '2026-10-20T14:30:00', '2026-10-25T11:00:00',
  NULL, 'Clicked Google ad for dental cleaning. AI called but lead chose another provider.', 'Lost — chose competitor based on location proximity.',
  'Dental cleaning', 'low', '{"Preferred a dentist closer to their home"}',
  'google_ads', 'direct_call'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-009', 'Jennifer Lee', 'jlee@email.com', '+1 (555) 111-2009',
  'manual', 'contacted', 'warm', 'contacted',
  '{"leads","contacted"}', '2026-11-05T10:00:00', '2026-11-07T16:45:00',
  'Call back on Nov 11', 'Walk-in inquiry, manually added. Interested in dental veneers.', NULL,
  'Cosmetic — dental veneers', 'medium', '{"Visited office for info","Budget around $3,000-5,000"}',
  'manual', 'manual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-010', 'Thomas Brown', 'tbrown@email.com', '+1 (555) 111-2010',
  'meta_ads', 'qualified', 'hot', 'meeting_booked',
  '{"leads","contacted","meeting_booked"}', '2026-10-25T09:00:00', '2026-11-08T13:00:00',
  'Appointment on Nov 11', 'Looking for comprehensive dental work — cleaning, fillings, possible crown. Ready to start treatment.', 'High intent — multiple AI conversations, eager to proceed.',
  'Comprehensive dental care', 'high', '{"Has dental anxiety — prefers sedation options","Good insurance coverage"}',
  'meta_ads', 'whatsapp'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-011', 'Amanda Wilson', 'awilson@email.com', '+1 (555) 111-2011',
  'website', 'responded', 'warm', 'responded',
  '{"leads","contacted","responded"}', '2026-11-06T12:00:00', '2026-11-08T10:30:00',
  'Send pricing info for dental cleaning', 'Filled website form for cleaning appointment. AI called and she answered. Interested but wants pricing first.', NULL,
  'Dental cleaning', 'medium', '{"Price-conscious","No insurance"}',
  'website', 'direct_call'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO leads (
  id, name, email, phone, source, status, temperature, pipeline_stage,
  stage_history, date_received, last_activity, next_action, ai_summary,
  ai_qualification, customer_intent, urgency, notes, first_touch_source, last_touch_source
) VALUES (
  'lead-012', 'Christopher Taylor', 'ctaylor@email.com', '+1 (555) 111-2012',
  'direct_call', 'qualified', 'hot', 'meeting_booked',
  '{"leads","meeting_booked"}', '2026-10-30T15:20:00', '2026-11-07T09:00:00',
  'Consultation on Nov 13', 'Called about broken tooth. Needs crown. Appointment booked with Dr. Martinez.', 'High urgency — needs immediate dental care.',
  'Crown / broken tooth repair', 'high', '{"Broken front tooth","Wants earliest available appointment"}',
  'direct_call', 'direct_call'
) ON CONFLICT (id) DO NOTHING;

-- 4. Insert Appointments
INSERT INTO appointments (
  id, lead_id, customer_name, type, date, time, duration,
  assigned_to, location, status, notes, outcome, deal_id, reminders
) VALUES (
  'apt-001', 'lead-001', 'Sarah Johnson', 'Whitening Consultation',
  '2026-11-12', '14:00', 30, 'Dr. Martinez',
  'Office — Room 3', 'upcoming', 'First consultation. Discuss whitening options and pricing.', NULL,
  NULL, '[{"date":"2026-11-11T14:00:00","method":"WhatsApp","status":"Sent"},{"date":"2026-11-12T08:00:00","method":"SMS","status":"Scheduled"}]'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO appointments (
  id, lead_id, customer_name, type, date, time, duration,
  assigned_to, location, status, notes, outcome, deal_id, reminders
) VALUES (
  'apt-002', 'lead-010', 'Thomas Brown', 'Comprehensive Exam',
  '2026-11-11', '10:00', 60, 'Dr. Martinez',
  'Office — Room 1', 'upcoming', 'Full dental exam. Patient has dental anxiety — discuss sedation options.', NULL,
  NULL, '[{"date":"2026-11-10T10:00:00","method":"WhatsApp","status":"Sent"}]'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO appointments (
  id, lead_id, customer_name, type, date, time, duration,
  assigned_to, location, status, notes, outcome, deal_id, reminders
) VALUES (
  'apt-003', 'lead-012', 'Christopher Taylor', 'Emergency — Crown Consultation',
  '2026-11-13', '09:00', 45, 'Dr. Martinez',
  'Office — Room 2', 'upcoming', 'Broken front tooth. Assess for crown. May need temporary fix.', NULL,
  NULL, '[{"date":"2026-11-12T09:00:00","method":"SMS","status":"Scheduled"}]'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO appointments (
  id, lead_id, customer_name, type, date, time, duration,
  assigned_to, location, status, notes, outcome, deal_id, reminders
) VALUES (
  'apt-004', 'lead-006', 'Robert Davis', 'Teeth Whitening — Session 2',
  '2026-11-01', '11:00', 45, 'Dr. Martinez',
  'Office — Room 3', 'completed', 'Second whitening session completed. Patient very happy with results.', 'Treatment completed successfully. Patient will return for annual cleaning.',
  'deal-001', '[{"date":"2026-10-31T11:00:00","method":"WhatsApp","status":"Sent"}]'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO appointments (
  id, lead_id, customer_name, type, date, time, duration,
  assigned_to, location, status, notes, outcome, deal_id, reminders
) VALUES (
  'apt-005', 'lead-004', 'James Williams', 'Initial Consultation',
  '2026-11-04', '15:00', 30, 'Dr. Martinez',
  'Office — Room 1', 'completed', 'Examined toothache. Needs root canal on molar #19.', 'Diagnosed root canal needed. Patient reviewing treatment plan.',
  'deal-003', '[{"date":"2026-11-03T15:00:00","method":"SMS","status":"Sent"}]'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO appointments (
  id, lead_id, customer_name, type, date, time, duration,
  assigned_to, location, status, notes, outcome, deal_id, reminders
) VALUES (
  'apt-006', 'lead-008', 'David Kim', 'Dental Cleaning',
  '2026-10-28', '09:00', 30, NULL,
  'Office — Room 2', 'cancelled', 'Cancelled — chose different provider.', NULL,
  NULL, '{}'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO appointments (
  id, lead_id, customer_name, type, date, time, duration,
  assigned_to, location, status, notes, outcome, deal_id, reminders
) VALUES (
  'apt-007', 'lead-002', 'Michael Chen', 'Family Consultation',
  '2026-11-15', '10:00', 45, 'Dr. Martinez',
  'Office — Room 1', 'upcoming', 'Family dental consultation. Two children (ages 8 and 11).', NULL,
  NULL, '{}'
) ON CONFLICT (id) DO NOTHING;

-- 5. Insert Deals
INSERT INTO deals (
  id, lead_id, appointment_id, customer_name, contract_value, potential_value,
  status, loss_reason, ai_summary, created_date, closed_date, follow_up_date
) VALUES (
  'deal-001', 'lead-006', 'apt-004', 'Robert Davis',
  1200, 0, 'won',
  NULL, 'Teeth whitening package — 2 sessions completed.', '2026-10-18',
  '2026-11-01', NULL
) ON CONFLICT (id) DO NOTHING;
INSERT INTO deals (
  id, lead_id, appointment_id, customer_name, contract_value, potential_value,
  status, loss_reason, ai_summary, created_date, closed_date, follow_up_date
) VALUES (
  'deal-002', 'lead-001', NULL, 'Sarah Johnson',
  0, 1500, 'pending',
  NULL, 'Whitening consultation upcoming. Potential for premium whitening package.', '2026-11-08',
  NULL, '2026-11-12'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO deals (
  id, lead_id, appointment_id, customer_name, contract_value, potential_value,
  status, loss_reason, ai_summary, created_date, closed_date, follow_up_date
) VALUES (
  'deal-003', 'lead-004', 'apt-005', 'James Williams',
  2800, 2800, 'pending',
  NULL, 'Root canal treatment plan presented. Patient reviewing options. Insurance pre-authorization in progress.', '2026-11-04',
  NULL, '2026-11-10'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO deals (
  id, lead_id, appointment_id, customer_name, contract_value, potential_value,
  status, loss_reason, ai_summary, created_date, closed_date, follow_up_date
) VALUES (
  'deal-004', 'lead-008', NULL, 'David Kim',
  0, 0, 'lost',
  'Chose a competitor closer to their home.', 'Lead chose another dental provider based on location.', '2026-10-22',
  '2026-10-25', NULL
) ON CONFLICT (id) DO NOTHING;
INSERT INTO deals (
  id, lead_id, appointment_id, customer_name, contract_value, potential_value,
  status, loss_reason, ai_summary, created_date, closed_date, follow_up_date
) VALUES (
  'deal-005', 'lead-010', NULL, 'Thomas Brown',
  0, 4500, 'pending',
  NULL, 'Comprehensive dental work needed. Appointment scheduled for full exam.', '2026-11-08',
  NULL, '2026-11-11'
) ON CONFLICT (id) DO NOTHING;

-- 6. Insert Calls
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-001', 'lead-001', 'Sarah Johnson', 'outbound',
  'Lead Follow-up Agent', '+1 (555) 111-2001', '2026-11-01T10:30:00', 185,
  0.42, 'answered', 'AI: Hi Sarah, this is the Sunshine Dental Care assistant calling about your inquiry. We noticed you were interested in our teeth whitening services.
Sarah: Yes, I saw the ad on Facebook. How much does it cost?
AI: Our professional whitening packages start at $800 for a single session, or $1,200 for our recommended two-session package. Would you like to schedule a free consultation?
Sarah: That sounds reasonable. Yes, I would like to come in for a consultation.
AI: I have availability next Tuesday at 2 PM or Thursday at 10 AM. Which works better for you?
Sarah: Tuesday at 2 PM works.
AI: I have you booked for Tuesday, November 12th at 2:00 PM with Dr. Martinez. You will receive a confirmation via WhatsApp.', 'Sarah is interested in teeth whitening. Booked consultation for Nov 12 at 2 PM. Price-aware but not resistant. High conversion likelihood.',
  'Teeth whitening package', '{"Asked about pricing","Wanted to know about results"}', 'Confirm appointment via WhatsApp',
  'apt-001', NULL, '#demo-recording'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-002', 'lead-004', 'James Williams', 'inbound',
  'AI Receptionist', '+1 (555) 111-2004', '2026-11-02T08:32:00', 142,
  0.35, 'answered', NULL, 'Patient called about tooth pain. Urgent need. AI receptionist gathered info and scheduled consultation.',
  'Emergency dental care — toothache', '{"How soon can I be seen?","Do you accept walk-ins?"}', 'Initial consultation booked',
  'apt-005', NULL, '#demo-recording'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-003', 'lead-002', 'Michael Chen', 'outbound',
  'Lead Follow-up Agent', '+1 (555) 111-2002', '2026-11-03T14:15:00', 0,
  0.05, 'no_answer', NULL, 'Call not answered. Will retry.',
  NULL, '{}', 'Retry call or send WhatsApp follow-up',
  NULL, NULL, NULL
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-004', 'lead-002', 'Michael Chen', 'outbound',
  'Lead Follow-up Agent', '+1 (555) 111-2002', '2026-11-04T10:00:00', 210,
  0.48, 'answered', NULL, 'Reached Michael on second attempt. Looking for family dentist for himself and 2 kids. Interested in Saturday availability.',
  'Family dental care', '{"Saturday availability?","Do you see children?","Insurance accepted?"}', 'WhatsApp follow-up with Saturday schedule',
  NULL, NULL, '#demo-recording'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-005', 'lead-010', 'Thomas Brown', 'outbound',
  'Lead Follow-up Agent', '+1 (555) 111-2010', '2026-10-26T11:00:00', 320,
  0.72, 'answered', NULL, 'Extended conversation. Patient needs comprehensive work. Has dental anxiety — asked about sedation. Booked full exam.',
  'Comprehensive dental care with sedation', '{"Sedation options?","How many visits?","Total estimated cost?"}', 'Appointment booked for Nov 11',
  'apt-002', NULL, '#demo-recording'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-006', 'lead-005', 'Lisa Thompson', 'outbound',
  'Lead Follow-up Agent', '+1 (555) 111-2005', '2026-10-29T09:30:00', 195,
  0.44, 'answered', NULL, 'Discussed Invisalign pricing and treatment timeline. Patient checking insurance coverage before committing.',
  'Invisalign treatment', '{"Insurance coverage?","Payment plans?","Treatment duration?"}', 'Wait for insurance verification, then follow up',
  NULL, NULL, '#demo-recording'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-007', 'lead-008', 'David Kim', 'outbound',
  'Lead Follow-up Agent', '+1 (555) 111-2008', '2026-10-21T10:00:00', 95,
  0.22, 'answered', NULL, 'Short call. Patient already has a dentist in mind closer to home. Politely declined.',
  'Dental cleaning', '{}', 'No further action — lead lost',
  NULL, NULL, NULL
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-008', 'lead-011', 'Amanda Wilson', 'outbound',
  'Lead Follow-up Agent', '+1 (555) 111-2011', '2026-11-07T14:00:00', 160,
  0.38, 'answered', NULL, 'Interested in dental cleaning but wants pricing first. No insurance. Send pricing info.',
  'Affordable dental cleaning', '{"Price without insurance?","Any discounts?"}', 'Send pricing information',
  NULL, NULL, '#demo-recording'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-009', 'lead-012', 'Christopher Taylor', 'inbound',
  'AI Receptionist', '+1 (555) 111-2012', '2026-10-30T15:22:00', 130,
  0.32, 'answered', NULL, 'Emergency call — broken front tooth. AI receptionist booked earliest available appointment.',
  'Emergency crown consultation', '{}', 'Appointment on Nov 13',
  'apt-003', NULL, '#demo-recording'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO calls (
  id, lead_id, customer_name, direction, ai_agent, phone_number, date,
  duration, cost, outcome, transcript, ai_summary, customer_intent,
  questions_and_objections, next_action, linked_appointment_id, linked_deal_id, recording_url
) VALUES (
  'call-010', 'lead-003', 'Emma Rodriguez', 'outbound',
  'Lead Follow-up Agent', '+1 (555) 111-2003', '2026-11-09T10:00:00', 0,
  0.05, 'voicemail', NULL, 'Left voicemail introducing Sunshine Dental Care and mentioning her implant inquiry.',
  NULL, '{}', 'Send WhatsApp follow-up',
  NULL, NULL, NULL
) ON CONFLICT (id) DO NOTHING;

-- 7. Insert Conversations & Messages
INSERT INTO conversations (id, lead_id, customer_name, channel, last_message_date)
VALUES ('conv-001', 'lead-001', 'Sarah Johnson', 'whatsapp', '2026-11-08T14:30:00')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-001', 'conv-001', 'lead-001', 'Sarah Johnson', 'whatsapp', 'outbound', 'Hi Sarah! 👋 This is Sunshine Dental Care. Your whitening consultation is confirmed for Tuesday, Nov 12 at 2:00 PM with Dr. Martinez. Reply YES to confirm or RESCHEDULE to change.', '2026-11-08T09:00:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-002', 'conv-001', 'lead-001', 'Sarah Johnson', 'whatsapp', 'inbound', 'YES, confirmed! Looking forward to it. Is there anything I should prepare?', '2026-11-08T10:15:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-003', 'conv-001', 'lead-001', 'Sarah Johnson', 'whatsapp', 'outbound', 'Great! No special preparation needed. Just bring your insurance card and arrive 10 minutes early to fill out a short form. See you Tuesday! 😊', '2026-11-08T14:30:00', 'delivered')
ON CONFLICT (id) DO NOTHING;
INSERT INTO conversations (id, lead_id, customer_name, channel, last_message_date)
VALUES ('conv-002', 'lead-002', 'Michael Chen', 'whatsapp', '2026-11-07T10:15:00')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-004', 'conv-002', 'lead-002', 'Michael Chen', 'whatsapp', 'outbound', 'Hi Michael! Thanks for your interest in Sunshine Dental Care. We offer family dental packages and have Saturday hours. Would you like to book a family consultation?', '2026-11-05T11:00:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-005', 'conv-002', 'lead-002', 'Michael Chen', 'whatsapp', 'inbound', 'Hi! Yes, we need a dentist for our family. My kids are 8 and 11. Do you see children that age?', '2026-11-05T12:30:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-006', 'conv-002', 'lead-002', 'Michael Chen', 'whatsapp', 'outbound', 'Absolutely! Dr. Martinez sees patients of all ages. We have a family-friendly environment with kid-friendly amenities. Saturday Nov 15 at 10 AM works for a family consultation. Shall I book it?', '2026-11-06T09:00:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-007', 'conv-002', 'lead-002', 'Michael Chen', 'whatsapp', 'inbound', 'That works! Please book it. What insurance do you accept?', '2026-11-07T10:15:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO conversations (id, lead_id, customer_name, channel, last_message_date)
VALUES ('conv-003', 'lead-005', 'Lisa Thompson', 'whatsapp', '2026-11-05T09:20:00')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-008', 'conv-003', 'lead-005', 'Lisa Thompson', 'whatsapp', 'inbound', 'Hi, I am interested in Invisalign. How much does it cost and how long does treatment take?', '2026-10-28T13:10:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-009', 'conv-003', 'lead-005', 'Lisa Thompson', 'whatsapp', 'outbound', 'Hi Lisa! Invisalign treatment at Sunshine Dental typically ranges from $3,500-$6,000 depending on complexity. Treatment usually takes 6-18 months. We offer free consultations and payment plans! Would you like to schedule one?', '2026-10-28T14:00:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-010', 'conv-003', 'lead-005', 'Lisa Thompson', 'whatsapp', 'inbound', 'That is helpful, thank you. I need to check with my insurance first. I will get back to you.', '2026-11-05T09:20:00', 'read')
ON CONFLICT (id) DO NOTHING;
INSERT INTO conversations (id, lead_id, customer_name, channel, last_message_date)
VALUES ('conv-004', 'lead-010', 'Thomas Brown', 'sms', '2026-11-08T13:00:00')
ON CONFLICT (id) DO NOTHING;
INSERT INTO messages (id, conversation_id, lead_id, customer_name, channel, direction, content, date, status)
VALUES ('msg-011', 'conv-004', 'lead-010', 'Thomas Brown', 'sms', 'outbound', 'Sunshine Dental: Your comprehensive dental exam is confirmed for Nov 11 at 10:00 AM. We offer sedation options for patient comfort. Reply CONFIRM or call (555) 234-5678.', '2026-11-08T13:00:00', 'delivered')
ON CONFLICT (id) DO NOTHING;

-- 8. Insert Campaigns
INSERT INTO campaigns (
  id, name, status, start_date, end_date, total_customers, contacted_customers,
  responded_customers, successful_outcomes, description, fields, metrics
) VALUES (
  'camp-001', 'Previous Patient Reactivation', 'active', '2026-10-15',
  NULL, 45, 38,
  14, 8, 'Reaching out to patients who have not visited in over 12 months to offer a special cleaning and checkup package.',
  '[{"key":"lastVisit","label":"Last Visit","type":"date"},{"key":"treatmentHistory","label":"Treatment History","type":"text"},{"key":"reactivationOffer","label":"Offer Sent","type":"text"},{"key":"responseDate","label":"Response Date","type":"date"}]'::jsonb, '[{"label":"Contact Rate","value":"84%"},{"label":"Response Rate","value":"31%"},{"label":"Reactivation Rate","value":"18%"},{"label":"Avg. Days to Respond","value":"3.2"},{"label":"Revenue Recovered","value":"$2,400"}]'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  'cc-001', 'camp-001', 'Angela Foster', '+1 (555) 300-0001', 'afoster@email.com',
  'Appointment Booked', '2026-11-05', 'Booked cleaning', NULL, '{"lastVisit":"2025-06-15","treatmentHistory":"Cleaning, filling","reactivationOffer":"$99 Cleaning Special","responseDate":"2026-11-03"}'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  'cc-002', 'camp-001', 'Mark Stevens', '+1 (555) 300-0002', NULL,
  'Contacted — No Response', '2026-10-28', NULL, NULL, '{"lastVisit":"2025-03-20","treatmentHistory":"Cleaning","reactivationOffer":"$99 Cleaning Special"}'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  'cc-003', 'camp-001', 'Diana Powell', '+1 (555) 300-0003', 'dpowell@email.com',
  'Declined', '2026-10-22', 'Has new dentist', NULL, '{"lastVisit":"2024-11-10","treatmentHistory":"Cleaning, whitening","reactivationOffer":"$99 Cleaning Special","responseDate":"2026-10-22"}'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  'cc-004', 'camp-001', 'Kevin Wright', '+1 (555) 300-0004', NULL,
  'Voicemail Left', '2026-11-01', NULL, NULL, '{"lastVisit":"2025-01-08","treatmentHistory":"Crown, cleaning","reactivationOffer":"$99 Cleaning Special"}'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  'cc-005', 'camp-001', 'Rachel Green', '+1 (555) 300-0005', 'rgreen@email.com',
  'Appointment Booked', '2026-11-06', 'Booked cleaning + whitening', NULL, '{"lastVisit":"2025-08-22","treatmentHistory":"Cleaning","reactivationOffer":"$99 Cleaning Special","responseDate":"2026-11-06"}'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaigns (
  id, name, status, start_date, end_date, total_customers, contacted_customers,
  responded_customers, successful_outcomes, description, fields, metrics
) VALUES (
  'camp-002', 'Holiday Whitening Promo', 'active', '2026-11-01',
  NULL, 120, 85,
  22, 11, 'Holiday season promotion for teeth whitening at discounted rates.',
  '[{"key":"adSource","label":"Ad Source","type":"text"},{"key":"promoCode","label":"Promo Code","type":"text"},{"key":"discountApplied","label":"Discount","type":"text"}]'::jsonb, '[{"label":"Contact Rate","value":"71%"},{"label":"Response Rate","value":"18%"},{"label":"Conversion Rate","value":"9%"},{"label":"Promo Codes Used","value":"11"},{"label":"Revenue Generated","value":"$9,900"}]'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  'cc-010', 'camp-002', 'Sarah Johnson', '+1 (555) 111-2001', 'sarah.j@email.com',
  'Consultation Scheduled', '2026-11-08', 'Booked consultation', NULL, '{"adSource":"Meta Ads","promoCode":"HOLIDAY25","discountApplied":"25% off"}'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  'cc-011', 'camp-002', 'Nina Patel', '+1 (555) 300-0010', NULL,
  'Interested — Follow-up', '2026-11-07', NULL, NULL, '{"adSource":"Google Ads","promoCode":"HOLIDAY25"}'::jsonb
) ON CONFLICT (id) DO NOTHING;
INSERT INTO campaign_customers (
  id, campaign_id, name, phone, email, status, last_contact, outcome, notes, custom_data
) VALUES (
  'cc-012', 'camp-002', 'Carlos Mendez', '+1 (555) 300-0011', 'cmendez@email.com',
  'Contacted', '2026-11-06', NULL, NULL, '{"adSource":"Meta Ads","promoCode":"HOLIDAY25"}'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- 9. Insert Automations
INSERT INTO automations (
  id, name, description, status, total_executions, successful_executions, failed_executions, last_run
) VALUES (
  'auto-001', 'AI Lead Follow-up', 'Automatically calls new leads within 5 minutes of form submission.', 'active',
  156, 142, 14,
  '2026-11-09T10:05:00'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-001', 'auto-001', '2026-11-09T10:05:00', 'success', 'Emma Rodriguez', 'AI call placed — left voicemail.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-002', 'auto-001', '2026-11-08T16:48:00', 'success', 'Amanda Wilson', 'AI call answered — pricing info discussed.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-003', 'auto-001', '2026-11-08T09:12:00', 'failed', NULL, 'Call could not be placed — phone number format invalid.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automations (
  id, name, description, status, total_executions, successful_executions, failed_executions, last_run
) VALUES (
  'auto-002', 'AI Receptionist', 'Answers inbound calls and routes or handles patient inquiries.', 'active',
  312, 298, 14,
  '2026-11-09T08:45:00'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-004', 'auto-002', '2026-11-09T08:45:00', 'success', 'Walk-in Caller', 'Call answered and routed to voicemail (outside hours).')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-005', 'auto-002', '2026-11-08T11:20:00', 'success', 'Christopher Taylor', 'Appointment booked for broken tooth.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automations (
  id, name, description, status, total_executions, successful_executions, failed_executions, last_run
) VALUES (
  'auto-003', 'Missed-call Recovery', 'Sends WhatsApp message when an inbound call is missed.', 'active',
  48, 45, 3,
  '2026-11-08T17:30:00'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-006', 'auto-003', '2026-11-08T17:30:00', 'success', NULL, 'WhatsApp sent to missed caller — number ending in 4521.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-007', 'auto-003', '2026-11-07T12:00:00', 'failed', NULL, 'WhatsApp delivery failed — number not on WhatsApp.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automations (
  id, name, description, status, total_executions, successful_executions, failed_executions, last_run
) VALUES (
  'auto-004', 'Appointment Reminders', 'Sends WhatsApp and SMS reminders 24 hours and 2 hours before appointments.', 'active',
  89, 86, 3,
  '2026-11-08T14:00:00'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-008', 'auto-004', '2026-11-08T14:00:00', 'success', 'Sarah Johnson', 'WhatsApp reminder sent for Nov 12 appointment.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-009', 'auto-004', '2026-11-08T08:00:00', 'success', 'Thomas Brown', 'SMS reminder sent for Nov 11 appointment.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-010', 'auto-004', '2026-11-07T14:00:00', 'failed', 'Unknown', 'Appointment reminder could not be delivered — customer phone unreachable.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automations (
  id, name, description, status, total_executions, successful_executions, failed_executions, last_run
) VALUES (
  'auto-005', 'WhatsApp Follow-up', 'Sends follow-up messages to leads who have not responded within 48 hours.', 'active',
  67, 62, 5,
  '2026-11-08T10:00:00'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-011', 'auto-005', '2026-11-08T10:00:00', 'success', 'Michael Chen', 'Follow-up WhatsApp sent about family consultation.')
ON CONFLICT (id) DO NOTHING;
INSERT INTO automations (
  id, name, description, status, total_executions, successful_executions, failed_executions, last_run
) VALUES (
  'auto-006', 'Review Requests', 'Requests Google reviews from patients after completed appointments.', 'active',
  34, 31, 3,
  '2026-11-04T16:00:00'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO automation_executions (id, automation_id, date, status, related_customer, message)
VALUES ('ae-012', 'auto-006', '2026-11-04T16:00:00', 'success', 'Robert Davis', 'Review request sent. Patient left 5-star review.')
ON CONFLICT (id) DO NOTHING;

-- 10. Insert Cost Entries
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-001', 'Voice & Telephony', 'Telnyx', 45.8,
  'USD', '2026-11-01', 'Inbound & outbound carrier voice minutes (482 mins) & phone numbers', 482,
  'minutes', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-002', 'AI Voice Agent', 'Vapi', 128.5,
  'USD', '2026-11-01', 'AI voice agent processing and real-time speech synthesis (348 calls)', 348,
  'calls', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-003', 'LLM APIs', 'OpenAI', 48.6,
  'USD', '2026-11-01', 'Model inference & prompt evaluation — Lead qualification & conversational extraction', 910000,
  'tokens', 'GPT-4o', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-004', 'LLM APIs', 'Google Gemini', 11.4,
  'USD', '2026-11-01', 'Model inference — Fast appointment booking & customer intent parsing', 590000,
  'tokens', 'Gemini 1.5 Flash', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-005', 'LLM APIs', 'Groq', 7.2,
  'USD', '2026-11-01', 'Low-latency conversational routing inference', 340000,
  'tokens', 'Llama-3.3-70B', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-006', 'WhatsApp', 'Meta WhatsApp', 32.4,
  'USD', '2026-11-01', 'WhatsApp Business API messaging (840 sent, 280 received)', 1120,
  'messages', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-007', 'Automation', 'Make.com', 29,
  'USD', '2026-11-01', 'Make.com Pro plan — 1,420 automated scenario operations & webhooks', 1420,
  'operations', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-008', 'Software & Hosting', 'Cloud Infrastructure', 89,
  'USD', '2026-11-01', 'High-availability CRM edge hosting, managed database, SSL & domain', 1,
  'month', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-009', 'Voice & Telephony', 'Telnyx', 38.6,
  'USD', '2026-10-01', 'Carrier voice minutes (410 mins) and phone numbers', 410,
  'minutes', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-010', 'AI Voice Agent', 'Vapi', 112,
  'USD', '2026-10-01', 'AI voice agent processing and speech synthesis (305 calls)', 305,
  'calls', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-011', 'LLM APIs', 'OpenAI', 39.2,
  'USD', '2026-10-01', 'Model inference — Lead qualification & conversational extraction', 740000,
  'tokens', 'GPT-4o', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-012', 'LLM APIs', 'Google Gemini', 9.6,
  'USD', '2026-10-01', 'Model inference — Appointment intent parsing', 490000,
  'tokens', 'Gemini 1.5 Flash', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-013', 'LLM APIs', 'Groq', 6,
  'USD', '2026-10-01', 'Conversational routing inference', 280000,
  'tokens', 'Llama-3.3-70B', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-014', 'WhatsApp', 'Meta WhatsApp', 28.1,
  'USD', '2026-10-01', 'WhatsApp Business API messaging (730 sent, 250 received)', 980,
  'messages', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-015', 'Automation', 'Make.com', 29,
  'USD', '2026-10-01', 'Make.com Pro plan — 1,280 scenario operations', 1280,
  'operations', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-016', 'Software & Hosting', 'Cloud Infrastructure', 89,
  'USD', '2026-10-01', 'CRM edge hosting, database, SSL & domain', 1,
  'month', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-017', 'Voice & Telephony', 'Telnyx', 42,
  'USD', '2026-09-01', 'Voice telephony minutes & phone numbers', 440,
  'minutes', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-018', 'AI Voice Agent', 'Vapi', 118,
  'USD', '2026-09-01', 'AI voice agent processing', 320,
  'calls', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-019', 'LLM APIs', 'OpenAI', 51,
  'USD', '2026-09-01', 'Model inference & prompt evaluation', 960000,
  'tokens', 'GPT-4o', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-020', 'WhatsApp', 'Meta WhatsApp', 25.2,
  'USD', '2026-09-01', 'WhatsApp Business API messaging', 880,
  'messages', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-021', 'Automation', 'Make.com', 29,
  'USD', '2026-09-01', 'Make.com Pro plan — 1,210 operations', 1210,
  'operations', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-022', 'Software & Hosting', 'Cloud Infrastructure', 89,
  'USD', '2026-09-01', 'CRM edge hosting and database', 1,
  'month', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-023', 'Voice & Telephony', 'Telnyx', 32,
  'USD', '2026-08-01', 'Voice telephony minutes', 340,
  'minutes', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-024', 'AI Voice Agent', 'Vapi', 98,
  'USD', '2026-08-01', 'AI voice agent processing', 265,
  'calls', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-025', 'LLM APIs', 'OpenAI', 44,
  'USD', '2026-08-01', 'Model inference usage', 830000,
  'tokens', 'GPT-4o', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-026', 'WhatsApp', 'Meta WhatsApp', 21.5,
  'USD', '2026-08-01', 'WhatsApp Business API messaging', 750,
  'messages', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-027', 'Automation', 'Make.com', 29,
  'USD', '2026-08-01', 'Make.com Pro plan', 1140,
  'operations', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-028', 'Software & Hosting', 'Cloud Infrastructure', 89,
  'USD', '2026-08-01', 'CRM hosting and infrastructure', 1,
  'month', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-029', 'Voice & Telephony', 'Telnyx', 38,
  'USD', '2026-07-01', 'Voice telephony minutes', 395,
  'minutes', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-030', 'AI Voice Agent', 'Vapi', 105,
  'USD', '2026-07-01', 'AI voice agent processing', 285,
  'calls', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-031', 'LLM APIs', 'OpenAI', 48,
  'USD', '2026-07-01', 'Model inference usage', 900000,
  'tokens', 'GPT-4o', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-032', 'WhatsApp', 'Meta WhatsApp', 24,
  'USD', '2026-07-01', 'WhatsApp messaging API', 830,
  'messages', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-033', 'Automation', 'Make.com', 29,
  'USD', '2026-07-01', 'Make.com Pro plan', 1190,
  'operations', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-034', 'Software & Hosting', 'Cloud Infrastructure', 89,
  'USD', '2026-07-01', 'CRM hosting and infrastructure', 1,
  'month', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-035', 'Voice & Telephony', 'Telnyx', 35,
  'USD', '2026-06-01', 'Voice telephony minutes', 370,
  'minutes', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-036', 'AI Voice Agent', 'Vapi', 95,
  'USD', '2026-06-01', 'AI voice agent processing', 250,
  'calls', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-037', 'LLM APIs', 'OpenAI', 42,
  'USD', '2026-06-01', 'Model inference usage', 790000,
  'tokens', 'GPT-4o', 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-038', 'WhatsApp', 'Meta WhatsApp', 22,
  'USD', '2026-06-01', 'WhatsApp messaging API', 760,
  'messages', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-039', 'Automation', 'Make.com', 29,
  'USD', '2026-06-01', 'Make.com Pro plan', 1100,
  'operations', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;
INSERT INTO cost_entries (
  id, category, provider, amount, currency, date, description,
  usage_quantity, usage_unit, model_name, record_type
) VALUES (
  'cost-040', 'Software & Hosting', 'Cloud Infrastructure', 89,
  'USD', '2026-06-01', 'CRM hosting and infrastructure', 1,
  'month', NULL, 'actual'
) ON CONFLICT (id) DO NOTHING;

-- 11. Insert Activities
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-001', 'lead-001', 'form_submission', 'Sarah Johnson submitted a contact form via Meta ad.', '2026-11-01T09:15:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-002', 'lead-001', 'call', 'AI follow-up call answered. Discussed whitening options.', '2026-11-01T10:30:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-003', 'lead-001', 'appointment', 'Consultation booked for Nov 12 at 2:00 PM.', '2026-11-01T10:35:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-004', 'lead-001', 'message', 'WhatsApp appointment confirmation sent.', '2026-11-08T09:00:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-005', 'lead-001', 'message', 'Sarah confirmed appointment via WhatsApp.', '2026-11-08T10:15:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-006', 'lead-004', 'call', 'James Williams called about toothache. AI receptionist handled.', '2026-11-02T08:32:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-007', 'lead-004', 'appointment', 'Initial consultation booked for Nov 4.', '2026-11-02T08:35:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-008', 'lead-004', 'appointment', 'Consultation completed. Root canal recommended.', '2026-11-04T15:30:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-009', 'lead-004', 'deal', 'Deal created — root canal treatment plan ($2,800).', '2026-11-04T16:00:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-010', 'lead-006', 'appointment', 'Whitening session 2 completed.', '2026-11-01T11:45:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-011', 'lead-006', 'deal', 'Deal won — $1,200 whitening package. Full payment collected.', '2026-11-01T12:00:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-012', 'lead-010', 'call', 'AI call — discussed comprehensive dental work and sedation options.', '2026-10-26T11:00:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-013', 'lead-010', 'appointment', 'Comprehensive exam booked for Nov 11.', '2026-10-26T11:05:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-014', 'lead-003', 'form_submission', 'Emma Rodriguez submitted contact form about dental implants.', '2026-11-08T16:45:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
INSERT INTO activity_events (id, lead_id, type, description, date, metadata)
VALUES ('act-015', 'lead-003', 'call', 'AI follow-up call — left voicemail.', '2026-11-09T10:00:00', '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;
