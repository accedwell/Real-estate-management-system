// Reports: Reports.jsp, EditReport.jsp, summary_report.jsp,
// property_maintenance_report.jsp, tenant_report.jsp, application_report.jsp.
const { esc, escOr, icon, badge, today } = require("../util");
const { alerts, exportButtons } = require("../layout");

const money2 = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const FILTER_GRID = `class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); align-items:end; margin-bottom:22px"`;

/** Maps a saved report's type, e.g. "Tenant Report (PDF)", to the export action that regenerates it. */
function exportAction(type) {
  if (!type) return null;
  const t = type.toUpperCase();
  const fmt = t.includes("(PDF)") ? "PDF" : t.includes("(CSV)") ? "CSV" : t.includes("(TXT)") ? "TXT" : null;
  if (!fmt) return null;
  if (t.startsWith("MAINTENANCE")) return "export" + fmt;
  if (t.startsWith("TENANT")) return "exportLeases" + fmt;
  if (t.startsWith("PROPERTY")) return "exportApps" + fmt;
  return null;
}

function hub(req, reports, error) {
  const role = req.session.role;
  const canManageRecords = role === "Admin" || role === "Manager";
  return `<section class="page-hero h-reports">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Reports</div>
        <h1>Reports &amp; Compliance</h1>
        <p>Live on-screen reports with filters, plus PDF, CSV and plain-text exports for audits.</p>
    </div>
</section>

<main class="page">
    ${alerts(req, { error })}

    <div class="tiles">
        <a class="tile" href="ReportServlet?action=summary"><span class="ico">${icon("trending-up")}</span><h3>Management summary</h3><p>Properties, leases, open maintenance and pending applications.</p></a>
        <a class="tile" href="ReportServlet?action=maintenance"><span class="ico">${icon("wrench")}</span><h3>Maintenance history</h3><p>Requests by property and tenant, filtered by status and priority.</p></a>
        <a class="tile" href="ReportServlet?action=tenantLease"><span class="ico">${icon("clipboard-list")}</span><h3>Tenant leases</h3><p>Tenants, their properties and lease dates.</p></a>
        <a class="tile" href="ReportServlet?action=application"><span class="ico">${icon("file-plus")}</span><h3>Applications</h3><p>Pending, approved and rejected applications.</p></a>
    </div>

    <div class="card" style="margin-top:28px">
        <div class="card-head"><div><h2>Quick export</h2><p>Download a full report straight away. It is logged below.</p></div></div>
        <form action="ReportServlet" method="GET" onsubmit="return route()">
            <input type="hidden" id="act" name="action" value="list">
            <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); align-items:end">
                <div class="field">
                    <label for="rt">Report</label>
                    <select id="rt">
                        <option value="Tenant">Tenant leases</option>
                        <option value="Maintenance">Maintenance</option>
                        <option value="Property">Property applications</option>
                    </select>
                </div>
                <div class="field">
                    <label for="ff">Format</label>
                    <select id="ff">
                        <option value="PDF">PDF document</option>
                        <option value="CSV">CSV spreadsheet</option>
                        <option value="TXT">Plain text</option>
                    </select>
                </div>
                <div class="field">
                    <label for="date">Report date</label>
                    <input type="date" id="date" name="date" data-today>
                </div>
                <div class="field"><button type="submit" class="btn btn-primary btn-block">${icon("download")} Download</button></div>
            </div>
        </form>
    </div>

    <div class="card">
        <div class="card-head"><div><h2>Report log</h2><p>${reports.length} generated report${reports.length === 1 ? "" : "s"}.</p></div></div>
        ${reports.length === 0 ? `<div class="empty"><div class="icon">${icon("folder-open")}</div><p>No reports yet. Export one above to see it here.</p></div>` : `
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Type</th><th>By user</th><th>Date</th><th>File</th><th></th></tr></thead>
                <tbody>
                ${reports.map((r) => {
                  const ex = exportAction(r.type);
                  return `
                    <tr>
                        <td>${esc(r.type)}</td>
                        <td>User ${r.generatedBy}</td>
                        <td>${r.date}</td>
                        <td class="small muted">${esc(r.filePath)}</td>
                        <td><div class="actions">
                            ${ex ? `<a class="btn btn-sm btn-dark" href="ReportServlet?action=${ex}">${icon("refresh")} Regenerate</a>` : ""}
                            ${canManageRecords ? `
                            <a class="btn btn-sm btn-edit" href="ReportServlet?action=edit&reportID=${r.reportID}">${icon("pencil")} Edit</a>
                            <a class="btn btn-sm btn-danger" href="ReportServlet?action=delete&reportID=${r.reportID}" onclick="return confirm('Remove this report record?')">${icon("trash")} Remove</a>` : ""}
                        </div></td>
                    </tr>`;
                }).join("")}
                </tbody>
            </table>
        </div>`}
    </div>
</main>`;
}

