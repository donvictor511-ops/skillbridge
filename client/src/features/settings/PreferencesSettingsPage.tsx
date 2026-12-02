import { useEffect, useState } from "react";
import { Accessibility, Languages, MonitorCog, Moon, Sun } from "lucide-react";
import { useTheme } from "../../app/ThemeContext";
import type { ThemePreference } from "../../app/ThemeContext";
import { Card } from "../../components/ui/Card";
import { SettingsFrame } from "./SettingsFrame";

const LARGE_TEXT_KEY = "skillbridge-large-text";
const REDUCED_MOTION_KEY = "skillbridge-reduced-motion";

function readSavedFlag(key: string): boolean {
  try { return window.localStorage.getItem(key) === "true"; }
  catch { return false; }
}

export function PreferencesSettingsPage({ embedded = false }: { embedded?: boolean }) {
  const { themePreference, setThemePreference } = useTheme();
  const [largeText, setLargeText] = useState(readSavedFlag(LARGE_TEXT_KEY));
  const [reduceMotion, setReduceMotion] = useState(readSavedFlag(REDUCED_MOTION_KEY));

  useEffect(() => {
    document.documentElement.dataset.fontScale = largeText ? "large" : "normal";
    try { window.localStorage.setItem(LARGE_TEXT_KEY, String(largeText)); } catch { /* Preference remains active for this visit. */ }
  }, [largeText]);

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
    try { window.localStorage.setItem(REDUCED_MOTION_KEY, String(reduceMotion)); } catch { /* Preference remains active for this visit. */ }
  }, [reduceMotion]);

  return <SettingsFrame section="preferences" embedded={embedded}>
    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><MonitorCog className="h-5 w-5 text-brand" />Appearance</h3>
      <p className="mt-2 text-sm text-muted">Choose a theme for SkillBridge. System default follows your device setting.</p>
      <label className="mt-4 block max-w-md"><span className="sr-only">Color theme</span><select value={themePreference} onChange={(event) => setThemePreference(event.target.value as ThemePreference)} className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"><option value="system">System default</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <p className="mt-3 flex items-center gap-2 text-sm text-muted">{themePreference === "dark" ? <Moon className="h-4 w-4" /> : themePreference === "light" ? <Sun className="h-4 w-4" /> : <MonitorCog className="h-4 w-4" />} Current appearance: {themePreference === "system" ? "System default" : themePreference === "dark" ? "Dark" : "Light"}</p>
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Languages className="h-5 w-5 text-brand" />Language</h3>
      <p className="mt-2 text-sm text-muted">SkillBridge is currently available in English. More languages will be added later.</p>
      <p className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-line bg-page px-3 text-sm font-medium text-ink">English</p>
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Accessibility className="h-5 w-5 text-brand" />Accessibility</h3>
      <div className="mt-2 divide-y divide-line">
        <PreferenceToggle label="Larger text" description="Increase the base text size across SkillBridge." checked={largeText} onChange={setLargeText} />
        <PreferenceToggle label="Reduce motion" description="Limit interface animations and transitions." checked={reduceMotion} onChange={setReduceMotion} />
      </div>
    </Card>
  </SettingsFrame>;
}

function PreferenceToggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center justify-between gap-4 py-4"><span><span className="block text-sm font-semibold text-ink">{label}</span><span className="mt-0.5 block text-sm text-muted">{description}</span></span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-5 w-5 shrink-0 accent-brand" /></label>;
}
