# REMS - Real Estate Management System
# Builds the WAR from source and runs it on Tomcat 9 at the site root ("/").
# Used by Render (see render.yaml), but works on any Docker host.

# ---------------------------------------------------------------- 1. build
FROM tomcat:9.0-jdk11-temurin AS build
WORKDIR /src
COPY RealEstateManagementSystem/src/java ./java
COPY RealEstateManagementSystem/web ./web
COPY RealEstateManagementSystem/lib ./lib
COPY ["The RealEstate Management System  DBscript.sql", "./schema.sql"]

RUN set -eux; \
    mkdir -p app/WEB-INF/classes app/WEB-INF/lib app/WEB-INF/db; \
    cp -r web/. app/; \
    cp lib/openpdf-*.jar lib/postgresql-*.jar app/WEB-INF/lib/; \
    cp schema.sql app/WEB-INF/db/schema.sql; \
    find java -name '*.java' > sources.txt; \
    javac --release 8 -nowarn -encoding UTF-8 -d app/WEB-INF/classes \
        -cp "$CATALINA_HOME/lib/servlet-api.jar:lib/openpdf-1.3.26.jar:lib/postgresql-42.7.10.jar" @sources.txt; \
    cd app && jar cf /src/ROOT.war .

# ---------------------------------------------------------------- 2. run
FROM tomcat:9.0-jre11-temurin
# Memory is sized for a 512 MB container (Render free plan): heap + metaspace + code cache
# + thread stacks stay well under the limit, so the container is never OOM-killed.
# ExitOnOutOfMemoryError makes a broken JVM exit so the platform restarts it cleanly,
# instead of leaving a half-dead server that no longer answers.
ENV TZ=Africa/Johannesburg \
    JAVA_OPTS="-Xms64m -Xmx256m -XX:MaxMetaspaceSize=128m -XX:ReservedCodeCacheSize=48m -Xss512k -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/./urandom"
RUN set -eux; \
    rm -rf "$CATALINA_HOME"/webapps/*; \
    # Show the app's own log lines (database setup etc.) in the platform log viewer.
    sed -i 's#^org.apache.catalina.core.ContainerBase.\[Catalina\].\[localhost\].handlers = .*#org.apache.catalina.core.ContainerBase.[Catalina].[localhost].handlers = 2localhost.org.apache.juli.AsyncFileHandler, java.util.logging.ConsoleHandler#' \
        "$CATALINA_HOME"/conf/logging.properties
COPY --from=build /src/ROOT.war "$CATALINA_HOME"/webapps/ROOT.war
COPY docker-entrypoint.sh /usr/local/bin/rems-start
RUN sed -i 's/\r$//' /usr/local/bin/rems-start && chmod 755 /usr/local/bin/rems-start
EXPOSE 8080
CMD ["/usr/local/bin/rems-start"]