const HUB_SCRIPT = `<script src="js/app.js"></script>
<script>
    function route() {
        var t = document.getElementById('rt').value, f = document.getElementById('ff').value;
        var map = { Tenant: 'exportLeases', Maintenance: 'export', Property: 'exportApps' };
        document.getElementById('act').value = map[t] + f;
        return true;
    }
</script>`;

function editReport(req, rep, users) {
  return `<section class="page-hero h-reports">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="Reports.jsp">Reports</a> / Edit</div>
        <h1>Edit report record</h1>
        <p>Correct the details stored in the report log.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req)}
        <form action="ReportServlet" method="POST">
            <input type="hidden" name="action" value="update">
            <input type="hidden" name="reportID" value="${rep.reportID}">
            <div class="form-grid">
                <div class="field">
                    <label for="type">Report type</label>
                    <input type="text" id="type" name="type" maxlength="50" required value="${esc(rep.type)}">
                </div>
                <div class="field">
                    <label for="generatedBy">Generated by</label>
                    <select id="generatedBy" name="generatedBy" required>
                        ${users.map((u) => `<option value="${u.userID}" ${u.userID === rep.generatedBy ? "selected" : ""}>${esc(u.name)} (ID ${u.userID})</option>`).join("")}
                    </select>
                </div>
                <div class="field">
                    <label for="date">Date</label>
                    <input type="date" id="date" name="date" required value="${rep.date || ""}">
                </div>
                <div class="field">
                    <label for="filePath">File path</label>
                    <input type="text" id="filePath" name="filePath" maxlength="255" required value="${esc(rep.filePath)}">
                </div>
            </div>
            <div class="form-actions">
                <a class="btn btn-outline" href="Reports.jsp">Cancel</a>
                <button type="submit" class="btn btn-dark">Save changes</button>
            </div>
        </form>
    </div>
</main>`;
}

function summary(req, m) {
  return `<section class="page-hero h-reports">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="Reports.jsp">Reports</a> / Summary</div>
        <h1>Management Summary</h1>
        <p>Live totals across the whole system, as at ${today()}.</p>
    </div>
</section>

<main class="page">
    <div class="card">
        <div class="card-head"><h2>Key figures</h2>${exportButtons("exportSummary", "")}</div>
        <div class="stats">
            <div class="stat"><h3>Total properties</h3><div class="num">${m.totalProperties || 0}</div><p>Registered listings</p></div>
            <div class="stat"><h3>Lease records</h3><div class="num">${m.activeLeases || 0}</div><p>Tenant leases on file</p></div>
            <div class="stat"><h3>Open maintenance</h3><div class="num">${m.openMaintenance || 0}</div><p>Pending or in progress</p></div>
            <div class="stat"><h3>Pending applications</h3><div class="num">${m.pendingApps || 0}</div><p>Awaiting approval</p></div>
        </div>
        <div class="form-actions"><a class="btn btn-outline" href="Reports.jsp">${icon("arrow-left")} Back to reports</a></div>
    </div>
</main>`;
}

