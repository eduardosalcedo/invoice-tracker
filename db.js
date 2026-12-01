const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'invoice-tracker.db');
const db = new sqlite3.Database(DB_FILE);

const run = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.run(sql, params, function (err) {
      err ? reject(err) : resolve({ lastID: this.lastID, changes: this.changes });
    })
  );
const all = (sql, params = []) =>
  new Promise((resolve, reject) => db.all(sql, params, (e, r) => (e ? reject(e) : resolve(r))));
const get = (sql, params = []) =>
  new Promise((resolve, reject) => db.get(sql, params, (e, r) => (e ? reject(e) : resolve(r))));
const exec = (sql) =>
  new Promise((resolve, reject) => db.exec(sql, (e) => (e ? reject(e) : resolve())));

// Creates tables if they do not exist. Existing data is kept.
async function init() {
  await run('PRAGMA foreign_keys = ON');
  await exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
}

module.exports = { db, run, all, get, exec, init, DB_FILE };
