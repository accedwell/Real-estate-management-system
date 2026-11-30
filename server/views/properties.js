// Property pages: PropertyList.jsp, PropertyDetails.jsp, MyProperty.jsp,
// PropertyOwnerList.jsp, AddProperty.jsp, EditProperty.jsp (+ propertyForm.jspf).
const { esc, escOr, icon, badge, propertyImage, initial } = require("../util");
const { alerts } = require("../layout");

const canManage = (role) => role === "Admin" || role === "Manager" || role === "Agent";
const rooms = (n) => `${n} room${n === 1 ? "" : "s"}`;

function list(req, properties, { listTitle = null, error = null } = {}) {
  const role = req.session.role;
  let available = 0, rented = 0, sold = 0;
  for (const p of properties) {
    if (p.status === "Available") available++;
    else if (p.status === "Rented") rented++;
    else if (p.status === "Sold") sold++;
  }
  const cards = properties.map((p) => `
            <article class="prop-card" data-id="${p.propertyID}" data-address="${esc(String(p.address).toLowerCase())}" data-size="${p.size}" data-rooms="${p.rooms}" data-text="${esc((p.address + " " + p.type + " " + p.ownerName).toLowerCase())}" data-status="${esc(p.status)}">
                <a href="PropertyServlet?action=view&propertyID=${p.propertyID}">
                    <div class="ph" style="background-image:url('${propertyImage(p.type, p.propertyID)}')">
                        <span class="${badge(p.status)}">${esc(p.status)}</span>
                    </div>
                </a>
                <button type="button" class="fav" aria-pressed="false" aria-label="Save this property" title="Save this property" onclick="toggleFav(this)">${icon("heart")}</button>
                <div class="body">
                    <h3><a href="PropertyServlet?action=view&propertyID=${p.propertyID}" style="color:inherit">${esc(p.address)}</a></h3>
                    <div class="meta">
                        <span>${icon("house")} ${esc(p.type)}</span>
                        <span>${icon("ruler")} ${p.size} m&sup2;</span>
                        <span>${icon("bed")} ${rooms(p.rooms)}</span>
                    </div>
                    <p class="small muted" style="margin-top:6px">Owner: ${escOr(p.ownerName, "User " + p.ownerID)}</p>
                    ${canManage(role) ? `
                    <div class="actions" style="display:flex; gap:6px; margin-top:12px">
                        <a class="btn btn-sm btn-edit" href="PropertyServlet?action=edit&propertyID=${p.propertyID}">${icon("pencil")} Edit</a>
                        <a class="btn btn-sm btn-danger" href="PropertyServlet?action=remove&propertyID=${p.propertyID}"
                           onclick="return confirm('Delete this property? This cannot be undone.')">${icon("trash")} Delete</a>
                    </div>` : role === "Tenant" && p.status === "Available" ? `
                    <a class="btn btn-sm btn-primary" style="margin-top:12px" href="TenantAddApplication.jsp?propertyID=${p.propertyID}">Apply now</a>` : ""}
                </div>
            </article>`).join("");

  return `<section class="page-hero h-props">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Properties</div>
        <h1>${listTitle != null ? esc(listTitle) : "Property Listings"}</h1>
        <p>${properties.length} properties &middot; ${available} available &middot; ${rented} rented &middot; ${sold} sold</p>
    </div>
</section>

<main class="page">
    ${alerts(req, { error })}

    <div class="card">
        <div class="card-head">
            <div class="toolbar" style="flex:1">
                <input type="text" id="q" placeholder="Search address, type or owner&hellip;" style="max-width:320px" oninput="filterCards()">
                <select id="st" style="max-width:180px" onchange="filterCards()">
                    <option value="">All statuses</option>
                    <option>Available</option><option>Rented</option><option>Sold</option>
                </select>
                <select id="sort" style="max-width:200px" onchange="sortCards()" aria-label="Sort properties">
                    <option value="">Sort: default order</option>
                    <option value="address">Address (A&ndash;Z)</option>
                    <option value="size">Size (largest first)</option>
                    <option value="rooms">Rooms (most first)</option>
                </select>
                <button type="button" class="chip" id="savedOnly" aria-pressed="false" onclick="toggleSaved()">${icon("heart")} Saved <em id="savedCount">0</em></button>
            </div>
            ${canManage(role) ? `<a href="PropertyServlet?action=add" class="btn btn-primary">${icon("plus")} Add property</a>` : ""}
        </div>

        ${properties.length === 0 ? `<div class="empty"><div class="icon">${icon("house")}</div><p>No properties found.</p></div>` : `
        <div class="prop-grid" id="grid">${cards}
        </div>
        <div class="empty" id="none" style="display:none"><p>No properties match your search.</p></div>`}
    </div>
</main>`;
}

