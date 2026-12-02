import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { isValidTheme } from "@/hooks/use-theme";
import { isTauri } from "@/lib/tauri";
import type { AppSettings, Locale } from "@/types";

export const STORAGE_KEY = "kumix-tauri-store";

export interface AppState {
  settings: AppSettings;
  settingsOpen: boolean;

  /** Newer release found by `checkForUpdates`. */
  updateAvailable: string | null;
  /** Auto-update download progress (bytes); null when idle. */
  updateProgress: { received: number; total: number | null } | null;
  /** Update downloaded in the background and waiting for explicit user click to install & restart. */
  updatePendingRestart: boolean;
  updateError: string | null;

  updateSettings: (patch: Partial<AppSettings>) => void;
  setSettingsOpen: (open: boolean) => void;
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
let updaterInFlight = false;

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
  let update = stagedUpdate;
  if (!update) {
    const found = await check();
    if (!found?.available) {
      stagedUpdate = null;
      stagedDownloaded = false;
      set({ updateAvailable: null, updatePendingRestart: false });
      return null;
    }
    update = stagedUpdate = found;
  }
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
      updateAvailable: null,
      updateProgress: null,
      updatePendingRestart: false,
      updateError: null,

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      setSettingsOpen: (open) => set({ settingsOpen: open }),

      checkForUpdates: async () => {
        if (!isTauri()) return false;
        // Already resolved this launch: skip the duplicate network check.
        if (stagedUpdate && get().updateAvailable) return true;
        const update = await check();
        if (!update?.available) {
          stagedUpdate = null;
          stagedDownloaded = false;
          set({ updateAvailable: null, updatePendingRestart: false });
          return false;
        }
        stagedUpdate = update;
        set({ updateAvailable: update.version, updateError: null });
        return true;
      },

      downloadUpdate: async () => {
        if (!isTauri() || updaterInFlight) return;
        updaterInFlight = true;
        try {
          set({ updateError: null });
          await ensureDownloaded(set);
        } catch (e) {
          if (!stagedDownloaded) stagedUpdate = null;
          set({ updateProgress: null, updateError: formatError(e) });
        } finally {
          updaterInFlight = false;
        }
      },

      installUpdate: async () => {
        if (!isTauri() || updaterInFlight) return;
        updaterInFlight = true;
        try {
          set({ updateError: null });
          const update = await ensureDownloaded(set);
          if (!update) return;
          await update.install();
          await relaunch();
        } catch (e) {
          if (!stagedDownloaded) stagedUpdate = null;
          set({ updateProgress: null, updateError: formatError(e) });
        } finally {
          updaterInFlight = false;
        }
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ settings: state.settings }),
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
        return {
          ...current,
          settings: {
            theme: isValidTheme(raw.theme) ? raw.theme : current.settings.theme,
            locale: isValidLocale(raw.locale) ? raw.locale : current.settings.locale,
          },
        };
      },
    },
  ),
);
