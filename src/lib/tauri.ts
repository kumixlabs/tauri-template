import { invoke } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";

import messages from "../../messages/en.json";

export const isDevBuild = import.meta.env.DEV;

/** True inside the Tauri webview; false in a plain browser (`bun run dev`). */
export const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function pickFile(): Promise<string | null> {
  const result = await openDialog({
    multiple: false,
    directory: false,
  });
  return typeof result === "string" ? result : null;
}

export async function pickSavePath(defaultName: string): Promise<string | null> {
  return saveDialog({ defaultPath: defaultName });
}

export async function pickFolder(): Promise<string | null> {
  const result = await openDialog({
    directory: true,
    multiple: false,
  });
  return typeof result === "string" ? result : null;
}

// Typed IPC: one wrapper per Rust command registered in `src-tauri/src/lib.rs`.
// Components call these, never `invoke` directly. Tauri maps camelCase args to snake_case params.
export async function greet(name: string): Promise<string> {
  if (!isTauri()) {
    const trimmed = name.trim();
    return trimmed ? `Hello, ${trimmed}! (Browser preview)` : `Hello from ${messages.App.name}!`;
  }
  return invoke<string>("greet", { name });
}

export async function supportsInAppUpdates(): Promise<boolean> {
  if (!isTauri()) return false;
  return invoke<boolean>("supports_in_app_updates").catch(() => false);
}

export async function getCacheSize(): Promise<number | null> {
  return isTauri() ? invoke<number | null>("cache_size") : null;
}

export function clearCache(): Promise<void> {
  return invoke<void>("clear_cache");
}

export async function resetWindowState(): Promise<void> {
  if (!isTauri()) return;
  await invoke<void>("reset_window_state");
}

/** Sync the custom maximize button's physical client rect with the Win32
 * Snap Layout hit-test overlay (no-op on non-Windows hosts and plain browsers). */
export async function setMaximizeButtonRect(rect: {
  left: number;
  top: number;
  right: number;
  bottom: number;
}): Promise<void> {
  if (!isTauri()) return;
  await invoke<void>("set_maximize_button_rect", { rect }).catch(() => {});
}
