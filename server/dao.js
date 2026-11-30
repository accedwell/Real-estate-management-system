// Data access: the same SQL as the Java DAOs (UserDAO, PropertyDAO, TenantDAO,
// ApplicationDAO, MaintenanceRequestDAO, ReportDAO), using $1-style parameters.
const { q, one, run } = require("./db");
const { hashPassword, today } = require("./util");

// ------------------------------------------------------------------ users
const users = {
  async authenticate(email, password) {
    return one("SELECT * FROM Users WHERE LOWER(email)=LOWER($1) AND passwordHash=$2", [
      (email || "").trim(),
      hashPassword(password),
    ]);
  },
  add(u) {
    return run("INSERT INTO Users (name, role, email, phone, passwordHash) VALUES ($1,$2,$3,$4,$5)", [
      u.name, u.role, u.email, u.phone, u.passwordHash,
    ]);
  },
  all() {
    return q("SELECT * FROM Users ORDER BY userID");
  },
  remove(id) {
    return run("DELETE FROM Users WHERE userID=$1", [id]);
  },
  byId(id) {
    return one("SELECT * FROM Users WHERE userID=$1", [id]);
  },
  update(u) {
    return run("UPDATE Users SET name=$1, role=$2, email=$3, phone=$4 WHERE userID=$5", [
      u.name, u.role, u.email, u.phone, u.userID,
    ]);
  },
  byRole(role) {
    return q("SELECT * FROM Users WHERE role=$1 ORDER BY name", [role]);
  },
  async emailExists(email) {
    return (await q("SELECT 1 FROM Users WHERE LOWER(email) = LOWER($1)", [(email || "").trim()])).length > 0;
  },
  updatePassword(id, hash) {
    return run("UPDATE Users SET passwordHash=$1 WHERE userID=$2", [hash, id]);
  },
};

// ------------------------------------------------------------------ properties
const SELECT_WITH_OWNER = "SELECT p.*, u.name AS ownerName FROM Properties p LEFT JOIN Users u ON p.ownerID = u.userID";

const properties = {
  byOwner(ownerID) {
    return q(SELECT_WITH_OWNER + " WHERE p.ownerID = $1 ORDER BY p.propertyID", [ownerID]);
  },
  updateStatus(id, status) {
    return run("UPDATE Properties SET status=$1 WHERE propertyID=$2", [status, id]);
  },
  add(p) {
    return run("INSERT INTO Properties (ownerID, address, type, size, rooms, status) VALUES ($1,$2,$3,$4,$5,$6)", [
      p.ownerID, p.address, p.type, p.size, p.rooms, p.status,
    ]);
  },
  all() {
    return q(SELECT_WITH_OWNER + " ORDER BY p.propertyID");
  },
  byId(id) {
    return one(SELECT_WITH_OWNER + " WHERE p.propertyID=$1", [id]);
  },
  owners() {
    return q("SELECT DISTINCT u.userID, u.name, u.email, u.phone, u.role FROM Users u WHERE u.role = 'Owner'");
  },
  rentedBy(userID) {
    return q(SELECT_WITH_OWNER + " JOIN Tenants t ON p.propertyID = t.propertyID WHERE t.userID = $1 ORDER BY p.propertyID", [userID]);
  },
  update(p) {
    return run("UPDATE Properties SET ownerID=$1, address=$2, type=$3, size=$4, rooms=$5, status=$6 WHERE propertyID=$7", [
      p.ownerID, p.address, p.type, p.size, p.rooms, p.status, p.propertyID,
    ]);
  },
  remove(id) {
    return run("DELETE FROM Properties WHERE propertyID = $1", [id]);
  },
};

