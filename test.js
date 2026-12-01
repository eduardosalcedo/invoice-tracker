// API checks against a temporary database. Expected values are written by hand
// from the fictional sample data, not copied from application output.
// Usage: npm test
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DB = path.join(os.tmpdir(), `invoice-test-${process.pid}.db`);
const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const env = { ...process.env, DB_FILE: DB, PORT: String(PORT) };
let server;
let failures = 0;

function startServer() {
  server = spawn('node', ['server.js'], { env, stdio: 'ignore' });
  return new Promise(async (resolve, reject) => {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(BASE + '/api/health')).ok) return resolve(); } catch (e) { /* wait */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    reject(new Error('Server did not start'));
  });
}
function stopServer() {
  return new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
}
const call = async (method, p, body) => {
  const res = await fetch(BASE + p, {
    method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};
function check(id, label, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${id}  ${label}${cond ? '' : '  -> ' + detail}`);
  if (!cond) failures++;
}

(async () => {
  execFileSync('node', ['seed.js'], { env, stdio: 'ignore' });
  await startServer();

  // T2: financial result from seed data
  let r = await call('GET', '/api/summary');
  const acme = r.body.by_client.find((c) => c.client_name === 'Acme Design');
  const blue = r.body.by_client.find((c) => c.client_name === 'Blue Studio');
  check('T2', 'summary totals 115000 / 45000 / 70000, Acme 40000, Blue 30000',
    r.body.invoiced_cents === 115000 && r.body.paid_cents === 45000 && r.body.unpaid_cents === 70000 &&
    acme.unpaid_cents === 40000 && blue.unpaid_cents === 30000, JSON.stringify(r.body));

  r = await call('GET', '/api/invoices');
  const st = r.body.map((i) => i.status).join(',');
  check('T2', 'statuses Partially paid, Paid, Unpaid', st === 'Partially paid,Paid,Unpaid', st);

  // T1: full workflow via API
  r = await call('POST', '/api/clients', { name: 'Test Client' });
  check('T1', 'add client returns 201', r.status === 201, r.status);
  const cid = r.body.id;
  r = await call('POST', '/api/invoices', { client_id: cid, description: 'Test job', amount_cents: 60000, issue_date: '2026-12-01', due_date: '2026-12-31' });
  check('T1', 'create $600.00 invoice returns 201, Unpaid', r.status === 201 && r.body.status === 'Unpaid', JSON.stringify(r.body));
  const iid = r.body.id;
  r = await call('POST', `/api/invoices/${iid}/payments`, { amount_cents: 20000, paid_date: '2026-12-01' });
  check('T1', '$200 payment gives balance 40000, Partially paid', r.status === 201 && r.body.balance_cents === 40000 && r.body.status === 'Partially paid', JSON.stringify(r.body));

  // T3: empty field
  r = await call('POST', '/api/clients', { name: '   ' });
  check('T3', 'blank client name rejected (400)', r.status === 400, r.status);
  r = await call('POST', '/api/invoices', { client_id: cid, description: '', amount_cents: 1000, issue_date: '2026-12-01', due_date: '2026-12-31' });
  check('T3', 'empty description rejected (400)', r.status === 400, r.status);

  // T4: invalid values (no row added)
  for (const bad of [0, -500, '20', 1.5]) {
    r = await call('POST', `/api/invoices/${iid}/payments`, { amount_cents: bad });
    check('T4', `payment ${JSON.stringify(bad)} rejected (400)`, r.status === 400, r.status);
  }
  r = await call('POST', `/api/invoices/${iid}/payments`, { amount_cents: 50000 });
  check('T4', '$500 payment on $400 balance rejected (400)', r.status === 400, r.status);
  r = await call('GET', `/api/invoices/${iid}`);
  check('T4', 'rejected payments added no rows (1 payment)', r.body.payments.length === 1, r.body.payments.length);
  r = await call('POST', '/api/invoices', { client_id: cid, description: 'x', amount_cents: 1000, issue_date: '2026-12-31', due_date: '2026-12-01' });
  check('T4', 'due date before issue date rejected (400)', r.status === 400, r.status);

  // T5: boundary
  r = await call('POST', `/api/invoices/${iid}/payments`, { amount_cents: 40001 });
  check('T5', 'one cent over balance rejected (400)', r.status === 400, r.status);
  r = await call('POST', `/api/invoices/${iid}/payments`, { amount_cents: 40000 });
  check('T5', 'payment exactly equal to balance accepted, Paid, balance 0', r.status === 201 && r.body.status === 'Paid' && r.body.balance_cents === 0, JSON.stringify(r.body));

  // T6: missing record
  r = await call('POST', '/api/invoices/999/payments', { amount_cents: 100 });
  check('T6', 'payment to invoice 999 returns 404', r.status === 404, r.status);
  r = await call('GET', '/api/invoices/999');
  check('T6', 'GET invoice 999 returns 404', r.status === 404, r.status);
  r = await call('POST', '/api/invoices', { client_id: 999, description: 'x', amount_cents: 1000, issue_date: '2026-12-01', due_date: '2026-12-31' });
  check('T6', 'invoice for missing client returns 404', r.status === 404, r.status);

  // T7: persistence across restart
  const before = JSON.stringify((await call('GET', '/api/summary')).body);
  await stopServer();
  await startServer();
  const after = JSON.stringify((await call('GET', '/api/summary')).body);
  check('T7', 'summary identical after restart', before === after, before + ' vs ' + after);
  r = await call('GET', '/api/clients');
  check('T7', 'clients still present after restart (3)', r.body.length === 3, r.body.length);

  await stopServer();
  for (const f of [DB, DB + '-journal']) if (fs.existsSync(f)) fs.unlinkSync(f);
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); if (server) server.kill(); process.exit(1); });
