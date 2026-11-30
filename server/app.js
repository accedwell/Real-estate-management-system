// REMS web app (Express). Same URLs, pages, rules and access control as the Java
// servlet version, so every link and form works unchanged.
const express = require("express");
const session = require("./session");
const dao = require("./dao");
const db = require("./db");
const { appPage } = require("./layout");
const { tablePdf } = require("./pdf");
const U = require("./util");
const { trim, parseIntOr, oneOf, isDate, today, hashPassword, validateUser } = U;

const V = {
  pub: require("./views/public"),
  dash: require("./views/dashboard"),
  prop: require("./views/properties"),
  ten: require("./views/tenants"),
  app: require("./views/applications"),
  mnt: require("./views/maintenance"),
  rep: require("./views/reports"),
  usr: require("./views/users"),
};

const APP_JS = `<script src="js/app.js"></script>`;

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);
app.use(express.urlencoded({ extended: false, limit: "100kb" }));
app.use(session.middleware);

/** Wraps async route handlers so errors reach the error page. */
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const enc = encodeURIComponent;
const go = (res, url) => res.redirect(302, url);
const page = async (req, res, title, body, opts) => res.type("html").send(await appPage(req, title, body, opts));
/** request.getParameter(): form body first, then the query string. */
const P = (req, name) => {
  const v = req.body && req.body[name] !== undefined ? req.body[name] : req.query[name];
  return v === undefined || v === null ? null : String(Array.isArray(v) ? v[0] : v);
};
const ci = (a, b) => a != null && b != null && String(a).toLowerCase() === String(b).toLowerCase();
const isStaff = (role) => role === "Admin" || role === "Manager" || role === "Agent";

// ------------------------------------------------------------------ health (never touches the DB unless ?db=1)
app.get("/health", h(async (req, res) => {
  res.set("Cache-Control", "no-store").type("text/plain");
  if (req.query.db === undefined) return res.send("ok");
  try {
    await db.ping();
    await db.ensureSchema();
    res.send("ok\ndatabase: ok");
  } catch (e) {
    res.status(503).send("ok\ndatabase: unavailable (" + (e.code || e.name || "error") + ")");
  }
}));

// ------------------------------------------------------------------ access control (AuthFilter)
const PUBLIC = new Set(["/", "/index.jsp", "/index.html", "/Login.jsp", "/SignUp.jsp", "/LoginServlet", "/RegisterServlet", "/health"]);
const ADMIN_ONLY = new Set(["/UserServlet", "/AddUser.jsp", "/EditUser.jsp", "/signupclient.jsp", "/RegisterServletClient"]);
const REPORTS = new Set(["/Reports.jsp", "/ReportServlet", "/EditReport.jsp", "/summary_report.jsp", "/tenant_report.jsp",
  "/application_report.jsp", "/property_maintenance_report.jsp"]);
const STAFF = new Set(["/AddProperty.jsp", "/EditProperty.jsp", "/TenantForm.jsp", "/EditTenant.jsp", "/TenantServlet",
  "/assign_tenant.jsp", "/AssignTenantServlet", "/AddApplication.jsp", "/EditApplication.jsp", "/ApplicationList.jsp"]);

app.use((req, res, next) => {
  const path = req.path;
  if (PUBLIC.has(path) || path.startsWith("/css/") || path.startsWith("/images/") || path.startsWith("/js/") || path.endsWith(".ico")) {
    return next();
  }
  const role = req.session && req.session.role;
  if (!role) return go(res, "Login.jsp?info=" + enc("Please log in to continue."));

  const action = P(req, "action");
  const isPost = req.method === "POST";
  let allowed = true;
  if (ADMIN_ONLY.has(path)) {
    allowed = role === "Admin";
  } else if (REPORTS.has(path)) {
    if (role === "Owner") {
      // Owners only get the maintenance report, filtered to their own properties.
      allowed = (path === "/ReportServlet" || path === "/property_maintenance_report.jsp") &&
        ["maintenance", "exportcsv", "exporttxt", "exportpdf"].includes(String(action || "").toLowerCase());
    } else {
      allowed = role === "Admin" || role === "Manager";
    }
  } else if (STAFF.has(path)) {
    allowed = isStaff(role);
  } else if (path === "/ApplicationServlet") {
    if (role === "Tenant") allowed = ci(action, "myApplications") || (isPost && ci(action, "add"));
    else allowed = isStaff(role);
  } else if (path === "/PropertyServlet") {
    if (isPost || ci(action, "edit") || ci(action, "remove")) allowed = isStaff(role);
  } else if (path === "/MaintenanceRequestServlet") {
    if (ci(action, "edit") || ci(action, "update")) allowed = role === "Admin" || role === "Manager" || role === "Maintenance";
    else if (ci(action, "delete")) allowed = role === "Admin";
  } else if (path === "/TenantAddApplication.jsp" || path === "/TenantApplicationList.jsp") {
    allowed = role === "Tenant";
  }
  if (!allowed) return go(res, "Welcome.jsp?error=" + enc("You do not have permission to open that page."));

  // Protected pages are never cached, so "Back" after logout shows nothing.
  res.set({ "Cache-Control": "no-cache, no-store, must-revalidate", Pragma: "no-cache", Expires: "0" });
  next();
});

// ------------------------------------------------------------------ public pages
const landing = h(async (req, res) => {
  const featured = [];
  let total = 0;
  try {
    for (const p of await dao.properties.all()) {
      total++;
      if (p.status === "Available" && featured.length < 6) featured.push(p);
    }
  } catch { /* the section is simply hidden if the database is unavailable */ }
  res.type("html").send(V.pub.landing(featured, total));
});
app.get(["/", "/index.jsp"], landing);
app.get("/index.html", (req, res) => go(res, "index.jsp"));

