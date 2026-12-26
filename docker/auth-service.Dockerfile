# Dockerfile for auth-service (kept in docker/ so auth-service/ stays untouched).
# Build from the repository root:
#   docker build -f docker/auth-service.Dockerfile -t firstgear/auth-service .

FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /workspace/auth-service

# Copy Maven wrapper and project descriptor first for better layer caching.
COPY auth-service/mvnw ./mvnw
COPY auth-service/.mvn ./.mvn
COPY auth-service/pom.xml ./pom.xml
RUN chmod +x ./mvnw && (./mvnw -B -q -DskipTests dependency:go-offline || true)

# Build the fat JAR.
COPY auth-service/src ./src
RUN ./mvnw -B -DskipTests package \
    && mkdir -p /out \
    && JAR="$(find target -maxdepth 1 -type f -name '*.jar' ! -name '*-sources.jar' ! -name '*-javadoc.jar' | head -n 1)" \
    && test -n "$JAR" \
    && cp "$JAR" /out/app.jar

FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN addgroup -S app && adduser -S app -G app \
    && mkdir -p /run/keys \
    && chown -R app:app /app

COPY --from=build --chown=app:app /out/app.jar /app/app.jar

ENV SERVER_PORT=8081 \
    JAVA_TOOL_OPTIONS="-Djava.awt.headless=true"

EXPOSE 8081

USER app

HEALTHCHECK --interval=15s --timeout=5s --start-period=45s --retries=5 \
    CMD wget -qO- "http://127.0.0.1:${SERVER_PORT}/actuator/health" | grep -q '"status":"UP"' || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
