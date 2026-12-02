import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { isAxiosError } from "axios";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router";
import { Archive, ChevronLeft, Copy, MessageCircle, MoreVertical, Send, Trash2, Phone, Video, PhoneCall, PhoneMissed, ImagePlus, X, Maximize2, Reply, SmilePlus, Search, LoaderCircle } from "lucide-react";

import { profilePath } from "../../app/paths";
import { Avatar, Button, Card, ErrorMessage } from "../../components/ui";
import { useCurrentUser } from "../auth/authQueries";
import { useConversation, useConversationCalls, useConversations, useMessageHistory, useMessageSearch, useMessagingActions } from "./messagesQueries";
import type { ConversationCall, ConversationSummary, MessageItem } from "./messages.types";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { startCall } from "../calls/callsService";
import { paths } from "../../app/paths";
import { useNavigate } from "react-router";
import { uploadPostMedia } from "../posts/postsService";
import { VoiceDictationButton } from "../../components/ui/VoiceDictationButton";
import { VoiceRecordingButton } from "../../components/ui/VoiceRecordingButton";
import { sendTypingStatus, uploadVoiceMessage } from "./messagesService";
import { MessageMediaViewer } from "./MessageMediaViewer";
import { isSafeHttpsUrl } from "../../lib/url";

function MessageText({ content }: { content: string }): ReactElement {
  const parts = content.split(/(https:\/\/[^\s]+)/g);
  return <>{parts.map((part, index) => {
    const link = part.match(/^https:\/\/[^\s]+/u)?.[0];
    const trimmedLink = link?.replace(/[.,!?;:)\]]+$/u, "");
    if (!trimmedLink || !isSafeHttpsUrl(trimmedLink)) return <span key={`${index}-${part}`}>{part}</span>;
    const trailingText = part.slice(trimmedLink.length);
    return <span key={`${index}-${part}`}><a href={trimmedLink} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2 hover:opacity-80">{trimmedLink}</a>{trailingText}</span>;
  })}</>;
}

function MessageWorkSampleCard({ sample }: { sample: NonNullable<MessageItem["workSample"]> }): ReactElement {
  const destination = `${profilePath(sample.owner.userId)}?workId=${encodeURIComponent(sample.id)}#profile-work`;
  return <Link to={destination} className="mt-2 block overflow-hidden rounded-xl border border-line bg-surface text-ink transition-shadow hover:shadow-card">
    {sample.imageUrl ? <img src={sample.imageUrl} alt={`${sample.title} work sample`} loading="lazy" className="max-h-48 w-full object-cover" /> : null}
    <span className="block p-3">
      <span className="block text-[10px] font-bold uppercase tracking-wide text-brand">Work sample</span>
      <span className="mt-1 block font-semibold text-navy">{sample.title}</span>
      <span className="mt-0.5 block text-xs text-muted">By {sample.owner.displayName}</span>
      {sample.description ? <span className="mt-2 line-clamp-3 block whitespace-pre-wrap text-sm text-ink">{sample.description}</span> : null}
      <span className="mt-2 block text-xs font-semibold text-brand">View work sample →</span>
    </span>
  </Link>;
}

function stamp(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function requestError(error: unknown): string {
  if (isAxiosError<{ error?: { message?: string } }>(error)) {
    return error.response?.data?.error?.message ?? "Please check your connection and try again.";
  }
  return error instanceof Error ? error.message : "Please try again.";
}

function TypingDots() {
  return <span aria-hidden="true" className="inline-flex items-center gap-0.5 text-brand"><span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:-0.2s]" /><span className="h-1 w-1 animate-bounce rounded-full bg-current [animation-delay:-0.1s]" /><span className="h-1 w-1 animate-bounce rounded-full bg-current" /></span>;
}

