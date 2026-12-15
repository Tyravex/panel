# Interface density

`global.css` owns the built-in palette and imports `tokens/density.css`. On desktop with a fine pointer, density tokens reduce spacing and standard text sizes throughout Tailwind-based pages, tables, dialogs, navigation and native plugin controls. Browser zoom and the root `rem` size are preserved; small captions are not reduced globally.

Shared forms live in `shared/ui/form`, navigation in `shared/ui/navigation`, and shell dimensions use `--panel-sidebar-width`, `--panel-navbar-height` and `--panel-page-gutter`. New screens should use these shared controls rather than introducing a separate scale.

Touch layouts keep the normal spacing scale. The dependency-free host setup and Minecraft tools have their own compact desktop rules in their owning stylesheets. Plugin-specific presentation remains in canonical plugin sources and is synchronized through reviewed composition.
