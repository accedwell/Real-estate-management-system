// Accounts: UserList.jsp, AddUser.jsp, EditUser.jsp, signupclient.jsp, Profile.jsp (+ userForm.jspf).
const { esc, escOr, icon, initial } = require("../util");
const { alerts, roleLabel } = require("../layout");

function list(req, users, error) {
  const me = req.session.userID;
  return `<section class="page-hero h-users">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Users</div>
        <h1>System Users</h1>
        <p>${users.length} accounts across all roles.</p>
    </div>
</section>

<main class="page">
    ${alerts(req, { error })}
    <div class="card">
        <div class="card-head">
            <input type="text" id="q" placeholder="Search name, email or role&hellip;" style="max-width:320px" oninput="filterRows('q','rows')">
            <a href="AddUser.jsp" class="btn btn-primary">${icon("plus")} Add user</a>
        </div>
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Phone</th><th></th></tr></thead>
                <tbody id="rows">
                ${users.map((u) => `
                    <tr>
                        <td><div style="display:flex;align-items:center;gap:10px"><span class="avatar">${initial(u.name)}</span>${esc(u.name)}${me === u.userID ? " <span class='small muted'>(you)</span>" : ""}</div></td>
                        <td><span class="badge badge-role-${u.role ? u.role.toLowerCase() : ""}">${esc(u.role)}</span></td>
                        <td>${esc(u.email)}</td>
                        <td class="nowrap">${escOr(u.phone, "—")}</td>
                        <td><div class="actions">
                            <a class="btn btn-sm btn-edit" href="UserServlet?action=edit&userID=${u.userID}">${icon("pencil")} Edit</a>
                            ${me !== u.userID ? `<a class="btn btn-sm btn-danger" href="UserServlet?action=remove&userID=${u.userID}" onclick="return confirm('Delete this user?')">${icon("trash")} Delete</a>` : ""}
                        </div></td>
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>
    </div>
</main>`;
}

function userForm(uf, isNew) {
  const roles = [["Tenant", "Tenant"], ["Owner", "Property Owner"], ["Agent", "Real Estate Agent"],
    ["Manager", "Property Manager"], ["Maintenance", "Maintenance Staff"], ["Admin", "Administrator"]];
  return `<div class="form-grid">
    <div class="field">
        <label for="name">Full name</label>
        <input type="text" id="name" name="name" maxlength="100" required value="${uf ? esc(uf.name) : ""}">
    </div>
    <div class="field">
        <label for="role">Role</label>
        <select id="role" name="role" required>
            ${!uf ? `<option value="" disabled selected>Choose a role&hellip;</option>` : ""}
            ${roles.map(([v, l]) => `<option value="${v}" ${uf && v === uf.role ? "selected" : ""}>${l}</option>`).join("")}
        </select>
    </div>
    <div class="field">
        <label for="email">Email address</label>
        <input type="email" id="email" name="email" maxlength="100" required value="${uf ? esc(uf.email) : ""}">
    </div>
    <div class="field">
        <label for="phone">Phone number</label>
        <input type="tel" id="phone" name="phone" maxlength="20" placeholder="+27 82 123 4567" value="${uf ? escOr(uf.phone, "") : ""}">
    </div>
    <div class="field full">
        <label for="password">${isNew ? "Temporary password" : "New password"}</label>
        <input type="password" id="password" name="password" minlength="6" ${isNew ? "required" : ""}
               placeholder="${isNew ? "At least 6 characters" : "Leave blank to keep the current password"}">
    </div>
</div>`;
}

function add(req, uf, error) {
  return `<section class="page-hero h-users">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="UserServlet?action=list">Users</a> / New</div>
        <h1>Register a new user</h1>
        <p>Create an account for any role. Share the temporary password with the user securely.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="UserServlet" method="POST">
            <input type="hidden" name="action" value="add">
            ${userForm(uf, true)}
            <div class="form-actions">
                <a class="btn btn-outline" href="UserServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Create user</button>
            </div>
        </form>
    </div>
</main>`;
}

function edit(req, uf, error) {
  return `<section class="page-hero h-users">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="UserServlet?action=list">Users</a> / Edit</div>
        <h1>Edit ${esc(uf.name)}</h1>
        <p>Leave the password empty to keep it unchanged.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="UserServlet" method="POST">
            <input type="hidden" name="action" value="update">
            <input type="hidden" name="userID" value="${uf.userID}">
            ${userForm(uf, false)}
            <div class="form-actions">
                <a class="btn btn-outline" href="UserServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Save changes</button>
            </div>
        </form>
    </div>
</main>`;
}

function addMember(req) {
  return `<section class="page-hero h-users">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Add member</div>
        <h1>Add a new member</h1>
        <p>Create staff, owner or tenant accounts. You stay on this page so you can add several in a row.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req)}
        <form action="RegisterServletClient" method="POST">
            ${userForm(null, true)}
            <div class="form-actions">
                <a class="btn btn-outline" href="UserServlet?action=list">View all users</a>
                <button type="submit" class="btn btn-dark">Create account</button>
            </div>
        </form>
    </div>
</main>`;
}

function profile(req, me) {
  const label = roleLabel(req.session.role);
  return `<section class="page-hero h-users">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / My profile</div>
        <h1>My profile</h1>
        <p>Keep your contact details up to date and your account secure.</p>
    </div>
</section>