export function MessagesPage(): ReactElement {
  useDocumentTitle("Messages | SkillBridge");
  const [params, setParams] = useSearchParams();
  const requestedUser = params.get("userId");
  const shareProfile = params.get("shareProfile") === "1";
  const shareWorkUserId = params.get("shareWorkUserId");
  const shareWorkId = params.get("shareWorkId");
  const shareWorkTitle = params.get("shareWorkTitle")?.slice(0, 100) ?? "";
  const selectedId = params.get("conversationId") ?? "";
  const [archived, setArchived] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftWorkSample, setDraftWorkSample] = useState<{ id: string; ownerId: string; title: string } | null>(() =>
    shareWorkUserId && shareWorkId ? { id: shareWorkId, ownerId: shareWorkUserId, title: shareWorkTitle || "Work sample" } : null,
  );
  const [typingConversationIds, setTypingConversationIds] = useState<Set<string>>(() => new Set());
  const typingConversationIdsRef = useRef<Set<string>>(new Set());
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [messageMenuPosition, setMessageMenuPosition] = useState({ top: 8, left: 8 });
  const messageMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const messageMenuPanelRef = useRef<HTMLDivElement | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [startingCall, setStartingCall] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [voiceNote, setVoiceNote] = useState<File | null>(null);
  const [replyTarget, setReplyTarget] = useState<MessageItem | null>(null);
  const [reactionPickerId, setReactionPickerId] = useState<string | null>(null);
  const [expandedMedia, setExpandedMedia] = useState<{ url: string; type: "image" | "video" } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [searchPanelOpen, setSearchPanelOpen] = useState(false);
  const [messageSearchDraft, setMessageSearchDraft] = useState("");
  const [messageSearchTerm, setMessageSearchTerm] = useState("");
  const [messageSearchError, setMessageSearchError] = useState<string | null>(null);
  const [jumpMessageId, setJumpMessageId] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [loadingSearchMessageId, setLoadingSearchMessageId] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    function closeMessagePopovers(event: PointerEvent) {
      if (event.target instanceof Element && event.target.closest("[data-message-menu], [data-message-reaction-picker]")) return;
      setActiveMenuId(null);
      setReactionPickerId(null);
    }
    document.addEventListener("pointerdown", closeMessagePopovers);
    return () => document.removeEventListener("pointerdown", closeMessagePopovers);
  }, []);
  const bottomRef = useRef<HTMLDivElement>(null);
  const historyPaneRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const typingExpiryRef = useRef<Map<string, number>>(new Map());
  const localTypingRef = useRef(false);
  const typingAudioRef = useRef<AudioContext | null>(null);
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const { data: user } = useCurrentUser();
  const list = useConversations(archived);
  const detail = useConversation(selectedId);
  const callHistory = useConversationCalls(selectedId);
  const history = useMessageHistory(selectedId);
  const messageSearch = useMessageSearch(selectedId, messageSearchTerm);
  const actions = useMessagingActions();
  const conversations = useMemo(() => list.data?.pages.flatMap((page) => page.data) ?? [], [list.data]);

  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);

  useEffect(() => {
    if (requestedUser && user?.id !== requestedUser && !actions.start.isPending) {
      actions.start.mutate(requestedUser, {
        onSuccess: (created) => {
          if (shareProfile && requestedUser) setDraft(`${window.location.origin}${profilePath(requestedUser)}`);
          setParams({ conversationId: created.id });
        },
      });
    }
  }, [requestedUser, shareProfile, user?.id]);

  // The API pages newest-to-oldest. Reverse page order, but preserve each
  // page's chronological order, so new messages stay at the bottom.
  const messages = useMemo(
    () => history.data?.pages.slice().reverse().flatMap((page) => page.data) ?? [],
    [history.data],
  );
  useEffect(() => {
    if (!jumpMessageId || !messages.some((message) => message.id === jumpMessageId)) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`message-${jumpMessageId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMessageId(jumpMessageId);
      setJumpMessageId(null);
      window.setTimeout(() => setHighlightedMessageId((current) => current === jumpMessageId ? null : current), 2200);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [jumpMessageId, messages]);
  const latestMessageId = messages.at(-1)?.id;
  const calls = callHistory.data ?? [];
  const latestCallId = calls[0]?.id;
  const timeline = useMemo(() => [
    ...messages.map((item) => ({ type: "message" as const, item })),
    ...calls.map((item) => ({ type: "call" as const, item })),
  ].sort((left, right) => Date.parse(left.item.createdAt) - Date.parse(right.item.createdAt)), [messages, calls]);

  async function jumpToSearchResult(messageId: string) {
    setMessageSearchError(null);
    if (messages.some((message) => message.id === messageId)) {
      setSearchPanelOpen(false);
      setJumpMessageId(messageId);
      return;
    }
    setLoadingSearchMessageId(messageId);
    try {
      let pageData = history.data;
      if (!pageData) pageData = (await history.refetch()).data;
      let found = pageData?.pages.some((page) => page.data.some((message) => message.id === messageId)) ?? false;
      let canLoadMore = Boolean(pageData?.pages.at(-1)?.nextCursor);
      while (!found && canLoadMore) {
        const nextPage = await history.fetchNextPage();
        if (nextPage.isError) throw nextPage.error;
        pageData = nextPage.data;
        found = pageData?.pages.some((page) => page.data.some((message) => message.id === messageId)) ?? false;
        canLoadMore = nextPage.hasNextPage;
      }
      if (!found) {
        setMessageSearchError("That message is no longer available in this conversation.");
        return;
      }
      setSearchPanelOpen(false);
      setJumpMessageId(messageId);
    } catch {
      setMessageSearchError("Could not load older messages. Please try again.");
    } finally {
      setLoadingSearchMessageId(null);
    }
  }

  useEffect(() => {
    if (selectedId) actions.read.mutate(selectedId);
  }, [selectedId, latestMessageId, latestCallId]);

  useEffect(() => {
    if (!activeMenuId) return;
    function dismissMenu(event: PointerEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent && event.key === "Escape") {
        setActiveMenuId(null);
        return;
      }
      if (event instanceof PointerEvent && event.target instanceof Element && !event.target.closest("[data-message-menu]")) {
        setActiveMenuId(null);
      }
    }
    document.addEventListener("pointerdown", dismissMenu);
    document.addEventListener("keydown", dismissMenu);
    return () => {
      document.removeEventListener("pointerdown", dismissMenu);
      document.removeEventListener("keydown", dismissMenu);
    };
  }, [activeMenuId]);

  useLayoutEffect(() => {
    if (!activeMenuId) return;

    function positionMenu() {
      const trigger = messageMenuTriggerRef.current;
      const panel = messageMenuPanelRef.current;
      if (!trigger || !panel) return;

      const anchor = trigger.getBoundingClientRect();
      const menu = panel.getBoundingClientRect();
      const margin = 8;
      const maxLeft = Math.max(margin, window.innerWidth - menu.width - margin);
      const left = Math.max(margin, Math.min(anchor.right - menu.width, maxLeft));
      const spaceBelow = window.innerHeight - anchor.bottom - margin;
      const spaceAbove = anchor.top - margin;
      const proposedTop = spaceBelow >= menu.height || spaceBelow >= spaceAbove
        ? anchor.bottom + 4
        : anchor.top - menu.height - 4;
      const maxTop = Math.max(margin, window.innerHeight - menu.height - margin);
      const top = Math.max(margin, Math.min(proposedTop, maxTop));

      setMessageMenuPosition((current) =>
        Math.abs(current.left - left) < 1 && Math.abs(current.top - top) < 1
          ? current
          : { top, left },
      );
    }

    positionMenu();
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
    };
  }, [activeMenuId]);

  useEffect(() => {
    if (playingVoiceId) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [selectedId, latestMessageId, playingVoiceId]);

  const conversation = detail.data ?? conversations.find((item) => item.id === selectedId);

  const otherUserTyping = typingConversationIds.has(selectedId);

  useEffect(() => {
    function onTyping(event: Event) {
      const detail = (event as CustomEvent<{ conversationId: string; userId: string; isTyping: boolean }>).detail;
      if (detail.userId === user?.id) return;
      const wasTyping = typingConversationIdsRef.current.has(detail.conversationId);
      if (detail.isTyping) {
        typingConversationIdsRef.current.add(detail.conversationId);
        setTypingConversationIds(new Set(typingConversationIdsRef.current));
        if (!wasTyping) {
          const audio = typingAudioRef.current;
          if (audio?.state === "running") {
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();
            oscillator.frequency.value = 740;
            gain.gain.setValueAtTime(0.035, audio.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.09);
            oscillator.connect(gain);
            gain.connect(audio.destination);
            oscillator.start();
            oscillator.stop(audio.currentTime + 0.09);
          }
        }
        const previousTimer = typingExpiryRef.current.get(detail.conversationId);
        if (previousTimer !== undefined) window.clearTimeout(previousTimer);
        typingExpiryRef.current.set(detail.conversationId, window.setTimeout(() => {
          typingConversationIdsRef.current.delete(detail.conversationId);
          setTypingConversationIds(new Set(typingConversationIdsRef.current));
          typingExpiryRef.current.delete(detail.conversationId);
        }, 2600));
      } else {
        const timer = typingExpiryRef.current.get(detail.conversationId);
        if (timer !== undefined) window.clearTimeout(timer);
        typingExpiryRef.current.delete(detail.conversationId);
        typingConversationIdsRef.current.delete(detail.conversationId);
        setTypingConversationIds(new Set(typingConversationIdsRef.current));
      }
    }
    function unlockTypingSound() {
      if (!typingAudioRef.current && window.AudioContext) typingAudioRef.current = new AudioContext();
      if (typingAudioRef.current?.state === "suspended") void typingAudioRef.current.resume();
    }
    window.addEventListener("skillbridge:message-typing", onTyping);
    document.addEventListener("pointerdown", unlockTypingSound, { once: true });
    document.addEventListener("keydown", unlockTypingSound, { once: true });
    return () => {
      window.removeEventListener("skillbridge:message-typing", onTyping);
      document.removeEventListener("pointerdown", unlockTypingSound);
      document.removeEventListener("keydown", unlockTypingSound);
      for (const timer of typingExpiryRef.current.values()) window.clearTimeout(timer);
      typingExpiryRef.current.clear();
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
      void typingAudioRef.current?.close();
      typingAudioRef.current = null;
      if (localTypingRef.current && selectedIdRef.current) {
        void sendTypingStatus(selectedIdRef.current, false).catch(() => undefined);
        localTypingRef.current = false;
      }
    };
  }, [user?.id]);

  function stopTyping() {
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = null;
    if (localTypingRef.current && selectedId) void sendTypingStatus(selectedId, false).catch(() => undefined);
    localTypingRef.current = false;
  }

  function updateDraft(value: string) {
    setDraft(value);
    if (!selectedId) return;
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    if (value.trim() && !localTypingRef.current) {
      localTypingRef.current = true;
      void sendTypingStatus(selectedId, true).catch(() => { localTypingRef.current = false; });
    }
    if (!value.trim()) {
      stopTyping();
      return;
    }
    typingTimerRef.current = window.setTimeout(stopTyping, 1400);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!selectedId || (!content && !attachment && !voiceNote && !draftWorkSample) || actions.send.isPending) return;

    stopTyping();
    setMessageError(null);
    try {
      const media = attachment ? await uploadPostMedia(attachment) : voiceNote ? await uploadVoiceMessage(voiceNote) : null;
      await actions.send.mutateAsync({ id: selectedId, content, ...(media ? { mediaUrl: media.mediaUrl, mediaType: media.mediaType } : {}), ...(replyTarget ? { replyToMessageId: replyTarget.id } : {}), ...(draftWorkSample ? { workSampleId: draftWorkSample.id } : {}) });
      setDraft("");
      setAttachment(null);
      setVoiceNote(null);
      setDraftWorkSample(null);
      setReplyTarget(null);
    } catch (error) {
      setMessageError(`Your message could not be confirmed. ${requestError(error)}`);
      // A network interruption can happen after the server has saved the
      // message. Refresh the history before asking the user to retry.
      void history.refetch();
    }
  }

  async function saveEdit(messageId: string) {
    if (!editDraft.trim() || !selectedId) return;
    try { await actions.update.mutateAsync({ conversationId: selectedId, messageId, content: editDraft.trim() }); setEditingId(null); setEditDraft(""); }
    catch (problem) { setMessageError(requestError(problem)); }
  }

  function open(item: ConversationSummary) {
    setMessageError(null);
    if (shareWorkUserId && shareWorkId) {
      setDraftWorkSample({ id: shareWorkId, ownerId: shareWorkUserId, title: shareWorkTitle || "Work sample" });
    }
    setParams({ conversationId: item.id });
  }

  async function loadOlderMessages() {
    const pane = historyPaneRef.current;
    const oldHeight = pane?.scrollHeight ?? 0;
    await history.fetchNextPage();
    if (pane) {
      requestAnimationFrame(() => {
        pane.scrollTop += pane.scrollHeight - oldHeight;
      });
    }
  }

  async function copyMessage(message: MessageItem) {
    setActiveMenuId(null);
    try {
      await navigator.clipboard.writeText(message.content);
      setCopyNotice("Message copied.");
      window.setTimeout(() => setCopyNotice(null), 2200);
    } catch {
      setMessageError("Could not copy this message. Check your browser permissions.");
    }
  }

  async function call(mode: "audio" | "video") {
    if (!selectedId || startingCall) return;
    setStartingCall(true); setMessageError(null);
    try { const room = await startCall({ kind: "direct", mode, conversationId: selectedId }); navigate(`${paths.calls}/${room.id}`); }
    catch (problem) { setMessageError(`Could not start the ${mode} call. ${requestError(problem)}`); }
    finally { setStartingCall(false); }
  }

  async function removeMessage(message: MessageItem, scope: "me" | "everyone") {
    setActiveMenuId(null);
    if (scope === "everyone" && !window.confirm("Delete this message for everyone?")) return;
    setMessageError(null);
    try {
      await actions.remove.mutateAsync({ conversationId: selectedId, messageId: message.id, scope });
    } catch (error) {
      setMessageError(`Could not delete the message. ${requestError(error)}`);
    }
  }

  return (
    <div className="h-full min-h-0 overflow-hidden bg-page">
      <div className="h-full min-h-0 px-0 py-0 sm:px-6 sm:py-3">
        <div className="mx-auto flex h-full min-h-0 max-w-[1440px] flex-col">
          <h1 className={`${selectedId ? "hidden md:block" : ""} mb-3 shrink-0 px-4 pt-3 text-2xl font-bold text-navy sm:px-0 sm:pt-0`}>Messages</h1>
          {shareWorkUserId && shareWorkId && !selectedId ? <p role="status" className="mb-2 shrink-0 rounded-xl border border-brand/20 bg-brand/5 px-4 py-3 text-sm text-ink">Choose a conversation to attach this work sample preview. You can review it before sending.</p> : null}
          {actions.start.isError ? <div className="mb-2 shrink-0"><ErrorMessage message="Could not open this conversation. The profile may not be available for messaging." /></div> : null}
          <Card padding="none" className="grid min-h-0 flex-1 overflow-hidden rounded-none border-x-0 sm:rounded-2xl sm:border-x md:grid-cols-[20rem_minmax(0,1fr)]">
          <aside className={`${selectedId ? "hidden md:flex" : "flex"} min-h-0 flex-col border-b border-line md:border-b-0 md:border-r`}>
            <div className="flex shrink-0 items-center justify-between border-b border-line p-3">
              <div className="flex gap-2">
                <button type="button" className={`rounded-control px-3 py-2 text-sm ${!archived ? "bg-brand/10 text-brand" : "text-muted"}`} onClick={() => setArchived(false)}>Inbox</button>
                <button type="button" className={`rounded-control px-3 py-2 text-sm ${archived ? "bg-brand/10 text-brand" : "text-muted"}`} onClick={() => setArchived(true)}>Archived</button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {list.isPending ? (
                <div className="p-6 text-center text-muted">Loading conversations…</div>
              ) : conversations.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted">No conversations yet. Visit a profile and choose Message to start one.</div>
              ) : conversations.map((item) => (
                <div key={item.id} className={`flex items-center gap-3 border-b border-line p-4 hover:bg-page ${item.unreadCount > 0 ? "bg-brand/5" : ""} ${selectedId === item.id ? "bg-brand/5" : ""}`}>
                  <Link to={profilePath(item.otherUser.userId)} aria-label={`View ${item.otherUser.displayName}'s profile${typingConversationIds.has(item.id) ? ", typing" : ""}`} className="relative shrink-0 rounded-full">
                    <Avatar name={item.otherUser.displayName} src={item.otherUser.avatarUrl} />
                    {typingConversationIds.has(item.id) ? <span className="absolute -bottom-0.5 -right-1 rounded-full border border-line bg-surface px-1.5 py-1 shadow-sm"><TypingDots /></span> : null}
                  </Link>
                  <button type="button" onClick={() => open(item)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className={`flex items-center gap-2 text-navy ${item.unreadCount > 0 ? "font-bold" : "font-semibold"}`}>
                        {item.otherUser.displayName}
                        {typingConversationIds.has(item.id) ? <TypingDots /> : null}
                        <span role="status" aria-label={item.otherUser.isOnline ? "Online" : "Offline"} title={item.otherUser.isOnline ? "Online" : "Offline"} className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.otherUser.isOnline ? "bg-emerald-500" : "bg-slate-300"}`} />
                      </span>
                      <span className={`block truncate text-sm ${typingConversationIds.has(item.id) ? "font-semibold text-brand" : item.unreadCount > 0 ? "font-semibold text-ink" : "text-muted"}`}>{typingConversationIds.has(item.id) ? "Typing…" : item.lastMessage?.content ?? "Start a conversation"}</span>
                    </span>
                    {item.unreadCount > 0 ? <span aria-label={`${item.unreadCount} unread message${item.unreadCount === 1 ? "" : "s"}`} className="rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-white">{item.unreadCount > 99 ? "99+" : item.unreadCount}</span> : null}
                  </button>
                </div>
              ))}
            </div>
            {list.hasNextPage ? <button type="button" className="w-full shrink-0 p-3 text-sm text-brand" onClick={() => void list.fetchNextPage()}>Load more</button> : null}
          </aside>

          <section className={`${selectedId ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-col`}>
            {!selectedId || !conversation ? (
              <div className="m-auto p-8 text-center text-muted"><MessageCircle className="mx-auto mb-3 h-10 w-10" /><p>Select a conversation to read messages.</p></div>
            ) : (
              <>
                <header className="flex shrink-0 items-center gap-3 border-b border-line p-3 sm:p-4">
                  <button type="button" onClick={() => setParams({})} aria-label="Back to conversations" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-page hover:text-navy md:hidden">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <Link to={profilePath(conversation.otherUser.userId)} aria-label={`View ${conversation.otherUser.displayName}'s profile${otherUserTyping ? ", typing" : ""}`} className="relative shrink-0">
                    <Avatar name={conversation.otherUser.displayName} src={conversation.otherUser.avatarUrl} />
                    {otherUserTyping ? <span className="absolute -bottom-0.5 -right-1 rounded-full border border-line bg-surface px-1.5 py-1 shadow-sm"><TypingDots /></span> : null}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <h2 className="flex items-center gap-2 font-semibold text-navy">{conversation.otherUser.displayName}{otherUserTyping ? <TypingDots /> : null}</h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${conversation.otherUser.isOnline ? "bg-emerald-500" : "bg-slate-300"}`} />
                      {otherUserTyping ? "Typing…" : conversation.otherUser.isOnline ? "Online" : "Offline"}
                    </p>
                  </div>
                  <button type="button" onClick={() => void call("audio")} disabled={startingCall} aria-label="Start voice call" title="Voice call" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-page hover:text-brand disabled:opacity-50"><Phone className="h-4 w-4" /></button>
                  <button type="button" onClick={() => void call("video")} disabled={startingCall} aria-label="Start video call" title="Video call" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-page hover:text-brand disabled:opacity-50"><Video className="h-4 w-4" /></button>
                  <button type="button" onClick={() => { setSearchPanelOpen((open) => !open); setMessageSearchError(null); }} aria-expanded={searchPanelOpen} aria-label={searchPanelOpen ? "Close message search" : "Search this conversation"} title="Search this conversation" className={`grid h-9 w-9 place-items-center rounded-full hover:bg-page ${searchPanelOpen ? "text-brand" : "text-muted hover:text-brand"}`}><Search className="h-4 w-4" /></button>
                  <Button size="sm" variant="secondary" className="h-9 w-9 px-0 sm:h-10 sm:w-auto sm:px-3" onClick={() => archived ? actions.restore.mutate(selectedId) : actions.archive.mutate(selectedId)}>
                    <Archive className="h-4 w-4 sm:mr-1" /><span className="sr-only sm:not-sr-only">{archived ? "Restore" : "Archive"}</span>
                  </Button>
                </header>

                {searchPanelOpen ? <section aria-label="Search messages" className="shrink-0 border-b border-line bg-page/70 p-3 sm:p-4">
                  <form role="search" onSubmit={(event) => { event.preventDefault(); setMessageSearchError(null); setMessageSearchTerm(messageSearchDraft.trim()); }} className="flex gap-2">
                    <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15"><Search className="h-4 w-4 shrink-0 text-muted" /><span className="sr-only">Search messages in this conversation</span><input type="search" value={messageSearchDraft} onChange={(event) => setMessageSearchDraft(event.target.value)} placeholder="Search messages…" maxLength={100} className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none" /></label>
                    <button type="submit" disabled={messageSearchDraft.trim().length < 2} className="rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50">Search</button>
                    <button type="button" onClick={() => { setSearchPanelOpen(false); setMessageSearchDraft(""); setMessageSearchTerm(""); setMessageSearchError(null); }} aria-label="Close message search" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface"><X className="h-4 w-4" /></button>
                  </form>
                  {messageSearchError ? <p role="alert" className="mt-2 text-sm text-danger-strong">{messageSearchError}</p> : null}
                  {messageSearchTerm.length >= 2 ? <div className="mt-3 max-h-52 overflow-y-auto rounded-xl border border-line bg-surface" aria-live="polite">
                    {messageSearch.isPending || messageSearch.isFetching ? <p className="p-3 text-sm text-muted">Searching messages…</p> : null}
                    {messageSearch.isError ? <p role="alert" className="p-3 text-sm text-danger-strong">Could not search this conversation. Please try again.</p> : null}
                    {messageSearch.isSuccess && messageSearch.data.length === 0 ? <p className="p-3 text-sm text-muted">No matching messages found.</p> : null}
                    {messageSearch.data?.map((message) => <button key={message.id} type="button" onClick={() => void jumpToSearchResult(message.id)} disabled={Boolean(loadingSearchMessageId)} className="flex w-full items-start gap-3 border-b border-line px-3 py-2.5 text-left last:border-b-0 hover:bg-page disabled:opacity-60">
                      <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-xs font-semibold text-navy">{message.sender.displayName}</span><time dateTime={message.createdAt} className="shrink-0 text-[11px] text-muted">{stamp(message.createdAt)}</time></span><span className="mt-1 line-clamp-2 block whitespace-pre-wrap break-words text-sm text-ink">{message.content ? <MessageText content={message.content} /> : message.workSample ? `Work sample: ${message.workSample.title}` : message.mediaType === "audio" ? "Voice message" : message.mediaType === "video" ? "Video" : message.mediaType === "image" ? "Photo" : "Message"}</span></span>
                      {loadingSearchMessageId === message.id ? <LoaderCircle className="mt-1 h-4 w-4 shrink-0 animate-spin text-brand" /> : null}
                    </button>)}
                    {messageSearch.isSuccess && messageSearch.data.length === 20 ? <p className="p-2 text-center text-xs text-muted">Showing the 20 most recent matches.</p> : null}
                  </div> : <p className="mt-2 text-xs text-muted">Enter at least two characters to search message text.</p>}
                </section> : null}

                <div ref={historyPaneRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
                  {history.hasNextPage ? <button type="button" className="mx-auto block text-sm text-brand" onClick={() => void loadOlderMessages()}>Load older messages</button> : null}
                  {history.isPending ? <div className="text-center text-muted">Loading messages…</div> : null}
                  {history.isError ? <ErrorMessage message="Could not load messages. Please try again." onRetry={() => void history.refetch()} /> : null}
                  {timeline.map((entry) => {
                    if (entry.type === "call") {
                      const callItem = entry.item as ConversationCall;
                      const modeLabel = callItem.mode === "audio" ? "voice" : "video";
                      const directionLabel = callItem.outcome === "ringing" ? callItem.direction === "outgoing" ? "Calling" : "Incoming" : callItem.outcome === "missed" && callItem.direction === "incoming" ? "Missed" : callItem.outcome === "declined" ? callItem.direction === "outgoing" ? "Call declined" : "Declined" : callItem.direction === "outgoing" ? "Outgoing" : "Incoming";
                      return <article key={`call-${callItem.id}`} className="mx-auto my-4 flex w-full max-w-md items-center gap-3 rounded-xl border border-line bg-surface px-3 py-3 shadow-sm sm:px-4">
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${callItem.outcome === "missed" ? "bg-danger/10 text-danger-strong" : "bg-brand/10 text-brand"}`} aria-hidden="true">{callItem.outcome === "missed" ? <PhoneMissed className="h-5 w-5" /> : <PhoneCall className="h-5 w-5" />}</span>
                        <div className="min-w-0 flex-1"><p className={`truncate text-sm font-semibold ${callItem.outcome === "missed" ? "text-danger-strong" : "text-navy"}`}>{directionLabel} {modeLabel} call</p><time dateTime={callItem.createdAt} className="text-xs text-muted">{stamp(callItem.createdAt)}</time></div>
                        {callItem.outcome === "missed" || callItem.outcome === "declined" ? <button type="button" onClick={() => void call(callItem.mode)} disabled={startingCall} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-strong disabled:opacity-50"><Phone className="h-3.5 w-3.5" /><span>Call back</span></button> : null}
                      </article>;
                    }
                    const message = entry.item;
                    const isMine = message.senderId === user?.id;
                    const menuOpen = activeMenuId === message.id;
                    return (
                      <div id={`message-${message.id}`} key={message.id} className={`group flex items-end gap-2 rounded-xl transition-shadow ${highlightedMessageId === message.id ? "ring-2 ring-brand ring-offset-2" : ""} ${isMine ? "justify-end" : "justify-start"}`}>
                        <div className="relative max-w-[85%]">
                          <div className={`rounded-card px-4 py-2 ${isMine ? "bg-brand text-white" : "bg-page text-ink"}`}>
                            {editingId === message.id ? <div className="min-w-52"><textarea aria-label="Edit message" value={editDraft} onChange={(event) => setEditDraft(event.target.value)} maxLength={5000} rows={3} className="w-full rounded-lg border border-line bg-surface p-2 text-sm text-ink" /><div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => setEditingId(null)} className="text-xs underline">Cancel</button><button type="button" onClick={() => void saveEdit(message.id)} disabled={actions.update.isPending} className="text-xs font-semibold underline">Save</button></div></div> : null}
                            {editingId !== message.id && message.content ? <p className={`whitespace-pre-wrap break-words ${message.isDeleted ? "italic opacity-75" : ""}`}><MessageText content={message.content} /></p> : null}
                            {editingId !== message.id && message.workSample ? <MessageWorkSampleCard sample={message.workSample} /> : null}
                            {message.replyTo ? <button type="button" onClick={() => document.getElementById(`message-${message.replyTo?.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })} className="mb-2 block w-full rounded-lg border-l-2 border-current/50 bg-black/5 px-2 py-1 text-left text-xs"><span className="block font-semibold">Replying to {message.replyTo.senderName}</span><span className="block truncate opacity-80">{message.replyTo.content || message.replyTo.workSampleTitle || (message.replyTo.mediaType === "video" ? "Sent a video" : message.replyTo.mediaType === "image" ? "Sent a photo" : "Message")}</span></button> : null}
                            {message.mediaUrl && (message.mediaType === "image" || message.mediaType === "video") ? <><p className="mt-2 text-[11px] font-semibold opacity-80">{message.mediaType === "image" ? "Sent a photo" : "Sent a video"}</p><div className="relative mt-1">{message.mediaType === "image" ? <button type="button" onClick={() => setExpandedMedia({ url: message.mediaUrl!, type: "image" })} aria-label="Expand photo" className="block cursor-zoom-in"><img src={message.mediaUrl} alt="Photo attachment; select to expand" className="max-h-80 max-w-full rounded-lg object-contain" /></button> : <><video src={message.mediaUrl} controls playsInline className="max-h-80 max-w-full rounded-lg" /><button type="button" onClick={() => setExpandedMedia({ url: message.mediaUrl!, type: "video" })} aria-label="Expand video" title="Expand video" className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg bg-black/60 text-white hover:bg-black/80"><Maximize2 className="h-4 w-4" /></button></>}</div></> : null}
                            {message.mediaUrl && message.mediaType === "audio" ? <><p className="mt-2 flex items-center gap-1.5 text-xs font-semibold opacity-80"><span aria-hidden="true">🎙</span>Sent a voice message</p><audio controls preload="metadata" src={message.mediaUrl} className="mt-1 block w-full max-w-full" aria-label="Voice message" onPlay={(event) => { setPlayingVoiceId(message.id); event.currentTarget.closest("[id^='message-']")?.scrollIntoView({ behavior: "smooth", block: "center" }); }} onEnded={() => setPlayingVoiceId((id) => id === message.id ? null : id)} onPause={() => setPlayingVoiceId((id) => id === message.id ? null : id)} /></> : null}
                            {message.reactions?.length || reactionPickerId === message.id ? <div data-message-reaction-picker className="mt-2 flex flex-wrap items-center gap-1">{message.reactions?.map((reaction) => <button key={reaction.emoji} type="button" onClick={() => actions.react.mutate({ conversationId: selectedId, messageId: message.id, emoji: reaction.emoji })} aria-label={`${reaction.emoji}, ${reaction.count} reactions`} className={`rounded-full border px-2 py-0.5 text-xs ${reaction.reactedByMe ? "border-brand bg-brand/10" : "border-line bg-surface/70"}`}>{reaction.emoji} {reaction.count}</button>)}{reactionPickerId === message.id ? ["👍", "❤️", "😂", "😮", "😢", "🙏"].map((emoji) => <button key={emoji} type="button" onClick={() => { actions.react.mutate({ conversationId: selectedId, messageId: message.id, emoji }); setReactionPickerId(null); }} aria-label={`React ${emoji}`} className="grid h-7 w-7 place-items-center rounded-full hover:bg-black/10">{emoji}</button>) : null}</div> : null}
                            <div className="mt-1 flex items-center justify-end gap-2 text-[11px] opacity-75">
                              <time dateTime={message.createdAt}>{stamp(message.createdAt)}</time>
                              {message.editedAt ? <span>Edited</span> : null}
                              {isMine && message.readByRecipient ? <span>Seen</span> : null}
                            </div>
                          </div>
                          {!message.isDeleted ? (
                            <div data-message-menu className="absolute right-1 top-1 z-30">
                              <button type="button" onClick={(event) => { if (menuOpen) { setActiveMenuId(null); } else { messageMenuTriggerRef.current = event.currentTarget; setActiveMenuId(message.id); } }} aria-label="Message options" aria-haspopup="menu" aria-expanded={menuOpen} className={`grid min-h-9 min-w-9 place-items-center rounded-full bg-surface/90 text-muted shadow-sm hover:bg-surface hover:text-navy focus:opacity-100 ${menuOpen ? "opacity-100" : "opacity-100 md:opacity-0 md:group-hover:opacity-100"}`}>
                                <MoreVertical className="h-4 w-4" />
                              </button>
                              {menuOpen ? createPortal(
                                <div ref={messageMenuPanelRef} data-message-menu role="menu" aria-label="Message options" style={{ top: messageMenuPosition.top, left: messageMenuPosition.left }} className="fixed z-[100] max-h-[calc(100dvh-1rem)] w-48 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 text-ink shadow-card">
                                  <button type="button" role="menuitem" onClick={() => void copyMessage(message)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-page"><Copy className="h-4 w-4" />Copy</button>
                                  <button type="button" role="menuitem" onClick={() => { setActiveMenuId(null); setReplyTarget(message); setReactionPickerId(null); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-page"><Reply className="h-4 w-4" />Reply</button>
                                  <button type="button" role="menuitem" onClick={() => { setActiveMenuId(null); setReactionPickerId(reactionPickerId === message.id ? null : message.id); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-page"><SmilePlus className="h-4 w-4" />React</button>
                                  {isMine && now - new Date(message.createdAt).getTime() <= 15 * 60_000 ? <button type="button" role="menuitem" onClick={() => { setActiveMenuId(null); setEditingId(message.id); setEditDraft(message.content); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-page">Edit message</button> : null}
                                  <button type="button" role="menuitem" onClick={() => void removeMessage(message, "me")} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-page"><Trash2 className="h-4 w-4" />Delete for me</button>
                                  {isMine ? <button type="button" role="menuitem" onClick={() => void removeMessage(message, "everyone")} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger-strong hover:bg-danger/10"><Trash2 className="h-4 w-4" />Delete for everyone</button> : null}
                                </div>, document.body,
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                  {otherUserTyping ? <div role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted"><span>{conversation.otherUser.displayName} is typing</span><TypingDots /></div> : null}
                  <div ref={bottomRef} />
                </div>

                {copyNotice ? <p role="status" className="shrink-0 px-4 py-1 text-right text-xs text-success-strong">{copyNotice}</p> : null}
                {messageError ? <p role="alert" className="shrink-0 px-4 py-2 text-sm text-danger-strong">{messageError}</p> : null}
                {replyTarget ? <div className="flex shrink-0 items-center gap-2 border-t border-line bg-page px-4 py-2"><Reply className="h-4 w-4 text-brand" /><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-navy">Replying to {replyTarget.sender.displayName}</p><p className="truncate text-xs text-muted">{replyTarget.content || replyTarget.workSample?.title || (replyTarget.mediaType === "video" ? "Sent a video" : replyTarget.mediaType === "image" ? "Sent a photo" : "Voice message")}</p></div><button type="button" onClick={() => setReplyTarget(null)} aria-label="Cancel reply" className="rounded p-1 text-muted hover:bg-surface"><X className="h-4 w-4" /></button></div> : null}
                <form onSubmit={submit} className="shrink-0 border-t border-line bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
                  {draftWorkSample ? <div className="mb-3 flex items-center gap-3 rounded-xl border border-brand/20 bg-brand/5 p-3"><span className="min-w-0 flex-1"><span className="block text-[10px] font-bold uppercase tracking-wide text-brand">Work sample attached</span><span className="mt-0.5 block truncate text-sm font-semibold text-navy">{draftWorkSample.title}</span><Link to={`${profilePath(draftWorkSample.ownerId)}?workId=${encodeURIComponent(draftWorkSample.id)}#profile-work`} className="mt-0.5 inline-block text-xs font-medium text-brand underline underline-offset-2">Preview sample</Link></span><button type="button" onClick={() => setDraftWorkSample(null)} aria-label="Remove attached work sample" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-danger"><X className="h-4 w-4" /></button></div> : null}
                  <div className="flex items-end gap-2">
                    <label className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-line bg-page text-muted transition-colors hover:text-brand" title="Attach an image or video" aria-label="Attach an image or video"><ImagePlus className="h-5 w-5" /><input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="sr-only" onChange={(event) => { setAttachment(event.target.files?.[0] ?? null); setVoiceNote(null); }} /></label>
                    <textarea value={draft} onChange={(event) => updateDraft(event.target.value)} onBlur={stopTyping} maxLength={5000} rows={3} placeholder={replyTarget ? `Reply to ${replyTarget.sender.displayName}…` : attachment?.name ?? voiceNote?.name ?? "Write a message…"} className="min-h-[5.5rem] max-h-36 min-w-0 flex-1 resize-none rounded-2xl border border-line bg-page px-4 py-3 text-base leading-relaxed text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15" />
                    {voiceNote ? <button type="button" onClick={() => setVoiceNote(null)} aria-label="Remove voice recording" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-danger hover:bg-danger/10"><X className="h-5 w-5" /></button> : null}
                    <Button type="submit" aria-label={actions.send.isPending ? "Sending message" : "Send message"} disabled={(!draft.trim() && !attachment && !voiceNote && !draftWorkSample) || actions.send.isPending} className="h-11 w-11 shrink-0 justify-center rounded-full px-0 sm:w-auto sm:rounded-xl sm:px-4">
                      <Send className="h-5 w-5 sm:mr-2 sm:h-4 sm:w-4" /><span className="hidden sm:inline">{actions.send.isPending ? "Sending…" : "Send"}</span>
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Voice message options">
                    <VoiceDictationButton onText={(text) => setDraft((value) => `${value}${value ? " " : ""}${text}`)} disabled={actions.send.isPending} />
                    <VoiceRecordingButton disabled={actions.send.isPending} onRecorded={(file) => { setVoiceNote(file); setAttachment(null); }} />
                    <span className="ml-auto hidden text-xs text-muted sm:block">Enter to send · add an attachment or voice note</span>
                  </div>
                </form>
              </>
            )}
          </section>
        </Card>
        </div>
      </div>
      <MessageMediaViewer media={expandedMedia} onClose={() => setExpandedMedia(null)} />
    </div>
  );
}
