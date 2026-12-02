import type { ReactElement } from "react";
import { useState } from "react";
import { Clock3, LogOut, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { Button, Card, ErrorMessage } from "../../components/ui";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useAccountSessions, useRevokeAccountSession, useRevokeOtherAccountSessions } from "./sessionsQueries";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function SecuritySettingsPage({ embedded = false }: { embedded?: boolean } = {}): ReactElement {
  useDocumentTitle(embedded ? "Account settings | SkillBridge" : "Security and sessions | SkillBridge");
  const sessions = useAccountSessions();
  const revokeSession = useRevokeAccountSession();
  const revokeOthers = useRevokeOtherAccountSessions();
  const [notice, setNotice] = useState("");
  const otherSessions = sessions.data?.filter((session) => !session.isCurrent) ?? [];

  function handleRevoke(sessionId: string) {
    if (!window.confirm("Sign out this session? It will need to sign in again.")) return;
    setNotice("");
    revokeSession.mutate(sessionId, { onSuccess: () => setNotice("Session signed out.") });
  }

  function handleRevokeOthers() {
    if (!otherSessions.length || !window.confirm(`Sign out of ${otherSessions.length} other ${otherSessions.length === 1 ? "session" : "sessions"}? This browser will stay signed in.`)) return;
    setNotice("");
    revokeOthers.mutate(undefined, { onSuccess: (result) => setNotice(`${result.revokedCount} ${result.revokedCount === 1 ? "session" : "sessions"} signed out.`) });
  }

  const content = (
    <>
        {notice ? <p role="status" className="rounded-lg border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">{notice}</p> : null}
        {revokeSession.isError || revokeOthers.isError ? <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">Couldn’t update your sessions. Refresh the list and try again.</p> : null}

        <Card>
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            <div>
              <h2 className="font-semibold text-navy">Active sign-ins</h2>
              <p className="mt-1 text-sm leading-6 text-muted">Sessions expire after 7 days. SkillBridge does not collect browser or device names, so use the sign-in time to identify a session. Signing out another session takes effect on its next request.</p>
            </div>
          </div>
          {sessions.isPending ? <p className="mt-5 text-sm text-muted" aria-live="polite">Loading sessions…</p>
            : sessions.isError ? <ErrorMessage className="mt-4" title="Couldn’t load sessions" message="Please try again." onRetry={() => void sessions.refetch()} />
              : sessions.data.length ? <ul className="mt-4 divide-y divide-line">{sessions.data.map((session) => <li key={session.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
                <MonitorSmartphone className={`h-5 w-5 shrink-0 ${session.isCurrent ? "text-brand" : "text-muted"}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{session.isCurrent ? "This browser · Current session" : "Other session"}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" />Signed in {formatDate(session.createdAt)}</p>
                  <p className="mt-1 text-xs text-muted">Expires {formatDate(session.expiresAt)}</p>
                </div>
                {!session.isCurrent ? <Button size="sm" variant="secondary" className="shrink-0" loading={revokeSession.isPending && revokeSession.variables === session.id} disabled={revokeSession.isPending || revokeOthers.isPending} onClick={() => handleRevoke(session.id)}><LogOut className="mr-2 h-4 w-4" />Sign out</Button> : null}
              </li>)}</ul>
                : <p className="mt-4 rounded-lg bg-page px-4 py-3 text-sm text-muted">No active sessions were found. Refresh the page to check this browser session again.</p>}
          {!sessions.isError && sessions.data?.length ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"><p className="text-sm text-muted">{otherSessions.length} other active {otherSessions.length === 1 ? "session" : "sessions"}</p><Button variant="secondary" size="sm" disabled={!otherSessions.length || revokeSession.isPending || revokeOthers.isPending} loading={revokeOthers.isPending} onClick={handleRevokeOthers}><LogOut className="mr-2 h-4 w-4" />Sign out other sessions</Button></div> : null}
        </Card>
    </>
  );
  if (embedded) return <section className="space-y-6"><header><h2 className="text-xl font-bold text-navy">Security and sessions</h2><p className="mt-1 text-sm text-muted">Review active sign-ins and end sessions you don’t recognize.</p></header>{content}</section>;
  return <main className="min-h-screen bg-page px-4 py-8 sm:px-6"><div className="mx-auto max-w-3xl space-y-6"><header><p className="text-sm font-semibold uppercase tracking-wide text-brand">Your account</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-navy">Security and sessions</h1><p className="mt-2 text-sm text-muted">Review active sign-ins and end sessions you don’t recognize.</p></header>{content}</div></main>;
}
