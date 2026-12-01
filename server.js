const express = require('express');
const path = require('path');
const { run, all, get, init } = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const isPosInt = (n) => Number.isInteger(n) && n > 0;
const MAX_CENTS = 100000000; // $1,000,000.00 upper limit per amount

function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

// Status is derived from stored payments, never stored.
function statusOf(amount, paid) {
  if (paid <= 0) return 'Unpaid';
  return paid < amount ? 'Partially paid' : 'Paid';
}

const INVOICE_SELECT = `
  SELECT i.id, i.client_id, c.name AS client_name, i.description, i.amount_cents,
         i.issue_date, i.due_date,
         COALESCE((SELECT SUM(p.amount_cents) FROM payments p WHERE p.invoice_id = i.id), 0) AS paid_cents
  FROM invoices i JOIN clients c ON c.id = i.client_id`;

function shape(row) {
  const balance = row.amount_cents - row.paid_cents;
  return { ...row, balance_cents: balance, status: statusOf(row.amount_cents, row.paid_cents) };
}

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/clients', wrap(async (req, res) => {
  res.json(await all('SELECT id, name FROM clients ORDER BY name'));
}));

app.post('/api/clients', wrap(async (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return bad(res, 'Client name is required.');
  if (name.length > 100) return bad(res, 'Client name must be 100 characters or fewer.');
  const dup = await get('SELECT id FROM clients WHERE name = ? COLLATE NOCASE', [name]);
  if (dup) return bad(res, 'A client with that name already exists.', 409);
  const r = await run('INSERT INTO clients (name) VALUES (?)', [name]);
  res.status(201).json({ id: r.lastID, name });
}));

app.get('/api/invoices', wrap(async (req, res) => {
  const rows = await all(INVOICE_SELECT + ' ORDER BY i.id');
  res.json(rows.map(shape));
}));

app.post('/api/invoices', wrap(async (req, res) => {
  const b = req.body || {};
  const description = typeof b.description === 'string' ? b.description.trim() : '';
  if (!description) return bad(res, 'Description is required.');
  if (description.length > 200) return bad(res, 'Description must be 200 characters or fewer.');
  if (!isPosInt(b.client_id)) return bad(res, 'Choose a client.');
  if (!isPosInt(b.amount_cents)) return bad(res, 'Amount must be a positive whole number of cents.');
  if (b.amount_cents > MAX_CENTS) return bad(res, 'Amount cannot exceed $1,000,000.00.');
  if (!validDate(b.issue_date)) return bad(res, 'Issue date is required (YYYY-MM-DD).');
  if (!validDate(b.due_date)) return bad(res, 'Due date is required (YYYY-MM-DD).');
  if (b.due_date < b.issue_date) return bad(res, 'Due date cannot be before the issue date.');
  const client = await get('SELECT id FROM clients WHERE id = ?', [b.client_id]);
  if (!client) return bad(res, 'Client not found.', 404);
  const r = await run(
    'INSERT INTO invoices (client_id, description, amount_cents, issue_date, due_date) VALUES (?,?,?,?,?)',
    [b.client_id, description, b.amount_cents, b.issue_date, b.due_date]
  );
  const row = await get(INVOICE_SELECT + ' WHERE i.id = ?', [r.lastID]);
  res.status(201).json(shape(row));
}));

async function invoiceDetail(id) {
  const row = await get(INVOICE_SELECT + ' WHERE i.id = ?', [id]);
  if (!row) return null;
  const payments = await all(
    'SELECT id, amount_cents, paid_date FROM payments WHERE invoice_id = ? ORDER BY paid_date, id',
    [id]
  );
  return { ...shape(row), payments };
}

app.get('/api/invoices/:id', wrap(async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return bad(res, 'Invalid invoice id.');
  const inv = await invoiceDetail(Number(req.params.id));
  if (!inv) return bad(res, 'Invoice not found.', 404);
  res.json(inv);
}));

app.post('/api/invoices/:id/payments', wrap(async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return bad(res, 'Invalid invoice id.');
  const id = Number(req.params.id);
  const inv = await get(INVOICE_SELECT + ' WHERE i.id = ?', [id]);
  if (!inv) return bad(res, 'Invoice not found.', 404);
  const b = req.body || {};
  if (!isPosInt(b.amount_cents)) return bad(res, 'Payment must be a positive whole number of cents.');
  const paidDate = b.paid_date === undefined || b.paid_date === '' ? today() : b.paid_date;
  if (!validDate(paidDate)) return bad(res, 'Payment date must be a valid date (YYYY-MM-DD).');
  const balance = inv.amount_cents - inv.paid_cents;
  if (b.amount_cents > balance) {
    return bad(res, `Payment exceeds the remaining balance of ${(balance / 100).toFixed(2)} dollars.`);
  }
  await run('INSERT INTO payments (invoice_id, amount_cents, paid_date) VALUES (?,?,?)', [
    id, b.amount_cents, paidDate,
  ]);
  res.status(201).json(await invoiceDetail(id));
}));

app.get('/api/summary', wrap(async (req, res) => {
  const invoices = (await all(INVOICE_SELECT + ' ORDER BY i.id')).map(shape);
  const totals = { invoiced_cents: 0, paid_cents: 0, unpaid_cents: 0 };
  const byClient = new Map();
  const clients = await all('SELECT id, name FROM clients ORDER BY name');
  clients.forEach((c) => byClient.set(c.id, { client_id: c.id, client_name: c.name, unpaid_cents: 0 }));
  for (const inv of invoices) {
    totals.invoiced_cents += inv.amount_cents;
    totals.paid_cents += inv.paid_cents;
    totals.unpaid_cents += inv.balance_cents;
    byClient.get(inv.client_id).unpaid_cents += inv.balance_cents;
  }
  res.json({ ...totals, by_client: [...byClient.values()] });
}));

app.use('/api', (req, res) => bad(res, 'Not found.', 404));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return bad(res, 'Request body is not valid JSON.');
  console.error(err);
  res.status(500).json({ error: 'Unexpected server error.' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  init().then(() =>
    app.listen(PORT, () => console.log(`Invoice Tracker running at http://localhost:${PORT}`))
  );
}
module.exports = { app, init };
