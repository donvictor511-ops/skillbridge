import { useState } from "react";
import { Link } from "react-router";
import { Download, FileText, ShieldAlert, Trash2 } from "lucide-react";
import { paths } from "../../app/paths";
import { Card } from "../../components/ui/Card";
import { downloadAccountData } from "./settingsService";
import { ComingSoon, SettingsFrame } from "./SettingsFrame";

export function DataAccountSettingsPage({ embedded = false }: { embedded?: boolean }) {
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function downloadData() {
    setDownloading(true); setMessage(null);
    try {
      const blob = await downloadAccountData();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "skillbridge-account-data.json";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Your account data download has started.");
    } catch { setMessage("Could not prepare your data export. Please try again."); }
    finally { setDownloading(false); }
  }

  return <SettingsFrame section="data" embedded={embedded}>
    {message ? <p role="status" className="rounded-xl border border-brand/20 bg-brand/5 p-3 text-sm text-ink">{message}</p> : null}
    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Download className="h-5 w-5 text-brand" />Download your data</h3>
      <p className="mt-2 text-sm text-muted">Get a JSON copy of your profile, posts, comments, connections, saved posts, messages you sent, and account settings.</p>
      <button type="button" onClick={() => void downloadData()} disabled={downloading} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"><Download className="h-4 w-4" />{downloading ? "Preparing download…" : "Download my data"}</button>
    </Card>

    <Card>
      <h3 className="flex items-center gap-2 font-semibold text-navy"><FileText className="h-5 w-5 text-brand" />Policies</h3>
      <p className="mt-2 text-sm text-muted">Review the community rules while the full privacy policy and terms pages are being prepared.</p>
      <Link to={paths.guidelines} className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink hover:bg-page">Community guidelines</Link>
      <ComingSoon>Privacy policy and terms of service pages are not available yet.</ComingSoon>
    </Card>

    <Card className="border-amber-500/30">
      <h3 className="flex items-center gap-2 font-semibold text-navy"><ShieldAlert className="h-5 w-5 text-amber-600" />Deactivate account</h3>
      <p className="mt-2 text-sm text-muted">Deactivation temporarily hides or disables an account. This action needs a recovery and reactivation flow.</p>
      <ComingSoon>Account deactivation is not available yet.</ComingSoon>
    </Card>

    <Card className="border-danger/30">
      <h3 className="flex items-center gap-2 font-semibold text-navy"><Trash2 className="h-5 w-5 text-danger" />Permanently delete account</h3>
      <p className="mt-2 text-sm text-muted">Deletion is permanent and should be available with a clear data-retention and confirmation process.</p>
      <ComingSoon>Account deletion is not available yet.</ComingSoon>
    </Card>
  </SettingsFrame>;
}