app.get("/Login.jsp", (req, res) => (req.session ? go(res, "Welcome.jsp") : res.type("html").send(V.pub.login(req))));
app.get("/SignUp.jsp", (req, res) => (req.session ? go(res, "Welcome.jsp") : res.type("html").send(V.pub.signUp(req))));

app.get("/LoginServlet", (req, res) => go(res, "Login.jsp"));
app.post("/LoginServlet", h(async (req, res) => {
  const email = P(req, "username");
  const password = P(req, "password");
  if (!email || !email.trim() || !password) return go(res, "Login.jsp?error=" + enc("Please enter your email and password."));
  try {
    const user = await dao.users.authenticate(email, password);
    if (!user) {
      return go(res, "Login.jsp?error=" + enc("Invalid email or password. Please try again.") + "&email=" + enc(email.trim()));
    }
    session.save(req, res, { userID: user.userID, role: user.role, name: user.name, email: user.email });
    go(res, "Welcome.jsp");
  } catch (e) {
    console.error("Login failed:", e);
    go(res, "Login.jsp?error=" + enc("System error occurred. Please contact the administrator."));
  }
}));

app.get("/RegisterServlet", (req, res) => go(res, "SignUp.jsp"));
app.post("/RegisterServlet", h(async (req, res) => {
  const name = trim(P(req, "name"));
  const role = "Tenant"; // public sign-up always creates a Tenant
  const email = trim(P(req, "email")).toLowerCase();
  const phone = trim(P(req, "phone"));
  const password = P(req, "password");
  const confirm = P(req, "confirm");
  const back = (error) => go(res, "SignUp.jsp?error=" + enc(error) + "&name=" + enc(name) + "&email=" + enc(email) + "&phone=" + enc(phone) + "&role=" + enc(role));
  let error = validateUser(name, role, email, phone);
  if (!error && (!password || password.length < 6)) error = "Password must be at least 6 characters.";
  if (!error && confirm != null && confirm !== password) error = "The two passwords do not match.";
  try {
    if (!error && (await dao.users.emailExists(email))) error = "An account with this email already exists. Try logging in instead.";
    if (error) return back(error);
    await dao.users.add({ name, role, email, phone, passwordHash: hashPassword(password) });
    go(res, "Login.jsp?success=" + enc("Account created successfully! Please log in."));
  } catch (e) {
    back("Registration failed. Please try again later.");
  }
}));

app.all("/LogoutServlet", (req, res) => {
  session.destroy(req, res);
  go(res, "Login.jsp");
});

// ------------------------------------------------------------------ dashboard
app.get("/Welcome.jsp", h(async (req, res) => page(req, res, "Dashboard | REMS", await V.dash.render(req), { bodyClass: "app" })));

// ------------------------------------------------------------------ properties
const TYPES = ["House", "Apartment", "Condo", "Townhouse", "Office"];
const PSTATUSES = ["Available", "Rented", "Sold"];
const propList = (req, res, props, opts) => page(req, res, "Properties | REMS", V.prop.list(req, props, opts), { scripts: V.prop.LIST_SCRIPT });

app.get("/PropertyServlet", h(async (req, res) => {
  const action = P(req, "action");
  const id = (n) => parseIntOr(P(req, n), NaN);
  if (ci(action, "listOwners")) {
    return page(req, res, "Property Owners | REMS", V.prop.owners(req, await dao.properties.owners()));
  }
  if (ci(action, "viewByOwner")) {
    const ownerID = id("ownerID");
    if (isNaN(ownerID)) return go(res, "PropertyServlet?action=list");
    const owner = await dao.users.byId(ownerID);
    return propList(req, res, await dao.properties.byOwner(ownerID), { listTitle: owner ? owner.name + "'s Portfolio" : "Owner Portfolio" });
  }
  if (ci(action, "view")) {
    const pid = id("propertyID");
    if (isNaN(pid)) return go(res, "PropertyServlet?action=list");
    return page(req, res, "Property Details | REMS", V.prop.details(req, await dao.properties.byId(pid)));
  }
  if (ci(action, "add")) {
    return page(req, res, "Add Property | REMS", V.prop.addForm(req, null, await dao.users.byRole("Owner")));
  }
  if (ci(action, "edit")) {
    const pid = id("propertyID");
    if (isNaN(pid)) return go(res, "PropertyServlet?action=list");
    const pf = await dao.properties.byId(pid);
    if (!pf) return go(res, "PropertyServlet?action=list");
    return page(req, res, "Edit Property | REMS", V.prop.editForm(req, pf, await dao.users.byRole("Owner")));
  }
  if (ci(action, "remove")) {
    const pid = id("propertyID");
    if (isNaN(pid)) return go(res, "PropertyServlet?action=list");
    try {
      await dao.properties.remove(pid);
      return go(res, "PropertyServlet?action=list&success=" + enc("Property #" + pid + " was deleted."));
    } catch {
      return propList(req, res, await dao.properties.all(), {
        error: "Cannot delete Property #" + pid + " because leases, applications or maintenance records are linked to it.",
      });
    }
  }
  return propList(req, res, await dao.properties.all());
}));

