import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { isValidTheme } from "@/hooks/use-theme";
import { isTauri, supportsInAppUpdates } from "@/lib/tauri";
import type { AppSettings, Locale } from "@/types";

export const STORAGE_KEY = "kumix-tauri-store";

export interface AppState {
  settings: AppSettings;
  settingsOpen: boolean;
  /** Last app version the post-update toast was acknowledged for; `null` until initialized on first run. */
  lastNotifiedVersion: string | null;

  /** Newer release found by `checkForUpdates`. */
  updateAvailable: string | null;
  /** Auto-update download progress (bytes); null when idle. */
  updateProgress: { received: number; total: number | null } | null;
  /** Update downloaded in the background and waiting for explicit user click to install & restart. */
  updatePendingRestart: boolean;
  /** True when the current platform/package does not support in-app updates (e.g. non-AppImage Linux or `.portable` Windows). */
  updateUnsupported: boolean;
  updateError: string | null;

  updateSettings: (patch: Partial<AppSettings>) => void;
  setSettingsOpen: (open: boolean) => void;
  setLastNotifiedVersion: (version: string | null) => void;
  /** Check for a newer release and stage its handle without downloading or installing. */
  checkForUpdates: () => Promise<boolean>;
  /** Download the available update in the background and mark `updatePendingRestart` when ready. */
  downloadUpdate: () => Promise<void>;
  /** Download if needed, install the staged update, and relaunch (explicit user action). */
  installUpdate: () => Promise<void>;
}

// Updater handles stay outside the store: `Update` is a class instance with
// methods, not serializable UI state.
let stagedUpdate: Update | null = null;
let stagedDownloaded = false;
let checking: Promise<boolean> | null = null;
let updaterInFlight = false;
const UPDATE_CHECK_TIMEOUT_MS = 15_000;

function setStagedUpdate(next: Update | null, downloaded: boolean) {
  if (stagedUpdate && stagedUpdate !== next) {
    void stagedUpdate.close?.().catch(() => {});
  }
  stagedUpdate = next;
  stagedDownloaded = downloaded;
}

export function isValidLocale(value: unknown): value is Locale {
  return value === "en" || value === "id";
}

export function detectLocale(): Locale {
  if (typeof navigator === "undefined" || !navigator.language) return "en";
  return navigator.language.toLowerCase().startsWith("id") ? "id" : "en";
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  locale: detectLocale(),
};

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function ensureDownloaded(set: (partial: Partial<AppState>) => void): Promise<Update | null> {
  if (import.meta.env.DEV) return null;
  if (!(await useStore.getState().checkForUpdates())) return null;
  const update = stagedUpdate;
  if (!update) return null;
  set({ updateAvailable: update.version });
  if (!stagedDownloaded) {
    set({ updateProgress: { received: 0, total: null } });
    let received = 0;
    let total: number | null = null;
    // Download separately: on Windows `downloadAndInstall()` launches the
    // NSIS installer and exits the process immediately.
    await update.download((event) => {
      if (event.event === "Started") total = event.data.contentLength ?? null;
      if (event.event === "Progress") received += event.data.chunkLength;
      set({ updateProgress: { received, total } });
    });
    stagedDownloaded = true;
    set({ updatePendingRestart: true });
  }
  set({ updateProgress: null });
  return update;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      settingsOpen: false,
      lastNotifiedVersion: null,
      updateAvailable: null,
      updateProgress: null,
      updatePendingRestart: false,
      updateUnsupported: false,
      updateError: null,

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      setSettingsOpen: (open) => set({ settingsOpen: open }),

      setLastNotifiedVersion: (version) => set({ lastNotifiedVersion: version }),

      checkForUpdates: () => {
        checking ??= (async () => {
          if (!isTauri() || (!import.meta.env.DEV && !(await supportsInAppUpdates()))) {
            set({ updateUnsupported: true, updateError: null });
            return false;
          }
          // Already resolved this launch: skip the duplicate network check.
          if (stagedUpdate && get().updateAvailable) return true;
          const update = await check({ timeout: UPDATE_CHECK_TIMEOUT_MS });
          if (!update?.available) {
            setStagedUpdate(null, false);
            set({ updateAvailable: null, updatePendingRestart: false, updateUnsupported: false });
            return false;
          }
          if (import.meta.env.DEV) {
            // A dev build can inspect available releases without staging an installer.
            await update.close?.().catch(() => {});
          } else {
            setStagedUpdate(update, false);
          }
          set({ updateAvailable: update.version, updateError: null, updateUnsupported: false });
          return true;
        })().finally(() => {
          checking = null;
        });
        return checking;
      },

      downloadUpdate: async () => {
        if (!isTauri() || import.meta.env.DEV || updaterInFlight) return;
        updaterInFlight = true;
        try {
          if (!(await supportsInAppUpdates())) {
            set({ updateUnsupported: true, updateError: null });
            return;
          }
          set({ updateError: null, updateUnsupported: false });
          await ensureDownloaded(set);
        } catch (e) {
          if (!stagedDownloaded) setStagedUpdate(null, false);
          set({ updateProgress: null, updateError: formatError(e) });
        } finally {
          updaterInFlight = false;
        }
      },

      installUpdate: async () => {
        if (!isTauri() || import.meta.env.DEV || updaterInFlight) return;
        updaterInFlight = true;
        try {
          set({ updateError: null });
          const update = await ensureDownloaded(set);
          if (!update) return;
          // Windows launches NSIS and exits here; macOS and Linux need relaunch().
          await update.install();
          await relaunch();
        } catch (e) {
          if (!stagedDownloaded) setStagedUpdate(null, false);
          set({ updateProgress: null, updateError: formatError(e) });
        } finally {
          updaterInFlight = false;
        }
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        settings: state.settings,
        lastNotifiedVersion: state.lastNotifiedVersion,
      }),
      // Deep-merge + validate settings so newer keys keep defaults and unknown
      // persisted values (e.g. removed locales/themes or corrupt entries) cannot crash IntlProvider.
      merge: (persisted, current) => {
        const p =
          typeof persisted === "object" && persisted !== null
            ? (persisted as Partial<AppState>)
            : {};
        const raw =
          typeof p.settings === "object" && p.settings !== null
            ? (p.settings as Partial<Record<keyof AppSettings, unknown>>)
            : {};
        const lastNotifiedVersion =
          typeof p.lastNotifiedVersion === "string" || p.lastNotifiedVersion === null
            ? p.lastNotifiedVersion
            : current.lastNotifiedVersion;
        return {
          ...current,
          lastNotifiedVersion,
          settings: {
            theme: isValidTheme(raw.theme) ? raw.theme : current.settings.theme,
            locale: isValidLocale(raw.locale) ? raw.locale : current.settings.locale,
          },
        };
      },
    },
  ),
);
