# Olioceta CRM — API & Webhook Integration Guide

This guide explains how to connect external AI voice agents (Vapi, Telnyx, Retell), LLM billing trackers (OpenAI, Google Gemini, Groq), WhatsApp/SMS workflows (Meta WhatsApp, Twilio), and automation platforms (Make.com, Zapier, n8n) to your CRM.

---

## 1. Authentication & Setup

Every external automation request must include an API key generated inside **Settings → API Keys** in the CRM dashboard.

### Required Headers
```http
Content-Type: application/json
X-API-Key: oli_live_your_api_key_here
```

### API Key Scopes
When generating a key in **Settings → API Keys**, choose either `all` (Full Access) or the specific scopes your integration needs:

| Scope | Endpoints Allowed |
| :--- | :--- |
| `all` | Full access to all endpoints |
| `calls:ingest` | `POST /api/calls/ingest`, `GET /api/calls`, `PATCH /api/calls/:id/outcome` |
| `costs:ingest` | `POST /api/costs`, `GET /api/costs` |
| `leads:write` | `POST /api/leads`, `PATCH /api/leads/:id`, `POST /api/leads/:id/stage`, `DELETE /api/leads/:id` |
| `appointments:write` | `POST /api/appointments`, `PATCH /api/appointments/:id`, `DELETE /api/appointments/:id` |
| `deals:write` | `POST /api/deals`, `PATCH /api/deals/:id`, `DELETE /api/deals/:id` |
| `messages:ingest` | `POST /api/messages`, `PATCH /api/messages/:id/status` |
| `automations:report` | `POST /api/automations/:id/executions`, `GET /api/automations` |

> **Security Tip:** Never hardcode your API key in public repositories or client-side code. Store it in environment variables or your automation platform's secret manager (e.g., Make.com Connections / PowerShell variables).

---

## 2. Health Check

`GET /api/health` *(No authentication required)*

Returns server status and version:
```json
{
  "status": "ok",
  "service": "Olioceta CRM Backend",
  "timestamp": "2026-11-29T12:00:00.000Z",
  "version": "1.0.0"
}
```

---

## 3. AI Voice Calls (`POST /api/calls/ingest`)

Ingests a completed AI voice call, automatically matches or creates the lead by phone number, optionally books an appointment, attaches a playable audio recording URL, and creates itemized billing rows in **Costs**.

### Rules & Behaviour
- **Required fields:** `phoneNumber` (non-empty string) and `duration` (non-negative number, in **seconds**).
- **Units:** Always send `duration` in **seconds** and all money values in **USD**.
- **Audio Recording:** Send `recordingUrl` (also accepts `audioUrl`, `recording_url`, or `audio_url`). Must be a valid `http://` or `https://` URL so the **Review Call** player can stream it.
- **Idempotency (No Duplicates):** Include a unique `callId`. Sending the same `callId` twice returns `200 OK` with `"duplicate": true` and skips creating duplicate call or cost records.
- **Automatic Cost Line Items:**
  - If `costBreakdown` is provided, separate USD line items are created for **Voice & Telephony**, **AI Voice Agent**, **LLM APIs**, and **Software & Hosting** (plus optional zero-cost usage rows for `whatsappMessages` and `automationOps`).
  - If `costBreakdown` is omitted, `cost` is placed under **AI Voice Agent**.
- **Sanity Flag (`>$1.00/min`):** If the voice cost rate exceeds `$1.00/minute`, the record is still saved, but flagged with `needsReview: true` and a warning badge in the Costs table.

### A. Minimal / Backward-Compatible Payload
```json
{
  "customerName": "Robert Vance",
  "phoneNumber": "+15552349988",
  "direction": "inbound",
  "aiAgent": "Sara - AI Receptionist",
  "duration": 142,
  "cost": 0.08,
  "outcome": "answered",
  "recordingUrl": "https://storage.vapi.ai/recordings/call-98765.wav",
  "transcript": "Caller inquired about dental implant consultation fees...",
  "customerIntent": "Inquiry regarding implant cost",
  "questionsAndObjections": ["Is sedation available?", "Insurance coverage?"],
  "nextAction": "Doctor to review x-rays before consultation",
  "bookedAppointment": {
    "type": "Implant Consultation",
    "date": "2026-11-25",
    "time": "11:00 AM"
  }
}
```

