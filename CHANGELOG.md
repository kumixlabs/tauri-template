# Changelog

All notable changes to this project will be documented in this file.

## 0.1.1

### Changed

- Home screen shows the running app version in the tagline.

## 0.1.0

Initial Kumix Tauri template release.

### Included

- Tauri 2 + Rust backend with `single-instance`, `dialog`, `process`, `updater`, and `window_state` persistence.
- React 19 + TypeScript (project references) + Vite 8 + Tailwind CSS v4 + `@kumix/ui` + Geist Variable font, pre-mount theme sync, and root `ErrorBoundary`.
- Multi-language support (`en` / `id`) via `use-intl` (`messages/en.json`, `messages/id.json`) with `I18nProvider`, locale validation, and parity tests.
- Zustand store (`kumix-tauri-store`) with `localStorage` persistence, validated settings merge, and Windows-safe background auto-download updater (auto-update disabled; requires manual click on **Restart to update** in the header).
- Prominent Header button (`Restart to update`) when a downloaded release is ready, plus Settings modal with language switcher, theme switcher (`system` / `light` / `dark`), update progress/checker, and reset-to-defaults.
- Biome linting/formatting, Bun unit tests (including manifest version-sync checks), Cargo unit tests, `bun run setup` bootstrap CLI, and GitHub Actions CI/Release workflows.
