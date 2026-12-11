const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  resolvePluginPresentation,
  isPluginPresentation,
  copyPluginPresentation,
  parseNativePluginManifest,
} = require("../dist/index.js");

test("the public resolver has no embedded catalog or plugin-specific display defaults", () => {
  for (const id of [
    "tyravex.language.german",
    "tyravex.support-center",
    "tyravex.user-last-seen",
  ]) {
    for (const language of ["pl", "en", "de"]) {
      assert.deepEqual(resolvePluginPresentation(id, language), {
        name: id,
        description: "",
      });
    }
  }
});

test("explicit presentation uses exact locale, base locale and English, then safe legacy fallbacks", () => {
  const presentation = {
    defaultLanguage: "en",
    locales: {
      en: { name: "Example", description: "English text." },
      de: { name: "Beispiel", description: "Deutscher Text." },
      "de-AT": { name: "Österreich", description: "Österreichischer Text." },
    },
  };
  assert.equal(
    resolvePluginPresentation("example", "de_AT", presentation).name,
    "Österreich",
  );
  assert.equal(
    resolvePluginPresentation("example", "de-CH", presentation).name,
    "Beispiel",
  );
  assert.equal(
    resolvePluginPresentation("example", "fr-FR", presentation).name,
    "Example",
  );
  assert.deepEqual(
    resolvePluginPresentation("unknown", "pl", undefined, {
      name: " Display name ",
      description: " Text ",
    }),
    { name: "Display name", description: "Text" },
  );
  assert.deepEqual(resolvePluginPresentation("unknown", "pl"), {
    name: "unknown",
    description: "",
  });
  assert.equal(resolvePluginPresentation("__proto__", "en").name, "__proto__");
  assert.equal(
    resolvePluginPresentation("constructor", "en").name,
    "constructor",
  );
});

test("malformed, oversized and control-character metadata is rejected and independent copies protect plugin-owned text", () => {
  const valid = {
    defaultLanguage: "en",
    locales: { en: { name: "Example", description: "Description" } },
  };
  for (const invalid of [
    null,
    [],
    { ...valid, defaultLanguage: "pl" },
    { ...valid, locales: { pl: valid.locales.en } },
    { ...valid, runtime: "native" },
    {
      ...valid,
      locales: { en: { name: "x".repeat(121), description: "Description" } },
    },
    {
      ...valid,
      locales: { en: { name: "Example", description: "x".repeat(1001) } },
    },
    {
      ...valid,
      locales: { en: { name: "Example\u0000", description: "Description" } },
    },
    {
      ...valid,
      locales: {
        en: { name: "Example", description: "Description", installed: true },
      },
    },
    {
      ...valid,
      locales: {
        en: valid.locales.en,
        "de-at": valid.locales.en,
        "de-AT": valid.locales.en,
      },
    },
  ])
    assert.equal(isPluginPresentation(invalid), false);
  const first = copyPluginPresentation(valid);
  first.locales.en.name = "Changed";
  assert.equal(
    resolvePluginPresentation("example", "en", valid).name,
    "Example",
  );
});

const nativeManifest = () => ({
  schemaVersion: 1,
  compatibility: { pluginApiVersion: 1, minimumPanelVersion: "0.0.0" },
  id: "example.analytics",
  version: "1.1.0",
  compatibleInstalledVersions: ["1.0.0"],
  type: "integration",
  runtime: "native",
  name: "Example",
  description: "Example description.",
  presentation: {
    defaultLanguage: "en",
    locales: {
      en: { name: "Example", description: "Example description." },
      pl: { name: "Przykład", description: "Przykładowy opis." },
    },
  },
  translations: {
    namespace: "plugin.example.analytics",
    defaultLanguage: "en",
    languages: ["en", "pl"],
  },
  database: { schema: "plugin_example_analytics", migrations: ["001_initial"] },
  permissions: ["analytics:read", "analytics:manage"],
  roleTemplates: [{ name: "Analyst", permissions: ["analytics:read"] }],
});

test("generic native manifest parsing validates plugin-owned content and preserves declared operational fields", () => {
  const raw = nativeManifest();
  const result = parseNativePluginManifest(raw);
  assert.deepEqual(result, raw);
  result.presentation.locales.en.name = "Changed";
  assert.equal(raw.presentation.locales.en.name, "Example");
  assert.deepEqual(parseNativePluginManifest(raw, raw), raw);
  assert.throws(() =>
    parseNativePluginManifest({ ...raw, permissions: ["analytics:read"] }, raw),
  );
});

test("native package metadata cannot smuggle malformed namespaces, permissions, SQL paths, language resources or compatibility declarations", () => {
  const raw = nativeManifest();
  for (const invalid of [
    null,
    [],
    { ...raw, schemaVersion: 2 },
    { ...raw, type: "language" },
    { ...raw, runtime: "javascript" },
    { ...raw, id: "../example" },
    { ...raw, name: "Different title" },
    { ...raw, description: "Different description" },
    { ...raw, handler: "code.js" },
    {
      ...raw,
      translations: { ...raw.translations, namespace: "plugin.another" },
    },
    { ...raw, translations: { ...raw.translations, languages: ["pl"] } },
    { ...raw, database: { ...raw.database, schema: "public" } },
    { ...raw, database: { ...raw.database, migrations: ["../001.sql"] } },
    { ...raw, permissions: ["analytics:read", "analytics:read"] },
    {
      ...raw,
      roleTemplates: [{ name: "Analyst", permissions: ["owner:manage"] }],
    },
    { ...raw, compatibleInstalledVersions: ["1.0.0", "1.0.0"] },
    { ...raw, compatibleInstalledVersions: [raw.version] },
  ])
    assert.throws(() => parseNativePluginManifest(invalid));
});
