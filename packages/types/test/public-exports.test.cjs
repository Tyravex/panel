const { test } = require("node:test");
const assert = require("node:assert/strict");
const shared = require("../dist/index.js");

test("backend consumers can load runtime catalog and provisioning exports after the domain split", () => {
  assert.ok(shared.RBAC_V2_PERMISSIONS.includes("role:assign"));
  assert.ok(shared.RBAC_V2_PERMISSION_GROUPS);
  assert.equal(
    shared.SERVICE_INSTALL_CAPABILITIES.executeV2,
    "service.install.v2",
  );
  assert.ok(shared.EGG_TAG_COLORS.includes("amber"));
  assert.ok(shared.SERVICE_PERMISSIONS.includes("service:files:read"));
  assert.ok(
    shared.SERVICE_PERMISSIONS.every(
      (permission) =>
        permission.startsWith("service:") && !permission.endsWith(":any"),
    ),
  );
  assert.equal(shared.SUPPORT_CENTER_MANIFEST.id, shared.SUPPORT_PLUGIN_ID);
  assert.ok(shared.SUPPORT_NOTIFICATION_EVENTS.includes("MESSAGE_ADDED"));
  assert.match(shared.VALHEIM_RUNTIME_IMAGE, /@sha256:/);
});

test("artwork resolution remains callable through the public package entry point", () => {
  for (const name of [
    "artworkTargetKey",
    "sourceArtworkTargetKey",
    "serviceArtworkTargets",
    "resolveServiceArtwork",
    "artworkMatchesTargets",
    "artworkQueryTargets",
  ]) {
    assert.equal(
      typeof shared[name],
      "function",
      `${name} must remain a runtime export`,
    );
  }
});

test("the basic observer receives no module grants and editing adds only explicit read prerequisites", () => {
  assert.deepEqual(shared.SERVICE_PERMISSION_PRESETS.observer, ["service:view"]);
  assert.deepEqual(shared.withServicePermissionDependencies(["service:view"]), ["service:view"]);
  const permissions = shared.withServicePermissionDependencies(["service:domains:manage", "service:minecraft:moderate", "service:settings:update"]);
  assert.ok(permissions.includes("service:domains:view"));
  assert.ok(permissions.includes("service:minecraft:players:view"));
  assert.ok(permissions.includes("service:settings:view"));
  for (const excluded of ["service:network:view", "service:resources:view", "service:files:secrets", "service:appearance:manage"]) assert.ok(!permissions.includes(excluded));
  const reduced = shared.withoutServicePermission(permissions, "service:minecraft:players:view");
  assert.ok(!reduced.includes("service:minecraft:moderate"));
  assert.ok(reduced.includes("service:domains:manage"));
});
