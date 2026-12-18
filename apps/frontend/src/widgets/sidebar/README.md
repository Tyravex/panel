# Sidebar

- `config/` owns destinations, labels and required permissions. Full and collapsed navigation use the same permission-filtered items.
- `Sidebar.tsx` composes the full navigation, pinned account section and panel switch. Mobile always uses this labeled layout.
- `shared/ui/navigation/NavigationItem.tsx` owns leaf-link rendering, active and disabled states, icons and truncation in both panels and the desktop rail. `features/navigation` and this widget supply labels and destinations; do not copy row markup into either configuration.
- `components/SidebarRail.tsx` provides the optional desktop icon rail; `SidebarRailPopover.tsx` owns its keyboard-accessible flyouts. Plugin shortcuts use generic SDK slots.
- `hooks/useSidebarSections.ts` selects one expanded category and follows the current route. Account is collapsed outside account pages unless opened manually.
- `components/SidebarGroups.tsx` and `model/sidebarGroups.context.ts` coordinate sibling submenus. Navigation resets manual choices, including Back/Forward.
- `hooks/useSidebarPreference.ts` stores only the full/compact layout in browser storage, separately per account. Storage failure falls back to memory. This preference never grants access.
- `sidebar.css` owns the subtle scrolling treatment. `test/` verifies route changes, permissions, mutually exclusive submenus, preferences and mobile behavior.

Route and permission checks remain authoritative in the router and API. Do not copy plugin-specific destinations or metadata into this widget.