const LIST_SCRIPT = `<script>
    // ---- saved properties (remembered in this browser)
    var FAV = 'rems.savedProperties', savedOnly = false;
    function favs() { try { return JSON.parse(localStorage.getItem(FAV) || '[]'); } catch (e) { return []; } }
    function saveFavs(list) { try { localStorage.setItem(FAV, JSON.stringify(list)); } catch (e) { } }
    function paintFavs() {
        var list = favs(), n = 0;
        document.querySelectorAll('#grid .prop-card').forEach(function (c) {
            var on = list.indexOf(c.dataset.id) !== -1;
            if (on) n++;
            var b = c.querySelector('.fav');
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
            b.title = on ? 'Remove from saved' : 'Save this property';
        });
        var cnt = document.getElementById('savedCount');
        if (cnt) cnt.textContent = n;
    }
    function toggleFav(btn) {
        var id = btn.closest('.prop-card').dataset.id, list = favs(), i = list.indexOf(id);
        if (i === -1) list.push(id); else list.splice(i, 1);
        saveFavs(list);
        btn.classList.remove('pop-in'); void btn.offsetWidth; btn.classList.add('pop-in');
        paintFavs();
        filterCards();
    }
    function toggleSaved() {
        savedOnly = !savedOnly;
        var b = document.getElementById('savedOnly');
        b.classList.toggle('on', savedOnly);
        b.setAttribute('aria-pressed', savedOnly ? 'true' : 'false');
        filterCards();
    }
    // ---- sorting
    var original = null;
    function sortCards() {
        var grid = document.getElementById('grid');
        if (!grid) return;
        var cards = Array.prototype.slice.call(grid.querySelectorAll('.prop-card'));
        if (!original) original = cards.slice();
        var by = document.getElementById('sort').value;
        var sorted = !by ? original.slice() : cards.sort(function (a, b) {
            if (by === 'address') return a.dataset.address.localeCompare(b.dataset.address);
            return (+b.dataset[by]) - (+a.dataset[by]);
        });
        sorted.forEach(function (c) { grid.appendChild(c); });
    }

    function filterCards() {
        var q = document.getElementById('q').value.toLowerCase().trim();
        var st = document.getElementById('st').value;
        var shown = 0, list = favs();
        document.querySelectorAll('#grid .prop-card').forEach(function (c) {
            var ok = c.dataset.text.indexOf(q) !== -1 && (!st || c.dataset.status === st)
                    && (!savedOnly || list.indexOf(c.dataset.id) !== -1);
            c.style.display = ok ? '' : 'none';
            if (ok) shown++;
        });
        var none = document.getElementById('none');
        if (none) none.style.display = shown ? 'none' : 'block';
    }
    paintFavs();
</script>`;