app.post("/PropertyServlet", h(async (req, res) => {
  const action = P(req, "action");
  const isUpdate = ci(action, "update");
  const address = trim(P(req, "address"));
  const type = P(req, "type");
  const status = P(req, "status");
  const propertyID = parseIntOr(P(req, "propertyID"), 0);
  const ownerID = parseIntOr(P(req, "ownerID"), -1);
  const size = parseIntOr(P(req, "size"), -1);
  const rooms = parseIntOr(P(req, "rooms"), -1);
  let error = null;
  if (ownerID <= 0) error = "Please choose the property owner.";
  else if (!address || address.length > 255) error = "Address is required (maximum 255 characters).";
  else if (!oneOf(type, TYPES)) error = "Please choose a valid property type.";
  else if (size <= 0) error = "Size must be a positive number of square metres.";
  else if (rooms < 0 || rooms > 200) error = "Rooms must be between 0 and 200.";
  else if (!oneOf(status, PSTATUSES)) error = "Please choose a valid listing status.";
  const p = { propertyID, ownerID, address, type, size: Math.max(size, 0), rooms: Math.max(rooms, 0), status };
  if (error) {
    const owners = await dao.users.byRole("Owner");
    return isUpdate
      ? page(req, res, "Edit Property | REMS", V.prop.editForm(req, p, owners, error))
      : page(req, res, "Add Property | REMS", V.prop.addForm(req, p, owners, error));
  }
  let message;
  if (isUpdate) {
    await dao.properties.update(p);
    message = "Property #" + propertyID + " was updated.";
  } else {
    await dao.properties.add(p);
    message = "New property listed at " + address + ".";
  }
  go(res, "PropertyServlet?action=list&success=" + enc(message));
}));

app.all("/PropertyListServlet", h(async (req, res) => {
  const { role, userID } = req.session;
  if (role === "Owner") {
    return page(req, res, "My Owned Properties | REMS", V.prop.mine(req, await dao.properties.byOwner(userID), "My Owned Properties"));
  }
  if (role === "Tenant") {
    return page(req, res, "My Rented Homes | REMS", V.prop.mine(req, await dao.properties.rentedBy(userID), "My Rented Homes"));
  }
  return propList(req, res, await dao.properties.all());
}));

app.get("/AddProperty.jsp", h(async (req, res) => page(req, res, "Add Property | REMS", V.prop.addForm(req, null, await dao.users.byRole("Owner")))));
app.get(["/PropertyList.jsp", "/EditProperty.jsp", "/PropertyDetails.jsp"], (req, res) => go(res, "PropertyServlet?action=list"));
app.get("/MyProperty.jsp", (req, res) => go(res, "PropertyListServlet"));
app.get("/PropertyOwnerList.jsp", (req, res) => go(res, "PropertyServlet?action=listOwners"));

// ------------------------------------------------------------------ tenants & leases
const tenantList = async (req, res, error) =>
  page(req, res, "Tenants &amp; Leases | REMS", V.ten.list(req, await dao.tenants.details(null), error), { scripts: APP_JS });
const tenantForm = async (req, res, error) => {
  const [users, props] = await Promise.all([dao.users.byRole("Tenant"), dao.properties.all()]);
  return page(req, res, "Admit or Release Tenant | REMS", V.ten.form(req, users, props, error), { scripts: V.ten.FORM_SCRIPT });
};
const tenantEdit = async (req, res, t, error) => {
  const [users, props] = await Promise.all([dao.users.byRole("Tenant"), dao.properties.all()]);
  return page(req, res, "Edit Lease | REMS", V.ten.edit(req, t, users, props, error));
};

app.get("/TenantServlet", h(async (req, res) => {
  const action = P(req, "action");
  if (ci(action, "form")) return tenantForm(req, res);
  if (ci(action, "edit") || ci(action, "remove")) {
    const tid = parseIntOr(P(req, "tenantID"), NaN);
    if (isNaN(tid)) return go(res, "TenantServlet?action=list");
    if (ci(action, "edit")) {
      const t = await dao.tenants.byId(tid);
      if (!t) return tenantList(req, res, "Lease #" + tid + " was not found.");
      return tenantEdit(req, res, t);
    }
    try {
      await dao.tenants.remove(tid);
      return go(res, "TenantServlet?action=list&success=" + enc("Lease #" + tid + " was deleted."));
    } catch {
      return tenantList(req, res, "Cannot delete Lease #" + tid + ' because maintenance requests are linked to it. Use "Record departure" instead.');
    }
  }
  return tenantList(req, res);
}));

app.post("/TenantServlet", h(async (req, res) => {
  const action = P(req, "action");
  const isUpdate = ci(action, "update");
  const tenantID = parseIntOr(P(req, "tenantID"), 0);
  const userID = parseIntOr(P(req, "userID"), 0);
  const propertyID = parseIntOr(P(req, "propertyID"), 0);
  const back = async (error) => {
    if (isUpdate) {
      const t = await dao.tenants.byId(tenantID);
      if (!t) return go(res, "TenantServlet?action=list");
      return tenantEdit(req, res, t, error);
    }
    return tenantForm(req, res, error);
  };
  if (userID <= 0 || propertyID <= 0) return back("Please choose both a tenant and a property.");

  if (ci(action, "leave")) {
    const closed = await dao.tenants.endLease(userID, propertyID);
    if (closed === 0) return tenantForm(req, res, "That tenant has no active lease on the selected property.");
    await dao.properties.updateStatus(propertyID, "Available");
    return go(res, "TenantServlet?action=list&success=" + enc("Departure recorded. The property is available again."));
  }
  const leaseStart = P(req, "leaseStart");
  const endRaw = P(req, "leaseEnd");
  const leaseEnd = endRaw ? endRaw : null;
  if (!isDate(leaseStart) || (leaseEnd && !isDate(leaseEnd))) return back("Please enter a valid lease start date.");
  if (leaseEnd && leaseEnd < leaseStart) return back("The lease end date cannot be before the start date.");
  const t = { tenantID, userID, propertyID, leaseStart, leaseEnd };
  if (isUpdate) {
    await dao.tenants.update(t);
    return go(res, "TenantServlet?action=list&success=" + enc("Lease #" + tenantID + " was updated."));
  }
  await dao.tenants.add(t);
  await dao.properties.updateStatus(propertyID, "Rented");
  go(res, "TenantServlet?action=list&success=" + enc("Tenant admitted. The property is now marked as Rented."));
}));

app.get("/TenantForm.jsp", h((req, res) => tenantForm(req, res)));
app.get(["/TenantList.jsp", "/EditTenant.jsp"], (req, res) => go(res, "TenantServlet?action=list"));

