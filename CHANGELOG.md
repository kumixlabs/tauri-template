# Changelog

All notable changes to this project will be documented in this file.

## [0.1.8] - 2026-12-28

### Added

- Windows Settings now shows the estimated WebView2 disk cache size and offers **Clear cache** below the update button. Clearing requires confirmation and preserves cookies, local storage, and sign-in data.

### Changed

- Raised the minimum Bun version to 1.5.0. CI and release builds use the version in `package.json`.
- Updated frontend dependencies, including `@kumix/ui` 0.11.0 and Geist 6.0.1, and refreshed Rust dependencies.

### Fixed

- Updater tests now exercise the packaged app behavior under Bun 1.5.0.

## [0.1.7] - 2026-12-13

### Fixed

- Setup leaves project files unchanged when `Cargo.lock` is missing.
- App names containing quotation marks no longer break the build after setup.
- Automatic and manual update checks now share one request when they overlap.

## [0.1.6] - 2026-12-08

### Changed

- Redesigned `SettingsDialog` (`src/components/settings/settings-dialog.tsx`) with unified studio dialog chrome (`w-140`, bordered header with icon, icon-badged `SettingRow` rows with `SectionTitle` headings, `bg-muted/20` footer with ghost Reset button, `sr-only` `DialogDescription`, and destructive update error status styling) and added explicit `border-border` styling to `AboutDialog` (`src/components/settings/about-dialog.tsx`).
- Updated `@kumix/ui` (`0.9.0`), `@fontsource-variable/geist` (`5.3.1`), `lucide-react` (`1.88.0`), `use-intl` (`4.15.2`), and transitive Rust lock dependencies.

## [0.1.5] - 2026-12-05

### Fixed

- Detect `-portable.exe` Windows filenames alongside `.portable` markers in `supports_in_app_updates` (unit-tested in `src-tauri/src/lib.rs`).
- Show active checking/downloading spinner priority in `TitleBar` update menu and cap the Restart pill width (`max-w-36 truncate`).
- Write `window-state.json` atomically (`json.tmp` → `rename`), exit fullscreen before unmaximizing in `reset_window_state`, skip overwriting persisted bounds while fullscreen, and extract/unit-test `clamp_position_to_bounds`.
- Suppress WebView find-in-page shortcuts (`F3`, `Ctrl+F`, `Ctrl+G`) in packaged desktop builds and remove redundant `core:window:allow-is-maximized` from `capabilities/default.json`.
- Release previous `Update` handles via `setStagedUpdate` in `src/stores/app-store.ts` before replacing or clearing staged updates, disable/spin `SettingsDialog` install button during `installUpdate()`, and bump `shadcn` to `4.24.1`.
- Restore visibility and raise window focus on launch (`RunEvent::Ready` + initial `PageLoadEvent::Finished`) and single-instance activation via `window_state::focus_window` so Windows auto-update restarts always open in front of other windows.
- Guard `formatBytes` in `src/lib/utils.ts` against negative, `NaN`, and non-finite inputs, and normalize/escape inputs in `scripts/setup.ts`.

## [0.1.4] - 2026-12-04

### Added

- Custom frameless Windows window (`src-tauri/tauri.windows.conf.json`: `decorations: false`, `640×560` minimum size; macOS/Linux use native window decorations) with a full-width `TitleBar` (`src/components/layout/title-bar.tsx`) featuring app branding, draggable titlebar strip, ready-to-update pill button, quick theme cycle switcher, utility menu (**App settings**, **Check updates**, **About app**), and `isDecorated()`-gated custom minimize, maximize/restore, and close controls.
- Native Windows 11 Snap Layouts integration (`src-tauri/src/snap_layout.rs`) using a transparent `HTMAXBUTTON` overlay and parent window subclass aligned with the custom maximize button.
- Added an **About** dialog (`src/components/settings/about-dialog.tsx`) showing the app name, description, version and optional release date (`__APP_VERSION_DATE__` from `CHANGELOG.md`), and copyright notice.
- Added a one-time post-update confirmation toast (`lastNotifiedVersion`) triggered after first paint on restart, plus error/status toasts for titlebar update actions.

### Changed

