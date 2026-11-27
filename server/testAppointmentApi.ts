/**
 * Quick integration test for the appointment-creation endpoint.
 * Spins up the Express server on a random port and fires several
 * POST /api/appointments scenarios to verify lead-resolution logic.
 */
import express from 'express';
import http from 'http';
import { db } from './db';

// We need to import the routes after db is ready
import appointmentsRoutes from './routes/appointments.routes';
import leadsRoutes from './routes/leads.routes';

const app = express();
app.use(express.json());

app.use('/api', appointmentsRoutes);
app.use('/api', leadsRoutes);

// Master admin API key from local seed data
const API_KEY = 'oli_live_admin_master_9e1f3a5b7c8d2e4a';

async function runTests() {
  const PORT = 3199;
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(PORT, resolve));
  const base = `http://localhost:${PORT}`;
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (e: any) {
      console.error(`  ❌ ${name}: ${e.message}`);
      failed++;
    }
  }

  function assert(cond: boolean, msg: string) {
    if (!cond) throw new Error(msg);
  }

  async function post(url: string, body: any) {
    const res = await fetch(`${base}${url}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
      },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  }

  async function get(url: string) {
    const res = await fetch(`${base}${url}`, {
      headers: { 'X-API-Key': API_KEY },
    });
    return { status: res.status, data: await res.json() };
  }

  console.log('\n🧪  Appointment API – Lead Resolution Tests\n');

  // Test 1: Create appointment with NO leadId → should auto-create a lead
  await test('Auto-creates a lead when no leadId is provided', async () => {
    const { status, data } = await post('/api/appointments', {
      customerName: 'John AutoLead',
      customerPhone: '+1-555-0001',
      customerEmail: 'john.autolead@test.com',
      date: '2026-12-01',
      time: '10:00',
      type: 'Whitening',
    });
    assert(status === 201, `Expected 201, got ${status}: ${JSON.stringify(data)}`);
    assert(!!data.leadId, `leadId should be set, got: ${data.leadId}`);
    assert(data.leadId.startsWith('lead-'), `leadId should start with "lead-", got: ${data.leadId}`);

    // Verify lead was actually created
    const leads = await db.getLeads(true);
    const found = leads.find(l => l.id === data.leadId);
    assert(!!found, `Lead ${data.leadId} should exist in DB`);
    assert(found!.name === 'John AutoLead', `Lead name mismatch`);
  });

  // Test 2: Create appointment with existing lead's phone (no leadId) → should reuse
  await test('Reuses existing lead matched by phone', async () => {
    const { status, data } = await post('/api/appointments', {
      customerName: 'John AutoLead',
      customerPhone: '+1-555-0001',
      date: '2026-12-02',
      time: '11:00',
    });
    assert(status === 201, `Expected 201, got ${status}`);
    // Should reuse the lead created in test 1
    const leads = await db.getLeads(true);
    const matching = leads.filter(l => l.phone === '+1-555-0001');
    assert(matching.length === 1, `Should have exactly 1 lead with that phone, got ${matching.length}`);
    assert(data.leadId === matching[0].id, `Should reuse existing lead`);
  });

  // Test 3: Create appointment with invalid leadId → should return 400
  await test('Rejects invalid leadId that does not exist', async () => {
    const { status, data } = await post('/api/appointments', {
      customerName: 'Bad Lead',
      leadId: 'lead-does-not-exist-999',
      date: '2026-12-03',
      time: '12:00',
    });
    assert(status === 400, `Expected 400, got ${status}: ${JSON.stringify(data)}`);
    assert(data.error === 'Invalid leadId', `Error should be "Invalid leadId"`);
  });

  // Test 4: Create appointment with valid leadId → should work
  await test('Accepts valid existing leadId', async () => {
    // First, grab the lead we created earlier
    const leads = await db.getLeads(true);
    const existing = leads[0];

    const { status, data } = await post('/api/appointments', {
      customerName: existing.name,
      leadId: existing.id,
      date: '2026-12-04',
      time: '14:00',
    });
    assert(status === 201, `Expected 201, got ${status}: ${JSON.stringify(data)}`);
    assert(data.leadId === existing.id, `leadId should match`);
  });

  // Test 5: Create appointment with invalid leadId but matching phone → falls back to phone match
  await test('Falls back to phone match when leadId is invalid but phone matches', async () => {
    const { status, data } = await post('/api/appointments', {
      customerName: 'John AutoLead',
      leadId: 'lead-nonexistent-xyz',
      customerPhone: '+1-555-0001',
      date: '2026-12-05',
      time: '15:00',
    });
    assert(status === 201, `Expected 201, got ${status}: ${JSON.stringify(data)}`);
    const leads = await db.getLeads(true);
    const byPhone = leads.find(l => l.phone === '+1-555-0001');
    assert(data.leadId === byPhone!.id, `Should fall back to phone-matched lead`);
  });

  console.log(`\n📊  Results: ${passed} passed, ${failed} failed\n`);

  server.close();
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Test runner error:', err);
  process.exit(1);
});
