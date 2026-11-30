// Shared page parts: <head>, alerts, the app shell (sidebar + top bar), footer.
// Ported from WEB-INF/jspf/head.jspf, alerts.jspf, nav.jspf and footer.jspf.
const { esc, escOr, icon, logo, initial, FAVICON, longDate, year } = require("./util");
const dao = require("./dao");

function head(title) {
  return `<meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link rel="icon" href="${FAVICON}">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap">
    <link rel="stylesheet" href="css/app.css">
    <title>${title}</title>`;
}

/** Error / info / success banners. opts.error and opts.success win over ?error= / ?success= in the URL. */
function alerts(req, opts = {}) {
  const err = opts.error != null ? opts.error : req.query.error;
  const ok = opts.success != null ? opts.success : req.query.success;
  const info = req.query.info;
  let out = "";
  if (err) out += `<div class="alert alert-error" role="alert">${icon("alert")}<span>${esc(err)}</span></div>`;
  if (info) out += `<div class="alert alert-info" role="status">${icon("info")}<span>${esc(info)}</span></div>`;
  if (ok) out += `<div class="alert alert-success" role="status">${icon("check-circle")}<span>${esc(ok)}</span></div>`;
  return out;
}

function roleLabel(role) {
  return (
    { Manager: "Property Manager", Agent: "Real Estate Agent", Owner: "Property Owner", Maintenance: "Maintenance Staff", Admin: "Administrator" }[role] ||
    esc(role)
  );
}

/** Which sidebar section the current page belongs to. */
function navSection(req) {
  const page = req.path.substring(req.path.lastIndexOf("/") + 1);
  const i = req.originalUrl.indexOf("?");
  const q = i >= 0 ? req.originalUrl.substring(i + 1) : "";
  if (page === "Welcome.jsp") return "dashboard";
  if (page === "PropertyListServlet" || page === "MyProperty.jsp") return "mine";
  if (page === "PropertyServlet" && (q.includes("listOwners") || q.includes("viewByOwner"))) return "owners";
  if (page === "PropertyOwnerList.jsp") return "owners";
  if (page.startsWith("Property") || page.endsWith("Property.jsp")) return "properties";
  if (q.includes("myApplications") || page.startsWith("TenantAdd") || page.startsWith("TenantApplication")) return "myapps";
  if (page.startsWith("Tenant") || page === "EditTenant.jsp" || page.startsWith("assign_tenant") || page === "AssignTenantServlet") return "tenants";
  if (page.startsWith("Application") || page.endsWith("Application.jsp")) return "applications";
  if (page.startsWith("Maintenance") || page === "EditMaintenance.jsp") return "maintenance";
  if (page.startsWith("Report") || page.endsWith("_report.jsp") || page === "EditReport.jsp") return "reports";
  if (page === "signupclient.jsp" || page === "RegisterServletClient") return "addmember";
  if (page.startsWith("User") || page.endsWith("User.jsp")) return "users";
  return "";
}

function note(key, href, ico, tone, title, sub) {
  return `<a class="note-item" data-key="${esc(key)}" href="${href}"><span class="note-ico note-${tone}">${icon(ico)}</span><span class="note-txt"><strong>${title}</strong><small>${sub}</small></span></a>`;
}

function navLink(current, key, href, ico, label, count) {
  return `<a class="side-link${key === current ? " active" : ""}" href="${href}">${icon(ico)}<span>${label}</span>${count > 0 ? `<em class="side-badge">${count}</em>` : ""}</a>`;
}