<main class="page">
    ${alerts(req)}

    <div class="profile-grid">
        <!-- ---------------------------------------------------- identity card -->
        <aside class="card profile-card">
            <div class="profile-cover"></div>
            <span class="avatar avatar-xl">${initial(me.name)}</span>
            <h2>${esc(me.name)}</h2>
            <span class="badge badge-role-${me.role ? me.role.toLowerCase() : ""}">${label}</span>

            <ul class="profile-facts">
                <li>${icon("mail")}<div><small>Email (used to log in)</small><strong>${esc(me.email)}</strong></div></li>
                <li>${icon("phone")}<div><small>Phone</small><strong>${escOr(me.phone, "Not added yet")}</strong></div></li>
                <li>${icon("shield-check")}<div><small>Access level</small><strong>${label}</strong></div></li>
            </ul>
            <p class="small muted profile-note">${icon("info")} To change your email or role, contact an administrator.</p>
        </aside>

        <!-- ---------------------------------------------------- settings -->
        <section class="card profile-main">
            <div class="tabs" role="tablist">
                <a class="tab active" href="#details" data-tab="details" role="tab">${icon("user")} Personal details</a>
                <a class="tab" href="#security" data-tab="security" role="tab">${icon("lock")} Password &amp; security</a>
            </div>

            <div class="tab-panel" id="tab-details">
                <form action="ProfileServlet" method="POST">
                    <input type="hidden" name="action" value="details">
                    <div class="field">
                        <label for="pname">Full name</label>
                        <div class="input-icon">${icon("user")}
                            <input type="text" id="pname" name="name" maxlength="100" required value="${esc(me.name)}">
                        </div>
                    </div>
                    <div class="form-grid">
                        <div class="field">
                            <label for="pemail">Email address</label>
                            <div class="input-icon">${icon("mail")}
                                <input type="email" id="pemail" value="${esc(me.email)}" disabled>
                            </div>
                        </div>
                        <div class="field">
                            <label for="pphone">Phone number</label>
                            <div class="input-icon">${icon("phone")}
                                <input type="tel" id="pphone" name="phone" maxlength="20" pattern="[+0-9 ()\\-]{7,20}" placeholder="+27 82 123 4567"
                                       value="${esc(me.phone)}">
                            </div>
                        </div>
                    </div>
                    <div class="form-actions">
                        <button type="reset" class="btn btn-outline">Undo changes</button>
                        <button type="submit" class="btn btn-dark">${icon("check")} Save details</button>
                    </div>
                </form>
            </div>

            <div class="tab-panel" id="tab-security" hidden>
                <form action="ProfileServlet" method="POST" id="pwform">
                    <input type="hidden" name="action" value="password">
                    <div class="field">
                        <label for="current">Current password</label>
                        <div class="input-icon has-toggle">${icon("lock")}
                            <input type="password" id="current" name="current" required autocomplete="current-password" placeholder="Enter your current password">
                            <button type="button" class="pw-toggle" data-target="current" aria-label="Show password" title="Show password">
                                <span class="show">${icon("eye")}</span><span class="hide">${icon("eye-off")}</span>
                            </button>
                        </div>
                    </div>
                    <div class="form-grid">
                        <div class="field">
                            <label for="password">New password</label>
                            <div class="input-icon has-toggle">${icon("lock")}
                                <input type="password" id="password" name="password" minlength="6" required autocomplete="new-password" placeholder="Min. 6 characters">
                                <button type="button" class="pw-toggle" data-target="password" aria-label="Show password" title="Show password">
                                    <span class="show">${icon("eye")}</span><span class="hide">${icon("eye-off")}</span>
                                </button>
                            </div>
                            <div class="pw-meter" id="meter" data-score="0"><span></span><span></span><span></span><span></span></div>
                            <p class="pw-hint" id="meter-text">Mix letters, numbers &amp; symbols.</p>
                        </div>
                        <div class="field">
                            <label for="confirm">Confirm new password</label>
                            <div class="input-icon has-toggle">${icon("lock")}
                                <input type="password" id="confirm" name="confirm" minlength="6" required autocomplete="new-password" placeholder="Repeat password">
                                <button type="button" class="pw-toggle" data-target="confirm" aria-label="Show password" title="Show password">
                                    <span class="show">${icon("eye")}</span><span class="hide">${icon("eye-off")}</span>
                                </button>
                            </div>
                            <p class="pw-hint" id="match-text"></p>
                        </div>
                    </div>
                    <div class="tip-box">${icon("shield-check")}
                        <div><strong>Tips for a strong password</strong>
                            <span>Use 10+ characters with upper- and lower-case letters, a number and a symbol. Don't reuse a password from another site.</span></div>
                    </div>
                    <div class="form-actions">
                        <button type="submit" class="btn btn-dark">${icon("lock")} Change password</button>
                    </div>
                </form>
            </div>
        </section>
    </div>
</main>`;
}

const PROFILE_SCRIPT = `<script src="js/auth.js"></script>
<script>
    (function () {
        var tabs = document.querySelectorAll('.tabs .tab');
        function show(name) {
            if (name !== 'security') name = 'details';
            tabs.forEach(function (t) { t.classList.toggle('active', t.dataset.tab === name); });
            document.getElementById('tab-details').hidden = name !== 'details';
            document.getElementById('tab-security').hidden = name !== 'security';
        }
        tabs.forEach(function (t) {
            t.addEventListener('click', function (e) { e.preventDefault(); history.replaceState(null, '', '#' + t.dataset.tab); show(t.dataset.tab); });
        });
        show(location.hash.replace('#', ''));
        document.getElementById('pwform').addEventListener('submit', function (e) {
            if (document.getElementById('password').value !== document.getElementById('confirm').value) {
                e.preventDefault();
                document.getElementById('confirm').focus();
            }
        });
    })();
</script>`;

module.exports = { list, add, edit, addMember, profile, PROFILE_SCRIPT };