const assignPage = (req, res, opts) => page(req, res, "Assign Lease | REMS", V.ten.assign(req, opts), { scripts: V.ten.ASSIGN_SCRIPT });
app.get(["/assign_tenant.jsp", "/AssignTenantServlet"], h((req, res) => assignPage(req, res)));
app.post("/AssignTenantServlet", h(async (req, res) => {
  const blank = (s) => s == null || !s.trim();
  const tid = P(req, "tenantID"), pid = P(req, "propertyID"), start = P(req, "leaseStart"), end = P(req, "leaseEnd"), notes = P(req, "notes");
  const fail = (error) => assignPage(req, res, { error });
  if (blank(tid) || blank(pid) || blank(start) || blank(end)) return fail("All fields (except notes) are required. ID and date fields cannot be empty.");
  const tenantID = parseIntOr(tid, NaN), propertyID = parseIntOr(pid, NaN);
  if (isNaN(tenantID) || isNaN(propertyID) || tenantID <= 0 || propertyID <= 0) return fail("Tenant ID and Property ID must be positive whole numbers, not text.");
  if (!isDate(start) || !isDate(end)) return fail("Please select valid lease dates.");
  if (end < start) return fail("The lease end date cannot be before the lease start date.");
  if (notes != null && notes.length > 100) return fail(`Lease notes are too long (${notes.length} characters). Maximum allowed is 100 characters.`);
  try {
    const user = await dao.users.byId(tenantID);
    if (!user || user.role !== "Tenant") return fail("User #" + tenantID + " does not exist or is not a Tenant.");
    const property = await dao.properties.byId(propertyID);
    if (!property) return fail("Property #" + propertyID + " does not exist.");
    await dao.tenants.add({ userID: tenantID, propertyID, leaseStart: start, leaseEnd: end });
    await dao.properties.updateStatus(propertyID, "Rented");
    return assignPage(req, res, { success: `${user.name} was assigned to ${property.address} (${start} to ${end}).` });
  } catch (e) {
    return fail("Could not save the lease: " + e.message);
  }
}));

// ------------------------------------------------------------------ applications
const ASTATUSES = ["Pending", "Approved", "Rejected"];
const appLists = () => Promise.all([dao.users.byRole("Tenant"), dao.properties.all()]);

app.get("/ApplicationServlet", h(async (req, res) => {
  const action = P(req, "action");
  const id = parseIntOr(P(req, "applicationID"), NaN);
  if (ci(action, "new")) {
    const [tenants, props] = await appLists();
    return page(req, res, "New Application | REMS", V.app.add(req, null, tenants, props), { scripts: APP_JS });
  }
  if (ci(action, "edit") || ci(action, "approve") || ci(action, "reject") || ci(action, "delete")) {
    if (isNaN(id)) return go(res, "ApplicationServlet?action=list");
    if (ci(action, "edit")) {
      const af = await dao.applications.byId(id);
      if (!af) return go(res, "ApplicationServlet?action=list");
      const [tenants, props] = await appLists();
      return page(req, res, "Edit Application | REMS", V.app.edit(req, af, tenants, props));
    }
    if (ci(action, "delete")) {
      await dao.applications.remove(id);
      return go(res, "ApplicationServlet?action=list&success=" + enc("Application #" + id + " was deleted."));
    }
    const status = ci(action, "approve") ? "Approved" : "Rejected";
    await dao.applications.updateStatus(id, status);
    return go(res, "ApplicationServlet?action=list&success=" + enc("Application #" + id + " " + status.toLowerCase() + "."));
  }
  if (ci(action, "myApplications")) {
    return page(req, res, "My Applications | REMS", V.app.mine(req, await dao.applications.details(req.session.userID)));
  }
  return page(req, res, "Rental Applications | REMS", V.app.list(req, await dao.applications.details(null)), { scripts: APP_JS });
}));

app.post("/ApplicationServlet", h(async (req, res) => {
  const action = P(req, "action");
  const isTenant = req.session.role === "Tenant";
  let tenantID = parseIntOr(P(req, "tenantID"), 0);
  const propertyID = parseIntOr(P(req, "propertyID"), 0);
  const date = P(req, "date");
  let status = P(req, "status");
  if (isTenant) {
    tenantID = req.session.userID; // tenants always apply as themselves
    status = "Pending";
  }
  let error = null;
  if (tenantID <= 0 || propertyID <= 0) error = "Please choose both an applicant and a property.";
  else if (!oneOf(status, ASTATUSES)) error = "Please choose a valid status.";
  else if (!isDate(date)) error = "Please enter a valid application date.";
  if (!error && !(await dao.properties.byId(propertyID))) error = "Property #" + propertyID + " does not exist.";
  const applicationID = parseIntOr(P(req, "applicationID"), 0);
  const a = { applicationID, tenantID, propertyID, date: isDate(date) ? date : null, status };
  if (error) {
    if (isTenant) return page(req, res, "Apply for a Property | REMS", V.app.tenantAdd(req, await dao.properties.all(), error), { scripts: APP_JS });
    const [tenants, props] = await appLists();
    return ci(action, "update")
      ? page(req, res, "Edit Application | REMS", V.app.edit(req, a, tenants, props, error))
      : page(req, res, "New Application | REMS", V.app.add(req, a, tenants, props, error), { scripts: APP_JS });
  }
  if (ci(action, "update") && !isTenant) {
    await dao.applications.update(a);
    return go(res, "ApplicationServlet?action=list&success=" + enc("Application #" + applicationID + " was updated."));
  }
  await dao.applications.add(a);
  go(res, "ApplicationServlet?action=" + (isTenant ? "myApplications" : "list") + "&success=" + enc("Application submitted. Status: " + status + "."));
}));

