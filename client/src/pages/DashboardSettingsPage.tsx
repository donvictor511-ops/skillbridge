import type { ReactElement } from "react";
import { useSearchParams } from "react-router";
import { Bell, Database, KeyRound, SlidersHorizontal, ShieldCheck, UserRound } from "lucide-react";
import { Card } from "../components/ui";
import { NotificationSettingsPage } from "../features/notifications/NotificationSettingsPage";
import { AccountSettingsPage } from "../features/settings/AccountSettingsPage";
import { DataAccountSettingsPage } from "../features/settings/DataAccountSettingsPage";
import { PreferencesSettingsPage } from "../features/settings/PreferencesSettingsPage";
import { PrivacySafetySettingsPage } from "../features/settings/PrivacySafetySettingsPage";
import { SecuritySessionsSettingsPage } from "../features/settings/SecuritySessionsSettingsPage";
import { useDocumentTitle } from "../hooks/useDocumentTitle";

const tabs = [
  { id: "account", label: "Account information", icon: UserRound },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "privacy", label: "Privacy & safety", icon: ShieldCheck },
  { id: "security", label: "Security & sessions", icon: KeyRound },
  { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
  { id: "data", label: "Data & account", icon: Database },
] as const;

type SettingsTab = (typeof tabs)[number]["id"];

export default function DashboardSettingsPage(): ReactElement {
  useDocumentTitle("Account settings | SkillBridge");
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab: SettingsTab = tabs.some((tab) => tab.id === requestedTab)
    ? (requestedTab as SettingsTab)
    : "account";

  function selectTab(tab: SettingsTab) {
    setSearchParams({ tab }, { replace: true });
  }

  return (
    <main className="min-h-screen bg-page px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <p className="text-sm font-semibold uppercase tracking-wide text-brand">Your account</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-navy">Account settings</h1>
          <p className="mt-2 text-sm text-muted">Manage account information, notifications, privacy, and security in one place.</p>
        </header>

        <Card>
          <div role="tablist" aria-label="Account settings" className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                id={`settings-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                aria-controls="account-settings-panel"
                onClick={() => selectTab(id)}
                className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${activeTab === id ? "bg-brand text-white" : "text-muted hover:bg-page hover:text-navy"}`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </Card>

        <div id="account-settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${activeTab}`}>
          {activeTab === "account" ? <AccountSettingsPage embedded /> : null}
          {activeTab === "notifications" ? <NotificationSettingsPage embedded /> : null}
          {activeTab === "privacy" ? <PrivacySafetySettingsPage embedded /> : null}
          {activeTab === "security" ? <SecuritySessionsSettingsPage embedded /> : null}
          {activeTab === "preferences" ? <PreferencesSettingsPage embedded /> : null}
          {activeTab === "data" ? <DataAccountSettingsPage embedded /> : null}
        </div>
      </div>
    </main>
  );
}
