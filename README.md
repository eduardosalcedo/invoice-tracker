# Invoice Tracker

A small full-stack web app for freelancers and very small businesses to record invoices, log simulated payments, and see what each client still owes. Built for COP 5818 (Full Stack Development for FinTech). Solo project by Eduardo Salcedo.

## Essential features
1. Clients: add and list clients.
2. Create invoice: client, description, amount, issue date, due date.
3. Record payment: simulated payment against an invoice; the server rejects a payment larger than the remaining balance.
4. Invoice list with paid amount, balance, and status (Unpaid, Partially paid, Paid) derived from stored payments.
5. Summary: total invoiced, total paid, total unpaid, and unpaid balance per client.

Optional features (overdue highlighting, status filter, CSV export) are not implemented.

## Money handling
All amounts are stored as integer cents (for example $600.00 is 60000). The browser converts typed dollars to cents using string parsing (no floating point), and the server accepts only positive integers up to 100,000,000 cents ($1,000,000.00). Balances and status are calculated from stored payment rows each time; nothing is rounded because no division or percentage is used. One currency (USD), fictional data only.

## Prerequisites
Node.js 22 or later (tested with 22 and 24.18.0) and npm.

## Install and run
```
npm install
npm run reset-db     # creates invoice-tracker.db and loads the sample data
npm start            # http://localhost:3000
```
Set `PORT` to use another port. Set `DB_FILE` to use another database file. If you skip `reset-db`, `npm start` creates an empty database.

## Sample data (npm run reset-db)
| Invoice | Client | Description | Amount | Paid | Balance | Status |
|---|---|---|---|---|---|---|
| 1 | Acme Design | Website redesign | $600.00 | $200.00 | $400.00 | Partially paid |
| 2 | Acme Design | Logo package | $250.00 | $250.00 | $0.00 | Paid |
| 3 | Blue Studio | Brand photos | $300.00 | $0.00 | $300.00 | Unpaid |

Expected summary: invoiced $1,150.00; paid $450.00; unpaid $700.00; Acme Design $400.00; Blue Studio $300.00.

## API
| Method | Path | Purpose |
|---|---|---|
| GET | /api/clients | List clients |
| POST | /api/clients | Add a client |
| GET | /api/invoices | List invoices with paid, balance, status |
| POST | /api/invoices | Create an invoice |
| GET | /api/invoices/:id | Invoice detail with payments |
| POST | /api/invoices/:id/payments | Record a payment |
| GET | /api/summary | Totals and unpaid balance per client |

Errors return `{"error":"message"}` with 400 (invalid input), 404 (missing record), or 409 (duplicate client name).

## Database (SQLite, file-backed)
- clients(id PK, name UNIQUE NOT NULL)
- invoices(id PK, client_id FK to clients.id, description, amount_cents > 0, issue_date, due_date)
- payments(id PK, invoice_id FK to invoices.id, amount_cents > 0, paid_date)

Schema: `schema.sql`. Foreign keys are enforced with `PRAGMA foreign_keys = ON`.

## Testing
Automated API checks (uses a temporary database, does not touch yours):
```
npm test
```
Manual browser tests and expected results: see `TESTING.md`. To repeat them from a clean state, run `npm run reset-db` and then `npm start`.

## Project structure
`server.js` (Express API), `db.js` (SQLite helpers), `schema.sql`, `seed.js`, `test.js`, `public/` (HTML, CSS, JavaScript).

## Known limitations
- No user accounts, real payments, multiple currencies, tax, email, or PDF (out of scope by design).
- Payments cannot be edited or deleted, and invoices cannot be edited; mistakes require resetting the database.
- Tests are manual plus an API script; there is no automated browser testing.
- Local use only; not deployed.

## Troubleshooting
If `npm start` fails with "Could not locate the bindings file", npm blocked the install script that downloads the compiled `sqlite3` binary (newer npm versions require scripts to be approved).
Fix:
npm install-scripts approve sqlite3
npm rebuild sqlite3
Then run:
`npm start` again.