app.get("/AddApplication.jsp", h(async (req, res) => {
  const [tenants, props] = await appLists();
  return page(req, res, "New Application | REMS", V.app.add(req, null, tenants, props), { scripts: APP_JS });
}));
app.get("/TenantAddApplication.jsp", h(async (req, res) =>
  page(req, res, "Apply for a Property | REMS", V.app.tenantAdd(req, await dao.properties.all()), { scripts: APP_JS })));
app.get(["/ApplicationList.jsp", "/EditApplication.jsp"], (req, res) => go(res, "ApplicationServlet?action=list"));
app.get("/TenantApplicationList.jsp", (req, res) => go(res, "ApplicationServlet?action=myApplications"));

// ------------------------------------------------------------------ maintenance
const mntList = (req, res, reqs, error) => page(req, res, "Maintenance | REMS", V.mnt.list(req, reqs, error), { scripts: APP_JS });
const mntForm = async (req, res, error) => {
  let leases = [];
  try {
    leases = await dao.tenants.details(req.session.role === "Tenant" ? req.session.userID : null);
  } catch (e) {
    error = (error ? error + " " : "") + "Could not load leases: " + e.message;
  }
  return page(req, res, "New Maintenance Request | REMS", V.mnt.newForm(req, leases, error));
};

app.get("/MaintenanceRequestServlet", h(async (req, res) => {
  const action = P(req, "action");
  try {
    if (ci(action, "new")) return await mntForm(req, res);
    if (ci(action, "edit") || ci(action, "delete")) {
      const rid = parseIntOr(P(req, "requestID"), NaN);
      if (isNaN(rid)) return go(res, "MaintenanceRequestServlet?action=list");
      if (ci(action, "edit")) {
        const r = await dao.maintenance.byId(rid);
        if (!r) return go(res, "MaintenanceRequestServlet?action=list");
        return await page(req, res, "Update Request | REMS", V.mnt.edit(req, r));
      }
      await dao.maintenance.remove(rid);
      return go(res, "MaintenanceRequestServlet?action=list&success=" + enc("Request #" + rid + " was deleted."));
    }
    const filter = req.session.role === "Tenant" ? req.session.userID : null;
    return await mntList(req, res, await dao.maintenance.details(filter));
  } catch (e) {
    return mntList(req, res, null, "Failed to load requests: " + e.message);
  }
}));

app.post("/MaintenanceRequestServlet", h(async (req, res) => {
  const action = P(req, "action");
  const { role, userID } = req.session;
  try {
    const description = trim(P(req, "description"));
    let priority = P(req, "priority");
    let notes = trim(P(req, "resolutionNotes"));
    if (!oneOf(priority, ["Low", "Medium", "High"])) priority = "Medium";
    if (notes.length > 255) notes = notes.substring(0, 255);

    if (ci(action, "update")) {
      const rid = parseIntOr(P(req, "requestID"), NaN);
      if (isNaN(rid)) return mntForm(req, res, "Invalid numeric input.");
      const existing = await dao.maintenance.byId(rid);
      if (!existing) return go(res, "MaintenanceRequestServlet?action=list");
      let status = P(req, "status");
      if (!oneOf(status, ["Pending", "InProgress", "Resolved"])) status = existing.status;
      const costRaw = P(req, "cost");
      let cost = costRaw != null && costRaw.trim() !== "" && isFinite(Number(costRaw)) ? Number(costRaw) : -1;
      if (cost < 0) return page(req, res, "Update Request | REMS", V.mnt.edit(req, existing, "Cost must be zero or a positive amount."));
      await dao.maintenance.update({ ...existing, priority, status, cost, resolutionNotes: notes });
      return go(res, "MaintenanceRequestServlet?action=list&success=" + enc("Request #" + rid + " was updated."));
    }

    // ---- new request: always against a lease; the property comes from that lease
    const tenantID = parseIntOr(P(req, "tenantID"), 0);
    const lease = tenantID > 0 ? await dao.tenants.byId(tenantID) : null;
    if (!lease) return mntForm(req, res, "Please choose the lease (tenant and property) this request is for.");
    if (role === "Tenant" && lease.userID !== userID) return mntForm(req, res, "You can only log requests for your own lease.");
    if (!description || description.length > 255) return mntForm(req, res, "Please describe the issue (maximum 255 characters).");
    await dao.maintenance.add({
      tenantID, propertyID: lease.propertyID, description, priority, status: "Pending", cost: 0, resolutionNotes: notes,
    });
    go(res, "MaintenanceRequestServlet?action=list&success=" + enc("Maintenance request logged. Our team will be in touch."));
  } catch (e) {
    return mntForm(req, res, "Maintenance request failed: " + e.message);
  }
}));

app.get(["/MaintenanceList.jsp", "/EditMaintenance.jsp"], (req, res) => go(res, "MaintenanceRequestServlet?action=list"));
app.get("/MaintenanceRequest.jsp", (req, res) => go(res, "MaintenanceRequestServlet?action=new"));

// ------------------------------------------------------------------ reports
const repHub = async (req, res, error) => {
  let reports = [];
  try { reports = await dao.reports.all(); } catch { /* shown empty */ }
  return page(req, res, "Reports | REMS", V.rep.hub(req, reports, error), { scripts: V.rep.HUB_SCRIPT });
};

function sendFile(res, type, fileName, body) {
  res.set("Content-Type", type);
  res.set("Content-Disposition", `attachment; filename="${fileName}"`);
  res.send(body);
}

const LINE = "====================================================";
const DASH = "----------------------------------------------------";

