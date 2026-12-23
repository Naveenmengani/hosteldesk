FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
COPY src src
COPY web web
RUN mvn -B package

FROM eclipse-temurin:21-jre
WORKDIR /opt/desk
COPY --from=build /build/target/hosteldesk-1.0.0.jar app.jar
ENV BIND_ADDRESS=0.0.0.0
USER 10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar"]
