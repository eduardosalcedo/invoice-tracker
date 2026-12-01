# Manual test plan: Invoice Tracker

Setup for every run: `npm run reset-db`, then `npm start`, then open http://localhost:3000. Sample data is described in README.md. Expected results were written from the sample data and hand arithmetic before running. Fill in Actual, Pass/Fail, and Evidence while running each test.

`npm test` repeats the API-level checks automatically (T1 to T7) as a second source of evidence.

| ID | Category | Input or action | Expected result | Actual result | Pass / Fail | Evidence |
|---|---|---|---|---|---|---|
| T1 | Full workflow (browser, API, database) | Clients: add "Test Client". Invoices: create "Test job", $600.00, issue 2026-12-01, due 2026-12-31. Open it and record $200.00. | Success messages appear. Invoice shows paid $200.00, balance $400.00, status Partially paid. | Invoice shows paid $200.00, balance $400.00, status Partially paid. | Pass | Screenshot 1 |
| T2 | Financial result | Open Summary using only the reset sample data (before T1). Check by hand: 600 + 250 + 300 = 1,150 invoiced; 200 + 250 = 450 paid; 1,150 - 450 = 700 unpaid; Acme 600 - 200 + 250 - 250 = 400; Blue 300. | Invoiced $1,150.00; paid $450.00; unpaid $700.00; Acme Design $400.00; Blue Studio $300.00. | Invoiced $1,150.00; paid $450.00; unpaid $700.00; Acme Design $400.00; Blue Studio $300.00. | Pass | Screenshot 2 |
| T3 | Required field empty | Clients: submit with a blank name. Invoices: submit with an empty description. | Error message shown (name required / description required); no record added. | Error messages shown. | Pass | Screenshot 3-1 & 3-2 & 3-3 |
| T4 | Invalid value | On invoice 1 (balance $400.00), record $500.00, then 0, then -5, then "abc". | Each is rejected with a clear message; payment history is unchanged. $500.00 message states the remaining balance. | Error messages shown and balanced remains unchanged. | Pass | Screenshot 4-1 & 4-2 & 4-3 |
| T5 | Boundary | On invoice 1, record $400.01, then $400.00. | $400.01 is rejected (exceeds balance by one cent). $400.00 is accepted because it equals the balance: balance $0.00, status Paid. | $400.01 is rejected (exceeds balance by one cent). $400.00 is accepted because it equals the balance: balance $0.00, status Paid. | Pass | Screenshot 5-1 & 5-2 |
| T6 | Missing record | Open http://localhost:3000/#/invoices/999. Also `curl -X POST localhost:3000/api/invoices/999/payments -H "Content-Type: application/json" -d '{"amount_cents":100}'`. | "Invoice not found." shown; API returns 404. | 'Invoice not found' message; no 404 message. | Pass | Screenshot 6-1 & 6-2 |
| T7 | Persistence | After T1 to T5, note the Summary, stop the server (Ctrl+C), run `npm start`, reload Summary and Invoices. | Same clients, invoices, payments and the same totals as before the restart. | No changes to previous history - persistence obtained. | Pass. | Screenshot 7 |
| T8 | Empty result | Run `DB_FILE=empty.db npm start` (new empty database) and open Clients, Invoices, Summary. | Each screen shows an empty-state message instead of a blank page; Invoices says to add a client first. | Empty db. | Pass | Screenshot 8 |