### B. Full Payload (With `callId`, `costBreakdown`, Tokens & Usage)
```json
{
  "callId": "vapi-call-20261129-001",
  "startedAt": "2026-11-29T15:30:00Z",
  "provider": "vapi",
  "customerName": "Robert Vance",
  "phoneNumber": "+15552349988",
  "direction": "inbound",
  "aiAgent": "Sara - AI Receptionist",
  "duration": 142,
  "cost": 0.14,
  "costBreakdown": {
    "telephony": 0.02,
    "aiVoice": 0.09,
    "llm": 0.03,
    "other": 0
  },
  "tokens": {
    "model": "gpt-4o-mini",
    "promptTokens": 1200,
    "completionTokens": 450
  },
  "whatsappMessages": 1,
  "automationOps": 3,
  "outcome": "answered",
  "recordingUrl": "https://storage.vapi.ai/recordings/call-20261129-001.wav",
  "transcript": "Caller inquired about dental implant consultation fees...",
  "aiSummary": "Patient asked about implant pricing and booked a consultation.",
  "customerIntent": "Inquiry regarding implant cost",
  "questionsAndObjections": ["Is sedation available?", "Insurance coverage?"],
  "nextAction": "Doctor to review x-rays before consultation",
  "bookedAppointment": {
    "type": "Implant Consultation",
    "date": "2026-11-30",
    "time": "11:00 AM"
  }
}
```

### Field Reference
| Field | Type | Required | Notes |
| :--- | :--- | :--- | :--- |
| `phoneNumber` | string | Yes | Also accepts `phone`, `from`, `to` |
| `duration` | number | Yes | Duration in **seconds** (`>= 0`) |
| `callId` | string | No | Unique external call ID for idempotency |
| `startedAt` | string | No | ISO date-time string (defaults to current time) |
| `provider` | string | No | e.g., `"vapi"`, `"telnyx"`, `"retell"`, `"bland"` |
| `customerName` | string | No | Defaults to `"Caller"` |
| `direction` | string | No | `"inbound"` or `"outbound"` |
| `outcome` | string | No | `"answered"`, `"no_answer"`, `"busy"`, `"failed"`, `"voicemail"`, `"rejected"`, `"transferred"` |
| `recordingUrl` | string | No | Playable `http://` or `https://` audio link (also accepts `audioUrl`, `recording_url`, `audio_url`) |
| `cost` | number | No | Total USD cost (used if `costBreakdown` is not provided) |
| `costBreakdown` | object | No | `{ telephony, aiVoice, llm, other }` (all USD numbers `>= 0`) |
| `tokens` | object | No | `{ model, promptTokens, completionTokens }` |
| `whatsappMessages` | number | No | Count of WhatsApp messages triggered (`>= 0`) |
| `automationOps` | number | No | Count of Make.com / workflow operations (`>= 0`) |
| `bookedAppointment` | object | No | `{ type, date, time, duration?, assignedTo?, location? }` |

### Related Call Endpoints
- `GET /api/calls?direction=inbound&outcome=answered&search=Robert` — List calls
- `GET /api/calls/:id` — Get single call
- `PATCH /api/calls/:id/outcome` — Override outcome (`{ "outcome": "answered" }`)

---

## 4. Cost & Usage Automation (`POST /api/costs`)

Directly logs a single infrastructure or API cost line item into the **AI Infrastructure & Operational Costs** dashboard.

### Rules & Shared Categories
- **Currency:** Always send `amount` in **USD** (`>= 0`).
- **Standard Categories (exact names used across API, DB, and Dashboard):**
  1. `Voice & Telephony`
  2. `AI Voice Agent`
  3. `LLM APIs`
  4. `WhatsApp`
  5. `Automation`
  6. `Software & Hosting`
  *(Common aliases like `"AI Voice"`, `"Telephony"`, `"LLM"`, `"OpenAI"`, `"Gemini"`, `"Make"` are automatically normalized to these exact 6 categories.)*
- **Sanity Check:** For `Voice & Telephony` and `AI Voice Agent` with `usageUnit: "seconds"` or `"minutes"`, any rate above **$1.00/minute** is automatically flagged with `needsReview: true`.

### Copy-Paste JSON Payloads by Service

#### 1. Voice & Telephony (Telnyx / Twilio)
```json
{
  "category": "Voice & Telephony",
  "provider": "Telnyx",
  "amount": 0.04,
  "date": "2026-11-29",
  "description": "SIP trunk outbound call (2.5 min)",
  "usageQuantity": 150,
  "usageUnit": "seconds",
  "recordType": "actual"
}
```

