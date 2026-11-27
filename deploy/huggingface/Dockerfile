# REMS on Hugging Face Spaces (free, no credit card).
# The build downloads the latest code from GitHub, compiles it and runs it on Tomcat 9.
# Database: set the Space secret DATABASE_URL (e.g. a free Neon database) for data that
# survives restarts. Without it, a built-in PostgreSQL with the demo data is used.
# Optional secret REMS_ADMIN_PASSWORD sets the admin@rems.co.za password on first setup.
# Uses the same start script as the main image (docker-entrypoint.sh in the repository).

# ---------------------------------------------------------------- 1. build
FROM tomcat:9.0-jdk11-temurin AS build
WORKDIR /src
ADD https://codeload.github.com/accedwell/Real-estate-management-system/tar.gz/refs/heads/main /tmp/repo.tar.gz
RUN set -eux; \
    tar xzf /tmp/repo.tar.gz --strip-components=1; \
    R=RealEstateManagementSystem; \
    mkdir -p app/WEB-INF/classes app/WEB-INF/lib app/WEB-INF/db; \
    cp -r $R/web/. app/; \
    cp $R/lib/openpdf-*.jar $R/lib/postgresql-*.jar app/WEB-INF/lib/; \
    cp "The RealEstate Management System  DBscript.sql" app/WEB-INF/db/schema.sql; \
    find $R/src/java -name '*.java' > sources.txt; \
    javac --release 8 -nowarn -encoding UTF-8 -d app/WEB-INF/classes \
        -cp "$CATALINA_HOME/lib/servlet-api.jar:$R/lib/openpdf-1.3.26.jar:$R/lib/postgresql-42.7.10.jar" @sources.txt; \
    cd app && jar cf /src/ROOT.war .

# ---------------------------------------------------------------- 2. run
FROM tomcat:9.0-jre11-temurin
ENV TZ=Africa/Johannesburg \
    REMS_BUILTIN_DB=1 \
    JAVA_OPTS="-Xms128m -Xmx768m -XX:MaxMetaspaceSize=192m -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/./urandom"
RUN set -eux; \
    apt-get update; \
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql; \
    rm -rf /var/lib/apt/lists/*; \
    id -u 1000 >/dev/null 2>&1 || useradd -m -u 1000 user; \
    rm -rf "$CATALINA_HOME"/webapps/*; \
    sed -i 's#^org.apache.catalina.core.ContainerBase.\[Catalina\].\[localhost\].handlers = .*#org.apache.catalina.core.ContainerBase.[Catalina].[localhost].handlers = 2localhost.org.apache.juli.AsyncFileHandler, java.util.logging.ConsoleHandler#' \
        "$CATALINA_HOME"/conf/logging.properties
COPY --from=build /src/ROOT.war "$CATALINA_HOME"/webapps/ROOT.war
COPY --from=build /src/docker-entrypoint.sh /usr/local/bin/rems-start
# Spaces run the container as user 1000, so Tomcat's folders must be writable by it.
RUN sed -i 's/\r$//' /usr/local/bin/rems-start && chmod 755 /usr/local/bin/rems-start \
    && chown -R 1000:1000 "$CATALINA_HOME" && chmod -R u+rwX "$CATALINA_HOME"
USER 1000
EXPOSE 8080
CMD ["/usr/local/bin/rems-start"]
