// Rental applications: ApplicationList.jsp, AddApplication.jsp, EditApplication.jsp,
// TenantAddApplication.jsp, TenantApplicationList.jsp (+ applicationForm.jspf).
const { esc, icon, badge } = require("../util");
const { alerts } = require("../layout");

function list(req, apps) {
  const pending = apps.filter((a) => a.status === "Pending").length;
  return `<section class="page-hero h-apps">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Applications</div>
        <h1>Rental Applications</h1>
        <p>${apps.length} applications &middot; <strong>${pending}</strong> waiting for a decision.</p>
    </div>
</section>

<main class="page">
    ${alerts(req)}
    <div class="card">
        <div class="card-head">
            <input type="text" id="q" placeholder="Search applicant, address or status&hellip;" style="max-width:320px" oninput="filterRows('q','rows')">
            <a href="ApplicationServlet?action=new" class="btn btn-primary">${icon("plus")} New application</a>
        </div>
        ${apps.length === 0 ? `<div class="empty"><div class="icon">${icon("file-text")}</div><p>No applications yet.</p></div>` : `
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Applicant</th><th>Property</th><th>Date</th><th>Status</th><th></th></tr></thead>
                <tbody id="rows">
                ${apps.map((a) => {
                  const id = a.applicationID;
                  return `
                    <tr>
                        <td>${esc(a.applicantName)}</td>
                        <td>${esc(a.address)}<div class="small muted">${esc(a.type)}</div></td>
                        <td class="nowrap">${a.date}</td>
                        <td><span class="${badge(a.status)}">${esc(a.status)}</span></td>
                        <td><div class="actions">
                            ${a.status === "Pending" ? `
                                <a class="btn btn-sm btn-approve" href="ApplicationServlet?action=approve&applicationID=${id}">${icon("check")} Approve</a>
                                <a class="btn btn-sm btn-reject" href="ApplicationServlet?action=reject&applicationID=${id}">${icon("x")} Reject</a>`
                              : a.status === "Approved" ? `
                                <a class="btn btn-sm btn-dark" href="TenantServlet?action=form&userID=${a.tenantID}&propertyID=${a.propertyID}">${icon("door-open")} Admit tenant</a>` : ""}
                            <a class="btn btn-sm btn-edit" href="ApplicationServlet?action=edit&applicationID=${id}">${icon("pencil")} Edit</a>
                            <a class="btn btn-sm btn-outline" href="ApplicationServlet?action=delete&applicationID=${id}" onclick="return confirm('Delete this application?')">${icon("trash")} Delete</a>
                        </div></td>
                    </tr>`;
                }).join("")}
                </tbody>
            </table>
        </div>`}
    </div>
</main>`;
}

function applicationForm(af, tenants, props) {
  return `<div class="form-grid">
    <div class="field">
        <label for="tenantID">Applicant (tenant)</label>
        <select id="tenantID" name="tenantID" required>
            <option value="" disabled ${af == null ? "selected" : ""}>Choose a tenant&hellip;</option>
            ${tenants.map((u) => `<option value="${u.userID}" ${af != null && af.tenantID === u.userID ? "selected" : ""}>${esc(u.name)} (ID ${u.userID})</option>`).join("")}
        </select>
    </div>
    <div class="field">
        <label for="propertyID">Property</label>
        <select id="propertyID" name="propertyID" required>
            <option value="" disabled ${af == null ? "selected" : ""}>Choose a property&hellip;</option>
            ${props.map((p) => `<option value="${p.propertyID}" ${af != null && af.propertyID === p.propertyID ? "selected" : ""}>${esc(p.address)} &middot; ${esc(p.status)}</option>`).join("")}
        </select>
    </div>
    <div class="field">
        <label for="date">Application date</label>
        <input type="date" id="date" name="date" required data-today value="${af != null && af.date ? esc(af.date) : ""}">
    </div>
    <div class="field">
        <label for="status">Status</label>
        <select id="status" name="status">
            ${["Pending", "Approved", "Rejected"].map((s) => `<option ${af != null && s === af.status ? "selected" : ""}>${s}</option>`).join("")}
        </select>
    </div>
</div>`;
}

