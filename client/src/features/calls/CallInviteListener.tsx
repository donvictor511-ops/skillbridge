import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Phone, PhoneOff, Video } from "lucide-react";
import { useCurrentUser } from "../auth/authQueries";
import { apiBaseURL } from "../../services/apiClient";
import { leaveCall } from "./callsService";
import { paths } from "../../app/paths";

interface IncomingCall { callId: string; mode: "audio" | "video"; kind: string; communityName?: string | null; conversationId?: string | null; caller: { displayName: string } }
interface PresenceSessionPayload { sessionId: string }
const PRESENCE_HEARTBEAT_MS = 25_000;
export function CallInviteListener(): ReactElement | null {
  const { data: user } = useCurrentUser(); const navigate = useNavigate(); const queryClient = useQueryClient(); const [incoming, setIncoming] = useState<IncomingCall | null>(null);
  useEffect(() => {
    if (!user?.onboardedAt) return;
    let source: EventSource | null = null;
    let sessionId: string | null = null;
    let heartbeat: number | null = null;
    const postHeartbeat = (id: string, ended = false) => fetch(`${apiBaseURL}/messages/presence/heartbeat`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: id, ...(ended ? { ended: true } : {}) }), keepalive: ended }).catch(() => undefined);
    const closeStream = (endSession: boolean) => {
      if (heartbeat !== null) window.clearInterval(heartbeat);
      heartbeat = null;
      const endingId = sessionId;
      sessionId = null;
      source?.close();
      source = null;
      if (endSession && endingId) void postHeartbeat(endingId, true);
    };
    const connect = () => {
      if (source || document.visibilityState !== "visible") return;
      const connection = new EventSource(`${apiBaseURL}/messages/events`, { withCredentials: true });
      source = connection;
      connection.addEventListener("presence.session", (raw) => {
        if (source !== connection) return;
        try {
          const data = JSON.parse((raw as MessageEvent<string>).data) as PresenceSessionPayload;
          if (!data.sessionId) return;
          sessionId = data.sessionId;
          void postHeartbeat(data.sessionId);
          heartbeat = window.setInterval(() => { if (sessionId === data.sessionId && document.visibilityState === "visible") void postHeartbeat(data.sessionId); }, PRESENCE_HEARTBEAT_MS);
        } catch { /* Ignore malformed session events. */ }
      });
      connection.addEventListener("call.invite", (raw) => { try { const data = JSON.parse((raw as MessageEvent<string>).data) as IncomingCall; setIncoming(data); } catch { /* Ignore malformed events. */ } });
      connection.addEventListener("call.ended", (raw) => { const data = JSON.parse((raw as MessageEvent<string>).data) as { callId: string }; setIncoming((current) => current?.callId === data.callId ? null : current); void queryClient.invalidateQueries({ queryKey: ["messages"] }); });
    };
    const onVisibilityChange = () => document.visibilityState === "visible" ? connect() : closeStream(true);
    const onPageHide = () => closeStream(true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", connect);
    connect();
    return () => { document.removeEventListener("visibilitychange", onVisibilityChange); window.removeEventListener("pagehide", onPageHide); window.removeEventListener("pageshow", connect); closeStream(true); };
  }, [user?.id, user?.onboardedAt, queryClient]);
  if (!incoming) return null;
  return <div className="fixed inset-0 z-[70] grid place-items-center bg-black/45 p-4"><section role="dialog" aria-modal="true" aria-labelledby="incoming-call-title" className="w-full max-w-sm rounded-2xl bg-surface p-5 text-center shadow-2xl sm:p-6"><div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand/10 text-brand">{incoming.mode === "video" ? <Video /> : <Phone />}</div><h2 id="incoming-call-title" className="mt-4 text-lg font-bold text-navy">Incoming {incoming.mode === "audio" ? "voice" : "video"} call</h2><p className="mt-1 text-sm text-muted">{incoming.caller?.displayName ?? "A SkillBridge member"}{incoming.communityName ? ` · ${incoming.communityName}` : ""}</p><div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row sm:gap-3"><button type="button" onClick={() => { void leaveCall(incoming.callId, true).catch(() => {}).finally(() => { void queryClient.invalidateQueries({ queryKey: ["messages"] }); }); setIncoming(null); }} className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink"><PhoneOff className="h-4 w-4" />Decline</button>{incoming.conversationId ? <button type="button" onClick={() => navigate(`${paths.messages}?conversationId=${encodeURIComponent(incoming.conversationId!)}`)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink">Open chat</button> : null}<button type="button" onClick={() => { const id = incoming.callId; setIncoming(null); navigate(`${paths.calls}/${id}`); }} className="inline-flex items-center justify-center gap-2 rounded-lg bg-success px-4 py-2 text-sm font-semibold text-white">{incoming.mode === "video" ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}Accept</button></div></section></div>;
}