app.get("/ReportServlet", h(async (req, res) => {
  const action = P(req, "action");
  const a = String(action || "").toLowerCase();
  const { userID: sessionUser, role } = req.session;
  const generatedBy = parseIntOr(P(req, "generatedBy"), sessionUser || 1);
  const dateParam = P(req, "date");
  const logDate = isDate(dateParam) ? dateParam : today();
  const day = today();
  const log = (type, fileName) => dao.reports.add({ type, generatedBy, date: logDate, filePath: "exports/" + fileName });
  const statusP = () => P(req, "status") || "ALL";
  const priorityP = () => P(req, "priority") || "ALL";

  try {
    // ---------------- on-screen reports
    if (a === "maintenance") {
      const status = statusP(), priority = priorityP();
      const data = await dao.reports.maintenance(sessionUser, role, status, priority);
      return await page(req, res, "Maintenance Report | REMS", V.rep.maintenance(req, data, status, priority));
    }
    if (a === "summary") {
      return await page(req, res, "Management Summary | REMS", V.rep.summary(req, await dao.reports.summary()));
    }
    if (a === "tenantlease") {
      const start = P(req, "startDate") || "", end = P(req, "endDate") || "";
      const data = await dao.reports.tenantLeases(isDate(start) ? start : "", isDate(end) ? end : "");
      return await page(req, res, "Tenant Lease Report | REMS", V.rep.tenantLeases(req, data, start, end));
    }
    if (a === "application") {
      const status = statusP();
      return await page(req, res, "Applications Report | REMS", V.rep.applications(req, await dao.reports.applications(status), status));
    }

    // ---------------- management summary exports
    if (a.startsWith("exportsummary")) {
      const m = await dao.reports.summary();
      const fn = "Management_Summary_" + day;
      if (a === "exportsummarycsv") {
        return sendFile(res, "text/csv", fn + ".csv", [
          "Metric,Total Count",
          "Total Properties," + (m.totalProperties || 0),
          "Active Leases," + (m.activeLeases || 0),
          "Open Maintenance," + (m.openMaintenance || 0),
          "Pending Applications," + (m.pendingApps || 0),
        ].join("\n") + "\n");
      }
      if (a === "exportsummarytxt") {
        return sendFile(res, "text/plain", fn + ".txt", [
          LINE, "        EXECUTIVE MANAGEMENT SUMMARY                ", "        Generated on: " + day, LINE,
          "Total Properties     : " + (m.totalProperties || 0),
          "Active Leases        : " + (m.activeLeases || 0),
          "Open Maintenance     : " + (m.openMaintenance || 0),
          "Pending Applications : " + (m.pendingApps || 0),
          LINE,
        ].join("\n") + "\n");
      }
      if (a === "exportsummarypdf") {
        const pdf = await tablePdf({
          title: "Executive Management Summary",
          headers: ["Operational Metric", "Total Count"],
          rows: [
            ["Total Properties", String(m.totalProperties || 0)],
            ["Active Leases", String(m.activeLeases || 0)],
            ["Open Maintenance", String(m.openMaintenance || 0)],
            ["Pending Applications", String(m.pendingApps || 0)],
          ],
          widthPercent: 80, fontSize: 12, headerPadding: 8,
        });
        return sendFile(res, "application/pdf", fn + ".pdf", pdf);
      }
    }

    // ---------------- maintenance exports
    if (a === "exportcsv" || a === "exporttxt" || a === "exportpdf") {
      const data = await dao.reports.maintenance(sessionUser || 0, role, statusP(), priorityP());
      if (a === "exportcsv") {
        const fn = "Maintenance_Report_" + day + ".csv";
        const body = ["Property Address,Tenant Name,Description,Priority,Status,Cost"]
          .concat(data.map((r) => `"${r.address}","${r.tenantName}","${r.description}","${r.priority}","${r.status}",${r.cost}`))
          .join("\n") + "\n";
        sendFile(res, "text/csv", fn, body);
        return void (await log("Maintenance Report (CSV)", fn));
      }
      if (a === "exporttxt") {
        const fn = "Maintenance_Audit_" + day + ".txt";
        const lines = [LINE, "        REAL ESTATE MAINTENANCE AUDIT SUMMARY       ", LINE];
        for (const r of data) {
          lines.push("Property Location : " + r.address, "Tenant Name       : " + r.tenantName,
            "Priority & Status : " + r.priority + " | " + r.status, "Cost              : R " + r.cost, DASH);
        }
        sendFile(res, "text/plain", fn, lines.join("\n") + "\n");
        return void (await log("Maintenance Report (TXT)", fn));
      }
      const fn = "Maintenance_Report_" + day + ".pdf";
      const pdf = await tablePdf({
        title: "Maintenance Report",
        headers: ["Property", "Tenant", "Description", "Priority", "Status", "Cost"],
        rows: data.map((r) => [r.address, r.tenantName, r.description, r.priority, r.status, r.cost]),
      });
      sendFile(res, "application/pdf", fn, pdf);
      return void (await log("Maintenance Report (PDF)", fn));
    }

    // ---------------- lease exports
    if (a.startsWith("exportleases")) {
      const start = P(req, "startDate"), end = P(req, "endDate");
      const data = await dao.reports.tenantLeases(isDate(start) ? start : "", isDate(end) ? end : "");
      const fnBase = "Active_Leases_" + day;
      if (a === "exportleasescsv") {
        const body = ["Tenant Name,Property Address,Lease Start Date,Lease End Date"]
          .concat(data.map((r) => `"${r.tenantName}","${r.address}","${r.leaseStart}","${r.leaseEnd}"`))
          .join("\n") + "\n";
        sendFile(res, "text/csv", fnBase + ".csv", body);
        return void (await log("Tenant Report (CSV)", fnBase + ".csv"));
      }
      if (a === "exportleasestxt") {
        const lines = [LINE, "        SYSTEM MASTER ACTIVE LEASE ACCOUNT RECORDS  ", LINE];
        if (start) lines.push("Filtered From: " + start + " To: " + end, DASH);
        for (const r of data) {
          lines.push("Tenant   : " + r.tenantName, "Property : " + r.address, "Lease    : " + r.leaseStart + " to " + r.leaseEnd, DASH);
        }
        sendFile(res, "text/plain", fnBase + ".txt", lines.join("\n") + "\n");
        return void (await log("Tenant Report (TXT)", fnBase + ".txt"));
      }
      if (a === "exportleasespdf") {
        const pdf = await tablePdf({
          title: "Active Leases Report",
          subtitle: start ? "Date Range: " + start + " to " + end : null,
          headers: ["Tenant Name", "Property Address", "Start Date", "End Date"],
          rows: data.map((r) => [r.tenantName, r.address, r.leaseStart, r.leaseEnd]),
        });
        sendFile(res, "application/pdf", fnBase + ".pdf", pdf);
        return void (await log("Tenant Report (PDF)", fnBase + ".pdf"));
      }
    }

    // ---------------- application exports
    if (a.startsWith("exportapps")) {
      const data = await dao.reports.applications(statusP());
      const fnBase = "Applications_" + day;
      if (a === "exportappscsv") {
        const body = ["Applicant Name,Property Location,Application Date,Status"]
          .concat(data.map((r) => `"${r.applicantName}","${r.address}","${r.date}","${r.status}"`))
          .join("\n") + "\n";
        sendFile(res, "text/csv", fnBase + ".csv", body);
        return void (await log("Property Report (CSV)", fnBase + ".csv"));
      }
      if (a === "exportappstxt") {
        const lines = [LINE, "        REAL ESTATE PROPERTY APPLICATIONS LOG       ", LINE];
        for (const r of data) {
          lines.push("Applicant : " + r.applicantName, "Property  : " + r.address, "Date      : " + r.date + " | Status: " + r.status, DASH);
        }
        sendFile(res, "text/plain", fnBase + ".txt", lines.join("\n") + "\n");
        return void (await log("Property Report (TXT)", fnBase + ".txt"));
      }
      if (a === "exportappspdf") {
        const pdf = await tablePdf({
          title: "Property Applications Report",
          headers: ["Applicant Name", "Property Location", "Application Date", "Status"],
          rows: data.map((r) => [r.applicantName, r.address, r.date, r.status]),
        });
        sendFile(res, "application/pdf", fnBase + ".pdf", pdf);
        return void (await log("Property Report (PDF)", fnBase + ".pdf"));
      }
    }

    // ---------------- report log records
    if (!action || a === "list" || a === "generatechosen") return await repHub(req, res);
    if (a === "edit") {
      const rid = parseIntOr(P(req, "reportID"), NaN);
      const rep = isNaN(rid) ? null : await dao.reports.byId(rid);
      if (!rep) return go(res, "Reports.jsp");
      return await page(req, res, "Edit Report | REMS", V.rep.editReport(req, rep, await dao.users.all()));
    }
    if (a === "delete") {
      const rid = parseIntOr(P(req, "reportID"), NaN);
      if (!isNaN(rid)) await dao.reports.remove(rid);
      return await repHub(req, res);
    }
    if (a === "download") {
      const rid = parseIntOr(P(req, "reportID"), NaN);
      const rep = isNaN(rid) ? null : await dao.reports.byId(rid);
      if (rep) return await repHub(req, res, "File not found on server: " + rep.filePath);
      return await repHub(req, res);
    }
    return await repHub(req, res, "Unknown action command.");
  } catch (e) {
    if (res.headersSent) return console.error("Report error after response:", e);
    return repHub(req, res, "System Error: " + e.message);
  }
}));

