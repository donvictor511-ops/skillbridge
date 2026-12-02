import { useEffect, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { ThemeContext } from "./ThemeContext";
import type { Theme, ThemePreference } from "./ThemeContext";

const STORAGE_KEY = "skillbridge-theme";
const LARGE_TEXT_KEY = "skillbridge-large-text";
const REDUCED_MOTION_KEY = "skillbridge-reduced-motion";

function getSavedTheme(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === "dark" || saved === "light" || saved === "system" ? saved : "system";
  } catch { return "system"; }
}

export function ThemeProvider({ children }: { children: ReactNode }): ReactElement {
  const [themePreference, setThemePreference] = useState<ThemePreference>(getSavedTheme);
  const [systemTheme, setSystemTheme] = useState<Theme>(() => window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const theme: Theme = themePreference === "system" ? systemTheme : themePreference;

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!media) return;
    const update = () => setSystemTheme(media.matches ? "dark" : "light");
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, themePreference); } catch { /* Theme still works for this session. */ }
  }, [themePreference]);

  useEffect(() => {
    try {
      document.documentElement.dataset.fontScale = window.localStorage.getItem(LARGE_TEXT_KEY) === "true" ? "large" : "normal";
      document.documentElement.dataset.reduceMotion = String(window.localStorage.getItem(REDUCED_MOTION_KEY) === "true");
    } catch { /* Default accessibility preferences still work for this visit. */ }
  }, []);

  const value = useMemo(() => ({
    theme,
    themePreference,
    setThemePreference,
    toggleTheme: () => setThemePreference((current) => (current === "system" ? theme === "light" ? "dark" : "light" : current === "light" ? "dark" : "light")),
  }), [theme, themePreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
