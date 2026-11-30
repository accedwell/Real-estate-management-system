// Public pages: landing (index.jsp), Login.jsp, SignUp.jsp, error.jsp.
const { esc, icon, logo, badge, propertyImage, FAVICON } = require("../util");
const { head, alerts } = require("../layout");

function landing(featured, totalHomes) {
  const loginInfo = encodeURIComponent("Log in or create an account to view and apply for this home.");
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>REMS | Real Estate Management System</title>
    <meta name="description" content="Manage properties, tenants, leases, maintenance and reports in one place.">
    <link rel="icon" href="${FAVICON}">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap">
    <link rel="stylesheet" href="css/app.css">
</head>
<body>

<!-- ===================== NAV ===================== -->
<header class="landing-nav">
    <div class="topbar-inner">
        <a class="brand" href="index.jsp">
            ${logo()}
            <span>REMS<small>Real Estate Management</small></span>
        </a>
        <nav class="nav-links">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            ${featured.length ? `<a href="#homes">Homes</a>` : ""}
            <a href="#roles">Who it's for</a>
            <a href="#faq">FAQ</a>
            <a href="Login.jsp" class="btn btn-ghost btn-sm">${icon("log-in")} Log in</a>
        </nav>
    </div>
</header>

<!-- ===================== HERO ===================== -->
<section class="hero">
    <div class="hero-slides" aria-hidden="true"><div></div><div></div><div></div></div>
    <div class="hero-content">
        <h1>Manage your properties <span>with ease.</span></h1>
        <p class="lead">One place for owners, tenants, agents, managers and maintenance teams across South Africa
            &mdash; listings, leases, applications, repairs and compliance reports.</p>

        <p id="error-display" class="alert alert-error" style="display:none; max-width:560px;"></p>

        <div class="cta">
            <a href="Login.jsp" class="btn btn-primary btn-lg">${icon("log-in")} Log in to Dashboard</a>
            <a href="SignUp.jsp" class="btn btn-ghost btn-lg">${icon("user-plus")} Create an Account</a>
        </div>
    </div>
</section>

<!-- ===================== FEATURES ===================== -->
<section class="section" id="features">
    <div class="section-inner">
        <div class="section-head reveal">
            <span class="eyebrow">Everything in one system</span>
            <h2>Built for the whole property lifecycle</h2>
            <p>Replace spreadsheets with secure registers that every role can trust.</p>
        </div>
        <div class="features">
            <article class="feature reveal">
                <div class="img" style="background-image:url('images/feature-listings.jpg')"></div>
                <div class="txt">
                    <h3>${icon("house")} Smart Property Listings</h3>
                    <p>Capture houses, apartments and offices with size, rooms, owner and live status &mdash; Available, Rented or Sold.</p>
                </div>
            </article>
            <article class="feature reveal">
                <div class="img" style="background-image:url('images/feature-tenants.jpg')"></div>
                <div class="txt">
                    <h3>${icon("users")} Tenants &amp; Leases</h3>
                    <p>Screen rental applications, admit tenants, track lease dates and record departures in a few clicks.</p>
                </div>
            </article>
            <article class="feature reveal">
                <div class="img" style="background-image:url('images/feature-maintenance.jpg')"></div>
                <div class="txt">
                    <h3>${icon("wrench")} Maintenance Requests</h3>
                    <p>Tenants log issues instantly. Staff prioritise, update progress, record costs and resolution notes.</p>
                </div>
            </article>
            <article class="feature reveal">
                <div class="img" style="background-image:url('images/feature-reports.jpg')"></div>
                <div class="txt">
                    <h3>${icon("chart")} Reports &amp; Compliance</h3>
                    <p>Management summaries, lease, application and maintenance reports, exported to PDF, CSV or text.</p>
                </div>
            </article>
        </div>
    </div>
</section>

<!-- ===================== HOW IT WORKS ===================== -->
<section class="section how" id="how">
    <div class="section-inner">
        <div class="section-head reveal">
            <span class="eyebrow">Simple from day one</span>
            <h2>How it works</h2>
            <p>From finding a home to fixing a leaking tap &mdash; three steps, one system.</p>
        </div>
        <ol class="steps">
            <li class="step reveal">
                <span class="step-ico">${icon("user-plus")}</span>
                <span class="step-no">01</span>
                <h3>Create your account</h3>
                <p>Sign up in under a minute. Owners and staff are set up by an administrator with the right access.</p>
            </li>
            <li class="step reveal">
                <span class="step-ico">${icon("search")}</span>
                <span class="step-no">02</span>
                <h3>Find &amp; apply</h3>
                <p>Browse available homes with photos, size and rooms, then apply online and follow your application live.</p>
            </li>
            <li class="step reveal">
                <span class="step-ico">${icon("key")}</span>
                <span class="step-no">03</span>
                <h3>Move in &amp; manage</h3>
                <p>Once approved you're admitted to your lease. Log repairs any time and track them until they're resolved.</p>
            </li>
        </ol>
    </div>
</section>

${featured.length ? `
<!-- ===================== FEATURED HOMES ===================== -->
<section class="section homes" id="homes">
    <div class="section-inner">
        <div class="section-head reveal">
            <span class="eyebrow">Available now</span>
            <h2>Featured homes</h2>
            <p>${featured.length} of ${totalHomes} listed properties are ready for new tenants today.</p>
        </div>
        <div class="prop-grid">
            ${featured.map((fp) => `
            <article class="prop-card reveal">
                <a href="Login.jsp?info=${loginInfo}">
                    <div class="ph" style="background-image:url('${propertyImage(fp.type, fp.propertyID)}')">
                        <span class="${badge(fp.status)}">${esc(fp.status)}</span>
                    </div>
                </a>
                <div class="body">
                    <h3>${esc(fp.address)}</h3>
                    <div class="meta">
                        <span>${icon("house")} ${esc(fp.type)}</span>
                        <span>${icon("ruler")} ${fp.size} m&sup2;</span>
                        <span>${icon("bed")} ${fp.rooms} room${fp.rooms === 1 ? "" : "s"}</span>
                    </div>
                    <a class="btn btn-sm btn-outline home-cta" href="SignUp.jsp">${icon("file-plus")} Apply for this home</a>
                </div>
            </article>`).join("")}
        </div>
    </div>
</section>` : ""}

<!-- ===================== ROLES ===================== -->
<section class="section roles" id="roles">
    <div class="section-inner">
        <div class="section-head reveal">
            <span class="eyebrow">Role-based access</span>
            <h2>A tailored dashboard for every role</h2>
            <p>Each user sees exactly the tools they need, and nothing they shouldn't.</p>
        </div>
        <div class="role-grid">
            <div class="role-card reveal"><div class="ico">${icon("shield")}</div><h4>Administrator</h4><p>Users, governance and every register.</p></div>
            <div class="role-card reveal"><div class="ico">${icon("briefcase")}</div><h4>Property Manager</h4><p>Applications, occupancy and reports.</p></div>
            <div class="role-card reveal"><div class="ico">${icon("key")}</div><h4>Property Owner</h4><p>Portfolio and maintenance spend.</p></div>
            <div class="role-card reveal"><div class="ico">${icon("building")}</div><h4>Real Estate Agent</h4><p>Capture listings and admit tenants.</p></div>
            <div class="role-card reveal"><div class="ico">${icon("users")}</div><h4>Tenant</h4><p>Apply for homes and request repairs.</p></div>
            <div class="role-card reveal"><div class="ico">${icon("wrench")}</div><h4>Maintenance Staff</h4><p>Work orders, costs and resolutions.</p></div>
        </div>
    </div>
</section>

<!-- ===================== FAQ ===================== -->
<section class="section faq" id="faq">
    <div class="section-inner faq-inner">
        <div class="section-head reveal">
            <span class="eyebrow">Good to know</span>
            <h2>Frequently asked questions</h2>
            <p>Still unsure? These are the questions we hear most.</p>
        </div>
        <div class="faq-list">
            <details class="reveal" open>
                <summary>Who can create an account?${icon("chevron-down", "i chev")}</summary>
                <p>Anyone looking for a home can sign up as a tenant. Property owners, agents, managers and maintenance staff are added by an administrator so they get the right access.</p>
            </details>
            <details class="reveal">
                <summary>How do I apply for a property?${icon("chevron-down", "i chev")}</summary>
                <p>Log in, open <strong>Properties</strong>, choose an available home and click <strong>Apply now</strong>. You can follow the status under <strong>My Applications</strong>.</p>
            </details>
            <details class="reveal">
                <summary>How do I report something that needs fixing?${icon("chevron-down", "i chev")}</summary>
                <p>Tenants click <strong>Report an issue</strong>, describe the problem and pick a priority. Maintenance staff see it immediately and update it until it's resolved.</p>
            </details>
            <details class="reveal">
                <summary>Can I download reports?${icon("chevron-down", "i chev")}</summary>
                <p>Yes. Managers and administrators can export management, lease, application and maintenance reports as PDF, CSV or text. Owners get a maintenance report for their own properties.</p>
            </details>
            <details class="reveal">
                <summary>Is my information safe?${icon("chevron-down", "i chev")}</summary>
                <p>Passwords are stored encrypted, every page checks your role before showing anything, and you only ever see the data that belongs to you.</p>
            </details>
        </div>
    </div>
</section>

<!-- ===================== CTA ===================== -->
<section class="cta-band">
    <h2>Ready to take control of your properties?</h2>
    <p>Sign up as a tenant or property owner in under a minute.</p>
    <div class="cta" style="display:flex; gap:14px; justify-content:center; flex-wrap:wrap;">
        <a href="SignUp.jsp" class="btn btn-primary btn-lg">Get Started ${icon("arrow-right")}</a>
        <a href="Login.jsp" class="btn btn-ghost btn-lg">I already have an account</a>
    </div>
</section>

<button class="to-top" type="button" aria-label="Back to top">${icon("arrow-up")}</button>

<footer class="site-footer">
    &copy; <span id="yr">2026</span> REMS &middot; Real Estate Management System &middot; Manage your property with ease
</footer>

<script>
    // Fade sections in as they scroll into view, and show the back-to-top button.
    (function () {
        var els = document.querySelectorAll('.reveal');
        if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            document.documentElement.classList.add('reveal-on');
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) {
                    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
                });
            }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
            els.forEach(function (el, i) { el.style.transitionDelay = (i % 3) * 80 + 'ms'; io.observe(el); });
        }
        var top = document.querySelector('.to-top');
        top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
        window.addEventListener('scroll', function () { top.classList.toggle('show', window.scrollY > 600); }, { passive: true });
    })();
    document.getElementById('yr').textContent = new Date().getFullYear();
    // Show an error passed in the URL (e.g. ?error=...) as plain text.
    var msg = new URLSearchParams(window.location.search).get('error');
    if (msg) {
        var box = document.getElementById('error-display');
        box.textContent = msg;
        box.style.display = 'block';
    }