#### 2. AI Voice Agent (Vapi / Retell / Bland AI)
```json
{
  "category": "AI Voice Agent",
  "provider": "Vapi",
  "amount": 0.12,
  "date": "2026-11-29",
  "description": "Voice conversation synth (2.4 min)",
  "usageQuantity": 144,
  "usageUnit": "seconds",
  "recordType": "actual"
}
```

#### 3. LLM APIs (OpenAI / Google Gemini / Groq)
```json
{
  "category": "LLM APIs",
  "provider": "OpenAI",
  "amount": 0.03,
  "date": "2026-11-29",
  "description": "Lead qualification & call summary",
  "usageQuantity": 18500,
  "usageUnit": "tokens",
  "modelName": "gpt-4o-mini",
  "recordType": "actual"
}
```

#### 4. WhatsApp (Meta WhatsApp Cloud API)
```json
{
  "category": "WhatsApp",
  "provider": "Meta WhatsApp",
  "amount": 0.05,
  "date": "2026-11-29",
  "description": "Appointment reminder & confirmation templates",
  "usageQuantity": 5,
  "usageUnit": "messages",
  "recordType": "actual"
}
```

#### 5. Automation (Make.com / Zapier / n8n)
```json
{
  "category": "Automation",
  "provider": "Make.com",
  "amount": 0.02,
  "date": "2026-11-29",
  "description": "Lead sync & WhatsApp follow-up scenario",
  "usageQuantity": 25,
  "usageUnit": "operations",
  "recordType": "actual"
}
```

#### 6. Software & Hosting (Supabase / Render / Vercel)
```json
{
  "category": "Software & Hosting",
  "provider": "Render",
  "amount": 19.00,
  "date": "2026-11-29",
  "description": "Monthly web service & Postgres hosting",
  "usageQuantity": 1,
  "usageUnit": "monthly",
  "recordType": "actual"
}
```

---

## 5. Leads & Pipeline

### Create Lead (`POST /api/leads`)
Required: `name`, `phone`.
```json
{
  "name": "Jessica Taylor",
  "phone": "+1 (555) 777-1234",
  "email": "jessica.t@example.com",
  "source": "meta_ads",
  "temperature": "hot",
  "urgency": "high",
  "pipelineStage": "leads",
  "customerIntent": "Teeth whitening promotion inquiry",
  "nextAction": "Call within 5 minutes"
}
```

**Valid Values:**
- `source`: `"meta_ads"`, `"google_ads"`, `"website"`, `"direct_call"`, `"whatsapp"`, `"manual"`, `"referral"`
- `status`: `"new"` (within 24h), `"regular"` (outside 24h), `"booked"`, `"cancelled"`, `"dealed"`, `"won"`, `"lost"`
- `temperature`: `"hot"`, `"warm"`, `"cold"`
- `urgency`: `"high"`, `"medium"`, `"low"`
- `pipelineStage`: `"leads"`, `"contacted"`, `"responded"`, `"follow_up"`, `"meeting_booked"`, `"deal_won"`

### Update Lead (`PATCH /api/leads/:id`)
```json
{
  "temperature": "hot",
  "nextAction": "Send treatment pricing PDF"
}
```

### Move Pipeline Stage (`POST /api/leads/:id/stage`)
```json
{
  "stage": "meeting_booked"
}
```

### Other Lead Endpoints
- `GET /api/leads?status=all&source=all&stage=all&search=...` — List leads
- `GET /api/leads/export` — Export leads as CSV

---

## 6. Appointments (`POST /api/appointments`)

Creates an appointment, automatically matches or creates the customer lead, advances the lead pipeline stage to `meeting_booked`, and schedules SMS/Email reminders.

Required: `customerName`, `date` (`YYYY-MM-DD`), `time`.
```json
{
  "customerName": "Michael Scott",
  "customerPhone": "+1 (555) 321-4567",
  "customerEmail": "michael@example.com",
  "type": "Orthodontic Evaluation",
  "date": "2026-11-30",
  "time": "02:30 PM",
  "duration": 45,
  "assignedTo": "Dr. Emily Vance",
  "location": "Sunshine Dental Care, Suite 200",
  "notes": "Requested afternoon slot"
}
```

### Update / Cancel Appointment (`PATCH /api/appointments/:id`)
```json
{
  "status": "cancelled",
  "notes": "Patient asked to reschedule next week"
}
```
Valid `status`: `"upcoming"`, `"completed"`, `"cancelled"`, `"no_show"`.

