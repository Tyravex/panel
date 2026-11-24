import { createTestZip } from '../../helpers/create-test-zip';

import manifest from './german-language/manifest.json';
import adminAudit from './german-language/locales/adminAudit.json';
import adminNodes from './german-language/locales/adminNodes.json';
import adminPlugins from './german-language/locales/adminPlugins.json';
import adminRoles from './german-language/locales/adminRoles.json';
import adminServices from './german-language/locales/adminServices.json';
import adminSettings from './german-language/locales/adminSettings.json';
import adminUsers from './german-language/locales/adminUsers.json';
import auth from './german-language/locales/auth.json';
import common from './german-language/locales/common.json';
import dashboard from './german-language/locales/dashboard.json';
import language from './german-language/locales/language.json';
import layout from './german-language/locales/layout.json';
import logout from './german-language/locales/logout.json';
import navbar from './german-language/locales/Navbar.json';
import navigation from './german-language/locales/navigation.json';
import profile from './german-language/locales/profile.json';
import section from './german-language/locales/section.json';
import servers from './german-language/locales/servers.json';
import sidebar from './german-language/locales/sidebar.json';

const resources = {
    adminAudit,
    adminNodes,
    adminPlugins,
    adminRoles,
    adminServices,
    adminSettings,
    adminUsers,
    auth,
    common,
    dashboard,
    language,
    layout,
    logout,
    Navbar: navbar,
    navigation,
    profile,
    section,
    servers,
    sidebar,
};

/** Recreates the legacy 1.0.0 package from version-controlled JSON, without local artifacts. */
export function createGermanLanguageZip(): Buffer {
    return createTestZip({
        'manifest.json': JSON.stringify(manifest),
        ...Object.fromEntries(
            Object.entries(resources).map(([name, content]) => [
                `locales/${name}.json`,
                JSON.stringify(content),
            ]),
        ),
    });
}
