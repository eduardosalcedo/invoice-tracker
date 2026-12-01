// Resets the database to the fictional sample data used in the tests.
// Usage: npm run reset-db
const { run, init, DB_FILE } = require('./db');

(async () => {
  await init();
  await run('DELETE FROM payments');
  await run('DELETE FROM invoices');
  await run('DELETE FROM clients');
  await run("DELETE FROM sqlite_sequence WHERE name IN ('clients','invoices','payments')");

  await run("INSERT INTO clients (name) VALUES ('Acme Design'), ('Blue Studio')");
  await run(
    `INSERT INTO invoices (client_id, description, amount_cents, issue_date, due_date) VALUES
     (1, 'Website redesign', 60000, '2026-11-01', '2026-12-01'),
     (1, 'Logo package', 25000, '2026-11-05', '2026-12-05'),
     (2, 'Brand photos', 30000, '2026-11-10', '2026-12-10')`
  );
  await run(
    `INSERT INTO payments (invoice_id, amount_cents, paid_date) VALUES
     (1, 20000, '2026-11-15'),
     (2, 25000, '2026-11-20')`
  );
  console.log('Database reset with sample data: ' + DB_FILE);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
