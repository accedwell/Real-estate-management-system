package ac.za.tut.web;

import ac.za.tut.dao.DBConnection;
import ac.za.tut.dao.UserDAO;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import javax.servlet.ServletContext;
import javax.servlet.ServletContextEvent;
import javax.servlet.ServletContextListener;
import javax.servlet.annotation.WebListener;

/**
 * First-run setup for hosted deployments.
 *
 * When the app starts and the database has no Users table yet, it runs the
 * bundled schema script (/WEB-INF/db/schema.sql) to create the tables and
 * demo data. An existing database is never touched. If the environment
 * variable REMS_ADMIN_PASSWORD is set, the admin@rems.co.za password is set
 * to it during that first-run setup, so a public site does not keep the
 * well-known demo password for the administrator.
 *
 * The setup runs on a background thread and keeps retrying until the database
 * answers. Hosted databases are often still waking up (or briefly unreachable)
 * when the web server boots; previously a single failed attempt left the site
 * running without tables for good. Running in the background also means the web
 * server opens its port straight away, so the host never times out the start-up.
 *
 * Local installs that have no bundled script simply skip this step.
 */
@WebListener
public class DatabaseInitializer implements ServletContextListener {

    private static final String SCRIPT = "/WEB-INF/db/schema.sql";
    private static final long MAX_WAIT_MS = 30L * 60 * 1000; // keep trying for 30 minutes

    private static volatile String status = "not started";
    private volatile Thread worker;

    /** Short description of the first-run setup, shown by /health?db=1. */
    public static String status() {
        return status;
    }

    @Override
    public void contextInitialized(ServletContextEvent event) {
        final ServletContext ctx = event.getServletContext();
        final String script;
        try (InputStream in = ctx.getResourceAsStream(SCRIPT)) {
            if (in == null) {
                status = "skipped (no bundled script)";
                return; // normal for local NetBeans runs
            }
            script = read(in);
        } catch (Exception e) {
            status = "failed to read script";
            ctx.log("REMS: could not read " + SCRIPT + ": " + e.getMessage(), e);
            return;
        }

        worker = new Thread(() -> runWithRetries(ctx, script), "rems-db-setup");
        worker.setDaemon(true);
        worker.start();
    }

    private void runWithRetries(ServletContext ctx, String script) {
        long deadline = System.currentTimeMillis() + MAX_WAIT_MS;
        long delay = 2000;
        int attempt = 0;
        while (!Thread.currentThread().isInterrupted()) {
            attempt++;
            status = "running (attempt " + attempt + ")";
            try {
                setUp(ctx, script);
                return;
            } catch (Exception e) {
                ctx.log("REMS: database setup attempt " + attempt + " failed: " + e.getMessage());
                if (System.currentTimeMillis() + delay > deadline) {
                    status = "failed after " + attempt + " attempts: " + e.getMessage();
                    ctx.log("REMS: giving up on first-run database setup; restart the service once the database is up.");
                    return;
                }
                try {
                    Thread.sleep(delay);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    return;
                }
                delay = Math.min(delay * 2, 30000);
            }
        }
    }

    private static void setUp(ServletContext ctx, String script) throws Exception {
        try (Connection conn = DBConnection.getConnection()) {
            if (tableExists(conn, "users")) {
                status = "done (database already set up)";
                ctx.log("REMS: database already set up; skipping first-run script.");
                return;
            }
            ctx.log("REMS: empty database detected; creating tables and demo data...");
            try (Statement st = conn.createStatement()) {
                st.execute(script);
            }
            String adminPassword = System.getenv("REMS_ADMIN_PASSWORD");
            if (adminPassword != null && adminPassword.length() >= 6) {
                try (PreparedStatement ps = conn.prepareStatement(
                        "UPDATE Users SET passwordHash = ? WHERE LOWER(email) = 'admin@rems.co.za'")) {
                    ps.setBytes(1, UserDAO.hash(adminPassword));
                    ps.executeUpdate();
                }
                ctx.log("REMS: administrator password set from REMS_ADMIN_PASSWORD.");
            }
            status = "done (tables and demo data created)";
            ctx.log("REMS: database ready.");
        }
    }

    private static boolean tableExists(Connection conn, String table) throws Exception {
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND LOWER(table_name) = ?")) {
            ps.setString(1, table);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        }
    }

    private static String read(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    @Override
    public void contextDestroyed(ServletContextEvent event) {
        Thread t = worker;
        if (t != null) {
            t.interrupt();
        }
    }
}