function add(req, af, tenants, props, error) {
  return `<section class="page-hero h-apps">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="ApplicationServlet?action=list">Applications</a> / New</div>
        <h1>Capture a rental application</h1>
        <p>Record an application on behalf of a tenant.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="ApplicationServlet" method="POST">
            <input type="hidden" name="action" value="add">
            ${applicationForm(af, tenants, props)}
            <div class="form-actions">
                <a class="btn btn-outline" href="ApplicationServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Submit application</button>
            </div>
        </form>
    </div>
</main>`;
}

function edit(req, af, tenants, props, error) {
  return `<section class="page-hero h-apps">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="ApplicationServlet?action=list">Applications</a> / Edit</div>
        <h1>Edit application</h1>
        <p>Update the applicant, property, date or decision.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="ApplicationServlet" method="POST">
            <input type="hidden" name="action" value="update">
            <input type="hidden" name="applicationID" value="${af.applicationID}">
            ${applicationForm(af, tenants, props)}
            <div class="form-actions">
                <a class="btn btn-outline" href="ApplicationServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Save changes</button>
            </div>
        </form>
    </div>
</main>`;
}

function tenantAdd(req, all, error) {
  const chosen = (req.body && req.body.propertyID) || req.query.propertyID || null;
  const available = all.filter((p) => p.status === "Available");
  const s = req.session;
  return `<section class="page-hero h-apps">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Apply</div>
        <h1>Apply for a property</h1>
        <p>Your application goes straight to the property manager and starts as <strong>Pending</strong>.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        ${available.length === 0 ? `<div class="empty"><div class="icon">${icon("house")}</div><p>There are no available properties right now. Please check back soon.</p></div>` : `
        <form action="ApplicationServlet" method="POST">
            <input type="hidden" name="action" value="add">
            <input type="hidden" name="status" value="Pending">
            <div class="form-grid">
                <div class="field full">
                    <label>Applicant</label>
                    <input type="text" value="${esc(s.name)} (User #${s.userID})" readonly>
                </div>
                <div class="field full">
                    <label for="propertyID">Property you are applying for</label>
                    <select id="propertyID" name="propertyID" required>
                        <option value="" disabled ${chosen == null ? "selected" : ""}>Choose an available property&hellip;</option>
                        ${available.map((p) => `
                            <option value="${p.propertyID}" ${String(p.propertyID) === String(chosen) ? "selected" : ""}>
                                ${esc(p.address)} &middot; ${esc(p.type)}, ${p.rooms} room${p.rooms === 1 ? "" : "s"}, ${p.size} m&sup2;
                            </option>`).join("")}
                    </select>
                </div>
                <div class="field">
                    <label for="date">Application date</label>
                    <input type="date" id="date" name="date" required data-today>
                </div>
            </div>
            <div class="form-actions">
                <a class="btn btn-outline" href="Welcome.jsp">Cancel</a>
                <button type="submit" class="btn btn-primary">Submit application</button>
            </div>
        </form>`}
    </div>
</main>`;
}

function mine(req, apps) {
  return `<section class="page-hero h-apps">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / My applications</div>
        <h1>My Rental Applications</h1>
        <p>Follow the progress of every application you have submitted.</p>
    </div>
</section>

<main class="page">
    ${alerts(req)}
    <div class="card">
        <div class="card-head">
            <h2>Applications</h2>
            <a href="TenantAddApplication.jsp" class="btn btn-primary">${icon("plus")} New application</a>
        </div>
        ${apps.length === 0 ? `<div class="empty"><div class="icon">${icon("file-text")}</div><p>You haven't submitted any applications yet.</p></div>` : `
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Property</th><th>Submitted</th><th>Status</th></tr></thead>
                <tbody>
                ${apps.map((a) => `
                    <tr>
                        <td><a href="PropertyServlet?action=view&propertyID=${a.propertyID}">${esc(a.address)}</a><div class="small muted">${esc(a.type)}</div></td>
                        <td class="nowrap">${a.date}</td>
                        <td><span class="${badge(a.status)}">${esc(a.status)}</span></td>
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>`}
    </div>
</main>`;
}

module.exports = { list, add, edit, tenantAdd, mine };