</script>
</body>
</html>`;
}

function login(req) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    ${head("Log in | REMS")}
</head>
<body class="auth-body">
<div class="auth2">

    <!-- ============================== PHOTO PANEL ============================== -->
    <aside class="auth2-visual">
        <a class="auth2-brand" href="index.jsp">
            ${logo()}
            <span>REMS<small>Real Estate Management</small></span>
        </a>

        <div class="auth2-copy">
            <h2>Welcome home to <span>smarter</span> property management.</h2>
            <p>Listings, leases, maintenance and reports &mdash; all in one secure dashboard for owners, tenants and teams.</p>

            <div class="glass-card">
                <div class="glass-stat"><span class="glass-ico">${icon("house")}</span><div><strong>Listings</strong><small>Live availability</small></div></div>
                <div class="glass-stat"><span class="glass-ico">${icon("wrench")}</span><div><strong>Repairs</strong><small>Live tracking</small></div></div>
                <div class="glass-stat"><span class="glass-ico">${icon("download")}</span><div><strong>Reports</strong><small>PDF &middot; CSV &middot; TXT</small></div></div>
            </div>
        </div>
    </aside>

    <!-- ============================== FORM PANEL ============================== -->
    <main class="auth2-panel">
        <div class="auth2-card">
            <a href="index.jsp" class="auth2-back">${icon("arrow-left")} Back to home</a>

            <div class="auth2-head">
                <span class="auth2-mark">${icon("log-in")}</span>
                <h1>Welcome back</h1>
                <p>Log in to continue to your dashboard.</p>
            </div>

            ${alerts(req)}

            <form action="LoginServlet" method="POST" autocomplete="on" class="auth2-form" data-loading-text="Signing in&hellip;">
                <div class="field">
                    <label for="username">Email address</label>
                    <div class="input-icon">
                        ${icon("mail")}
                        <input type="email" id="username" name="username" placeholder="you@example.com" required autofocus
                               autocomplete="username" value="${esc(req.query.email)}">
                    </div>
                </div>
                <div class="field">
                    <label for="password">Password</label>
                    <div class="input-icon has-toggle">
                        ${icon("lock")}
                        <input type="password" id="password" name="password" placeholder="Enter your password" required autocomplete="current-password">
                        <button type="button" class="pw-toggle" data-target="password" aria-label="Show password" title="Show password">
                            <span class="show">${icon("eye")}</span><span class="hide">${icon("eye-off")}</span>
                        </button>
                    </div>
                    <p class="caps-warn" id="caps" hidden>${icon("alert")} Caps Lock is on</p>
                </div>

                <button type="submit" class="btn btn-dark btn-block btn-lg auth2-submit">
                    <span class="lbl">${icon("log-in")} Sign in</span>
                    <span class="busy">${icon("loader", "i spin")} Signing in&hellip;</span>
                </button>
            </form>

            <div class="auth2-divider"><span>New to REMS?</span></div>
            <a href="SignUp.jsp" class="btn btn-outline btn-block">${icon("user-plus")} Create a free account</a>

            <p class="auth2-foot">${icon("lock")} Passwords are stored encrypted.</p>
        </div>
    </main>
</div>
<script src="js/auth.js"></script>
</body>
</html>`;
}