// ------------------------------------------------------------------ tenants (leases)
const tenants = {
  add(t) {
    return run("INSERT INTO Tenants (userID, propertyID, leaseStart, leaseEnd) VALUES ($1,$2,$3,$4)", [
      t.userID, t.propertyID, t.leaseStart, t.leaseEnd || null,
    ]);
  },
  remove(id) {
    return run("DELETE FROM Tenants WHERE tenantID=$1", [id]);
  },
  byId(id) {
    return one("SELECT * FROM Tenants WHERE tenantID=$1", [id]);
  },
  update(t) {
    return run("UPDATE Tenants SET userID=$1, propertyID=$2, leaseStart=$3, leaseEnd=$4 WHERE tenantID=$5", [
      t.userID, t.propertyID, t.leaseStart, t.leaseEnd || null, t.tenantID,
    ]);
  },
  /** Leases with tenant name and property address, newest first (optionally one tenant user). */
  async details(userID) {
    const rows = await q(
      "SELECT t.tenantID, t.userID, t.propertyID, t.leaseStart, t.leaseEnd, u.name AS tenantName, u.email, p.address " +
        "FROM Tenants t JOIN Users u ON t.userID = u.userID JOIN Properties p ON t.propertyID = p.propertyID" +
        (userID != null ? " WHERE t.userID = $1" : "") +
        " ORDER BY t.tenantID DESC",
      userID != null ? [userID] : []
    );
    const now = today();
    return rows.map((r) => ({
      ...r,
      leaseEnd: r.leaseEnd || "",
      status: !r.leaseEnd || r.leaseEnd >= now ? "Active" : "Ended",
    }));
  },
  /**
   * Records a departure: closes open lease(s) on the property today. A lease that has not
   * started yet is closed on its start date (an end date may never be before the start).
   * Returns the number of leases closed.
   */
  endLease(userID, propertyID) {
    return run(
      "UPDATE Tenants SET leaseEnd = GREATEST(leaseStart, $3::date) " +
        "WHERE userID = $1 AND propertyID = $2 AND (leaseEnd IS NULL OR leaseEnd > GREATEST(leaseStart, $3::date))",
      [userID, propertyID, today()]
    );
  },
};

// ------------------------------------------------------------------ applications
const applications = {
  add(a) {
    return run("INSERT INTO Applications (tenantID, propertyID, date, status) VALUES ($1,$2,$3,$4)", [
      a.tenantID, a.propertyID, a.date, a.status,
    ]);
  },
  updateStatus(id, status) {
    return run("UPDATE Applications SET status=$1 WHERE applicationID=$2", [status, id]);
  },
  remove(id) {
    return run("DELETE FROM Applications WHERE applicationID=$1", [id]);
  },
  byId(id) {
    return one("SELECT * FROM Applications WHERE applicationID=$1", [id]);
  },
  update(a) {
    return run("UPDATE Applications SET tenantID=$1, propertyID=$2, date=$3, status=$4 WHERE applicationID=$5", [
      a.tenantID, a.propertyID, a.date, a.status, a.applicationID,
    ]);
  },
  /** Applications with applicant name and property address (optionally one tenant). */
  details(tenantUserID) {
    return q(
      "SELECT a.*, u.name AS applicantName, p.address, p.type FROM Applications a JOIN Users u ON a.tenantID = u.userID " +
        "JOIN Properties p ON a.propertyID = p.propertyID" +
        (tenantUserID != null ? " WHERE a.tenantID = $1" : "") +
        " ORDER BY a.date DESC, a.applicationID DESC",
      tenantUserID != null ? [tenantUserID] : []
    );
  },
};

// ------------------------------------------------------------------ maintenance
const maintenance = {
  add(m) {
    return run(
      "INSERT INTO MaintenanceRequests (tenantID, propertyID, description, priority, status, cost, resolutionNotes) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [m.tenantID, m.propertyID, m.description, m.priority, m.status, m.cost, m.resolutionNotes]
    );
  },
  remove(id) {
    return run("DELETE FROM MaintenanceRequests WHERE requestID=$1", [id]);
  },
  async byId(id) {
    const r = await one("SELECT * FROM MaintenanceRequests WHERE requestID=$1", [id]);
    if (r) r.cost = Number(r.cost || 0);
    return r;
  },
  update(m) {
    return run(
      "UPDATE MaintenanceRequests SET tenantID=$1, propertyID=$2, description=$3, priority=$4, status=$5, cost=$6, resolutionNotes=$7 WHERE requestID=$8",
      [m.tenantID, m.propertyID, m.description, m.priority, m.status, m.cost, m.resolutionNotes, m.requestID]
    );
  },
  /** Requests with tenant name and address (optionally only one tenant user's leases). */
  async details(userID) {
    const rows = await q(
      "SELECT m.*, u.name AS tenantName, p.address FROM MaintenanceRequests m " +
        "JOIN Tenants t ON m.tenantID = t.tenantID JOIN Users u ON t.userID = u.userID " +
        "JOIN Properties p ON m.propertyID = p.propertyID" +
        (userID != null ? " WHERE t.userID = $1" : "") +
        " ORDER BY CASE m.status WHEN 'Pending' THEN 0 WHEN 'InProgress' THEN 1 ELSE 2 END, " +
        "CASE m.priority WHEN 'High' THEN 0 WHEN 'Medium' THEN 1 ELSE 2 END, m.requestID DESC",
      userID != null ? [userID] : []
    );
    return rows.map((r) => ({ ...r, cost: Number(r.cost || 0).toFixed(2) }));
  },
};

