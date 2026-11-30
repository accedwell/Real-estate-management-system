// Tenants & leases: TenantList.jsp, TenantForm.jsp, EditTenant.jsp, assign_tenant.jsp.
const { esc, icon } = require("../util");
const { alerts } = require("../layout");

/** A request parameter from the form body or the query string (like request.getParameter). */
const param = (req, name) => {
  const v = req.body && req.body[name] !== undefined ? req.body[name] : req.query[name];
  return v === undefined ? null : String(v);
};

function list(req, leases, error) {
  const active = leases.filter((l) => l.status === "Active").length;
  return `<section class="page-hero h-tenants">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Tenants</div>
        <h1>Tenants &amp; Leases</h1>
        <p>${leases.length} lease records &middot; ${active} active.</p>
    </div>
</section>

<main class="page">
    ${alerts(req, { error })}
    <div class="card">
        <div class="card-head">
            <input type="text" id="q" placeholder="Search tenant or address&hellip;" style="max-width:320px" oninput="filterRows('q','rows')">
            <div class="toolbar">
                <a href="assign_tenant.jsp" class="btn btn-outline">Assign by ID</a>
                <a href="TenantServlet?action=form" class="btn btn-primary">${icon("plus")} Admit / release tenant</a>
            </div>
        </div>
        ${leases.length === 0 ? `<div class="empty"><div class="icon">${icon("users")}</div><p>No leases recorded yet.</p></div>` : `
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Tenant</th><th>Property</th><th>Start</th><th>End</th><th>Status</th><th></th></tr></thead>
                <tbody id="rows">
                ${leases.map((l) => `
                    <tr>
                        <td><strong>${esc(l.tenantName)}</strong><div class="small muted">${esc(l.email)}</div></td>
                        <td>${esc(l.address)}</td>
                        <td>${l.leaseStart}</td>
                        <td>${!l.leaseEnd ? "<span class='muted'>Open-ended</span>" : l.leaseEnd}</td>
                        <td><span class="badge ${l.status === "Active" ? "badge-active" : ""}">${l.status}</span></td>
                        <td><div class="actions">
                            <a class="btn btn-sm btn-edit" href="TenantServlet?action=edit&tenantID=${l.tenantID}">${icon("pencil")} Edit</a>
                            <a class="btn btn-sm btn-danger" href="TenantServlet?action=remove&tenantID=${l.tenantID}"
                               onclick="return confirm('Delete this lease record permanently?')">${icon("trash")} Delete</a>
                        </div></td>
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>`}
    </div>
</main>`;
}

function form(req, users, properties, error) {
  const selUser = param(req, "userID");
  const selProp = param(req, "propertyID");
  const leaving = param(req, "action") === "leave";
  return `<section class="page-hero h-tenants">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="TenantServlet?action=list">Tenants</a> / Admission</div>
        <h1>Admit or release a tenant</h1>
        <p>Admitting creates a lease and marks the property as Rented. A departure closes the lease today and makes the property Available.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="TenantServlet" method="POST" id="tf">
            <div class="form-grid">
                <div class="field full">
                    <label>What would you like to do?</label>
                    <select name="action" id="act" onchange="toggleDates()">
                        <option value="admit" ${leaving ? "" : "selected"}>Admit tenant (start a lease)</option>
                        <option value="leave" ${leaving ? "selected" : ""}>Tenant is leaving (end the lease)</option>
                    </select>
                </div>
                <div class="field">
                    <label for="userID">Tenant</label>
                    <select id="userID" name="userID" required>
                        <option value="" disabled ${selUser == null ? "selected" : ""}>Choose a tenant&hellip;</option>
                        ${users.map((u) => `<option value="${u.userID}" ${String(u.userID) === selUser ? "selected" : ""}>${esc(u.name)} (ID ${u.userID})</option>`).join("")}
                    </select>
                    ${users.length === 0 ? `<p class="hint">No Tenant accounts exist yet.</p>` : ""}
                </div>
                <div class="field">
                    <label for="propertyID">Property</label>
                    <select id="propertyID" name="propertyID" required>
                        <option value="" disabled ${selProp == null ? "selected" : ""}>Choose a property&hellip;</option>
                        ${properties.map((p) => `<option value="${p.propertyID}" ${String(p.propertyID) === selProp ? "selected" : ""}>${esc(p.address)} &middot; ${esc(p.status)}</option>`).join("")}
                    </select>
                </div>
                <div class="field dates">
                    <label for="leaseStart">Lease start</label>
                    <input type="date" id="leaseStart" name="leaseStart" data-today value="${esc(param(req, "leaseStart"))}">
                </div>
                <div class="field dates">
                    <label for="leaseEnd">Lease end <span class="muted">(optional)</span></label>
                    <input type="date" id="leaseEnd" name="leaseEnd" value="${esc(param(req, "leaseEnd"))}">
                </div>
            </div>
            <div class="form-actions">
                <a class="btn btn-outline" href="TenantServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark" id="go">Admit tenant</button>
            </div>
        </form>
    </div>
</main>`;
}

const FORM_SCRIPT = `<script src="js/app.js"></script>
<script>
    function toggleDates() {
        var leave = document.getElementById('act').value === 'leave';
        document.querySelectorAll('.dates').forEach(function (d) { d.style.display = leave ? 'none' : ''; });
        document.getElementById('leaseStart').required = !leave;
        document.getElementById('go').textContent = leave ? 'Record departure' : 'Admit tenant';
    }
    toggleDates();
</script>`;

function edit(req, t, users, properties, error) {
  return `<section class="page-hero h-tenants">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="TenantServlet?action=list">Tenants</a> / Edit</div>
        <h1>Edit lease</h1>
        <p>Change the tenant, property or lease dates.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="TenantServlet" method="POST">
            <input type="hidden" name="action" value="update">
            <input type="hidden" name="tenantID" value="${t.tenantID}">
            <div class="form-grid">
                <div class="field">
                    <label for="userID">Tenant</label>
                    <select id="userID" name="userID" required>
                        ${users.map((u) => `<option value="${u.userID}" ${u.userID === t.userID ? "selected" : ""}>${esc(u.name)} (ID ${u.userID})</option>`).join("")}
                    </select>
                </div>
                <div class="field">
                    <label for="propertyID">Property</label>
                    <select id="propertyID" name="propertyID" required>
                        ${properties.map((p) => `<option value="${p.propertyID}" ${p.propertyID === t.propertyID ? "selected" : ""}>${esc(p.address)}</option>`).join("")}
                    </select>
                </div>
                <div class="field">
                    <label for="leaseStart">Lease start</label>
                    <input type="date" id="leaseStart" name="leaseStart" required value="${t.leaseStart || ""}">
                </div>
                <div class="field">
                    <label for="leaseEnd">Lease end <span class="muted">(optional)</span></label>
                    <input type="date" id="leaseEnd" name="leaseEnd" value="${t.leaseEnd || ""}">
                </div>
            </div>
            <div class="form-actions">
                <a class="btn btn-outline" href="TenantServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Save changes</button>
            </div>
        </form>
    </div>
</main>`;
}

function assign(req, { error = null, success = null } = {}) {
  return `<section class="page-hero h-tenants">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="TenantServlet?action=list">Tenants</a> / Assign by ID</div>
        <h1>Assign a lease to a tenant</h1>
        <p>Quick entry by ID. Every field is validated (required fields, numbers, dates and length) before the lease is saved.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error, success })}
        <form action="AssignTenantServlet" method="POST" novalidate>
            <div class="form-grid">
                <div class="field">
                    <label for="tenantID">Tenant user ID</label>
                    <input type="text" id="tenantID" name="tenantID" placeholder="e.g. 2" value="${esc(param(req, "tenantID"))}">
                </div>
                <div class="field">
                    <label for="propertyID">Property ID</label>
                    <input type="text" id="propertyID" name="propertyID" placeholder="e.g. 1" value="${esc(param(req, "propertyID"))}">
                </div>
                <div class="field">
                    <label for="leaseStart">Lease start date</label>
                    <input type="date" id="leaseStart" name="leaseStart" value="${esc(param(req, "leaseStart"))}">
                </div>
                <div class="field">
                    <label for="leaseEnd">Lease end date</label>
                    <input type="date" id="leaseEnd" name="leaseEnd" value="${esc(param(req, "leaseEnd"))}">
                </div>
                <div class="field full">
                    <label for="notes">Lease terms / notes <span class="muted">(max 100 characters)</span></label>
                    <textarea id="notes" name="notes" rows="3" placeholder="Special conditions&hellip;">${esc(param(req, "notes"))}</textarea>
                    <p class="hint"><span id="count">0</span>/100 characters</p>
                </div>
            </div>
            <div class="form-actions">
                <a class="btn btn-outline" href="TenantServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Save assignment</button>
            </div>
        </form>
    </div>
</main>`;
}

const ASSIGN_SCRIPT = `<script>
    var n = document.getElementById('notes'), c = document.getElementById('count');
    function upd() { c.textContent = n.value.length; c.style.color = n.value.length > 100 ? '#b91c1c' : ''; }
    n.addEventListener('input', upd); upd();
</script>`;

module.exports = { list, form, FORM_SCRIPT, edit, assign, ASSIGN_SCRIPT, param };