function details(req, p) {
  const role = req.session.role;
  return `<section class="page-hero h-props">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="PropertyServlet?action=list">Properties</a> / Details</div>
        <h1>${p ? esc(p.address) : "Property not found"}</h1>
        ${p ? `<p>${esc(p.type)}</p>` : ""}
    </div>
</section>

<main class="page page-narrow">
    ${!p ? `
        <div class="card"><div class="empty"><div class="icon">${icon("alert")}</div><p>No details are available for that property.</p>
            <a class="btn btn-dark" href="PropertyServlet?action=list">Back to listings</a></div></div>` : `
    <div class="card" style="padding:0; overflow:hidden">
        <div style="height:280px; background:url('${propertyImage(p.type, p.propertyID)}') center/cover"></div>
        <div style="padding:28px">
            <div class="card-head">
                <h2>Specification</h2>
                <span class="${badge(p.status)}">${esc(p.status)}</span>
            </div>
            <div class="stats">
                <div class="stat"><h3>Type</h3><div class="num" style="font-size:1.5rem">${esc(p.type)}</div></div>
                <div class="stat"><h3>Floor area</h3><div class="num" style="font-size:1.5rem">${p.size} m&sup2;</div></div>
                <div class="stat"><h3>Rooms</h3><div class="num" style="font-size:1.5rem">${p.rooms}</div></div>
            </div>
            <table class="data" style="margin-top:24px">
                <tr><td class="muted">Address</td><td><strong>${esc(p.address)}</strong></td></tr>
                <tr><td class="muted">Owner</td><td>${escOr(p.ownerName, "User " + p.ownerID)}</td></tr>
            </table>
            <div class="form-actions">
                <a class="btn btn-outline" href="PropertyServlet?action=list">${icon("arrow-left")} Back</a>
                ${canManage(role) ? `<a class="btn btn-dark" href="PropertyServlet?action=edit&propertyID=${p.propertyID}">${icon("pencil")} Edit property</a>`
                  : role === "Tenant" && p.status === "Available" ? `<a class="btn btn-primary" href="TenantAddApplication.jsp?propertyID=${p.propertyID}">${icon("file-plus")} Apply for this property</a>` : ""}
            </div>
        </div>
    </div>`}
</main>`;
}

function mine(req, props, title) {
  const isTenant = req.session.role === "Tenant";
  const t = escOr(title, "My Properties");
  return `<section class="page-hero h-props">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / ${t}</div>
        <h1>${t}</h1>
        <p>${props.length} propert${props.length === 1 ? "y" : "ies"} linked to your account.</p>
    </div>
</section>

<main class="page">
    <div class="card">
        ${props.length === 0 ? `
            <div class="empty">
                <div class="icon">${icon("key")}</div>
                ${isTenant ? `
                    <p>You are not leasing any property yet.</p>
                    <a class="btn btn-primary" href="PropertyServlet?action=list" style="margin-top:12px">Browse available homes</a>` : `
                    <p>No properties are registered in your name yet. An agent or manager can add them for you.</p>`}
            </div>` : `
        <div class="prop-grid">
            ${props.map((p) => `
            <a class="prop-card" href="PropertyServlet?action=view&propertyID=${p.propertyID}" style="color:inherit">
                <div class="ph" style="background-image:url('${propertyImage(p.type, p.propertyID)}')">
                    <span class="${badge(p.status)}">${esc(p.status)}</span>
                </div>
                <div class="body">
                    <h3>${esc(p.address)}</h3>
                    <div class="meta"><span>${icon("house")} ${esc(p.type)}</span><span>${icon("ruler")} ${p.size} m&sup2;</span><span>${icon("bed")} ${rooms(p.rooms)}</span></div>
                </div>
            </a>`).join("")}
        </div>`}
        ${isTenant && props.length ? `<div class="form-actions"><a class="btn btn-dark" href="MaintenanceRequestServlet?action=new">Report a maintenance issue</a></div>` : ""}
    </div>
</main>`;
}

function owners(req, list) {
  return `<section class="page-hero h-users">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / Owners</div>
        <h1>Property Owners</h1>
        <p>${list.length} registered owner${list.length === 1 ? "" : "s"}. Open a portfolio to see their properties.</p>
    </div>
</section>

<main class="page">
    <div class="card">
        ${list.length === 0 ? `<div class="empty"><div class="icon">${icon("users")}</div><p>No property owners are registered yet.</p></div>` : `
        <div class="table-wrap">
            <table class="data">
                <thead><tr><th>Owner</th><th>Email</th><th>Phone</th><th></th></tr></thead>
                <tbody>
                ${list.map((o) => `
                    <tr>
                        <td><div style="display:flex; align-items:center; gap:10px"><span class="avatar">${initial(o.name)}</span><strong>${esc(o.name)}</strong></div></td>
                        <td><a href="mailto:${esc(o.email)}">${esc(o.email)}</a></td>
                        <td>${escOr(o.phone, "—")}</td>
                        <td style="text-align:right"><a class="btn btn-sm btn-dark" href="PropertyServlet?action=viewByOwner&ownerID=${o.userID}">${icon("eye")} View portfolio</a></td>
                    </tr>`).join("")}
                </tbody>
            </table>
        </div>`}
    </div>
</main>`;
}

