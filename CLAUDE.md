# CLAUDE.md

> AI Agent Guidelines for `my-homepage` (Fork of gethomepage/homepage with built-in visual admin).
> Current baseline: `2026-12-27`, `main` (`e65d14d` — GHCR image `ghcr.io/fu5502/my-homepage:latest`).
> Detailed project documentation is available in [AGENTS.md](./AGENTS.md).

## Quick Reference Commands

- **Package Manager**: Always use `pnpm` (never `npm` or `yarn`). Requires `shamefully-hoist=true` in `.npmrc`.
- **Install**: `pnpm install`
- **Dev**: `pnpm dev`
- **Build**: `pnpm build`
- **Test**: `pnpm test` or `pnpm vitest run <path-to-test>`
- **Lint**: `pnpm run lint`
- **Format (MANDATORY before commit)**: `npx prettier --write <modified-files>`

## Critical CI & Dev Requirements

- Pre-commit checks in GitHub Actions strictly enforce `prettier@3.3.3` with `prettier-plugin-organize-imports@4.1.0` (`.editorconfig`: `end_of_line = lf`, `max_line_length = 120`).
- Always format changed `.js`, `.jsx`, `.md`, and `.yaml` files with Prettier before committing.
- **Windows `core.autocrlf=true`**: Never run `git add .` or `git add -A`. Stage only explicit modified file paths and verify with `git diff --cached --stat`.
- **Testing with `renderWithProviders`**: It wraps `ui` directly rather than using RTL `wrapper`, so calling `rerender(...)` drops `SettingsContext`. Use `unmount()` followed by a fresh `renderWithProviders(...)` instead.

## Key Files for Fork Features

- Backend config read/write & backup: `src/utils/config/admin.js`
- Service sanitization (`ping`/`siteMonitor` boolean mask): `src/utils/config/service-helpers.js`
- Admin API endpoints: `src/pages/api/admin/` (`bookmarks.js`, `groups.js`, `services.js`, `service-groups.js`, `site.js`, `settings.js`, `backup.js`, `update.js`)
- Admin UI (6 tabs: bookmarks, services, site, settings up to 10 columns, backup, Watchtower update): `src/pages/admin.jsx`
- Dashboard entry icon: `src/pages/index.jsx`
- Shared widget block (`title` tooltip & `compact` mode): `src/components/services/widget/block.jsx`
- Custom & enhanced widgets: `src/widgets/fnosmusic/`, `src/widgets/komari/`, `src/widgets/customapi/component.jsx`
- Unit tests: `src/utils/config/admin.test.js`, `src/__tests__/pages/api/admin/bookmarks.test.js`, `src/components/services/widget/block.test.jsx`, `src/widgets/fnosmusic/*.test.*`, `src/widgets/komari/*.test.*`, `src/widgets/customapi/component.test.jsx`

See [AGENTS.md](./AGENTS.md) for architecture deep dive, in-place update logic, and feature patterns.
