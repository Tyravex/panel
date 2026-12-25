/** Keep stable dependencies and locale data cacheable across page-only releases. */
export function bundleChunk(id: string): string | undefined {
  const locale = id.match(/\/shared\/i18n\/locales\/([a-z-]+)\//);
  if (locale) return `locale-${locale[1]}`;
  if (/\/plugins\/[^/]+\/locales\//.test(id)) return "plugin-locales";
  if (!id.includes("/node_modules/")) return undefined;
  if (/\/node_modules\/(?:react|react-dom|scheduler)\//.test(id)) return "vendor-react";
  if (/\/node_modules\/(?:react-router|react-router-dom)\//.test(id)) return "vendor-router";
  if (id.includes("/node_modules/@tanstack/")) return "vendor-query";
  if (/\/node_modules\/(?:i18next|react-i18next)\//.test(id)) return "vendor-i18n";
  if (/\/node_modules\/(?:axios|socket\.io-client|socket\.io-parser|engine\.io-client|engine\.io-parser|@socket\.io\/component-emitter)\//.test(id)) return "vendor-transport";
  if (id.includes("/node_modules/sonner/")) return "vendor-notifications";
  return undefined;
}
