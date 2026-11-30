// Maintenance: MaintenanceList.jsp, MaintenanceRequest.jsp, EditMaintenance.jsp.
const { esc, escOr, icon, badge } = require("../util");
const { alerts } = require("../layout");
const { param } = require("./tenants");

const money2 = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function list(req, reqs, error) {
  const role = req.session.role;
  const canEdit = role === "Admin" || role === "Manager" || role === "Maintenance";
  const canDelete = role === "Admin";
  const canLog = role !== "Owner" && role !== "Maintenance";
  let open = 0, total = 0;
  for (const r of reqs || []) {
    if (r.status !== "Resolved") open++;
    total += Number(r.cost) || 0;
  }
  return `<section class="page-hero h-maint">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Maintenance</div>
        <h1>${role === "Tenant" ? "My Maintenance Requests" : role === "Maintenance" ? "Work Orders" : "Maintenance Requests"}</h1>
        <p>${reqs ? reqs.length : 0} requests &middot; <strong>${open}</strong> open &middot; R ${money2(total)} total cost.</p>
    </div>
</section>

<main class="page">
    ${alerts(req, { error })}
    <div class="card">
        <div class="card-head">
            <div class="toolbar" style="flex:1">
                <input type="text" id="q" placeholder="Search description, tenant or address&hellip;" style="max-width:320px" oninput="filterRows('q','rows')">
            </div>
            ${canLog ? `<a href="MaintenanceRequestServlet?action=new" class="btn btn-primary">${icon("plus")} New request</a>` : ""}
        </div>
        ${!reqs || reqs.length === 0 ? `<div class="empty"><div class="icon">${icon("wrench")}</div><p>No maintenance requests found.</p></div>` : `
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Issue</th><th>Tenant / Property</th><th>Priority</th><th>Status</th><th>Cost</th><th>Notes</th>${canEdit ? "<th></th>" : ""}</tr></thead>
                <tbody id="rows">
                ${reqs.map((r) => `
                    <tr>
                        <td style="max-width:260px">${esc(r.description)}</td>
                        <td>${esc(r.tenantName)}<div class="small muted">${esc(r.address)}</div></td>
                        <td><span class="${badge(r.priority)}">${esc(r.priority)}</span></td>
                        <td><span class="${badge(r.status)}">${r.status === "InProgress" ? "In progress" : esc(r.status)}</span></td>
                        <td class="money">R ${r.cost}</td>
                        <td class="small muted" style="max-width:220px">${escOr(r.resolutionNotes, "No notes yet")}</td>
                        ${canEdit ? `
                        <td><div class="actions">
                            <a class="btn btn-sm btn-edit" href="MaintenanceRequestServlet?action=edit&requestID=${r.requestID}">${icon("pencil")} Update</a>
                            ${canDelete ? `<a class="btn btn-sm btn-danger" href="MaintenanceRequestServlet?action=delete&requestID=${r.requestID}" onclick="return confirm('Permanently delete this request?')">${icon("trash")} Delete</a>` : ""}
                        </div></td>` : ""}
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>`}
    </div>
</main>`;
}

function newForm(req, leases, error) {
  const isTenant = req.session.role === "Tenant";
  const chosen = param(req, "tenantID");
  const chosenPriority = param(req, "priority");
  return `<section class="page-hero h-maint">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="MaintenanceRequestServlet?action=list">Maintenance</a> / New</div>
        <h1>Report a maintenance issue</h1>
        <p>Describe the problem and how urgent it is. The maintenance team will update you as work progresses.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        ${leases.length === 0 ? `
            <div class="empty">
                <div class="icon">${icon("key")}</div>
                <p>${isTenant ? "You don't have a lease yet, so there is no property to log a request against."
                              : "There are no leases yet. Admit a tenant first, then log requests against their lease."}</p>
            </div>` : `
        <form action="MaintenanceRequestServlet" method="POST">
            <input type="hidden" name="action" value="add">
            <div class="form-grid">
                <div class="field full">
                    <label for="tenantID">${isTenant ? "Your property" : "Tenant and property (lease)"}</label>
                    <select id="tenantID" name="tenantID" required>
                        ${leases.length > 1 ? `<option value="" disabled ${chosen == null ? "selected" : ""}>Choose&hellip;</option>` : ""}
                        ${leases.map((l) => `
                            <option value="${l.tenantID}" ${String(l.tenantID) === chosen ? "selected" : ""}>
                                ${isTenant ? "" : esc(l.tenantName) + " &middot; "}${esc(l.address)}${l.status === "Ended" ? " (lease ended)" : ""}
                            </option>`).join("")}
                    </select>
                </div>
                <div class="field full">
                    <label for="description">What's the problem?</label>
                    <textarea id="description" name="description" rows="4" maxlength="255" required placeholder="e.g. The kitchen tap is leaking under the sink.">${esc(param(req, "description"))}</textarea>
                </div>
                <div class="field">
                    <label for="priority">Priority</label>
                    <select id="priority" name="priority" required>
                        <option value="Low" ${chosenPriority === "Low" ? "selected" : ""}>Low &mdash; not urgent</option>
                        <option value="Medium" ${chosenPriority == null || chosenPriority === "Medium" ? "selected" : ""}>Medium &mdash; normal</option>
                        <option value="High" ${chosenPriority === "High" ? "selected" : ""}>High &mdash; emergency</option>
                    </select>
                </div>
                <div class="field">
                    <label>Status</label>
                    <input type="text" value="Pending" readonly>
                </div>
                <div class="field full">
                    <label for="resolutionNotes">Extra notes <span class="muted">(optional &mdash; access times, contact details)</span></label>
                    <textarea id="resolutionNotes" name="resolutionNotes" rows="2" maxlength="255">${esc(param(req, "resolutionNotes"))}</textarea>
                </div>
            </div>
            <div class="form-actions">
                <a class="btn btn-outline" href="MaintenanceRequestServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Submit request</button>
            </div>
        </form>`}
    </div>
</main>`;
}

function edit(req, r, error) {
  return `<section class="page-hero h-maint">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="MaintenanceRequestServlet?action=list">Maintenance</a> / Update</div>
        <h1>Update maintenance request</h1>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="MaintenanceRequestServlet" method="POST">
            <input type="hidden" name="action" value="update">
            <input type="hidden" name="requestID" value="${r.requestID}">
            <div class="form-grid">
                <div class="field full">
                    <label>Reported issue</label>
                    <div class="info-box">${esc(r.description)}</div>
                </div>
                <div class="field">
                    <label for="priority">Priority</label>
                    <select id="priority" name="priority">
                        ${["Low", "Medium", "High"].map((p) => `<option ${p === r.priority ? "selected" : ""}>${p}</option>`).join("")}
                    </select>
                </div>
                <div class="field">
                    <label for="status">Job status</label>
                    <select id="status" name="status">
                        <option value="Pending" ${r.status === "Pending" ? "selected" : ""}>Pending</option>
                        <option value="InProgress" ${r.status === "InProgress" ? "selected" : ""}>In progress</option>
                        <option value="Resolved" ${r.status === "Resolved" ? "selected" : ""}>Resolved</option>
                    </select>
                </div>
                <div class="field">
                    <label for="cost">Cost (R)</label>
                    <input type="number" id="cost" name="cost" step="0.01" min="0" value="${Number(r.cost || 0).toFixed(2)}">
                </div>
                <div class="field full">
                    <label for="resolutionNotes">Resolution notes</label>
                    <textarea id="resolutionNotes" name="resolutionNotes" rows="4" maxlength="255" placeholder="What was done, parts ordered, follow-up needed&hellip;">${esc(r.resolutionNotes)}</textarea>
                </div>
            </div>
            <div class="form-actions">
                <a class="btn btn-outline" href="MaintenanceRequestServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Save update</button>
            </div>
        </form>
    </div>
</main>`;
}

module.exports = { list, newForm, edit };
