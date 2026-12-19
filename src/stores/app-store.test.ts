import { beforeEach, describe, expect, it, mock } from "bun:test";

import type { DownloadEvent } from "@tauri-apps/plugin-updater";

import type { AppState } from "@/stores/app-store";

// Bun has no localStorage: back the persisted store with an in-memory shim.
if (!globalThis.localStorage) {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => void store.set(key, val),
      removeItem: (key: string) => void store.delete(key),
    },
    configurable: true,
    writable: true,
  });
}

interface FakeUpdate {
  available: boolean;
  version: string;
  download: (cb?: (e: DownloadEvent) => void) => Promise<void>;
  install: () => Promise<void>;
  close?: () => Promise<void>;
}

let isTauriVal = false;
let supportsInAppUpdatesVal = true;
let checkImpl: () => Promise<FakeUpdate | null> = async () => null;
let relaunchImpl = async () => {};

// Must be mocked before the store module is imported.
mock.module("@tauri-apps/plugin-process", () => ({
  relaunch: () => relaunchImpl(),
}));

mock.module("@tauri-apps/plugin-updater", () => ({
  check: () => checkImpl(),
}));

mock.module("@/lib/tauri", () => ({
  isDevBuild: false,
  isTauri: () => isTauriVal,
  supportsInAppUpdates: async () => supportsInAppUpdatesVal,
}));

const { DEFAULT_SETTINGS, useStore } = await import("./app-store");

function fakeUpdate(version: string, install: FakeUpdate["install"] = async () => {}) {
  return {
    available: true,
    version,
    download: async (cb?: (e: DownloadEvent) => void) => {
      cb?.({ event: "Started", data: { contentLength: 100 } });
      cb?.({ event: "Progress", data: { chunkLength: 100 } });
    },
    install,
    close: async () => {},
  } satisfies FakeUpdate;
}

