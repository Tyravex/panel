const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const shared = require("../dist/index.js");

test("the public package compiles API contracts without browser or application dependencies", () => {
  const filename = path.resolve(__dirname, "api-contract-fixture.ts");
  const source = `
    import type {
      AdminRole, RoleInput, DefaultRole, AdminUserService, OverviewData,
      PluginRecord, PluginInstallResult, PluginUninstallResult, PluginPackageUpdateResult,
      AdminService, CreateAdminService, UpdateAdminService, ServiceEggOption, AdminServiceJob,
      ServiceCategory, ActiveServiceInstallJob, ServiceInstallJobStatus, ServicePowerAction,
      ProjectSourceType, OwnerServiceConfiguration, OwnerConfigurationInput, ServiceCompatibility,
      RuntimeFile, FileContent, ServiceBackup, ProjectFilesState, ProjectFile, ProjectFilesManifest,
      ScheduleDraft, ServiceSchedule, ScheduleRun, ScheduleList, ScheduleHistory,
      CredentialInput, ServiceChoice, Language, LanguageOption, RegistrationSettings, RegistrationInput,
      EggPage, EggVersionReference, EggVersionState, EggRepositorySyncResult, EggApplicationCatalog,
      NodeAgentCapabilities, ThemeTokens, PanelTheme, AvailableThemes, UserPreferencesUpdate
    } from "../dist/index";
    const partialUpdate: UpdateAdminService = { memoryMb: 1024 };
    const source: ProjectSourceType = "FILES";
    const theme: PluginInstallResult = { id: "theme", type: "THEME", version: "1.0.0", status: "INSTALLED" };
    const language: PluginInstallResult = { id: "language", type: "LANGUAGE", version: "1.0.0", status: "INSTALLED" };
    const configuration: OwnerConfigurationInput = { expectedUpdatedAt: "2026-12-16T00:00:00Z", sourceType: source };
    // @ts-expect-error concurrency revision is required for owner configuration writes
    const missingRevision: OwnerConfigurationInput = { sourceType: "FILES" };
    // @ts-expect-error unknown source modes must not enter the contract
    const unknownSource: ProjectSourceType = "ARBITRARY";
    // @ts-expect-error filesystem storage paths are internal to the backend
    const privatePluginField: keyof PluginRecord = "storagePath";
    // @ts-expect-error a completed uninstall response always confirms removal
    const falseRemoval: PluginUninstallResult = { id: "plugin", removed: false, cleanupPending: false };
    // @ts-expect-error database user identifiers cannot be transferred through an update payload
    const transferThroughUpdate: UpdateAdminService = { userId: 7 };
    // @ts-expect-error instance secrets are not part of project file metadata
    const secretFileField: keyof ProjectFile = "contentBase64";
    const timestamps: [PluginRecord["updatedAt"], PluginRecord<Date>["updatedAt"], OverviewData<Date>["nodes"]] = ["2026-12-16T00:00:00Z", new Date(), null];
    declare const themeTokens: ThemeTokens;
    const builtInTheme: AvailableThemes["defaultTheme"] = { id: "default", name: "Default", tokens: themeTokens };
    // @ts-expect-error CSS text cannot be added to the theme token contract
    const cssInjection: keyof ThemeTokens = "css";
  `;
  const options = {
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    types: [],
    lib: ["lib.es2021.d.ts"],
    target: ts.ScriptTarget.ES2021,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
  };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (file, languageVersion, onError, createNew) =>
    path.resolve(file) === filename
      ? ts.createSourceFile(file, source, languageVersion, true)
      : getSourceFile(file, languageVersion, onError, createNew);
  const program = ts.createProgram([filename], options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(
    diagnostics.length,
    0,
    ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCurrentDirectory: () => process.cwd(),
      getCanonicalFileName: file => file,
      getNewLine: () => "\n",
    }),
  );
});

test("shared source modules cannot import frontend controls, backend infrastructure or framework models", () => {
  const root = path.resolve(__dirname, "../src");
  const visit = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) { visit(file); continue; }
      if (!entry.name.endsWith(".ts")) continue;
      const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
      for (const imported of ts.preProcessFile(source.text, true, true).importedFiles) {
        assert.ok(imported.fileName.startsWith("."), `${file} imports an application/framework dependency: ${imported.fileName}`);
        const target = path.resolve(path.dirname(file), imported.fileName);
        assert.ok(target.startsWith(root + path.sep), `${file} imports outside the shared package`);
      }
    }
  };
  visit(root);
  assert.deepEqual(shared.PROJECT_SOURCE_TYPES, ["FILES", "APPLICATION", "GIT"]);
  assert.equal(new Set(shared.THEME_COLOR_KEYS).size, 11);
});
