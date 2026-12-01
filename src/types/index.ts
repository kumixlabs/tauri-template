export type Theme = "light" | "dark" | "system";
export type Locale = "en" | "id";

export interface AppSettings {
  theme: Theme;
  locale: Locale;
}
