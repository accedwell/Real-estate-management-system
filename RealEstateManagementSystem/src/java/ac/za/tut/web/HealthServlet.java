package ac.za.tut.web;

import ac.za.tut.dao.DBConnection;
import java.io.IOException;
import java.sql.Connection;
import java.sql.Statement;
import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

/**
 * Health check for hosting platforms and uptime monitors.
 *
 * <ul>
 *   <li><b>GET /health</b> answers 200 "ok" as long as the web server is running. It never
 *       touches the database, so a slow or sleeping database cannot make the host think the
 *       app is dead and restart it. Use this as the platform health check and keep-alive URL.</li>
 *   <li><b>GET /health?db=1</b> also runs SELECT 1 against the database: 200 if it works,
 *       503 if not. Use it to see whether the database is reachable.</li>
 * </ul>
 */
@WebServlet(name = "HealthServlet", urlPatterns = {"/health"})
public class HealthServlet extends HttpServlet {

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        response.setContentType("text/plain;charset=UTF-8");
        response.setHeader("Cache-Control", "no-store");

        if (request.getParameter("db") == null) {
            response.getWriter().write("ok");
            return;
        }
        try (Connection conn = DBConnection.getConnection();
             Statement st = conn.createStatement()) {
            st.setQueryTimeout(10);
            st.execute("SELECT 1");
            response.getWriter().write("ok\ndatabase: ok\nsetup: " + DatabaseInitializer.status());
        } catch (Exception e) {
            response.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
            response.getWriter().write("ok\ndatabase: unavailable (" + e.getClass().getSimpleName() + ")\nsetup: "
                    + DatabaseInitializer.status());
        }
    }

    @Override
    protected void doHead(HttpServletRequest request, HttpServletResponse response) {
        response.setStatus(HttpServletResponse.SC_OK);
    }
}