function signUp(req) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    ${head("Create Account | REMS")}
</head>
<body class="auth-body">
<div class="auth2">

    <!-- ============================== PHOTO PANEL ============================== -->
    <aside class="auth2-visual signup">
        <a class="auth2-brand" href="index.jsp">
            ${logo()}
            <span>REMS<small>Real Estate Management</small></span>
        </a>

        <div class="auth2-copy">
            <h2>Find your next <span>home</span> with ease.</h2>
            <p>Create your account to browse available properties, apply online and log repairs whenever you need them.</p>

            <ul class="auth2-steps">
                <li><span>1</span><div><strong>Create your account</strong><small>Just a few details</small></div></li>
                <li><span>2</span><div><strong>Log in to your dashboard</strong><small>Everything in one place</small></div></li>
                <li><span>3</span><div><strong>Apply, track &amp; manage</strong><small>Applications, leases and repairs</small></div></li>
            </ul>
        </div>
    </aside>

    <!-- ============================== FORM PANEL ============================== -->
    <main class="auth2-panel">
        <div class="auth2-card wide">
            <a href="index.jsp" class="auth2-back">${icon("arrow-left")} Back to home</a>

            <div class="auth2-head">
                <span class="auth2-mark">${icon("user-plus")}</span>
                <h1>Create your account</h1>
                <p>Already registered? <a href="Login.jsp">Log in here</a></p>
            </div>

            ${alerts(req)}

            <form action="RegisterServlet" method="POST" class="auth2-form" id="signup" novalidate data-loading-text="Creating account&hellip;">
                <input type="hidden" name="role" value="Tenant">

                <div class="field">
                    <label for="name">Full name</label>
                    <div class="input-icon">${icon("user")}
                        <input type="text" id="name" name="name" placeholder="Thandi Mokoena" maxlength="100" required autocomplete="name"
                               value="${esc(req.query.name)}">
                    </div>
                </div>

                <div class="form-grid">
                    <div class="field">
                        <label for="email">Email address</label>
                        <div class="input-icon">${icon("mail")}
                            <input type="email" id="email" name="email" placeholder="you@example.com" maxlength="100" required autocomplete="email"
                                   value="${esc(req.query.email)}">
                        </div>
                    </div>
                    <div class="field">
                        <label for="phone">Phone number</label>
                        <div class="input-icon">${icon("phone")}
                            <input type="tel" id="phone" name="phone" placeholder="+27 82 123 4567" maxlength="20" required autocomplete="tel"
                                   pattern="[+0-9 ()\\-]{7,20}" value="${esc(req.query.phone)}">
                        </div>
                    </div>
                </div>

                <div class="form-grid">
                    <div class="field">
                        <label for="password">Password</label>
                        <div class="input-icon has-toggle">${icon("lock")}
                            <input type="password" id="password" name="password" minlength="6" placeholder="Min. 6 characters" required autocomplete="new-password">
                            <button type="button" class="pw-toggle" data-target="password" aria-label="Show password" title="Show password">
                                <span class="show">${icon("eye")}</span><span class="hide">${icon("eye-off")}</span>
                            </button>
                        </div>
                        <div class="pw-meter" id="meter" data-score="0"><span></span><span></span><span></span><span></span></div>
                        <p class="pw-hint" id="meter-text">Mix letters, numbers &amp; symbols.</p>
                    </div>
                    <div class="field">
                        <label for="confirm">Confirm password</label>
                        <div class="input-icon has-toggle">${icon("lock")}
                            <input type="password" id="confirm" name="confirm" minlength="6" placeholder="Repeat password" required autocomplete="new-password">
                            <button type="button" class="pw-toggle" data-target="confirm" aria-label="Show password" title="Show password">
                                <span class="show">${icon("eye")}</span><span class="hide">${icon("eye-off")}</span>
                            </button>
                        </div>
                        <p class="pw-hint" id="match-text"></p>
                    </div>
                </div>

                <p class="form-error" id="form-error" hidden></p>

                <button type="submit" class="btn btn-dark btn-block btn-lg auth2-submit">
                    <span class="lbl">${icon("user-plus")} Create account</span>
                    <span class="busy">${icon("loader", "i spin")} Creating account&hellip;</span>
                </button>
            </form>

            <p class="auth2-foot">${icon("shield-check")} Owner and staff accounts are created by an administrator.</p>
        </div>
    </main>
</div>
<script src="js/auth.js"></script>
</body>
</html>`;
}

function errorPage(code, loggedIn) {
  const notFound = code === 404;
  return `<!DOCTYPE html>
<html lang="en">
<head>
    ${head((notFound ? "Page not found" : "Something went wrong") + " | REMS")}
</head>
<body>
<section class="hero" style="min-height:100vh">
    <div class="hero-slides" aria-hidden="true"><div></div></div>
    <div class="hero-content" style="text-align:center">
        <span class="eyebrow">${code ? "Error " + code : "Error"}</span>
        <h1 style="margin:18px auto 14px">${notFound ? "We couldn't find that page." : "Something went wrong."}</h1>
        <p class="lead" style="margin:0 auto 30px">
            ${notFound ? "The page may have moved, or the link is out of date."
                       : "The system could not complete your request. Please try again, and contact the administrator if it keeps happening (check that the database is running)."}
        </p>
        <div class="cta" style="justify-content:center">
            <a href="${loggedIn ? "Welcome.jsp" : "index.jsp"}" class="btn btn-primary btn-lg">${loggedIn ? "Back to dashboard" : "Back to home"}</a>
        </div>
    </div>
</section>
</body>
</html>`;
}

module.exports = { landing, login, signUp, errorPage };