app.post("/ReportServlet", h(async (req, res) => {
  const action = P(req, "action");
  const type = P(req, "type"), date = P(req, "date"), filePath = P(req, "filePath"), gb = P(req, "generatedBy");
  try {
    if (!type || !type.trim() || !date || !date.trim() || !filePath || !filePath.trim() || !gb || !gb.trim()) {
      return repHub(req, res, "Validation Error: All inputs are mandatory. Form fields cannot be empty.");
    }
    if (type.length > 50 || filePath.length > 255) {
      return repHub(req, res, "Validation Error: Input length limits exceeded. Type (max 50), Path (max 255).");
    }
    const reportID = parseIntOr(P(req, "reportID"), 0);
    const generatedBy = parseIntOr(gb, 0);
    if (generatedBy <= 0) return repHub(req, res, "Validation Error: User ID value must be a valid positive integer number.");
    if (!isDate(date)) return repHub(req, res, "Validation Error: Invalid date sequence format. Please format using YYYY-MM-DD.");
    const r = { reportID, type, generatedBy, date, filePath };
    if (ci(action, "add")) {
      await dao.reports.add(r);
      return go(res, "ReportServlet?action=list");
    }
    if (ci(action, "update")) {
      await dao.reports.update(r);
      return go(res, "ReportServlet?action=list");
    }
    return repHub(req, res, "Unknown action: " + action);
  } catch (e) {
    return repHub(req, res, "Database transaction aborted: " + e.message);
  }
}));

app.get("/Reports.jsp", h((req, res) => repHub(req, res)));
app.get("/EditReport.jsp", (req, res) => go(res, "Reports.jsp"));
app.get("/summary_report.jsp", (req, res) => go(res, "ReportServlet?action=summary"));
app.get("/tenant_report.jsp", (req, res) => go(res, "ReportServlet?action=tenantLease"));
app.get("/application_report.jsp", (req, res) => go(res, "ReportServlet?action=application"));
app.get("/property_maintenance_report.jsp", (req, res) => go(res, "ReportServlet?action=maintenance"));

// ------------------------------------------------------------------ users (admin)
const userList = async (req, res, error) =>
  page(req, res, "Users | REMS", V.usr.list(req, await dao.users.all(), error), { scripts: APP_JS });

