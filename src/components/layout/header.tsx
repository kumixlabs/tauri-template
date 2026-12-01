import { RotateCcw, Settings } from "lucide-react";
import { useTranslations } from "use-intl";

import { Tooltip, TooltipContent, TooltipTrigger } from "@kumix/ui/motion/tooltip";
import { Badge } from "@kumix/ui/reui/badge";
import { Button } from "@kumix/ui/ui/button";
import { useStore } from "@/stores/app-store";

export function Header() {
  const appT = useTranslations("App");
  const t = useTranslations("Header");
  const setSettingsOpen = useStore((s) => s.setSettingsOpen);
  const updateAvailable = useStore((s) => s.updateAvailable);
  const updatePendingRestart = useStore((s) => s.updatePendingRestart);
  const installUpdate = useStore((s) => s.installUpdate);

  return (
    <header className="border-border bg-background/80 flex items-center justify-between border-b px-4 py-3 backdrop-blur-sm">
      <div className="flex min-w-0 items-center gap-2.5">
        <img src="/logo.png" alt={appT("name")} className="size-5 shrink-0" />
        <h1 className="text-sm font-semibold">{appT("name")}</h1>
        <Badge variant="secondary" size="xs">
          v{__APP_VERSION__}
        </Badge>
      </div>
      <div className="flex items-center gap-2">
        {updatePendingRestart && updateAvailable && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="default"
                size="xs"
                className="gap-1.5"
                onClick={() => void installUpdate()}
              >
                <RotateCcw className="size-3" />
                {t("restartToUpdate")}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {t("restartToUpdateTooltip", { version: updateAvailable })}
            </TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0"
              aria-label={t("settings")}
              onClick={() => setSettingsOpen(true)}
            >
              <Settings className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("settingsTooltip")}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
