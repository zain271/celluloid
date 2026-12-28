FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/index.html frontend/tsconfig.json frontend/vite.config.ts ./
COPY frontend/src ./src
RUN npm run build

FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /build
COPY backend/pom.xml ./
COPY backend/src/main ./src/main
COPY --from=web /web/dist ./src/main/resources/static
RUN mvn -B -ntp -Dmaven.test.skip=true package && cp target/celluloid-api-*.jar /app.jar

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=build /app.jar ./app.jar
ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_TOOL_OPTIONS="-XX:+UseSerialGC -XX:ActiveProcessorCount=1 -Xmx320m -Xss512k -XX:ReservedCodeCacheSize=64m"
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/app.jar"]