function maintenance(req, data, status, priority) {
  const isOwner = req.session.role === "Owner";
  const total = data.reduce((s, r) => s + (Number(r.cost) || 0), 0);
  const query = "&status=" + encodeURIComponent(status) + "&priority=" + encodeURIComponent(priority);
  const opt = (pairs, cur) => pairs.map(([v, l]) => `<option value="${v}" ${v.toLowerCase() === cur.toLowerCase() ? "selected" : ""}>${l}</option>`).join("");
  return `<section class="page-hero h-maint">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / ${!isOwner ? `<a href="Reports.jsp">Reports</a> / ` : ""}Maintenance</div>
        <h1>Maintenance Report</h1>
        <p>${isOwner ? "Requests on properties you own. " : ""}${data.length} request${data.length === 1 ? "" : "s"} &middot; total cost R ${money2(total)}.</p>
    </div>
</section>

<main class="page">
    <div class="card">
        <form action="ReportServlet" method="GET" ${FILTER_GRID}>
            <input type="hidden" name="action" value="maintenance">
            <div class="field">
                <label for="status">Status</label>
                <select id="status" name="status">
                    ${opt([["ALL", "All statuses"], ["Pending", "Pending"], ["InProgress", "In progress"], ["Resolved", "Resolved"]], status)}
                </select>
            </div>
            <div class="field">
                <label for="priority">Priority</label>
                <select id="priority" name="priority">
                    ${opt([["ALL", "All priorities"], ["Low", "Low"], ["Medium", "Medium"], ["High", "High"]], priority)}
                </select>
            </div>
            <div class="field" style="display:flex; gap:8px">
                <button type="submit" class="btn btn-dark">${icon("filter")} Filter</button>
                <a class="btn btn-outline" href="ReportServlet?action=maintenance">Clear</a>
            </div>
        </form>

        <div class="card-head"><h2>Requests</h2>${exportButtons("export", query)}</div>
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Property</th><th>Tenant</th><th>Issue</th><th>Priority</th><th>Cost</th><th>Status</th></tr></thead>
                <tbody>
                ${data.length === 0 ? `<tr><td colspan="6" class="empty">No maintenance requests match these filters.</td></tr>` : data.map((row) => `
                    <tr>
                        <td>${esc(row.address)}</td>
                        <td><strong>${esc(row.tenantName)}</strong></td>
                        <td style="max-width:280px">${esc(row.description)}</td>
                        <td><span class="${badge(row.priority)}">${esc(row.priority)}</span></td>
                        <td class="money">R ${esc(row.cost)}</td>
                        <td><span class="${badge(row.status)}">${row.status === "InProgress" ? "In progress" : esc(row.status)}</span></td>
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>
        <div class="form-actions"><a class="btn btn-outline" href="${isOwner ? "Welcome.jsp" : "Reports.jsp"}">${icon("arrow-left")} Back</a></div>
    </div>
</main>`;
}

function tenantLeases(req, data, start, end) {
  const query = "&startDate=" + encodeURIComponent(start) + "&endDate=" + encodeURIComponent(end);
  return `<section class="page-hero h-reports">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="Reports.jsp">Reports</a> / Leases</div>
        <h1>Tenant Lease Report</h1>
        <p>${data.length} lease${data.length === 1 ? "" : "s"}${start ? " starting from " + esc(start) : ""}${end ? " and ending by " + esc(end) : ""}.</p>
    </div>
</section>

<main class="page">
    <div class="card">
        <form action="ReportServlet" method="GET" ${FILTER_GRID}>
            <input type="hidden" name="action" value="tenantLease">
            <div class="field"><label for="startDate">Lease starts on/after</label><input type="date" id="startDate" name="startDate" value="${esc(start)}"></div>
            <div class="field"><label for="endDate">Lease ends on/before</label><input type="date" id="endDate" name="endDate" value="${esc(end)}"></div>
            <div class="field" style="display:flex; gap:8px">
                <button type="submit" class="btn btn-dark">${icon("filter")} Filter</button>
                <a class="btn btn-outline" href="ReportServlet?action=tenantLease">Clear</a>
            </div>
        </form>
        <p class="hint" style="margin:-10px 0 18px">Both dates are needed for the filter to apply.</p>

        <div class="card-head"><h2>Leases</h2>${exportButtons("exportLeases", query)}</div>
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Tenant</th><th>Property</th><th>Lease start</th><th>Lease end</th></tr></thead>
                <tbody>
                ${data.length === 0 ? `<tr><td colspan="4" class="empty">No leases found for the selected dates.</td></tr>` : data.map((row) => `
                    <tr>
                        <td><strong>${esc(row.tenantName)}</strong></td>
                        <td>${esc(row.address)}</td>
                        <td>${esc(row.leaseStart)}</td>
                        <td>${escOr(row.leaseEnd, "Open-ended")}</td>
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>
        <div class="form-actions"><a class="btn btn-outline" href="Reports.jsp">${icon("arrow-left")} Back to reports</a></div>
    </div>
</main>`;
}

function applications(req, data, status) {
  const query = "&status=" + encodeURIComponent(status);
  return `<section class="page-hero h-reports">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="Reports.jsp">Reports</a> / Applications</div>
        <h1>Property Applications Report</h1>
        <p>${data.length} application${data.length === 1 ? "" : "s"} &middot; status: ${status === "ALL" ? "all" : esc(status)}.</p>
    </div>
</section>

<main class="page">
    <div class="card">
        <form action="ReportServlet" method="GET" ${FILTER_GRID}>
            <input type="hidden" name="action" value="application">
            <div class="field">
                <label for="status">Status</label>
                <select id="status" name="status">
                    ${["ALL", "Pending", "Approved", "Rejected"].map((s) => `<option value="${s}" ${s.toLowerCase() === status.toLowerCase() ? "selected" : ""}>${s === "ALL" ? "All statuses" : s}</option>`).join("")}
                </select>
            </div>
            <div class="field" style="display:flex; gap:8px">
                <button type="submit" class="btn btn-dark">${icon("filter")} Filter</button>
                <a class="btn btn-outline" href="ReportServlet?action=application">Clear</a>
            </div>
        </form>

        <div class="card-head"><h2>Applications</h2>${exportButtons("exportApps", query)}</div>
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Applicant</th><th>Property</th><th>Date</th><th>Status</th></tr></thead>
                <tbody>
                ${data.length === 0 ? `<tr><td colspan="4" class="empty">No applications match this filter.</td></tr>` : data.map((row) => `
                    <tr>
                        <td><strong>${esc(row.applicantName)}</strong></td>
                        <td>${esc(row.address)}</td>
                        <td>${esc(row.date)}</td>
                        <td><span class="${badge(row.status)}">${esc(row.status)}</span></td>
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>
        <div class="form-actions"><a class="btn btn-outline" href="Reports.jsp">${icon("arrow-left")} Back to reports</a></div>
    </div>
</main>`;
}

module.exports = { hub, HUB_SCRIPT, editReport, summary, maintenance, tenantLeases, applications };
