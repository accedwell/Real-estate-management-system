// Shared helpers: HTML escaping, badges, icons, dates, passwords, validation.
const crypto = require("crypto");
const PATHS = require("./icon-paths");

const TZ = "Africa/Johannesburg";

/** Escapes text for safe output inside HTML content or quoted attributes. */
function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escapes a value, falling back to a placeholder when it is null or blank. */
function escOr(value, fallback) {
  if (value === null || value === undefined || String(value).trim() === "") return esc(fallback);
  return esc(value);
}

/** CSS classes for a status/priority badge, e.g. "Available" -> "badge badge-available". */
function badge(status) {
  if (!status) return "badge";
  return "badge badge-" + String(status).trim().toLowerCase().replace(/[^a-z]/g, "");
}

/** Picks a stock photo for a property card so listings look consistent. */
function propertyImage(type, id) {
  const houses = ["images/feature-listings.jpg", "images/hero.jpg", "images/login-bg.jpg", "images/signup-bg.jpg"];
  const t = (type || "").toLowerCase();
  if (t === "apartment" || t === "condo") return id % 2 === 0 ? "images/feature-tenants.jpg" : "images/cta-bg.jpg";
  if (t === "office") return "images/dashboard-bg.jpg";
  return houses[Math.abs(id) % houses.length];
}

/** First letter of a name for the avatar bubble. */
function initial(name) {
  if (!name || !String(name).trim()) return "U";
  return esc(String(name).trim().substring(0, 1).toUpperCase());
}

/** An inline Lucide SVG icon. */
function icon(name, cssClass) {
  const paths = PATHS[name] || PATHS.x;
  return (
    '<svg class="' + (cssClass || "i") + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"' +
    ' stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' +
    ' aria-hidden="true" focusable="false">' + paths + "</svg>"
  );
}

/** The REMS brand mark. onDark = gold tile (default), otherwise navy tile. */
function logo(onDark = true) {
  const id = onDark ? "remsLogoGold" : "remsLogoNavy";
  const tile = onDark ? "url(#" + id + ")" : "#0b1b2b";
  const mark = onDark ? "#0b1b2b" : "url(#" + id + ")";
  return (
    '<svg class="brand-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" role="img" aria-label="REMS logo">' +
    '<defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="40" y2="40">' +
    '<stop offset="0" stop-color="#ecd08f"/><stop offset="1" stop-color="#b48a35"/></linearGradient></defs>' +
    '<rect width="40" height="40" rx="11" fill="' + tile + '"/>' +
    '<g fill="none" stroke="' + mark + '" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M10.5 31V17.6L20 9.6l9.5 8"/>' +
    '<path d="M16 31V20.4h5.4a3.7 3.7 0 0 1 0 7.4H16"/>' +
    '<path d="M21.6 27.8 26.4 31"/></g></svg>'
  );
}

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E" +
  "%3Crect width='40' height='40' rx='11' fill='%23c9a24a'/%3E" +
  "%3Cg fill='none' stroke='%230b1b2b' stroke-width='3.6' stroke-linecap='round' stroke-linejoin='round'%3E" +
  "%3Cpath d='M10.5 31V17.6L20 9.6l9.5 8'/%3E%3Cpath d='M16 31V20.4h5.4a3.7 3.7 0 0 1 0 7.4H16'/%3E" +
  "%3Cpath d='M21.6 27.8 26.4 31'/%3E%3C/g%3E%3C/svg%3E";

/** Today's date in South Africa as YYYY-MM-DD. */
function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Current hour (0-23) in South Africa. */
function hourNow() {
  return parseInt(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date()), 10) % 24;
}

/** e.g. "Fri, 27 Nov 2026" */
function longDate() {
  const parts = {};
  for (const p of new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).formatToParts(new Date()))
    parts[p.type] = p.value;
  return `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year}`;
}

function year() {
  return today().substring(0, 4);
}

/** True for a real calendar date in YYYY-MM-DD form. */
function isDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().startsWith(s);
}

/** SHA-256 of the UTF-8 password, exactly as the Java version stored it. */
function hashPassword(password) {
  return crypto.createHash("sha256").update(String(password), "utf8").digest();
}

function trim(s) {
  return s === null || s === undefined ? "" : String(s).trim();
}

function parseIntOr(s, fallback) {
  if (s === null || s === undefined) return fallback;
  const t = String(s).trim();
  return /^-?\d+$/.test(t) ? parseInt(t, 10) : fallback;
}

function oneOf(value, allowed) {
  return value !== null && value !== undefined && allowed.includes(value);
}

const ROLES = ["Owner", "Tenant", "Agent", "Manager", "Maintenance", "Admin"];

/** Shared validation for every account form. Returns an error message or null. */
function validateUser(name, role, email, phone) {
  if (!name || name.length > 100) return "Full name is required (maximum 100 characters).";
  if (!oneOf(role, ROLES)) return "Please choose a valid role.";
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 100) return "Please enter a valid email address.";
  if (phone && !/^[+0-9 ()-]{7,20}$/.test(phone)) return "Phone number may contain digits, spaces, +, - and brackets (7-20 characters).";
  return null;
}

/** "R 12 345" style money, no decimals. */
function rands(amount) {
  return "R " + Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

module.exports = {
  esc, escOr, badge, propertyImage, initial, icon, logo, FAVICON,
  today, hourNow, longDate, year, isDate, hashPassword, trim, parseIntOr, oneOf, ROLES, validateUser, rands, TZ,
};
