# Invoice Tracker

A small full-stack web app for freelancers and very small businesses to record invoices, log simulated payments, and see what each client still owes. Built for COP 5818 (Full Stack Development for FinTech).

## Purpose

Partial payments make it easy to lose track of who owes what. Invoice Tracker keeps one record of every invoice and payment, and calculates balances from those stored records so totals stay consistent.

## Essential features

1. **Clients:** add a client and list clients.
2. **Create invoice:** choose a client, enter description, amount, issue date, and due date.
3. **Record payment:** log a simulated payment against an invoice. The server rejects a payment larger than the remaining balance.
4. **Invoice list with status:** each invoice shows amount, total paid, balance, and a status (Unpaid, Partially paid, Paid) derived from its payments.
5. **Summary:** total invoiced, total paid, total unpaid, and unpaid balance per client.

**Example:** a $600.00 invoice with a $200.00 payment shows a $400.00 balance and the status "Partially paid".

Optional (only after the essentials are tested): overdue highlighting, status filter, CSV export.

## Tech stack

- Frontend: HTML, CSS, JavaScript
- Backend: Node.js, Express
- Database: SQLite (file-backed)

Money is stored as integer cents to avoid rounding errors. All data is fictional and in one currency (USD).

## Planned API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/clients | List clients |
| POST | /api/clients | Add a client |
| GET | /api/invoices | List invoices with paid, balance, status |
| POST | /api/invoices | Create an invoice |
| GET | /api/invoices/:id | Invoice detail with payments |
| POST | /api/invoices/:id/payments | Record a payment |
| GET | /api/summary | Totals and unpaid balance per client |

## Planned database

- `clients` (id, name)
- `invoices` (id, client_id, description, amount_cents, issue_date, due_date)
- `payments` (id, invoice_id, amount_cents, paid_date)

## Member responsibilities

| Member | Responsibilities |
| --- | --- |
| Eduardo Salcedo (solo) | Frontend, backend API, database schema, testing, documentation, and self-review of all pull requests |

## Workflow

Tasks are tracked as GitHub Issues. Each task uses a short feature branch, meaningful commit messages, and a pull request that is self-reviewed against its issue before merging into `main`.

## Setup, run, and testing

_To be completed as the project is built._

```bash
# Planned (update once the code exists)
npm install
npm start
```

## Sample data

_To be added (fictional clients, invoices, and payments)._

## Known limitations

_To be added. Out of scope by design: user accounts, real payments or bank connections, multiple currencies, tax calculation, email or PDF generation, deployment._
