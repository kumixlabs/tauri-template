import { type FormEvent, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useTranslations } from "use-intl";

import { ToastContainer, toastError } from "@kumix/ui/custom/toast";
import { SoundProvider } from "@kumix/ui/lib/sound";
import { TooltipProvider } from "@kumix/ui/motion/tooltip";
import { Button } from "@kumix/ui/ui/button";
import { Input } from "@kumix/ui/ui/input";
import { Header } from "@/components/layout/header";
import { SettingsDialog } from "@/components/settings/settings-dialog";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useTheme } from "@/hooks/use-theme";
import { greet } from "@/lib/tauri";
import { useStore } from "@/stores/app-store";

export default function App() {
  useTheme();
  useKeyboardShortcuts();

  const t = useTranslations("App");
  const [name, setName] = useState("");
  const [greeting, setGreeting] = useState<string | null>(null);

  // Silent update check once per launch; auto-downloads in the background and waits
  // for a manual user click on "Restart to update" in the header before installing.
  useEffect(() => {
    void useStore
      .getState()
      .checkForUpdates()
      .then((available) => (available ? useStore.getState().downloadUpdate() : undefined))
      .catch(() => {});
  }, []);

  const handleGreet = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      setGreeting(await greet(trimmed));
    } catch (err) {
      toastError({
        message: t("commandFailed", { error: err instanceof Error ? err.message : String(err) }),
      });
    }
  };

  return (
    <SoundProvider>
      <TooltipProvider delay={300}>
        <div className="bg-background text-foreground flex h-full w-full flex-col">
          <Header />
          <main className="flex flex-1 flex-col items-center justify-center gap-5 p-8 text-center">
            <div className="border-border/60 bg-muted/40 flex size-16 items-center justify-center rounded-2xl border shadow-xs">
              <img src="/logo.png" alt={t("name")} className="size-10" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold tracking-tight">{t("readyTitle")}</h2>
              <p className="text-muted-foreground text-xs">
                {t("tagline", { version: __APP_VERSION__ })}
              </p>
            </div>
            <form onSubmit={handleGreet} className="flex w-full max-w-xs items-center gap-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("namePlaceholder")}
                aria-label={t("nameLabel")}
                required
              />
              <Button type="submit" size="sm">
                {t("greet")}
              </Button>
            </form>
            {greeting && (
              <div className="border-border/70 bg-muted/50 inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium">
                <Sparkles className="text-primary size-3.5 shrink-0" />
                <span>{greeting}</span>
              </div>
            )}
            <p className="text-muted-foreground text-xs">
              {t.rich("shortcutHint", {
                kbd: (chunks) => (
                  <kbd className="border-border bg-muted rounded border px-1.5 py-0.5 font-mono text-[11px]">
                    {chunks}
                  </kbd>
                ),
              })}
            </p>
          </main>
        </div>
        <SettingsDialog />
        <ToastContainer />
      </TooltipProvider>
    </SoundProvider>
  );
}
