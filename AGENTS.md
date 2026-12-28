# Build & Validation Commands

- `bun install` — install dependencies
- `bun run setup --name "My App" [--slug my-app --id com.example.myapp --repo https://github.com/org/repo]` — rename identity for a new app (`scripts/setup.ts`: rewrites `tauri.conf.json`, `tauri.windows.conf.json`, `Cargo.toml`, `Cargo.lock`, `lib.rs`/`main.rs`, `index.html`, store key, `messages/*.json`; blanks the updater pubkey). Missing flags prompt interactively.
- `bun run types:check` — TypeScript typecheck across all project references (`tsc -b`)
- `bun run lint` — Biome lint & formatting check (`biome check`)
- `bun run lint:fix` — Biome auto-fix unsafe lint/format issues (`biome check --write --unsafe`)
- `bun run format` — format files (`biome format --write`)
- `bun test` — run frontend unit tests (Bun test runner)
- `bun run build` — frontend production build (`tsc -b && vite build`)
- `cargo check --locked` — Rust backend typecheck (run inside `src-tauri/`)
- `cargo fmt --check` — Rust format check, rustfmt default style (run inside `src-tauri/`)
- `cargo clippy --locked --all-targets -- -D warnings` — Rust strict linter check (run inside `src-tauri/`)
- `cargo test --locked` — run Rust backend unit tests (run inside `src-tauri/`)
- `bun tauri dev` — launch full development desktop app
- `bun tauri build` — build production desktop package

# Architecture & Tech Stack

- **Core Stack**: Tauri 2 + React 19 + TypeScript + Vite + Tailwind CSS v4 + `@kumix/ui` + `@kumix/utils` + `lucide-react` + `motion` + Zustand.
- **UI Kit (`@kumix/ui`)**:
  - Import components and hooks from per-file `@kumix/ui` subpaths (no root barrel).
  - Never install local Shadcn source into `src/components/ui/` — consume `@kumix/ui` exports directly.
  - Base UI primitives (`@kumix/ui/ui/*`) use `render` (not `asChild`); Motion components (`@kumix/ui/motion/*`, e.g. `TooltipTrigger`) use `asChild` where declared.
  - Prefer `@kumix/ui/motion` (`Switch`, `MorphSelect`, `DropdownMenu`, `Tooltip` + root `TooltipProvider`) for interactive controls where animation fits.
  - Always use `@kumix/ui/custom/toast` (`toastSuccess`, `toastError`, `ToastContainer`) for notifications and `@kumix/ui/custom/confirm-dialog` (`ConfirmDialog`) for destructive confirmations (never native OS `ask()` or browser `confirm()`).
- **Theme & Layout**:
  - `applyInitialTheme(STORAGE_KEY)` (`src/hooks/use-theme.ts`) runs synchronously in `src/main.tsx` before React mounts to prevent white-flash in dark mode; `useTheme()` tracks runtime changes for `"system" | "light" | "dark"`.
  - `ErrorBoundary` (`src/components/providers/error-boundary.tsx`) wraps `<App />` inside `I18nProvider` so unexpected UI crashes show a localized recovery screen with reload.
  - Custom frameless Windows window (`src-tauri/tauri.windows.conf.json`: `decorations: false`, `640×560` minimum size; macOS/Linux use native window decorations) with a full-width `TitleBar` (`src/components/layout/title-bar.tsx`): app branding, draggable titlebar region (`isDecorated()` gated), update CTA, theme cycle switcher (`light` / `dark` / `system`), utility menu (`App settings`, `Check updates`, `About app`), and custom window controls synced with Windows 11 Snap Layouts (`src-tauri/src/snap_layout.rs`).
  - `src/components/settings/about-dialog.tsx` shows app name, description, version + release date (`__APP_VERSION_DATE__` from `CHANGELOG.md`), and copyright (`© 2026 Kumix Labs`).
  - `src/styles/globals.css` loads Tailwind v4, `shadcn/tailwind.css`, `@kumix/ui/theme`, `@fontsource-variable/geist`, sets `html, body, #root` to `height: 100%; width: 100%; overflow: hidden; overscroll-behavior: none`, and styles scrollbars cleanly.
- **Internationalization (i18n)**:
  - Uses `use-intl` via `I18nProvider` (`src/components/providers/i18n.tsx`) with message catalogs in `messages/en.json` and `messages/id.json`.
  - Active `locale` (`"en" | "id"`) is auto-detected from `navigator.language` on first launch, persisted in `settings`, and keeps `<html lang>` in sync.
  - Keep locale parity: every key and ICU placeholder added to `messages/en.json` must exist in `messages/id.json` (enforced by `src/lib/locale-parity.test.ts`).
