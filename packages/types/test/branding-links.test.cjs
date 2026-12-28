const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createDefaultPanelFooterLinks, normalizePanelFooterLinks } = require("../dist/index.js");

test("built-in footer documentation links point to the canonical documentation repository", () => {
  assert.equal(createDefaultPanelFooterLinks().find(link => link.kind === "documentation").url, "https://github.com/Tyravex/docs");
});
test("saved obsolete official links resolve without rewriting custom or disabled footer links", () => {
  for (const url of ["https://github.com/Tyravex/panel/tree/main/docs", "https://github.com/Tyravex/panel/blob/main/docs/README.md"]) {
    assert.deepEqual(normalizePanelFooterLinks([{ kind: "documentation", url }]), [{ kind: "documentation", url: "https://github.com/Tyravex/docs" }]);
  }
  for (const url of ["https://docs.example.org/guide", "/documentation"]) {
    assert.deepEqual(normalizePanelFooterLinks([{ kind: "documentation", url }]), [{ kind: "documentation", url }]);
  }
  assert.deepEqual(normalizePanelFooterLinks([]), []);
  assert.equal(normalizePanelFooterLinks([{ kind: "documentation", url: "javascript:alert(1)" }]), null);
});
