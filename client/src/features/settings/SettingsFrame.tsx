import { Link } from "react-router";
import { Bell, Database, KeyRound, SlidersHorizontal, UserRound, UsersRound } from "lucide-react";
import { paths } from "../../app/paths";
import type { ReactNode } from "react";

const sections = [
  { id: "account", label: "Account information", to: paths.settingsAccount, icon: UserRound },
  { id: "notifications", label: "Notifications", to: paths.notificationSettings, icon: Bell },
  { id: "privacy", label: "Privacy & safety", to: paths.settingsPrivacy, icon: UsersRound },
  { id: "security", label: "Security & sessions", to: paths.settingsSecurity, icon: KeyRound },
  { id: "preferences", label: "Preferences", to: paths.settingsPreferences, icon: SlidersHorizontal },
  { id: "data", label: "Data & account", to: paths.settingsData, icon: Database },
] as const;

export type SettingsSection = (typeof sections)[number]["id"];

export function SettingsFrame({ section, children, embedded = false }: { section: SettingsSection; children: ReactNode; embedded?: boolean }) {
  const current = sections.find((item) => item.id === section)!;
  if (embedded) {
    return <section aria-labelledby="settings-section-title" className="space-y-4">
      <h2 id="settings-section-title" className="text-xl font-bold text-navy">{current.label}</h2>
      {children}
    </section>;
  }
  return (
    <main className="min-h-screen bg-page px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <p className="text-sm font-semibold uppercase tracking-wider text-brand">Your account</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-navy">Account settings</h1>
          <p className="mt-2 text-sm text-muted">Manage your account, privacy, notifications, and security from one place.</p>
        </header>
        <nav aria-label="Settings sections" className="-mx-1 flex gap-2 overflow-x-auto rounded-2xl border border-line bg-surface p-2">
          {sections.map(({ id, label, to, icon: Icon }) => (
            <Link key={id} to={to} aria-current={section === id ? "page" : undefined} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${section === id ? "bg-brand text-white" : "text-muted hover:bg-page hover:text-ink"}`}>
              <Icon className="h-4 w-4" aria-hidden="true" />{label}
            </Link>
          ))}
        </nav>
        <section aria-labelledby="settings-section-title" className="space-y-4">
          <div>
            <h2 id="settings-section-title" className="text-xl font-bold text-navy">{current.label}</h2>
          </div>
          {children}
        </section>
      </div>
    </main>
  );
}

export function ComingSoon({ children }: { children: ReactNode }) {
  return <p className="mt-3 rounded-xl border border-dashed border-line bg-page px-4 py-3 text-sm text-muted">{children} <span className="font-semibold text-ink">Coming soon.</span></p>;
}
