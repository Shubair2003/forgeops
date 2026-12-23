/** Appearance: follow the computer's setting, or force light or dark. Stored in the `theme` cookie. */
export const THEME_PREFS = ["system", "light", "dark"] as const;
export type ThemePref = (typeof THEME_PREFS)[number];

export const THEME_COOKIE = "theme";

export function parseThemePref(value: string | undefined): ThemePref {
  return value === "light" || value === "dark" ? value : "system";
}