app.get("/UserServlet", h(async (req, res) => {
  const action = P(req, "action");
  if (ci(action, "edit") || ci(action, "remove")) {
    const uid = parseIntOr(P(req, "userID"), NaN);
    if (isNaN(uid)) return go(res, "UserServlet?action=list");
    if (ci(action, "edit")) {
      const uf = await dao.users.byId(uid);
      if (!uf) return go(res, "UserServlet?action=list");
      return page(req, res, "Edit User | REMS", V.usr.edit(req, uf));
    }
    if (uid === req.session.userID) return userList(req, res, "You cannot delete the account you are logged in with.");
    try {
      await dao.users.remove(uid);
      return go(res, "UserServlet?action=list&success=" + enc("User #" + uid + " was deleted."));
    } catch {
      return userList(req, res, "Cannot delete User #" + uid + " because they are linked to properties, leases, applications or reports.");
    }
  }
  return userList(req, res);
}));

app.post("/UserServlet", h(async (req, res) => {
  const isUpdate = ci(P(req, "action"), "update");
  const userID = parseIntOr(P(req, "userID"), 0);
  const name = trim(P(req, "name"));
  const role = P(req, "role");
  const email = trim(P(req, "email")).toLowerCase();
  const phone = trim(P(req, "phone"));
  const password = P(req, "password");
  const user = { userID, name, role, email, phone };
  let error = validateUser(name, role, email, phone);
  if (!error && !isUpdate && (!password || password.length < 6)) error = "Password must be at least 6 characters.";
  if (!error && isUpdate && password && password.length < 6) error = "A new password must be at least 6 characters.";
  if (!error) {
    const existing = isUpdate ? await dao.users.byId(userID) : null;
    const emailChanged = !isUpdate || !existing || email.toLowerCase() !== String(existing.email).toLowerCase();
    if (emailChanged && (await dao.users.emailExists(email))) error = "Another account already uses " + email + ".";
  }
  if (error) {
    return isUpdate
      ? page(req, res, "Edit User | REMS", V.usr.edit(req, user, error))
      : page(req, res, "Add User | REMS", V.usr.add(req, user, error));
  }
  if (isUpdate) {
    await dao.users.update(user);
    if (password) await dao.users.updatePassword(userID, hashPassword(password));
    return go(res, "UserServlet?action=list&success=" + enc(name + "'s account was updated."));
  }
  await dao.users.add({ ...user, passwordHash: hashPassword(password) });
  go(res, "UserServlet?action=list&success=" + enc("Account created for " + name + " (" + role + ")."));
}));

app.get("/AddUser.jsp", h((req, res) => page(req, res, "Add User | REMS", V.usr.add(req, null))));
app.get(["/UserList.jsp", "/EditUser.jsp"], (req, res) => go(res, "UserServlet?action=list"));
app.get("/signupclient.jsp", h((req, res) => page(req, res, "Add New Member | REMS", V.usr.addMember(req))));

app.get("/RegisterServletClient", (req, res) => go(res, "signupclient.jsp"));
app.post("/RegisterServletClient", h(async (req, res) => {
  const name = trim(P(req, "name"));
  const role = P(req, "role");
  const email = trim(P(req, "email")).toLowerCase();
  const phone = trim(P(req, "phone"));
  const password = P(req, "password");
  let error = validateUser(name, role, email, phone);
  if (!error && (!password || password.length < 6)) error = "Password must be at least 6 characters.";
  try {
    if (!error && (await dao.users.emailExists(email))) error = "An account with this email already exists.";
    if (error) return go(res, "signupclient.jsp?error=" + enc(error));
    await dao.users.add({ name, role, email, phone, passwordHash: hashPassword(password) });
    go(res, "signupclient.jsp?success=" + enc(role + " account for " + name + " created successfully!"));
  } catch (e) {
    go(res, "signupclient.jsp?error=" + enc("Registration failed: " + e.message));
  }
}));

// ------------------------------------------------------------------ my profile
app.get("/ProfileServlet", h(async (req, res) => {
  try {
    const me = await dao.users.byId(req.session.userID);
    if (!me) return go(res, "LogoutServlet");
    return await page(req, res, "My Profile | REMS", V.usr.profile(req, me), { scripts: V.usr.PROFILE_SCRIPT });
  } catch {
    return go(res, "Welcome.jsp?error=" + enc("Your profile could not be loaded. Please try again."));
  }
}));

app.post("/ProfileServlet", h(async (req, res) => {
  const back = (kind, message, tab) => go(res, "ProfileServlet?" + kind + "=" + enc(message) + "#" + tab);
  try {
    const me = await dao.users.byId(req.session.userID);
    if (!me) return go(res, "LogoutServlet");
    if (P(req, "action") === "password") {
      const current = P(req, "current"), next = P(req, "password"), confirm = P(req, "confirm");
      if (current == null || !hashPassword(current).equals(Buffer.from(me.passwordHash))) return back("error", "Your current password is incorrect.", "security");
      if (!next || next.length < 6) return back("error", "Your new password must be at least 6 characters.", "security");
      if (next !== confirm) return back("error", "The two new passwords do not match.", "security");
      await dao.users.updatePassword(me.userID, hashPassword(next));
      return back("success", "Your password has been changed.", "security");
    }
    const name = trim(P(req, "name"));
    const phone = trim(P(req, "phone"));
    const error = validateUser(name, me.role, me.email, phone);
    if (error) return back("error", error, "details");
    await dao.users.update({ ...me, name, phone });
    session.save(req, res, { ...req.session, name });
    return back("success", "Your details have been saved.", "details");
  } catch {
    return back("error", "Something went wrong. Please try again.", "details");
  }
}));
app.get("/Profile.jsp", (req, res) => go(res, "ProfileServlet"));

// ------------------------------------------------------------------ errors
app.use((req, res) => res.status(404).type("html").send(V.pub.errorPage(404, !!req.session)));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error("REMS error:", err);
  if (res.headersSent) return;
  res.status(500).type("html").send(V.pub.errorPage(500, !!req.session));
});

module.exports = app;