describe("app-store updater invariants", () => {
  beforeEach(async () => {
    isTauriVal = false;
    supportsInAppUpdatesVal = true;
    checkImpl = async () => null;
    relaunchImpl = async () => {};
    useStore.setState({
      settingsOpen: false,
      lastNotifiedVersion: null,
      updateAvailable: null,
      updateProgress: null,
      updatePendingRestart: false,
      updateUnsupported: false,
      updateError: null,
    });
    // A check that finds nothing drops the module-level staged handle.
    isTauriVal = true;
    await useStore.getState().checkForUpdates();
    useStore.setState({ updateUnsupported: false });
    isTauriVal = false;
  });

  it("deep-merges settings and guards invalid persisted locale or theme values", () => {
    const merge = useStore.persist.getOptions().merge!;
    const older = { settings: { theme: "dark" } } as unknown as Partial<AppState>;
    expect(merge(older, useStore.getState()).settings).toEqual({
      ...DEFAULT_SETTINGS,
      theme: "dark",
    });

    const invalid = {
      settings: { theme: "neon", locale: "fr" },
    } as unknown as Partial<AppState>;
    expect(merge(invalid, useStore.getState()).settings).toEqual(DEFAULT_SETTINGS);

    const corrupt = "not-an-object" as unknown as Partial<AppState>;
    const mergedCorrupt = merge(corrupt, useStore.getState());
    expect(mergedCorrupt.settings).toEqual(DEFAULT_SETTINGS);

    const staleEphemeral = {
      settingsOpen: true,
      lastNotifiedVersion: "0.1.3",
      settings: { theme: "dark" },
    } as unknown as Partial<AppState>;
    const mergedStale = merge(staleEphemeral, useStore.getState());
    expect(mergedStale.settingsOpen).toBe(false);
    expect(mergedStale.lastNotifiedVersion).toBe("0.1.3");
    expect(mergedStale.settings.theme).toBe("dark");

    const invalidNotified = {
      lastNotifiedVersion: 123,
      settings: { theme: "dark" },
    } as unknown as Partial<AppState>;
    expect(merge(invalidNotified, useStore.getState()).lastNotifiedVersion).toBeNull();
  });

  it("shares concurrent update checks", async () => {
    isTauriVal = true;
    const check = mock(async () => fakeUpdate("0.2.0"));
    checkImpl = check;
    const checkForUpdates = useStore.getState().checkForUpdates;
    expect(await Promise.all([checkForUpdates(), checkForUpdates()])).toEqual([true, true]);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("does nothing outside Tauri", async () => {
    expect(await useStore.getState().checkForUpdates()).toBe(false);
    await useStore.getState().downloadUpdate();
    await useStore.getState().installUpdate();
    expect(useStore.getState().updateAvailable).toBeNull();
    expect(useStore.getState().updatePendingRestart).toBe(false);
  });

  it("downloads in the background without auto-installing, then installs on explicit click without re-downloading", async () => {
    isTauriVal = true;
    const calls = { downloads: 0, installs: 0, relaunches: 0 };
    const update = fakeUpdate("0.2.0", async () => {
      calls.installs++;
    });
    checkImpl = async () => ({
      ...update,
      download: async (cb) => {
        calls.downloads++;
        await update.download(cb);
      },
    });
    relaunchImpl = async () => {
      calls.relaunches++;
    };

    expect(await useStore.getState().checkForUpdates()).toBe(true);
    expect(useStore.getState().updateAvailable).toBe("0.2.0");

    await useStore.getState().downloadUpdate();
    expect(calls).toEqual({ downloads: 1, installs: 0, relaunches: 0 });
    expect(useStore.getState().updatePendingRestart).toBe(true);
    expect(useStore.getState().updateProgress).toBeNull();

    // Explicit user click ("Restart to update"). No second download.
    await useStore.getState().installUpdate();
    expect(calls).toEqual({ downloads: 1, installs: 1, relaunches: 1 });
  });

  it("keeps the staged download when install fails, so a retry does not re-download", async () => {
    isTauriVal = true;
    let downloads = 0;
    let fail = true;
    const update = fakeUpdate("0.2.0", async () => {
      if (fail) throw new Error("NSIS failed");
    });
    checkImpl = async () => ({
      ...update,
      download: async (cb) => {
        downloads++;
        await update.download(cb);
      },
    });

    await useStore.getState().checkForUpdates();
    await useStore.getState().installUpdate();
    expect(downloads).toBe(1);
    expect(useStore.getState().updateError).toContain("NSIS failed");
    expect(useStore.getState().updateProgress).toBeNull();
    expect(useStore.getState().updateAvailable).toBe("0.2.0");
    expect(useStore.getState().updatePendingRestart).toBe(true);

    fail = false;
    await useStore.getState().installUpdate();
    expect(downloads).toBe(1);
    expect(useStore.getState().updateError).toBeNull();
  });

  it("deduplicates concurrent downloads and installs", async () => {
    isTauriVal = true;
    let downloads = 0;
    let installs = 0;
    let release!: () => void;
    checkImpl = async () => ({
      available: true,
      version: "0.2.0",
      download: async () => {
        downloads++;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      },
      install: async () => {
        installs++;
      },
    });

    const first = useStore.getState().downloadUpdate();
    const second = useStore.getState().installUpdate();
    await new Promise((r) => setTimeout(r, 10));
    release();
    await Promise.all([first, second]);

    expect(downloads).toBe(1);
    expect(installs).toBe(0);
    expect(useStore.getState().updatePendingRestart).toBe(true);
  });

  it("marks updates unsupported when supportsInAppUpdates returns false", async () => {
    isTauriVal = true;
    supportsInAppUpdatesVal = false;
    let checked = 0;
    checkImpl = async () => {
      checked++;
      return fakeUpdate("0.2.0");
    };

    expect(await useStore.getState().checkForUpdates()).toBe(false);
    expect(checked).toBe(0);
    expect(useStore.getState().updateUnsupported).toBe(true);
    expect(useStore.getState().updateAvailable).toBeNull();
  });
});
