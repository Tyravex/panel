const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isMinecraftSoftwareArtifact,
  minecraftExtensionSupport,
} = require("../dist/index.js");
test("Folia artifact binds its official name, game and build without reusing Paper plugins", () => {
  const sha256 = "a".repeat(64);
  const artifact = {
    engine: "folia",
    version: "6",
    gameVersion: "1.21.8",
    sha256,
    bytes: 53064151,
    url: `https://fill-data.papermc.io/v1/objects/${sha256}/folia-1.21.8-6.jar`,
  };
  assert.equal(isMinecraftSoftwareArtifact(artifact), true);
  for (const changes of [
    { gameVersion: "1.21.7" },
    { version: "7" },
    { sha256: "" },
    { url: artifact.url + "?x=1" },
  ])
    assert.equal(
      isMinecraftSoftwareArtifact({ ...artifact, ...changes }),
      false,
    );
  assert.equal(minecraftExtensionSupport("folia"), null);
});
