# Olioceta CRM - Supabase Backend & Automation API Setup

This directory contains the database schema and seed data for the automated **Olioceta CRM** backend.

---

## 1. Quick Supabase Setup

1. **Create or Open a Supabase Project**:
   - Go to [Supabase Dashboard](https://supabase.com/dashboard) and create a project.
2. **Execute Schema**:
   - Open **SQL Editor** in your Supabase dashboard.
   - Copy the contents of [`supabase/schema.sql`](file:///C:/Users/ACER/.gemini/antigravity/scratch/olioceta-crm/supabase/schema.sql) and click **Run**.
3. **Execute Seed Data**:
   - In **SQL Editor**, copy the contents of [`supabase/seed.sql`](file:///C:/Users/ACER/.gemini/antigravity/scratch/olioceta-crm/supabase/seed.sql) and click **Run**.
   - This seeds the complete "Sunshine Dental Care" dataset (12 leads, 7 appointments, 5 deals, 10 calls, 6 automations, 40 cost entries) along with pre-configured API keys.
4. **Copy API Credentials**:
   - In Supabase, go to **Project Settings &rarr; API**.
   - Copy your **Project URL**, **anon public key**, and **service_role key**.
5. **Update `.env`**:
   - Edit [`.env`](file:///C:/Users/ACER/.gemini/antigravity/scratch/olioceta-crm/.env):
     ```env
     PORT=3001
     SUPABASE_URL=https://your-project-ref.supabase.co
     SUPABASE_ANON_KEY=eyJhbGciOi...
     SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
     JWT_SECRET=your-secure-jwt-secret-key
     ```

*(Note: If you run the server without Supabase credentials, it will run in fast local persistence mode seeded with the Sunshine Dental Care dataset automatically).*

---

## 2. Running the System

```bash
# Terminal 1: Start Backend API (Port 3001)
npm run server

# Terminal 2: Start Frontend Dashboard (Port 3000)
npm run dev

# Run comprehensive API & Automation test suite
npm run server:test
```

---

## 3. Pre-Configured Automation API Keys

The database comes pre-seeded with 4 scoped API keys:

| Integration | Default API Key | Authorized Scopes |
| :--- | :--- | :--- |
| **Vapi AI Voice Agent** | `oli_live_vapi_agent_4f9a2b8e1c7d3a5e` | `calls:ingest`, `appointments:write`, `leads:write`, `leads:read` |
| **Meta / FB Ads Webhook** | `oli_live_meta_ads_8b3c1d9e2f4a7e6b` | `leads:write` |
| **Make.com & Zapier** | `oli_live_make_com_7d2e4a8b1c9f3e5a` | `automations:report`, `leads:read`, `leads:write`, `messages:ingest` |
| **Master Admin Key** | `oli_live_admin_master_9e1f3a5b7c8d2e4a` | `all` |

---

## 4. Automation Endpoints & Webhooks

Every external action requires the `X-API-Key` header with appropriate scope:

### A. Vapi / Telnyx AI Voice Call Ingestion
**Endpoint**: `POST /api/calls/ingest`  
**Header**: `X-API-Key: oli_live_vapi_agent_4f9a2b8e1c7d3a5e`  
```json
{
  "customerName": "Robert Vance",
  "phoneNumber": "+15552349988",
  "direction": "inbound",
  "aiAgent": "Sara - AI Receptionist",
  "duration": 142,
  "cost": 0.08,
  "outcome": "answered",
  "transcript": "Caller inquired about dental implant fees...",
  "customerIntent": "Implant pricing inquiry",
  "questionsAndObjections": ["Is sedation available?", "Insurance coverage?"],
  "nextAction": "Doctor to review dental history",
  "bookedAppointment": {
    "type": "Implant Consultation",
    "date": "2026-11-25",
    "time": "11:00 AM"
  }
}
```
*Side Effects*:
- Automatically links to or creates the lead by phone number.
- Creates the appointment and transitions lead to `meeting_booked`.
- Logs call and audit activity event.

### B. Meta / Google Ads Inbound Lead
**Endpoint**: `POST /api/leads`  
**Header**: `X-API-Key: oli_live_meta_ads_8b3c1d9e2f4a7e6b`  
```json
{
  "name": "Jessica Taylor",
  "phone": "+1 (555) 777-1234",
  "email": "jessica.t@example.com",
  "source": "meta_ads",
  "urgency": "high",
  "customerIntent": "Teeth whitening promo inquiry"
}
```

### C. Direct Appointment Booking
**Endpoint**: `POST /api/appointments`  
**Header**: `X-API-Key: oli_live_vapi_agent_...`  
```json
{
  "customerName": "Michael Scott",
  "phone": "+1 (555) 321-4567",
  "type": "Orthodontic Evaluation",
  "date": "2026-11-26",
  "time": "02:30 PM",
  "duration": 45
}
```

### D. Pipeline Stage Transition
**Endpoint**: `POST /api/leads/:leadId/stage`  
**Header**: `X-API-Key: oli_live_admin_master_...`  
```json
{
  "stage": "deal_won"
}
```
*Side Effect*: When stage is `deal_won`, automatically creates/marks deal as won with contract value and records server activity event.

### E. Make.com / Zapier Automation Log
**Endpoint**: `POST /api/automations/:automationId/executions`  
**Header**: `X-API-Key: oli_live_make_com_...`  
```json
{
  "status": "success",
  "relatedCustomer": "David Kim",
  "message": "Automated SMS confirmation dispatched via Twilio gateway."
}
```