function propertyForm(pf, ownersList) {
  const types = ["House", "Apartment", "Condo", "Townhouse", "Office"];
  const statuses = ["Available", "Rented", "Sold"];
  return `<div class="form-grid">
    <div class="field full">
        <label for="ownerID">Owner</label>
        <select id="ownerID" name="ownerID" required>
            <option value="" disabled ${pf == null ? "selected" : ""}>Choose the owner&hellip;</option>
            ${(ownersList || []).map((o) => `
                <option value="${o.userID}" ${pf != null && pf.ownerID === o.userID ? "selected" : ""}>
                    ${esc(o.name)} (ID ${o.userID})
                </option>`).join("")}
        </select>
        ${!ownersList || ownersList.length === 0 ? `<p class="hint">No owners exist yet. Ask an administrator to create an Owner account first.</p>` : ""}
    </div>
    <div class="field full">
        <label for="address">Address</label>
        <input type="text" id="address" name="address" maxlength="255" required placeholder="12 Jacaranda Street, Pretoria, 0002"
               value="${pf != null ? esc(pf.address) : ""}">
    </div>
    <div class="field">
        <label for="type">Property type</label>
        <select id="type" name="type" required>
            ${types.map((t) => `<option ${pf != null && t === pf.type ? "selected" : ""}>${t}</option>`).join("")}
        </select>
    </div>
    <div class="field">
        <label for="status">Listing status</label>
        <select id="status" name="status" required>
            ${statuses.map((s) => `<option ${pf != null && s === pf.status ? "selected" : ""}>${s}</option>`).join("")}
        </select>
    </div>
    <div class="field">
        <label for="size">Size (m&sup2;)</label>
        <input type="number" id="size" name="size" min="1" required placeholder="e.g. 120"
               value="${pf != null && pf.size > 0 ? pf.size : ""}">
    </div>
    <div class="field">
        <label for="rooms">Rooms</label>
        <input type="number" id="rooms" name="rooms" min="0" max="200" required
               value="${pf != null ? pf.rooms : 1}">
    </div>
</div>`;
}

function addForm(req, pf, ownersList, error) {
  return `<section class="page-hero h-props">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="PropertyServlet?action=list">Properties</a> / New</div>
        <h1>Register a new property</h1>
        <p>Capture the listing details. You can update the status at any time.</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="PropertyServlet" method="POST">
            <input type="hidden" name="action" value="add">
            ${propertyForm(pf, ownersList)}
            <div class="form-actions">
                <a class="btn btn-outline" href="PropertyServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Save property</button>
            </div>
        </form>
    </div>
</main>`;
}

function editForm(req, pf, ownersList, error) {
  return `<section class="page-hero h-props">
    <div class="page-hero-inner">
        <div class="crumbs"><a href="Welcome.jsp">Dashboard</a> / <a href="PropertyServlet?action=list">Properties</a> / Edit</div>
        <h1>Edit property</h1>
        <p>${esc(pf.address)}</p>
    </div>
</section>

<main class="page page-narrow">
    <div class="card">
        ${alerts(req, { error })}
        <form action="PropertyServlet" method="POST">
            <input type="hidden" name="action" value="update">
            <input type="hidden" name="propertyID" value="${pf.propertyID}">
            ${propertyForm(pf, ownersList)}
            <div class="form-actions">
                <a class="btn btn-outline" href="PropertyServlet?action=list">Cancel</a>
                <button type="submit" class="btn btn-dark">Update property</button>
            </div>
        </form>
    </div>
</main>`;
}

module.exports = { list, LIST_SCRIPT, details, mine, owners, addForm, editForm };
