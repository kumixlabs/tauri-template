# Build & Validation Commands

- `bun install` — install dependencies
- `bun run types:check` — TypeScript typecheck across all project references (`tsc -b`)
- `bun run lint` — Biome lint & formatting check (`biome check`)
- `bun run lint:fix` — Biome auto-fix unsafe lint/format issues (`biome check --write --unsafe`)
- `bun run format` — format files (`biome format --write`)
- `bun test` — run frontend unit tests (Bun test runner)
- `bun run build` — frontend production build (`tsc -b && vite build`)
- `cargo check` — Rust backend typecheck (run inside `src-tauri/`)
- `cargo clippy -- -D warnings` — Rust strict linter check (run inside `src-tauri/`)
- `cargo test` — run Rust backend unit tests (run inside `src-tauri/`)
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
  - `useTheme()` (`src/hooks/use-theme.ts`) manages `"system" | "light" | "dark"` via `.dark` class on `<html>`.
  - `src/styles/globals.css` loads Tailwind v4, `shadcn/tailwind.css`, `@kumix/ui/theme`, `@fontsource-variable/geist`, sets `html, body, #root` to `height: 100%; width: 100%; overflow: hidden; overscroll-behavior: none`, and styles scrollbars cleanly.
- **Internationalization (i18n)**:
  - Uses `use-intl` via `I18nProvider` (`src/components/providers/i18n.tsx`) with message catalogs in `messages/en.json` and `messages/id.json`.
  - Active `locale` (`"en" | "id"`) is auto-detected from `navigator.language` on first launch, persisted in `settings`, and keeps `<html lang>` in sync.
  - Keep locale parity: every key and ICU placeholder added to `messages/en.json` must exist in `messages/id.json` (enforced by `src/lib/locale-parity.test.ts`).
- **State Management**:
  - Zustand store at `src/stores/app-store.ts` persisted to `localStorage`.
  - Use deep `merge` for `settings` so keys added in newer versions retain their defaults for users upgrading from older persisted state.
- **Updater (`@tauri-apps/plugin-updater`)**:
  - Logic lives in `src/stores/app-store.ts` (`checkForUpdates`, `downloadUpdate`, `installUpdate`); `App.tsx` triggers a silent `checkForUpdates()` -> `downloadUpdate()` on launch when `settings.autoDownload` is enabled.
  - Auto-update (silent auto-install/relaunch) is disabled: background flow only checks and downloads (`updatePendingRestart = true`), while `install()` -> `relaunch()` runs ONLY when the user manually clicks the "Restart to update" button in `Header` (or `SettingsDialog`). Never call `downloadAndInstall()`.
- **Typed IPC (`src/lib/tauri.ts`)**:
  - Wrap all `invoke(...)` and native dialog calls in `src/lib/tauri.ts`; components never call `invoke` directly.
- **Rust Backend (`src-tauri/src/`)**:
  - `lib.rs`: Tauri builder, `tauri_plugin_single_instance` (second launch focuses `"main"` window), `tauri_plugin_dialog`, `tauri_plugin_process`, `tauri_plugin_updater`, window lifecycle hooks, and `invoke_handler`.
  - `window_state.rs`: Window geometry tracking (`window-state.json` under OS config dir `<pkg-name>/window-state.json`), debounced save on resize/move, flush on close/exit, multi-monitor bounds validation on startup restore, and `reset_window_state`.

# Key Project Rules

- **Version bumps**: Always bump ALL THREE manifests together: `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`. Tauri reads the version string from `tauri.conf.json`.
- **Git & Release**: Never create/push git tags or commit/push automatically without explicit user instruction.
- **TypeScript Project References**: Root `tsconfig.json` references `tsconfig.app.json` (frontend), `tsconfig.node.json` (Vite config), and `tsconfig.test.json` (Bun tests with `bun-types`). Always run typecheck via `tsc -b` (`bun run types:check`).
- **Copyright**: `© 2026 Kumix Labs`.
