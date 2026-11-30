// Login sessions as a signed, HttpOnly cookie (serverless functions keep no memory
// between requests, so the session travels with the browser, protected by an HMAC).
const crypto = require("crypto");

const COOKIE = "rems_session";
const IDLE_MS = 30 * 60 * 1000; // 30 minutes without activity logs you out (as before)

function secret() {
  const s = process.env.SESSION_SECRET || process.env.REMS_SESSION_SECRET;
  if (s) return s;
  // Fallback: derive a stable secret from the database URL so sessions still work
  // without extra setup. Setting SESSION_SECRET is recommended.
  const base = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.REMS_DB_URL || "rems-local-dev";
  return crypto.createHash("sha256").update("rems-session:" + base).digest("hex");
}

function sign(data) {
  return crypto.createHmac("sha256", secret()).update(data).digest("base64url");
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!(k in out)) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function read(req) {
  const raw = parseCookies(req.headers.cookie)[COOKIE];
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot < 0) return null;
  const data = raw.slice(0, dot);
  const mac = raw.slice(dot + 1);
  const expected = sign(data);
  if (mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const s = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!s || typeof s.exp !== "number" || s.exp < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

function isHttps(req) {
  return req.secure || (req.headers["x-forwarded-proto"] || "").split(",")[0] === "https";
}

function write(req, res, session) {
  const body = Object.assign({}, session, { exp: Date.now() + IDLE_MS });
  const data = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const value = data + "." + sign(data);
  res.append(
    "Set-Cookie",
    `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${IDLE_MS / 1000}` + (isHttps(req) ? "; Secure" : "")
  );
}

function clear(req, res) {
  res.append("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` + (isHttps(req) ? "; Secure" : ""));
}

/** Express middleware: req.session = { userID, role, name, email } or null; renews the idle timer. */
function middleware(req, res, next) {
  const s = read(req);
  req.session = s ? { userID: s.userID, role: s.role, name: s.name, email: s.email } : null;
  if (req.session) write(req, res, req.session);
  next();
}

/** Starts a session for the user (on login) or updates it (e.g. name change). */
function save(req, res, session) {
  req.session = session;
  // Replace any renewal cookie already queued for this response.
  const existing = res.getHeader("Set-Cookie");
  if (existing) {
    const list = (Array.isArray(existing) ? existing : [existing]).filter((c) => !c.startsWith(COOKIE + "="));
    res.removeHeader("Set-Cookie");
    if (list.length) res.setHeader("Set-Cookie", list);
  }
  write(req, res, session);
}

function destroy(req, res) {
  req.session = null;
  res.removeHeader("Set-Cookie");
  clear(req, res);
}

module.exports = { middleware, save, destroy };
