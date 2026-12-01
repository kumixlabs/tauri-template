import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { isTauri } from "@/lib/tauri";
import type { AppSettings, Locale } from "@/types";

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

export function detectLocale(): Locale {
  if (typeof navigator === "undefined" || !navigator.language) return "en";
  return navigator.language.toLowerCase().startsWith("id") ? "id" : "en";
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  locale: detectLocale(),
  autoDownload: true,
};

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
          set({ updateProgress: null, updateError: `Update failed: ${String(e)}` });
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
          set({ updateProgress: null, updateError: `Update failed: ${String(e)}` });
        } finally {
          updaterInFlight = false;
        }
      },
    }),
    {
      name: "kumix-tauri-store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ settings: state.settings }),
      // Deep-merge settings so keys added in newer versions keep their defaults
      // instead of becoming `undefined` for users with older persisted state.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        return { ...current, ...p, settings: { ...current.settings, ...p.settings } };
      },
    },
  ),
);
