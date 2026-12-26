# Dockerfile for driving-school (FirstGear ERP modular monolith).
# Build from the repository root:
#   docker build -f docker/driving-school.Dockerfile -t firstgear/driving-school .

FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /workspace/driving-school

# Copy pom.xml first for dependency layer caching.
COPY driving-school/pom.xml ./pom.xml
RUN mvn -B -q -DskipTests dependency:go-offline || true

# Build the fat JAR.
COPY driving-school/src ./src
RUN mvn -B -DskipTests package \
    && mkdir -p /out \
    && JAR="$(find target -maxdepth 1 -type f -name '*.jar' ! -name '*-sources.jar' ! -name '*-javadoc.jar' | head -n 1)" \
    && test -n "$JAR" \
    && cp "$JAR" /out/app.jar

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

# Business timezone is Asia/Kolkata (IST).
RUN apk add --no-cache tzdata \
    && addgroup -S app && adduser -S app -G app \
    && mkdir -p /app/data/private-storage \
    && chown -R app:app /app

COPY --from=build --chown=app:app /out/app.jar /app/app.jar

ENV TZ=Asia/Kolkata \
    SERVER_PORT=8082 \
    STORAGE_ROOT_DIR=/app/data/private-storage \
    JAVA_TOOL_OPTIONS="-Djava.awt.headless=true -Duser.timezone=Asia/Kolkata"

EXPOSE 8082

VOLUME ["/app/data/private-storage"]

USER app

HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=6 \
    CMD wget -qO- "http://127.0.0.1:${SERVER_PORT}/actuator/health" | grep -q '"status":"UP"' || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
