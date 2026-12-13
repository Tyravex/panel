const core = "(?:0|[1-9]\\d{0,8})";
const release = new RegExp(
  `^v?(${core}\\.${core}\\.${core}(?:-(?:beta|rc)\\.${core})?)$`,
);

/** Release candidates stay distinct from stable releases and development builds. */
function parseBuildVersion(value) {
  if (typeof value !== "string") return null;
  const version = release.exec(value)?.[1];
  return version
    ? { version, channel: version.includes("-") ? "prerelease" : "stable" }
    : null;
}

function resolveBuildVersion({
  explicitVersion,
  exactTag,
  githubRef,
  githubRefType,
  commit,
  dirty,
  now = () => new Date(),
}) {
  const candidate = explicitVersion
    ? parseBuildVersion(explicitVersion)
    : parseBuildVersion(exactTag) ||
      (githubRefType === "tag" ? parseBuildVersion(githubRef) : null);
  const sourceCommit = /^[a-f0-9]{40,64}$/.test(commit ?? "") ? commit : null;
  if (explicitVersion && (!candidate || dirty || !sourceCommit))
    throw new Error(
      "Release builds require a stable or RC version and a clean Git source checkout",
    );
  if (!candidate || dirty || !sourceCommit)
    return {
      version: "development",
      commit: sourceCommit,
      builtAt: null,
      channel: "development",
    };
  return { ...candidate, commit: sourceCommit, builtAt: now().toISOString() };
}

module.exports = { parseBuildVersion, resolveBuildVersion };