---

## 7. Deals (`POST /api/deals`)

Creates or updates a deal/revenue record. Setting `status: "won"` automatically moves the linked lead to `deal_won`.

Required: `customerName`.
```json
{
  "leadId": "lead-1732800000000",
  "customerName": "Robert Vance",
  "contractValue": 3500,
  "potentialValue": 3500,
  "status": "won",
  "aiSummary": "Accepted full dental implant treatment plan."
}
```

### Update Deal (`PATCH /api/deals/:id`)
```json
{
  "status": "won",
  "contractValue": 4200
}
```

---

## 8. WhatsApp & SMS Messages (`POST /api/messages`)

Logs inbound or outbound WhatsApp/SMS messages and links them to a matching lead by `leadId` or phone number.

Required: `content` (also accepts `text` or `message`).
```json
{
  "customerName": "Sarah Johnson",
  "phoneNumber": "+1 (555) 111-2001",
  "channel": "whatsapp",
  "direction": "inbound",
  "content": "Hi! Can I confirm my Tuesday 2 PM appointment?",
  "status": "delivered"
}
```

### Update Delivery Status (`PATCH /api/messages/:id/status`)
```json
{
  "status": "read"
}
```

---

## 9. Automation Execution Logs (`POST /api/automations/:id/executions`)

Records a Make.com, Zapier, or n8n workflow execution result for monitoring in **Automations**.

Required: `status` (`"success"` or `"failed"`), `message`.
```json
{
  "status": "success",
  "relatedCustomer": "David Kim",
  "message": "Automated WhatsApp confirmation dispatched."
}
```

---

## 10. Quick Testing with Windows PowerShell (`Invoke-RestMethod`)

Open PowerShell and set your URL and API key variables first:

```powershell
$BaseUrl = "http://localhost:3000"   # Or your deployed Render / App URL
$ApiKey  = "oli_live_your_api_key_here"
$Headers = @{
  "X-API-Key"    = $ApiKey
  "Content-Type" = "application/json"
}
```

### Test 1: Ingest a Call with Audio URL & Cost Breakdown
```powershell
$CallBody = @{
  callId         = "test-call-001"
  startedAt      = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  provider       = "vapi"
  customerName   = "Test Caller"
  phoneNumber    = "+15551234567"
  direction      = "inbound"
  aiAgent        = "Sara - AI Receptionist"
  duration       = 120
  outcome        = "answered"
  recordingUrl   = "https://storage.vapi.ai/recordings/test-call-001.wav"
  costBreakdown  = @{
    telephony = 0.02
    aiVoice   = 0.08
    llm       = 0.02
    other     = 0
  }
  tokens         = @{
    model            = "gpt-4o-mini"
    promptTokens     = 900
    completionTokens = 300
  }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "$BaseUrl/api/calls/ingest" -Method Post -Headers $Headers -Body $CallBody
```

### Test 2: Verify Idempotency (Send Same `callId` Again)
Running the exact command above a second time returns `"duplicate": true` and does **not** create a duplicate call or duplicate cost entries.

### Test 3: Log an OpenAI LLM Cost Item
```powershell
$CostBody = @{
  category      = "LLM APIs"
  provider      = "OpenAI"
  amount        = 0.05
  date          = (Get-Date).ToString("yyyy-MM-dd")
  description   = "Daily lead scoring batch"
  usageQuantity = 24000
  usageUnit     = "tokens"
  modelName     = "gpt-4o-mini"
} | ConvertTo-Json

Invoke-RestMethod -Uri "$BaseUrl/api/costs" -Method Post -Headers $Headers -Body $CostBody
```

---

## 11. Common Error Codes

| HTTP Status | Meaning | Common Cause & Fix |
| :--- | :--- | :--- |
| `400` | `Validation Error` | Missing required field (`phoneNumber`, `duration`), negative number, invalid `date`, or `recordingUrl` not starting with `http://` / `https://`. |
| `401` | `Unauthorized` | Missing or invalid `X-API-Key` header. |
| `403` | `Forbidden` | Your API key does not have the required scope (e.g., `calls:ingest` or `costs:ingest`). Generate a key with the needed scope in **Settings → API Keys**. |
| `404` | `Not Found` | Wrong endpoint path or record `:id` does not exist. |
| `429` | `Too Many Requests` | Triggered after 5 failed dashboard PIN login attempts (3-minute cooldown). |
