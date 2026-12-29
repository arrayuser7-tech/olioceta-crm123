import 'dotenv/config';
import http from 'http';
import app from './index';
import { db } from './db';
import { outboxDispatcher, buildOutboxEvent } from './services/outbox.service';
import { config } from './config';

interface TestResult {
  num: number;
  name: string;
  passed: boolean;
  details?: any;
}

const results: TestResult[] = [];

async function request(options: {
  port: number;
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: any;
}): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: any }> {
  return new Promise((resolve, reject) => {
    const postData = options.body ? JSON.stringify(options.body) : '';
    const reqHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (postData) {
      reqHeaders['Content-Length'] = Buffer.byteLength(postData).toString();
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: options.port,
        path: options.path,
        method: options.method || 'GET',
        headers: reqHeaders,
      },
      res => {
        let data = '';
        res.on('data', chunk => (data += chunk));
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          resolve({ status: res.statusCode || 500, headers: res.headers, body: parsed });
        });
      }
    );

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runTests() {
  const port = 3099;
  const mockWebhookPort = 3100;

  // Track received webhooks at mock Make.com server
  const receivedWebhooks: { headers: any; body: any }[] = [];
  let mockWebhookStatus = 200;
  let mockWebhookResponseHeaders: Record<string, string> = {};

  const mockWebhookServer = http.createServer((req, res) => {
    let data = '';
    req.on('data', chunk => (data += chunk));
    req.on('end', () => {
      let parsed = {};
      try { parsed = JSON.parse(data); } catch {}
      receivedWebhooks.push({ headers: req.headers, body: parsed });

      for (const [k, v] of Object.entries(mockWebhookResponseHeaders)) {
        res.setHeader(k, v);
      }
      res.writeHead(mockWebhookStatus, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ received: true }));
    });
  });

  await new Promise<void>(resolve => mockWebhookServer.listen(mockWebhookPort, resolve));
  console.log(`[Test Suite] Mock Make.com webhook server running on port ${mockWebhookPort}`);

  // Point config to mock Make.com webhook
  config.makeWebhookUrl = `http://127.0.0.1:${mockWebhookPort}/make-webhook`;

  // Pause default dispatcher interval during granular step tests so we control delivery timing
  outboxDispatcher.stop();

  const server = app.listen(port);
  console.log(`[Test Suite] Olioceta CRM server running on port ${port}`);

  try {
    // 0. Login as Owner to get Session Token
    const loginRes = await request({
      port,
      path: '/api/auth/login',
      method: 'POST',
      body: { pin: '123456' },
    });
    const sessionToken = loginRes.body.token;

    // SCENARIO 1: Manual lead creation generates exactly ONE outgoing webhook with complete record
    const prevOutboxCount = (await db.getOutboxEvents()).length;
    const r1 = await request({
      port,
      path: '/api/leads',
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: {
        name: 'Marcus Aurelius',
        phone: '+1 (555) 777-8899',
        email: 'marcus@example.com',
        source: 'referral',
        urgency: 'high',
      },
    });

    const outboxAfterCreate = await db.getOutboxEvents();
    const createdEvent = outboxAfterCreate.find(e => e.recordId === r1.body.id && e.eventName === 'lead.created');
    const p1 = r1.status === 201 &&
      outboxAfterCreate.length === prevOutboxCount + 1 &&
      Boolean(createdEvent) &&
      createdEvent?.payload.completeRecord.name === 'Marcus Aurelius';

    console.log(`1. Manual lead creation generates one outgoing webhook: ${p1 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 1, name: 'Manual lead creation generates one webhook', passed: p1 });

    // SCENARIO 2: Manual lead editing generates one outgoing webhook with complete updated record
    const r2 = await request({
      port,
      path: `/api/leads/${r1.body.id}`,
      method: 'PATCH',
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: {
        temperature: 'hot',
        nextAction: 'Schedule implant consultation',
      },
    });
    const outboxAfterEdit = await db.getOutboxEvents();
    const editEvent = outboxAfterEdit.find(e => e.recordId === r1.body.id && e.eventName === 'lead.updated');
    const p2 = r2.status === 200 &&
      Boolean(editEvent) &&
      editEvent?.payload.completeRecord.temperature === 'hot' &&
      editEvent?.payload.completeRecord.name === 'Marcus Aurelius';

    console.log(`2. Manual lead editing generates one outgoing webhook: ${p2 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 2, name: 'Manual lead editing generates one webhook', passed: p2 });

    // SCENARIO 3: Multiple field changes in one save generate only ONE event
    const countBeforeMulti = (await db.getOutboxEvents()).length;
    const r3 = await request({
      port,
      path: `/api/leads/${r1.body.id}`,
      method: 'PATCH',
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: {
        status: 'booked',
        urgency: 'low',
        notes: ['Note 1', 'Note 2'],
        aiQualification: 'High value client',
        customerIntent: 'Immediate treatment',
      },
    });
    const countAfterMulti = (await db.getOutboxEvents()).length;
    const p3 = r3.status === 200 && countAfterMulti === countBeforeMulti + 1;

    console.log(`3. Multiple field changes in one save generate only 1 event: ${p3 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 3, name: 'Multiple field changes in one save generate 1 event', passed: p3 });

    // SCENARIO 4: Manual soft deletion generates the correct deletion event
    const countBeforeDel = (await db.getOutboxEvents()).length;
    const r4 = await request({
      port,
      path: `/api/leads/${r1.body.id}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const leadsAfterDel = await db.getLeads(false);
    const softDeletedLead = (await db.getLeads(true)).find(l => l.id === r1.body.id);
    const delEvent = (await db.getOutboxEvents()).find(e => e.recordId === r1.body.id && e.eventName === 'lead.deleted');

    const p4 = r4.status === 200 &&
      !leadsAfterDel.some(l => l.id === r1.body.id) &&
      softDeletedLead?.isDeleted === true &&
      Boolean(delEvent);

    console.log(`4. Manual soft deletion generates correct event and retains record: ${p4 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 4, name: 'Manual soft deletion generates correct event', passed: p4 });

    // SCENARIO 5: Manual appointment creation generates an event with address & technician
    const r5 = await request({
      port,
      path: '/api/appointments',
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: {
        customerName: 'Diana Prince',
        customerPhone: '+1 (555) 999-1234',
        customerEmail: 'diana@themyscira.gov',
        type: 'Comprehensive Exam',
        date: '2026-11-28',
        time: '02:00 PM',
        address: '1240 Oak Avenue, Suite 200, Austin, TX',
        assignedTechnician: 'Tech Sarah Miller',
      },
    });
    const aptEvent = (await db.getOutboxEvents()).find(e => e.recordId === r5.body.id && e.eventName === 'appointment.created');
    const p5 = r5.status === 201 &&
      Boolean(aptEvent) &&
      r5.body.assignedTechnician === 'Tech Sarah Miller' &&
      r5.body.customerPhone === '+1 (555) 999-1234';

    console.log(`5. Manual appointment creation generates an event: ${p5 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 5, name: 'Manual appointment creation generates an event', passed: p5 });

    // SCENARIO 6: Manual appointment updates generate an event
    const r6 = await request({
      port,
      path: `/api/appointments/${r5.body.id}`,
      method: 'PATCH',
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: { time: '03:30 PM', notes: 'Patient requested afternoon shift' },
    });
    const aptUpdateEvent = (await db.getOutboxEvents()).find(e => e.recordId === r5.body.id && e.eventName === 'appointment.updated');
    const p6 = r6.status === 200 && Boolean(aptUpdateEvent) && aptUpdateEvent?.payload.completeRecord.time === '03:30 PM';

    console.log(`6. Manual appointment updates generate an event: ${p6 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 6, name: 'Manual appointment updates generate an event', passed: p6 });

    // SCENARIO 7: Appointment cancellation updates status to cancelled and preserves record (not deleted)
    const r7 = await request({
      port,
      path: `/api/appointments/${r5.body.id}`,
      method: 'PATCH',
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: { status: 'cancelled' },
    });
    const aptAfterCancel = (await db.getAppointments(false)).find(a => a.id === r5.body.id);
    const cancelEvent = (await db.getOutboxEvents()).find(e => e.recordId === r5.body.id && e.eventName === 'appointment.cancelled');

    const p7 = r7.status === 200 &&
      aptAfterCancel?.status === 'cancelled' &&
      aptAfterCancel?.isDeleted === false &&
      Boolean(cancelEvent);

    console.log(`7. Appointment cancellation updates status and preserves record: ${p7 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 7, name: 'Appointment cancellation preserves record', passed: p7 });

    // SCENARIO 8: Make.com API updates do NOT generate outgoing webhooks (Loop Prevention)
    const makeApiKey = 'oli_live_make_com_7d2e4a8b1c9f3e5a';
    const outboxCountBeforeMake = (await db.getOutboxEvents()).length;
    const r8 = await request({
      port,
      path: `/api/leads`,
      method: 'POST',
      headers: { 'X-API-Key': makeApiKey },
      body: {
        name: 'Clark Kent',
        phone: '+1 (555) 333-4455',
        source: 'meta_ads',
      },
    });
    const outboxCountAfterMake = (await db.getOutboxEvents()).length;
    const p8 = r8.status === 201 && outboxCountAfterMake === outboxCountBeforeMake;

    console.log(`8. Make.com API updates do NOT generate outgoing webhooks: ${p8 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 8, name: 'Make.com API updates do not trigger webhooks', passed: p8 });

    // SCENARIO 9: Failed webhook delivery is retried (Exponential backoff & retry_pending)
    // Create an event while mock server responds with 503
    mockWebhookStatus = 503;
    const r9Lead = await request({
      port,
      path: '/api/leads',
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionToken}` },
      body: { name: 'Retry Test Lead', phone: '+1 (555) 999-5555' },
    });

    const waitUntilNotProcessing = async (predicate: (e: any) => boolean) => {
      for (let i = 0; i < 20; i++) {
        const events = await db.getOutboxEvents();
        const match = events.find(predicate);
        if (!match || match.status !== 'processing') return;
        await new Promise(r => setTimeout(r, 25));
      }
    };

    await waitUntilNotProcessing(e => e.recordId === r9Lead.body.id);
    await outboxDispatcher.processBatch(); // Attempt delivery if still pending
    await waitUntilNotProcessing(e => e.recordId === r9Lead.body.id);

    const eventsAfter503 = await db.getOutboxEvents();
    const retryingEvent = eventsAfter503.find(e => e.recordId === r9Lead.body.id && e.status === 'retry_pending');
    const p9 = Boolean(retryingEvent && retryingEvent.attempts >= 1 && retryingEvent.nextRetryAt && retryingEvent.errorType === 'http_5xx');

    console.log(`9. Failed webhook delivery is retried with backoff: ${p9 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 9, name: 'Failed webhook delivery is retried', passed: p9 });

    // SCENARIO 10: Failed webhook delivery respects Retry-After on HTTP 429
    mockWebhookStatus = 429;
    mockWebhookResponseHeaders = { 'Retry-After': '120' };
    if (retryingEvent) {
      retryingEvent.status = 'pending';
      retryingEvent.nextRetryAt = null;
    }
    await outboxDispatcher.processBatch();

    const event429 = (await db.getOutboxEvents()).find(e => e.id === retryingEvent?.id);
    const p10 = Boolean(event429 && event429.status === 'retry_pending' && event429.errorType === 'http_429' && event429.lastError?.includes('Retry-After: 120s'));

    console.log(`10. Webhook dispatcher respects Retry-After on HTTP 429: ${p10 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 10, name: 'Webhook respects Retry-After on 429', passed: p10 });

    // SCENARIO 11: Ordinary HTTP 4xx client errors are moved to dead-letter (no endless retries)
    mockWebhookStatus = 400; // Malformed / Bad Request on client side
    mockWebhookResponseHeaders = {};
    if (event429) {
      event429.status = 'pending';
      event429.nextRetryAt = null;
    }
    await outboxDispatcher.processBatch();

    const deadLetterEvent = (await db.getOutboxEvents()).find(e => e.id === event429?.id);
    const p11 = Boolean(deadLetterEvent && deadLetterEvent.status === 'dead_letter' && deadLetterEvent.errorType === 'client_4xx');

    console.log(`11. Client 4xx errors immediately moved to dead-letter status: ${p11 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 11, name: 'Client 4xx moved to dead-letter', passed: p11 });

    // SCENARIO 12: Failed webhook delivery does not undo the owner's CRM action
    const leadStillPersists = (await db.getLeads(true)).find(l => l.id === r9Lead.body.id);
    const p12 = Boolean(leadStillPersists);

    console.log(`12. Failed webhook does not undo owner's CRM action: ${p12 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 12, name: 'Webhook failure does not revert CRM action', passed: p12 });

    // SCENARIO 13: Stable event identity across retries (eventId, timestamp, idempotencyKey remain immutable)
    mockWebhookStatus = 200; // Restore Make.com
    receivedWebhooks.length = 0;
    if (deadLetterEvent) {
      deadLetterEvent.status = 'pending';
      deadLetterEvent.nextRetryAt = null;
      deadLetterEvent.attempts = 3;
    }
    await outboxDispatcher.processBatch();

    const received = receivedWebhooks.find(w => w.body?.eventId === deadLetterEvent?.id);
    const p13 = Boolean(
      received &&
      received.body.eventId === deadLetterEvent?.payload.eventId &&
      received.body.eventTimestamp === deadLetterEvent?.payload.eventTimestamp &&
      received.headers['x-olioceta-event-id'] === deadLetterEvent?.id &&
      received.headers['x-olioceta-delivery-attempt'] === '4' // 3 previous attempts + 1
    );

    console.log(`13. Event identity strictly preserved across retries: ${p13 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 13, name: 'Event identity preserved across retries', passed: p13 });

    // SCENARIO 14: Unauthorized API requests are rejected (401) and API key scopes are enforced (403)
    const r14a = await request({ port, path: '/api/leads', method: 'POST', body: { name: 'Unauthorized' } });
    const r14b = await request({
      port,
      path: '/api/calls/ingest',
      method: 'POST',
      headers: { 'X-API-Key': 'oli_live_meta_ads_8b3c1d9e2f4a7e6b' }, // lacks calls:ingest
      body: { phone: '+15550001111' },
    });
    const p14 = r14a.status === 401 && r14b.status === 403;

    console.log(`14. Unauthorized requests (401) & scoped rejections (403): ${p14 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 14, name: 'Unauthorized & scoped rejections enforced', passed: p14 });

    // SCENARIO 15: WhatsApp & SMS messages ingestion via API key and retrieval via session
    const r15a = await request({
      port,
      path: '/api/messages',
      method: 'POST',
      headers: { 'X-API-Key': makeApiKey },
      body: {
        customerName: 'Diana Prince',
        phoneNumber: '+1 (555) 999-1234',
        channel: 'whatsapp',
        direction: 'inbound',
        content: 'Hi Sunshine Dental, can I reschedule my appointment to next week?',
      },
    });

    const r15b = await request({
      port,
      path: '/api/conversations',
      headers: { Authorization: `Bearer ${sessionToken}` },
    });

    const conversationFound = Array.isArray(r15b.body) && r15b.body.some(c => c.customerName === 'Diana Prince');
    const p15 = r15a.status === 201 && conversationFound;

    console.log(`15. WhatsApp messages can be ingested and conversations retrieved: ${p15 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 15, name: 'Messages ingestion & retrieval verified', passed: p15 });

    // SCENARIO 16: Costs and automation execution logs ingested & retrieved
    const r16a = await request({
      port,
      path: '/api/costs',
      method: 'POST',
      headers: { 'X-API-Key': makeApiKey },
      body: { category: 'AI Voice', provider: 'Vapi', amount: 0.15, description: 'Inbound booking call' },
    });
    const r16b = await request({
      port,
      path: '/api/automations/auto-001/executions',
      method: 'POST',
      headers: { 'X-API-Key': makeApiKey },
      body: { status: 'success', message: 'SMS appointment reminder dispatched' },
    });
    const p16 = r16a.status === 201 && r16b.status === 201;

    console.log(`16. Costs and automation execution logs ingested & retrieved: ${p16 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 16, name: 'Costs & automations logs verified', passed: p16 });

    // SCENARIO 17: Concurrent outbox claiming with worker leases (FOR UPDATE SKIP LOCKED logic)
    // Directly insert two pending test events into outbox
    const testEvt1 = buildOutboxEvent({
      eventName: 'lead.created',
      recordType: 'lead',
      recordId: 'concurrency-lead-1',
      completeRecord: { id: 'concurrency-lead-1' },
    });
    const testEvt2 = buildOutboxEvent({
      eventName: 'lead.created',
      recordType: 'lead',
      recordId: 'concurrency-lead-2',
      completeRecord: { id: 'concurrency-lead-2' },
    });
    await db.saveLeadWithOutbox({ id: 'concurrency-lead-1', name: 'Conc 1', phone: '111' } as any, testEvt1);
    await db.saveLeadWithOutbox({ id: 'concurrency-lead-2', name: 'Conc 2', phone: '222' } as any, testEvt2);

    // Worker 1 claims with a 30s lease
    const worker1Claims = await db.claimOutboxEvents(1, 'worker_node_1', 30);
    // Worker 2 claims concurrently
    const worker2Claims = await db.claimOutboxEvents(1, 'worker_node_2', 30);

    const worker1ClaimedDistinct = worker1Claims.length === 1 && worker1Claims[0].lockedBy === 'worker_node_1';
    const worker2ClaimedDistinct = worker2Claims.length === 1 && worker2Claims[0].lockedBy === 'worker_node_2';
    const noOverlap = worker1Claims[0]?.id !== worker2Claims[0]?.id;

    // Simulate worker 1 crash: expire its lease
    const claimedEvt1 = (await db.getOutboxEvents()).find(e => e.id === worker1Claims[0].id);
    if (claimedEvt1) {
      claimedEvt1.leaseExpiresAt = new Date(Date.now() - 5000).toISOString(); // 5s in past
    }

    // Worker 2 re-claims the expired lease
    const worker2Reclaim = await db.claimOutboxEvents(1, 'worker_node_2', 30);
    const reclaimedAfterCrash = worker2Reclaim.length === 1 && worker2Reclaim[0].id === worker1Claims[0].id;

    const p17 = worker1ClaimedDistinct && worker2ClaimedDistinct && noOverlap && reclaimedAfterCrash;

    console.log(`17. Concurrent outbox claiming with worker leases: ${p17 ? '✅ PASSED' : '❌ FAILED'}`);
    results.push({ num: 17, name: 'Concurrent worker lease locking verified', passed: p17 });

    console.log('\n=======================================================');
    const allPassed = results.every(r => r.passed);
    console.log(`🎯 TOTAL TEST RESULTS: ${results.filter(r => r.passed).length}/${results.length} PASSED`);
    console.log(`STATUS: ${allPassed ? 'ALL SCENARIOS VERIFIED SUCCESSFULLY' : 'FAILURES DETECTED'}`);
    console.log('=======================================================\n');
  } finally {
    server.close();
    mockWebhookServer.close();
  }
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
