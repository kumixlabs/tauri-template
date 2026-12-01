export type Theme = "light" | "dark" | "system";
export type Locale = "en" | "id";

export interface AppSettings {
  theme: Theme;
  locale: Locale;
  /** Check on launch and download updates in the background; restart stays manual. */
  autoDownload: boolean;
}
