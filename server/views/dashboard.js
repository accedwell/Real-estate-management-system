// Role-based dashboard (Welcome.jsp).
const { esc, icon, badge, propertyImage, hourNow, rands } = require("../util");
const { alerts, roleLabel } = require("../layout");
const dao = require("../dao");

function kpi(ico, tone, label, value, noteText) {
  return `<div class="kpi kpi-${tone}"><span class="kpi-ico">${icon(ico)}</span><div><p class="kpi-label">${label}</p><p class="kpi-num">${value}</p><p class="kpi-note">${noteText}</p></div></div>`;
}

function qa(href, ico, label) {
  return `<a class="qa" href="${href}"><span class="qa-ico">${icon(ico)}</span><span>${label}</span>${icon("arrow-right", "i qa-go")}</a>`;
}

function bar(label, value, total, tone) {
  const pct = total === 0 ? 0 : Math.round((value * 100) / total);
  return `<div class="bar-row"><div class="bar-top"><span>${label}</span><strong>${pct}%</strong></div><div class="bar"><span class="bar-${tone}" style="width:${pct}%"></span></div></div>`;
}

const top = (list, n) => (list || []).slice(0, n);

async function render(req) {
  const { role, name, userID } = req.session;
  const isAdmin = role === "Admin", isManager = role === "Manager", isAgent = role === "Agent";
  const isStaff = isAdmin || isManager || isAgent;
  const isTenant = role === "Tenant", isOwner = role === "Owner", isMaint = role === "Maintenance";

  const hour = hourNow();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = !name || !name.trim() ? "there" : name.trim();

  let dataError = null;
  let m = {}, props = [], requests = [], apps = [], leases = [];
  try {
    if (isStaff) {
      [m, props, requests, apps] = await Promise.all([
        dao.reports.summary(), dao.properties.all(), dao.maintenance.details(null), dao.applications.details(null),
      ]);
    } else if (isMaint) {
      requests = await dao.maintenance.details(null);
    } else if (isTenant) {
      [props, leases, requests, apps] = await Promise.all([
        dao.properties.all(), dao.tenants.details(userID), dao.maintenance.details(userID), dao.applications.details(userID),
      ]);
    } else if (isOwner) {
      [props, requests] = await Promise.all([dao.properties.byOwner(userID), dao.reports.maintenance(userID, "Owner", "ALL", "ALL")]);
    }
  } catch (e) {
    dataError = "Some dashboard data could not be loaded. Check that the database is running.";
  }

  let available = 0, rented = 0, sold = 0;
  for (const p of props) {
    if (p.status === "Available") available++;
    else if (p.status === "Rented") rented++;
    else if (p.status === "Sold") sold++;
  }
  let open = 0, inProgress = 0, pending = 0, resolved = 0, high = 0, medium = 0, low = 0, spend = 0;
  for (const r of requests) {
    const st = r.status;
    if (st === "Pending") pending++;
    else if (st === "InProgress") inProgress++;
    else if (st === "Resolved") resolved++;
    if (st !== "Resolved") {
      open++;
      if (r.priority === "High") high++;
      else if (r.priority === "Medium") medium++;
      else low++;
    }
    spend += Number(r.cost) || 0;
  }
  const appsPending = apps.filter((a) => a.status === "Pending").length;
  const activeLeases = leases.filter((l) => l.status === "Active").length;
  const money = rands(spend);
  const label = roleLabel(role);

  // ---------------------------------------------------------------- KPIs
  let kpis;
  if (isStaff) {
    kpis = kpi("house", "gold", "Properties", m.totalProperties || 0, `${available} available &middot; ${rented} rented`) +
      kpi("users", "green", "Lease records", m.activeLeases || 0, "Tenants on file") +
      kpi("wrench", "red", "Open maintenance", m.openMaintenance || 0, `${high} high priority`) +
      kpi("file-text", "blue", "Applications", m.pendingApps || 0, "Awaiting a decision");
  } else if (isMaint) {
    kpis = kpi("clipboard-list", "gold", "Pending", pending, "Not started yet") +
      kpi("clock", "blue", "In progress", inProgress, "Being worked on") +
      kpi("alert", "red", "High priority", high, "Open emergencies") +
      kpi("check-circle", "green", "Resolved", resolved, "Completed jobs");
  } else if (isTenant) {
    kpis = kpi("key", "gold", "Active leases", activeLeases, `${leases.length} lease record${leases.length === 1 ? "" : "s"}`) +
      kpi("wrench", "red", "Open requests", open, `${resolved} resolved`) +
      kpi("file-text", "blue", "Applications", apps.length, `${appsPending} pending`) +
      kpi("house", "green", "Homes available", available, "Ready to apply for");
  } else {
    kpis = kpi("house", "gold", "My properties", props.length, "Registered in your name") +
      kpi("key", "green", "Rented", rented, `${available} available &middot; ${sold} sold`) +
      kpi("wrench", "red", "Open maintenance", open, `${high} high priority`) +
      kpi("trending-up", "blue", "Maintenance spend", money, "Across your properties");
  }

  // ---------------------------------------------------------------- main column
  let main = "";
  if (isOwner) {
    main += `<div class="card">
        <div class="card-head"><div><h2>My properties</h2><p>${props.length} in your portfolio</p></div>
            <a class="link-more" href="PropertyListServlet">View all ${icon("arrow-right")}</a></div>
        ${props.length === 0 ? `<div class="empty"><div class="icon">${icon("house")}</div><p>No properties registered in your name yet.</p></div>` : `
        <div class="mini-list">
            ${top(props, 5).map((p) => `
            <a class="mini-item" href="PropertyServlet?action=view&propertyID=${p.propertyID}">
                <span class="mini-thumb" style="background-image:url('${propertyImage(p.type, p.propertyID)}')"></span>
                <span class="mini-main"><strong>${esc(p.address)}</strong><span>${esc(p.type)} &middot; ${p.size} m&sup2; &middot; ${p.rooms} rooms</span></span>
                <span class="${badge(p.status)}">${esc(p.status)}</span>
            </a>`).join("")}
        </div>`}
    </div>`;
  }
  if (isTenant) {
    main += `<div class="card">
        <div class="card-head"><div><h2>My home</h2><p>Your current and past leases</p></div>
            <a class="link-more" href="PropertyListServlet">Details ${icon("arrow-right")}</a></div>
        ${leases.length === 0 ? `<div class="empty"><div class="icon">${icon("key")}</div><p>You don't have a lease yet.</p>
                <a class="btn btn-primary btn-sm" href="PropertyServlet?action=list" style="margin-top:10px">${icon("search")} Browse homes</a></div>` : `
        <div class="mini-list">
            ${top(leases, 4).map((l) => `
            <div class="mini-item">
                <span class="mini-icon">${icon("house")}</span>
                <span class="mini-main"><strong>${esc(l.address)}</strong><span>${l.leaseStart} &rarr; ${l.leaseEnd ? l.leaseEnd : "open-ended"}</span></span>
                <span class="badge ${l.status === "Active" ? "badge-active" : ""}">${l.status}</span>
            </div>`).join("")}
        </div>`}
    </div>`;
  }
  main += `<div class="card">
        <div class="card-head">
            <div><h2>${isMaint ? "Work queue" : isTenant ? "My maintenance requests" : "Recent maintenance"}</h2>
                <p>${open} open &middot; ${resolved} resolved</p></div>
            <a class="link-more" href="${isOwner ? "ReportServlet?action=maintenance" : "MaintenanceRequestServlet?action=list"}">View all ${icon("arrow-right")}</a>
        </div>
        ${requests.length === 0 ? `<div class="empty"><div class="icon">${icon("wrench")}</div><p>No maintenance requests.</p></div>` : `
        <div class="table-wrap">
            <table class="data compact">
                <thead><tr><th>Issue</th><th>${isTenant ? "Property" : "Tenant / property"}</th><th>Priority</th><th>Status</th>${isMaint ? "<th></th>" : ""}</tr></thead>
                <tbody>
                ${top(requests, isMaint ? 8 : 5).map((r) => `
                    <tr>
                        <td class="cell-strong">${esc(r.description)}</td>
                        <td>${!isTenant ? esc(r.tenantName) + "<br>" : ""}<span class="small muted">${esc(r.address)}</span></td>
                        <td><span class="${badge(r.priority)}">${esc(r.priority)}</span></td>
                        <td><span class="${badge(r.status)}">${r.status === "InProgress" ? "In progress" : esc(r.status)}</span></td>
                        ${isMaint ? `<td><a class="btn btn-sm btn-edit" href="MaintenanceRequestServlet?action=edit&requestID=${r.requestID}">${icon("pencil")} Update</a></td>` : ""}
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>`}
    </div>`;
  if (isStaff || isTenant) {
    main += `<div class="card">
        <div class="card-head">
            <div><h2>${isTenant ? "My applications" : "Recent applications"}</h2><p>${appsPending} pending decision</p></div>
            <a class="link-more" href="${isTenant ? "ApplicationServlet?action=myApplications" : "ApplicationServlet?action=list"}">View all ${icon("arrow-right")}</a>
        </div>
        ${apps.length === 0 ? `<div class="empty"><div class="icon">${icon("file-text")}</div><p>No applications yet.</p></div>` : `
        <div class="table-wrap">
            <table class="data compact">
                <thead><tr>${!isTenant ? "<th>Applicant</th>" : ""}<th>Property</th><th>Date</th><th>Status</th>${!isTenant ? "<th></th>" : ""}</tr></thead>
                <tbody>
                ${top(apps, 5).map((a) => `
                    <tr>
                        ${!isTenant ? `<td class="cell-strong">${esc(a.applicantName)}</td>` : ""}
                        <td>${esc(a.address)}</td>
                        <td class="nowrap">${a.date}</td>
                        <td><span class="${badge(a.status)}">${esc(a.status)}</span></td>
                        ${!isTenant ? `<td class="nowrap">${a.status === "Pending" ? `
                            <a class="icon-btn ok" title="Approve" aria-label="Approve" href="ApplicationServlet?action=approve&applicationID=${a.applicationID}">${icon("check")}</a>
                            <a class="icon-btn bad" title="Reject" aria-label="Reject" href="ApplicationServlet?action=reject&applicationID=${a.applicationID}">${icon("x")}</a>` : ""}</td>` : ""}
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>`}
    </div>`;
  }

  // ---------------------------------------------------------------- side column
  let side = "";
  if (isStaff || isOwner) {
    const tot = Math.max(props.length, 1);
    const c = 2 * Math.PI * 15.915;
    const aLen = (c * available) / tot, rLen = (c * rented) / tot, sLen = (c * sold) / tot;
    const occ = props.length === 0 ? 0 : Math.round((rented * 100) / props.length);
    const f = (n) => n.toFixed(2);
    side += `<div class="card">
        <div class="card-head"><div><h2>Occupancy</h2><p>${props.length} ${isOwner ? "of your properties" : "properties in total"}</p></div></div>
        <div class="donut-wrap">
            <svg class="donut" viewBox="0 0 42 42" aria-hidden="true">
                <circle cx="21" cy="21" r="15.915" fill="none" stroke="#eef2f7" stroke-width="5"/>
                <circle cx="21" cy="21" r="15.915" fill="none" stroke="#c9a24a" stroke-width="5" stroke-dasharray="${f(rLen)} ${f(c - rLen)}" stroke-dashoffset="25"/>
                <circle cx="21" cy="21" r="15.915" fill="none" stroke="#1a3550" stroke-width="5" stroke-dasharray="${f(aLen)} ${f(c - aLen)}" stroke-dashoffset="${f(25 - rLen)}"/>
                <circle cx="21" cy="21" r="15.915" fill="none" stroke="#b6c3d1" stroke-width="5" stroke-dasharray="${f(sLen)} ${f(c - sLen)}" stroke-dashoffset="${f(25 - rLen - aLen)}"/>
            </svg>
            <div class="donut-center"><strong>${occ}%</strong><span>rented</span></div>
        </div>
        ${bar("Rented", rented, props.length, "gold")}
        ${bar("Available", available, props.length, "navy")}
        ${bar("Sold", sold, props.length, "slate")}
    </div>`;
  }
  if (isMaint || isStaff) {
    side += `<div class="card">
        <div class="card-head"><div><h2>Open work by priority</h2><p>${open} open request${open === 1 ? "" : "s"}</p></div></div>
        ${bar("High", high, open, "navy")}
        ${bar("Medium", medium, open, "gold")}
        ${bar("Low", low, open, "slate")}
    </div>`;
  }
  let actions;
  if (isStaff) {
    actions = qa("PropertyServlet?action=add", "plus", "Add a property") +
      qa("TenantServlet?action=form", "door-open", "Admit or release a tenant") +
      qa("ApplicationServlet?action=new", "file-plus", "Capture an application") +
      qa("MaintenanceRequestServlet?action=new", "wrench", "Log maintenance") +
      (isAdmin || isManager ? qa("Reports.jsp", "download", "Export a report") : "") +
      (isAdmin ? qa("signupclient.jsp", "user-plus", "Add a team member") : "");
  } else if (isTenant) {
    actions = qa("PropertyServlet?action=list", "search", "Browse available homes") +
      qa("TenantAddApplication.jsp", "file-plus", "Apply for a property") +
      qa("MaintenanceRequestServlet?action=new", "wrench", "Report a maintenance issue") +
      qa("ApplicationServlet?action=myApplications", "file-text", "Track my applications");
  } else if (isMaint) {
    actions = qa("MaintenanceRequestServlet?action=list", "clipboard-list", "All work orders") +
      qa("PropertyServlet?action=list", "house", "Property directory");
  } else {
    actions = qa("PropertyListServlet", "key", "View my properties") +
      qa("ReportServlet?action=maintenance", "trending-up", "Maintenance report") +
      qa("ReportServlet?action=exportPDF", "download", "Download report as PDF");
  }
  side += `<div class="card">
        <div class="card-head"><div><h2>Quick actions</h2><p>Shortcuts for your role</p></div></div>
        <div class="qa-list">${actions}</div>
    </div>`;

  let heroSub, heroActions;
  if (isStaff) {
    heroSub = "Here's what's happening across your properties today.";
    heroActions = `<a class="btn btn-primary" href="PropertyServlet?action=add">${icon("plus")} Add property</a>
        <a class="btn btn-ghost" href="TenantServlet?action=form">${icon("door-open")} Admit tenant</a>`;
  } else if (isMaint) {
    heroSub = `You have <strong>${open}</strong> open work order${open === 1 ? "" : "s"}${high > 0 ? ", " + high + " marked high priority" : ""}.`;
    heroActions = `<a class="btn btn-primary" href="MaintenanceRequestServlet?action=list">${icon("clipboard-list")} Open work orders</a>`;
  } else if (isTenant) {
    heroSub = "Everything about your home, applications and repairs in one place.";
    heroActions = `<a class="btn btn-primary" href="TenantAddApplication.jsp">${icon("file-plus")} Apply for a property</a>
        <a class="btn btn-ghost" href="MaintenanceRequestServlet?action=new">${icon("wrench")} Report an issue</a>`;
  } else {
    heroSub = "An overview of your portfolio and the maintenance on it.";
    heroActions = `<a class="btn btn-primary" href="PropertyListServlet">${icon("key")} My properties</a>
        <a class="btn btn-ghost" href="ReportServlet?action=maintenance">${icon("download")} Maintenance report</a>`;
  }

  return `<div class="dash">
    <section class="dash-hero">
        <div>
            <p class="dash-kicker">${label} dashboard</p>
            <h1>${greeting}, ${esc(first)}</h1>
            <p class="dash-sub">${heroSub}</p>
        </div>
        <div class="dash-hero-actions">${heroActions}</div>
    </section>

    ${alerts(req)}
    ${dataError ? `<div class="alert alert-error">${icon("alert")}<span>${dataError}</span></div>` : ""}

    <div class="kpis">${kpis}</div>

    <div class="dash-grid">
        <div class="dash-col">${main}</div>
        <div class="dash-col">${side}</div>
    </div>
</div>`;
}

module.exports = { render };