// ------------------------------------------------------------------ reports
const reports = {
  add(r) {
    return run("INSERT INTO Reports (type, generatedBy, date, filePath) VALUES ($1,$2,$3,$4)", [
      r.type, r.generatedBy, r.date, r.filePath,
    ]);
  },
  update(r) {
    return run("UPDATE Reports SET type=$1, generatedBy=$2, date=$3, filePath=$4 WHERE reportID=$5", [
      r.type, r.generatedBy, r.date, r.filePath, r.reportID,
    ]);
  },
  remove(id) {
    return run("DELETE FROM Reports WHERE reportID=$1", [id]);
  },
  byId(id) {
    return one("SELECT * FROM Reports WHERE reportID=$1", [id]);
  },
  all() {
    return q("SELECT * FROM Reports ORDER BY reportID");
  },
  async summary() {
    const r = await one(
      "SELECT (SELECT COUNT(*) FROM Properties) AS \"totalProperties\", (SELECT COUNT(*) FROM Tenants) AS \"activeLeases\", " +
        "(SELECT COUNT(*) FROM MaintenanceRequests WHERE status != 'Resolved') AS \"openMaintenance\", " +
        "(SELECT COUNT(*) FROM Applications WHERE status = 'Pending') AS \"pendingApps\""
    );
    return r || { totalProperties: 0, activeLeases: 0, openMaintenance: 0, pendingApps: 0 };
  },
  tenantLeases(startDate, endDate) {
    const filter = startDate && endDate;
    return q(
      "SELECT u.name AS tenantName, p.address, t.leaseStart, t.leaseEnd FROM Tenants t " +
        "JOIN Users u ON t.userID = u.userID JOIN Properties p ON t.propertyID = p.propertyID WHERE 1=1" +
        (filter ? " AND t.leaseStart >= $1 AND t.leaseEnd <= $2" : ""),
      filter ? [startDate, endDate] : []
    );
  },
  applications(status) {
    const filter = status && status.toUpperCase() !== "ALL";
    return q(
      "SELECT u.name AS applicantName, p.address, a.date, a.status FROM Applications a " +
        "JOIN Users u ON a.tenantID = u.userID JOIN Properties p ON a.propertyID = p.propertyID WHERE 1=1" +
        (filter ? " AND a.status = $1" : ""),
      filter ? [status] : []
    );
  },
  maintenance(userID, role, status, priority) {
    if (!status || !status.trim() || status === "null") status = "ALL";
    if (!priority || !priority.trim() || priority === "null") priority = "ALL";
    let sql =
      "SELECT p.address, u.name AS tenantName, m.description, m.priority, m.cost, m.status FROM MaintenanceRequests m " +
      "JOIN Properties p ON m.propertyID = p.propertyID JOIN Tenants t ON m.tenantID = t.tenantID " +
      "JOIN Users u ON t.userID = u.userID WHERE 1=1";
    const params = [];
    if (status.toUpperCase() !== "ALL") { params.push(status); sql += " AND m.status = $" + params.length; }
    if (priority.toUpperCase() !== "ALL") { params.push(priority); sql += " AND m.priority = $" + params.length; }
    if ((role || "").toLowerCase() === "owner") { params.push(userID); sql += " AND p.ownerID = $" + params.length; }
    return q(sql, params);
  },
};

module.exports = { users, properties, tenants, applications, maintenance, reports };