/** Sidebar + top bar; opens <div class="app-main"> which footer() closes. */
async function nav(req) {
  const s = req.session || {};
  const role = s.role;
  const name = s.name;
  const email = s.email;
  const staff = role === "Admin" || role === "Manager" || role === "Agent";
  const cur = navSection(req);

  let pending = 0, openCount = 0;
  let notes = "";
  let noteCount = 0;
  try {
    if (staff || role === "Maintenance") {
      const m = await dao.reports.summary();
      pending = m.pendingApps || 0;
      openCount = m.openMaintenance || 0;
    }
    if (staff) {
      if (pending > 0) { noteCount++; notes += note("apps-" + pending, "ApplicationServlet?action=list", "file-text", "gold", `${pending} application${pending === 1 ? "" : "s"} waiting`, "Review and approve or reject them"); }
      if (openCount > 0) { noteCount++; notes += note("maint-" + openCount, "MaintenanceRequestServlet?action=list", "wrench", "navy", `${openCount} open maintenance request${openCount === 1 ? "" : "s"}`, "Pending or in progress"); }
    } else if (role === "Maintenance") {
      let hi = 0;
      for (const r of await dao.maintenance.details(null)) if (r.status !== "Resolved" && r.priority === "High") hi++;
      if (hi > 0) { noteCount++; notes += note("hi-" + hi, "MaintenanceRequestServlet?action=list", "alert", "navy", `${hi} high-priority job${hi === 1 ? "" : "s"}`, "Handle these first"); }
      if (openCount > 0) { noteCount++; notes += note("open-" + openCount, "MaintenanceRequestServlet?action=list", "clipboard-list", "gold", `${openCount} open work order${openCount === 1 ? "" : "s"}`, "In your work queue"); }
    } else if (role === "Tenant") {
      let shown = 0;
      for (const a of await dao.applications.details(s.userID)) {
        if (shown >= 3) break;
        const st = a.status;
        const addr = esc(a.address);
        const k = "app-" + a.applicationID + "-" + st;
        const href = "ApplicationServlet?action=myApplications";
        if (st === "Approved") { notes += note(k, href, "check-circle", "navy", "Application approved", addr); noteCount++; shown++; }
        else if (st === "Rejected") { notes += note(k, href, "x", "grey", "Application not successful", addr); noteCount++; shown++; }
        else if (st === "Pending") { notes += note(k, href, "clock", "gold", "Application under review", addr); noteCount++; shown++; }
      }
      for (const r of await dao.maintenance.details(s.userID)) {
        if (r.status === "InProgress") {
          notes += note("req-" + r.requestID + "-ip", "MaintenanceRequestServlet?action=list", "wrench", "navy", "Repair in progress", esc(r.description));
          noteCount++;
        }
      }
    } else if (role === "Owner") {
      let o = 0;
      for (const r of await dao.reports.maintenance(s.userID, "Owner", "ALL", "ALL")) if (r.status !== "Resolved") o++;
      if (o > 0) { noteCount++; notes += note("own-" + o, "ReportServlet?action=maintenance", "wrench", "gold", `${o} open repair${o === 1 ? "" : "s"} on your properties`, "See the maintenance report"); }
    }
  } catch {
    /* badges and notifications are optional */
  }

  const label = roleLabel(role);
  return `<aside class="sidebar" id="sidebar">
    <a class="side-brand" href="Welcome.jsp">
        ${logo()}
        <span>REMS<small>Real Estate Management</small></span>
    </a>

    <nav class="side-nav">
        <p class="side-label">Overview</p>
        ${navLink(cur, "dashboard", "Welcome.jsp", "chart", "Dashboard", 0)}
        ${navLink(cur, "properties", "PropertyServlet?action=list", "house", "Properties", 0)}
        ${role === "Tenant" ? `
            <p class="side-label">My rental</p>
            ${navLink(cur, "mine", "PropertyListServlet", "key", "My Home", 0)}
            ${navLink(cur, "myapps", "ApplicationServlet?action=myApplications", "file-text", "My Applications", 0)}
            ${navLink(cur, "maintenance", "MaintenanceRequestServlet?action=list", "wrench", "Maintenance", 0)}` : ""}
        ${role === "Owner" ? `
            <p class="side-label">My portfolio</p>
            ${navLink(cur, "mine", "PropertyListServlet", "key", "My Properties", 0)}
            ${navLink(cur, "reports", "ReportServlet?action=maintenance", "trending-up", "Maintenance Report", 0)}` : ""}
        ${role === "Maintenance" ? `
            <p class="side-label">Work</p>
            ${navLink(cur, "maintenance", "MaintenanceRequestServlet?action=list", "clipboard-list", "Work Orders", openCount)}` : ""}
        ${staff ? `
            <p class="side-label">Management</p>
            ${navLink(cur, "owners", "PropertyServlet?action=listOwners", "briefcase", "Owners", 0)}
            ${navLink(cur, "tenants", "TenantServlet?action=list", "users", "Tenants &amp; Leases", 0)}
            ${navLink(cur, "applications", "ApplicationServlet?action=list", "file-text", "Applications", pending)}
            ${navLink(cur, "maintenance", "MaintenanceRequestServlet?action=list", "wrench", "Maintenance", openCount)}` : ""}
        ${role === "Admin" || role === "Manager" ? `
            <p class="side-label">Insights</p>
            ${navLink(cur, "reports", "Reports.jsp", "trending-up", "Reports", 0)}` : ""}
        ${role === "Admin" ? `
            <p class="side-label">Administration</p>
            ${navLink(cur, "users", "UserServlet?action=list", "settings", "Users", 0)}
            ${navLink(cur, "addmember", "signupclient.jsp", "user-plus", "Add Member", 0)}` : ""}
    </nav>

    <div class="side-user">
        <a class="side-user-link" href="ProfileServlet" title="My profile">
            <span class="avatar">${initial(name)}</span>
            <div class="side-user-text">
                <strong>${escOr(name, "User")}</strong>
                <span>${label}</span>
            </div>
        </a>
        <a class="side-logout" href="LogoutServlet" title="Log out" aria-label="Log out">${icon("log-out")}</a>
    </div>
</aside>
<div class="side-backdrop" onclick="document.body.classList.remove('side-open')"></div>

<div class="app-main">
    <header class="app-topbar">
        <button class="side-toggle" type="button" aria-label="Open menu" onclick="document.body.classList.toggle('side-open')">${icon("menu")}</button>
        <div class="topbar-date">${icon("calendar")} ${longDate()}</div>
        <button class="cmd-open" type="button" data-cmd-open aria-label="Quick search">${icon("search")}<span>Search or jump to&hellip;</span><kbd>Ctrl K</kbd></button>
        <div class="topbar-right">
            ${staff ? `<a class="btn btn-sm btn-primary" href="PropertyServlet?action=add">${icon("plus")} New property</a>` : ""}
            ${role === "Tenant" ? `<a class="btn btn-sm btn-primary" href="MaintenanceRequestServlet?action=new">${icon("wrench")} Report an issue</a>` : ""}
            <div class="pop" id="notes">
                <button class="bell" type="button" aria-label="Notifications" aria-haspopup="true" data-pop>
                    ${icon("bell")}${noteCount > 0 ? `<em class="bell-dot">${noteCount}</em>` : ""}
                </button>
                <div class="pop-menu note-menu" role="menu">
                    <div class="pop-head"><strong>Notifications</strong><span>${noteCount === 0 ? "All caught up" : noteCount + (noteCount === 1 ? " update" : " updates")}</span></div>
                    ${noteCount === 0 ? `<div class="note-empty">${icon("check-circle")}<p>You're all caught up.</p></div>` : notes}
                </div>
            </div>
            <div class="pop">
                <button class="topbar-user" type="button" aria-haspopup="true" data-pop>
                    <span class="avatar">${initial(name)}</span>
                    <span class="who"><strong>${escOr(name, "User")}</strong><span>${escOr(email, label)}</span></span>
                    ${icon("chevron-down", "i caret")}
                </button>
                <div class="pop-menu user-menu" role="menu">
                    <div class="pop-head"><strong>${escOr(name, "User")}</strong><span>${label}</span></div>
                    <a href="ProfileServlet#details">${icon("user")} My profile</a>
                    <a href="ProfileServlet#security">${icon("lock")} Change password</a>
                    <a href="#" data-cmd-open>${icon("search")} Quick search <kbd>Ctrl K</kbd></a>
                    <a href="LogoutServlet" class="danger">${icon("log-out")} Log out</a>
                </div>
            </div>
        </div>
    </header>`;
}

function footer() {
  return `<footer class="site-footer app-footer">
    &copy; ${year()} REMS &middot; Real Estate Management System &middot; Manage your property with ease
</footer>
<button class="to-top" type="button" aria-label="Back to top">${icon("arrow-up")}</button>
</div>
<script src="js/shell.js"></script>`;
}

/** A full logged-in page: head + shell + body + footer. */
async function appPage(req, title, body, { bodyClass = "", scripts: extraScripts = "" } = {}) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    ${head(title)}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
${await nav(req)}
${body}
${footer()}
${extraScripts}
</body>
</html>`;
}

/** Export buttons (CSV / Text / PDF / Print) for a report. */
function exportButtons(base, query) {
  return `<div class="toolbar">
    <a class="btn btn-sm btn-outline" href="ReportServlet?action=${base}CSV${query}">${icon("download")} CSV</a>
    <a class="btn btn-sm btn-outline" href="ReportServlet?action=${base}TXT${query}">${icon("download")} Text</a>
    <a class="btn btn-sm btn-dark" href="ReportServlet?action=${base}PDF${query}">${icon("download")} PDF</a>
    <button type="button" class="btn btn-sm btn-outline" onclick="window.print()">${icon("printer")} Print</button>
</div>`;
}

module.exports = { head, alerts, roleLabel, nav, footer, appPage, exportButtons };
