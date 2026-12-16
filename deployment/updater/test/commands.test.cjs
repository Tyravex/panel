const { test } = require("node:test");
const assert = require("node:assert/strict");
const { commandEnvironment } = require("../commands.cjs");

test("Docker commands preserve the operator-selected configuration without inheriting panel secrets", () => {
  const environment = {
    PATH: "/usr/bin",
    HOME: "/home/operator",
    DOCKER_CONFIG: "/tmp/public-docker-config",
    DATABASE_URL: "test-database-secret",
    JWT_SECRET: "test-session-secret",
    DOCKER_AUTH_CONFIG: "test-inline-registry-secret",
  };
  assert.deepEqual(commandEnvironment("docker", environment), {
    PATH: environment.PATH,
    HOME: environment.HOME,
    DOCKER_CONFIG: environment.DOCKER_CONFIG,
  });
});

test("Docker without an explicit configuration retains its normal host defaults", () => {
  assert.deepEqual(commandEnvironment("docker", { HOME: "/home/operator" }), {
    HOME: "/home/operator",
  });
});

test("native commands do not receive Docker-specific configuration", () => {
  assert.deepEqual(commandEnvironment("node", {
    PATH: "/usr/bin",
    DOCKER_CONFIG: "/tmp/public-docker-config",
    DATABASE_URL: "test-database-secret",
  }), { PATH: "/usr/bin" });
});
