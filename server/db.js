// PostgreSQL access (Neon on Vercel, any PostgreSQL locally).
//
// Connection string, first one set wins:
//   DATABASE_URL, POSTGRES_URL (set automatically by the Vercel + Neon integration),
//   REMS_DB_URL, or the local default postgresql://postgres:123456@localhost:5432/RealEstateManagementSystem
const { Pool, types } = require("pg");
const schemaSql = require("./schema");
const { hashPassword } = require("./util");

// DATE columns as plain "YYYY-MM-DD" strings (no time-zone shifting), counts as numbers.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(20, (v) => parseInt(v, 10));

const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.REMS_DB_URL ||
  "postgresql://postgres:123456@localhost:5432/RealEstateManagementSystem";

const isLocal = /@(localhost|127\.0\.0\.1|db|postgres)[:/]/.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: isLocal || /sslmode=disable/.test(connectionString) ? false : { rejectUnauthorized: false },
  max: 3, // serverless: keep few connections per instance
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
  statement_timeout: 30000,
  query_timeout: 30000,
});
pool.on("error", (err) => console.error("REMS: idle database client error:", err.message));

// PostgreSQL folds unquoted column names to lower case; map them back to the
// camelCase names the views use (e.g. userid -> userID).
const NAMES = {};
for (const n of [
  "userID", "passwordHash", "propertyID", "ownerID", "ownerName", "tenantID", "leaseStart", "leaseEnd",
  "applicationID", "applicantName", "requestID", "resolutionNotes", "reportID", "generatedBy", "filePath",
  "tenantName",
]) NAMES[n.toLowerCase()] = n;

function camel(row) {
  const out = {};
  for (const k of Object.keys(row)) out[NAMES[k] || k] = row[k];
  return out;
}

let ready = null;

/** Creates the tables and demo data the first time the app meets an empty database. */
function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      const r = await pool.query(
        "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND LOWER(table_name) = 'users'"
      );
      if (r.rowCount > 0) return;
      console.log("REMS: empty database detected; creating tables and demo data...");
      await pool.query(schemaSql);
      const adminPassword = process.env.REMS_ADMIN_PASSWORD;
      if (adminPassword && adminPassword.length >= 6) {
        await pool.query("UPDATE Users SET passwordHash = $1 WHERE LOWER(email) = 'admin@rems.co.za'", [
          hashPassword(adminPassword),
        ]);
        console.log("REMS: administrator password set from REMS_ADMIN_PASSWORD.");
      }
      console.log("REMS: database ready.");
    })().catch((e) => {
      ready = null; // try again on the next request
      throw e;
    });
  }
  return ready;
}

/** Runs a query and returns camelCase rows. */
async function q(sql, params) {
  await ensureSchema();
  const r = await pool.query(sql, params);
  return r.rows.map(camel);
}

async function one(sql, params) {
  const rows = await q(sql, params);
  return rows[0] || null;
}

/** Runs an INSERT/UPDATE/DELETE and returns the number of rows changed. */
async function run(sql, params) {
  await ensureSchema();
  const r = await pool.query(sql, params);
  return r.rowCount;
}

async function ping() {
  await pool.query("SELECT 1");
}

module.exports = { q, one, run, ping, ensureSchema, pool };
