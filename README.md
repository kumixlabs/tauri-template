# Kumix Tauri

A production-ready desktop application template built with **Tauri 2**, **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4**, and **`@kumix/ui`**.

## What's Included

- **Tauri 2 + Rust Backend (`src-tauri/`)**
  - Single-instance enforcement (`tauri-plugin-single-instance`) — focusing the existing window on relaunch.
  - Persistent window state (`src-tauri/src/window_state.rs`) — remembers window size, position, and maximized state clamped to monitor work area.
  - Windows frameless window (`src-tauri/tauri.windows.conf.json`) + Windows 11 Snap Layouts (`src-tauri/src/snap_layout.rs`) — transparent `HTMAXBUTTON` overlay synced with the custom maximize button (macOS/Linux keep native window decorations).
  - Built-in plugins: `dialog`, `process`, `updater`, and `single-instance`.
  - Release optimization profile (`lto = true`, `opt-level = "s"`, `strip = true`) and Windows subsystem flag.
- **Modern Frontend (`src/`)**
  - **React 19 + TypeScript** with split project references (`tsconfig.app.json`, `tsconfig.node.json`, `tsconfig.test.json`), pre-mount theme sync (zero light-mode flash), and root `ErrorBoundary`.
  - **Custom Title Bar (`src/components/layout/title-bar.tsx`)** — branding, draggable window strip, ready-to-update pill CTA, theme cycle switcher, utility menu (`App settings`, `Check updates`, `About app`), and custom window controls.
  - **`@kumix/ui` + `@kumix/utils`** with `@kumix/ui/motion` controls (`MorphSelect`, `Tooltip`), `ToastContainer`, and `ConfirmDialog`.
  - **Geist Variable** font + semantic theme tokens (`light`, `dark`, `system`) + non-rubber-banding full-window shell CSS.
  - **Multi-language (i18n)** via `use-intl` (`messages/en.json`, `messages/id.json`) with OS locale auto-detection, `<html lang>` sync, and key/ICU parity tests (`src/lib/locale-parity.test.ts`).
  - **Zustand Store (`src/stores/app-store.ts`)** with persisted settings, validated deep-merge migration safety, one-time post-update toast (`lastNotifiedVersion`), and Windows-safe background auto-download updater (`check()` → background `download()` → manual user click on **Restart to update** in Title Bar → `install()` → `relaunch()`).
  - **Settings & About Dialogs** (`src/components/settings/{settings,about}-dialog.tsx`) with Language (`English` / `Indonesia`), Appearance, Application & Updates, About metadata (`__APP_VERSION_DATE__`), and Reset to defaults.
  - **Clear cache (Windows)** — In Settings, under Application & Updates, check the estimated cache size and confirm **Clear cache** to remove cached images and files. Cookies, sign-in data, and preferences are not cleared. The option appears only when the app can measure its WebView2 disk cache.
- **Tooling & CI/CD**
  - **Biome** (`@kumix/biome-config/base`), **Bun** test runner (including locale parity & manifest version sync tests), and **Cargo** tests.
  - GitHub Actions workflows for PR/main checks (`.github/workflows/lint.yml`) and multi-platform signed releases (`.github/workflows/release.yml` for Windows NSIS + portable `.exe`, macOS arm64 + x86_64 `.dmg`, Linux `.AppImage` + `.deb`).

## Prerequisites

- [Bun](https://bun.sh/) 1.5.0 or higher
- [Rust](https://rustup.rs/) (stable toolchain)
- [Tauri v2 Prerequisites](https://v2.tauri.app/start/prerequisites/)

## Getting Started

```bash
# Install dependencies
bun install

# Launch full desktop app in dev mode
bun tauri dev

# Launch frontend only
bun run dev
```

## Validation & Build Commands

```bash
bun run lint                                       # Biome check
bun run types:check                                # TypeScript check (tsc -b)
bun test                                           # Frontend unit tests
bun run build                                      # Frontend production build
cargo fmt --check                                  # Rust format check (inside src-tauri/)
cargo check --locked                               # Rust check (inside src-tauri/)
cargo clippy --locked --all-targets -- -D warnings # Rust linter (inside src-tauri/)
cargo test --locked                                # Rust tests (inside src-tauri/)
bun tauri build                                    # Full desktop production build
```

## Customizing for a New App

Run the setup script to rename app identity, bundle identifier, repository URLs, and store key automatically:

```bash
bun run setup
```

Or pass flags directly:

```bash
bun run setup --name "My App" --id com.example.myapp --repo https://github.com/org/myapp
```

Manual checklist (all automated by `bun run setup` except icons and keys):

1. **App identity & version** (keep versions synced across all three files — enforced by `src/lib/version-sync.test.ts`):
   - `package.json`: `name`, `description`, `version`, `homepage`, `repository`, `bugs`
   - `src-tauri/tauri.conf.json` & `src-tauri/tauri.windows.conf.json`: `productName`, `version`, `identifier`, `app.windows[0].title`, `plugins.updater.endpoints`
   - `src-tauri/Cargo.toml`: `package.name`, `package.version`, `package.description`, `package.repository`, `lib.name`
   - `src-tauri/src/main.rs`: `<lib_name>::run()`
   - `src-tauri/src/lib.rs`: `greet` text and tests
   - `index.html`: `<title>`
   - `messages/en.json` & `messages/id.json`: `App.name`, `Settings.appVersion`
   - `src/lib/tauri.ts`: browser preview fallback greeting
   - `src/stores/app-store.ts`: `STORAGE_KEY` (e.g., `"<app>-store"`)
2. **Icons**: Replace `public/logo.png` and `public/favicon.png`, and regenerate Tauri icons with `bun tauri icon path/to/icon.png`.
3. **Updater signing key**:

   ```bash
   bun tauri signer generate -w src-tauri/kumix-tauri.key
   ```

   Put the contents of `kumix-tauri.key.pub` into `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`), and add `TAURI_SIGNING_PRIVATE_KEY` + `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` to GitHub repository secrets. Never commit `*.key` or `*.key.pub`.
4. **Docs**: Update `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, and `.github/ISSUE_TEMPLATE/*`.

## License

MIT — © 2026 Kumix Labs