- Replaced the legacy `Header` (`src/components/layout/header.tsx`) with `TitleBar` (`bg-muted/60 dark:bg-sidebar`), kept the `TitleBar` crisp and interactive above modal `Dialog` / `AlertDialog` backdrops (`top: 2.5rem` overlay offset and `z-40`), positioned `ToastContainer` at `bottom-right`, and added `css: { postcss: {} }` in `vite.config.ts`.
- Hardened `window_state.rs` restore clamping to `monitor.work_area()` with primary-monitor fallback, `supports_in_app_updates` guards (disabling auto-downloads in dev/portable/non-AppImage builds), `Ctrl+,` modal/composition guards, production-only WebView context-menu and browser-shortcut suppression (keeping DevTools/Inspect active in dev and Copy/Paste intact in inputs), `AboutDialog` focus return (`finalFocus`), `scripts/setup.ts` `tauri.windows.conf.json` renaming, and a 30-minute timeout on `.github/workflows/lint.yml`.
- Updated `@kumix/ui` (`0.8.2`), `lucide-react` (`1.87.0`), `@biomejs/biome` (`2.6.10`), and `shadcn` (`4.24.0`).

## [0.1.3] - 2026-12-02

### Changed

- Refined the home screen layout in `src/App.tsx` with a framed hero icon container, clearer heading typography, bordered `<kbd>` shortcut badge, styled greeting callout, and `required` input validation.

### Fixed

- Enforced LF line endings on Windows checkout via `.gitattributes` and added explicit `rustfmt, clippy` components in `.github/actions/checks/action.yml`.
- Eliminated the parallel `createRelease` (`422 already_exists`) race condition in `.github/workflows/release.yml` by adding `create-release` and `publish-release` jobs around the 4-platform build matrix.

## [0.1.2] - 2026-12-02

### Added

- Multi-OS CI matrix (`ubuntu-24.04`, `windows-latest`, `macos-latest`) in `.github/workflows/lint.yml`.
- Rust format and strict lint checks (`cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings`) plus `--locked` Cargo verification in `.github/actions/checks/action.yml`.
- Literal translation key verification test (`src/lib/i18n-usage.test.ts`).

### Changed

- Updated `@kumix/ui` (`0.8.1`), `lucide-react` (`1.86.0`), `@vitejs/plugin-react` (`6.3.1`), `vite` (`8.4.1`), and transitive Rust lock dependencies.
- Anchored `/logs/` and `/dist/` in `.gitignore` to root build/runtime directories only.
- Updated `scripts/setup.ts` to sync `src-tauri/Cargo.lock` and read `[lib].name` directly from `Cargo.toml`.
- Updated `window_state::reset_window_state` to read default dimensions from `tauri.conf.json` (`app.windows[0]`) with fallback constants.
- Hardened `persist.merge` validation in `src/stores/app-store.ts` and reset error handling in `SettingsDialog`.
- Synced Rust check commands across `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, and `.github/PULL_REQUEST_TEMPLATE.md`.

### Fixed

- Fixed `.github/CODEOWNERS` rule from `- @kumixio` to `* @kumixio`.

## [0.1.1] - 2026-12-01

### Changed

- Home screen shows the running app version in the tagline.

## [0.1.0] - 2026-12-01

Initial Kumix Tauri template release.

### Included

- Tauri 2 + Rust backend with `single-instance`, `dialog`, `process`, `updater`, and `window_state` persistence.
- React 19 + TypeScript (project references) + Vite 8 + Tailwind CSS v4 + `@kumix/ui` + Geist Variable font, pre-mount theme sync, and root `ErrorBoundary`.
- Multi-language support (`en` / `id`) via `use-intl` (`messages/en.json`, `messages/id.json`) with `I18nProvider`, locale validation, and parity tests.
- Zustand store (`kumix-tauri-store`) with `localStorage` persistence, validated settings merge, and Windows-safe background auto-download updater (auto-update disabled; requires manual click on **Restart to update** in the header).
- Prominent Header button (`Restart to update`) when a downloaded release is ready, plus Settings modal with language switcher, theme switcher (`system` / `light` / `dark`), update progress/checker, and reset-to-defaults.
- Biome linting/formatting, Bun unit tests (including manifest version-sync checks), Cargo unit tests, `bun run setup` bootstrap CLI, and GitHub Actions CI/Release workflows.