- **State Management**:
  - Zustand store at `src/stores/app-store.ts` persisted to `localStorage` (`STORAGE_KEY`).
  - Use validated deep `merge` for `settings` so keys added in newer versions retain defaults and unknown persisted values (`theme`/`locale`) safely fall back.
- **Updater (`@tauri-apps/plugin-updater`)**:
  - Logic lives in `src/stores/app-store.ts` (`checkForUpdates`, `downloadUpdate`, `installUpdate`); `App.tsx` checks `supportsInAppUpdates()` on non-dev builds at launch -> background `downloadUpdate()` and shows a one-time post-update toast (`lastNotifiedVersion`) after `requestAnimationFrame` on restart.
  - Auto-update (silent auto-install/relaunch) is disabled: background flow always checks and downloads automatically (`updatePendingRestart = true`), while `install()` -> `relaunch()` runs ONLY when the user manually clicks **Restart to update** in `TitleBar` (or `SettingsDialog`), surfacing any install errors via toast. Never call `downloadAndInstall()`.
- **Bootstrap (`scripts/setup.ts`)**: single source of the rename checklist above. After it runs: `bun tauri signer generate -w src-tauri/<slug>.key`, paste the `.pub` into `plugins.updater.pubkey`, replace `public/logo.png` + `public/favicon.png`, run `bun tauri icon public/logo.png`.
- **Typed IPC (`src/lib/tauri.ts`)**:
  - Wrap all `invoke(...)` and native dialog calls in one typed module; components never call `invoke` directly. The base names it `src/lib/tauri.ts`; products with many commands may name it `src/lib/commands.ts` (kumix-studio) or `src/lib/tauri-api.ts` (lightread) — pick one per app and keep every call site on it.
- **Rust Backend (`src-tauri/src/`)**:
  - `cache.rs` (Windows): `cache_size` estimates the default WebView2 disk cache. Hide the Settings action when the estimate is unavailable. After confirmation, `clear_cache` verifies the active profile and requests only `COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE`. Never accept paths or deletion flags from the frontend, delete profile files directly, or clear all browsing data.
  - `lib.rs`: Tauri builder, `tauri_plugin_single_instance` (second launch focuses `"main"` window), `tauri_plugin_dialog`, `tauri_plugin_process`, `tauri_plugin_updater`, window lifecycle hooks, and `invoke_handler`.
  - `snap_layout.rs`: Windows 11 Snap Layouts `HTMAXBUTTON` child overlay (`WS_EX_NOREDIRECTIONBITMAP`) + parent subclass synced to the custom maximize button rect (`set_maximize_button_rect`, no-op on non-Windows).
  - `window_state.rs`: Window geometry tracking (`window-state.json` under OS config dir `<pkg-name>/window-state.json`), debounced save on resize/move, flush on close/exit, `work_area`-clamped restore with primary-monitor fallback, and `reset_window_state`.

# Key Project Rules

- **Version bumps**: Always bump ALL THREE manifests together: `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`. Tauri reads the version string from `tauri.conf.json`. Enforced by `src/lib/version-sync.test.ts`. Set the version manually in all three, then `bun run bump` (bumpp) to commit + tag + push — it only bumps `package.json`, so never let it drift from the other two.
- **Git & Release**: Never create/push git tags or commit/push automatically without explicit user instruction.
- **TypeScript Project References**: Root `tsconfig.json` references `tsconfig.app.json` (frontend), `tsconfig.node.json` (Vite config), and `tsconfig.test.json` (Bun tests with `bun-types`). Always run typecheck via `tsc -b` (`bun run types:check`).
- **Copyright**: `© 2026 Kumix Labs`.
- **Scope**: base = intersection of the sibling apps. Product-specific patterns stay out of base; copy from the source, don't reinvent:
  - `../lightread` — filesystem access/search/watchers (`src-tauri/src/{filesystem,search,watchers}.rs`), `tauri-plugin-log` + `tauri-plugin-opener` wiring, CLI argv via single-instance (`lib.rs`).
  - `../lightauth` — secret storage/encryption (`src-tauri/src/{vault,totp,import,state.rs}`), `tauri-plugin-clipboard-manager` wiring, Rust-side state (`manage` + `Mutex`).
