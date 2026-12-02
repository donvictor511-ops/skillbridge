import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Share2, Link2, Check, Repeat2, MessageCircle, Bookmark, ThumbsUp, X, ChevronLeft, ChevronRight, Maximize2, Pin } from "lucide-react";

import { paths, profilePath } from "../../app/paths";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Textarea } from "../../components/ui/Textarea";
import { useCurrentUser } from "../auth/authQueries";
import { useConnections } from "../connections/connectionsQueries";
import {
  useDeletePost,
  useLikePost,
  useUnlikePost,
  useUpdatePost,
  useSharePost,
  useRepostPost,
  useUndoRepost,
  useReactToPost,
  useTogglePostBookmark,
  useHidePost,
} from "./postsQueries";
import { CommentSection } from "./CommentSection";
import { PostContent } from "./PostContent";
import { PostLinkPreview } from "./PostLinkPreview";
import { PostReactionsDialog } from "./PostReactionsDialog";
import { ContentReportButton } from "./ContentReportButton";
import { FollowToggleButton } from "../follows/FollowToggleButton";
import { useMyProfile } from "../profiles/profileQueries";
import { apiClient } from "../../services/apiClient";
import { uploadPostMedia } from "./postsService";

import type { Post, PostReaction, PostVisibility, PostWorkSample } from "./posts.types";

const reactionOptions: Array<{ key: PostReaction; emoji: string; label: string }> = [
  { key: "like", emoji: "👍", label: "Like" },
  { key: "love", emoji: "❤️", label: "Love" },
  { key: "celebrate", emoji: "🎉", label: "Celebrate" },
  { key: "support", emoji: "🤝", label: "Support" },
  { key: "insightful", emoji: "💡", label: "Insightful" },
];

function LinkedWorkSampleCard({ workSample }: { workSample: PostWorkSample | null }) {
  if (!workSample) return null;

  const destination = `${profilePath(workSample.owner.userId)}?workId=${encodeURIComponent(workSample.id)}#profile-work`;
  return (
    <Link to={destination} className="mt-4 flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition hover:border-brand/40 hover:shadow-sm sm:flex-row">
      {workSample.imageUrl ? <img src={workSample.imageUrl} alt={`Preview of ${workSample.title}`} loading="lazy" className="aspect-video w-full bg-page object-cover sm:aspect-auto sm:h-36 sm:w-48 sm:shrink-0" /> : <div className="flex aspect-video w-full items-center justify-center bg-brand/5 text-sm font-semibold text-brand sm:aspect-auto sm:h-36 sm:w-48 sm:shrink-0">Work sample</div>}
      <div className="min-w-0 flex-1 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand">{workSample.workType.replaceAll("_", " ")} · Shared from a profile</p>
        <h3 className="mt-1 line-clamp-1 text-base font-semibold text-navy">{workSample.title}</h3>
        <p className="mt-1 text-xs text-muted">By {workSample.owner.displayName}</p>
        <p className="mt-2 line-clamp-2 text-sm leading-5 text-ink">{workSample.description}</p>
        <span className="mt-3 inline-flex text-sm font-semibold text-brand">View original work sample</span>
      </div>
    </Link>
  );
}

interface PostCardProps {
  post: Post;
  hiddenMode?: boolean;
  focusCommentId?: string;
}

interface PostMediaProps {
  imageUrls?: string[];
  imageUrl?: string | null;
  videoUrl?: string | null;
  label: string;
}

function PostMedia({ imageUrls = [], imageUrl, videoUrl, label }: PostMediaProps) {
  const images = imageUrls.length ? imageUrls : imageUrl ? [imageUrl] : [];
  const [expandedMedia, setExpandedMedia] = useState<number | "video" | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (expandedMedia === null) {
      triggerButtonRef.current?.focus();
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExpandedMedia(null);
      } else if (event.key === "ArrowRight" && typeof expandedMedia === "number" && images.length > 1) {
        setExpandedMedia((index) => typeof index !== "number" ? index : (index + 1) % images.length);
      } else if (event.key === "ArrowLeft" && typeof expandedMedia === "number" && images.length > 1) {
        setExpandedMedia((index) => typeof index !== "number" ? index : (index - 1 + images.length) % images.length);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [expandedMedia, images.length]);

  function closeViewer() {
    setExpandedMedia(null);
  }

  return (
    <>
      {images.length > 0 ? (
        <div className={`mt-4 grid gap-2 overflow-hidden rounded-xl ${images.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {images.map((url, index) => (
            <button key={`${url}-${index}`} type="button" onClick={(event) => { triggerButtonRef.current = event.currentTarget; setExpandedMedia(index); }} aria-label={`Expand ${label.toLowerCase()} image ${index + 1}`} className="group relative block min-w-0 cursor-zoom-in overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <img src={url} alt={`${label} attachment ${index + 1}`} loading="lazy" className="max-h-[480px] min-h-0 w-full rounded-xl border border-slate-100 object-cover transition duration-200 group-hover:brightness-95" />
              <span className="sr-only">Open image in larger viewer</span>
            </button>
          ))}
        </div>
      ) : null}
      {videoUrl ? (
        <div className="group/video relative mt-4">
          <video controls preload="metadata" playsInline className="max-h-[480px] w-full rounded-xl border border-slate-100 bg-black">
            <source src={videoUrl} />
            Your browser does not support video playback.
          </video>
          <button type="button" onClick={(event) => { triggerButtonRef.current = event.currentTarget; setExpandedMedia("video"); }} aria-label={`Expand ${label.toLowerCase()} video`} className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-lg bg-black/65 text-white opacity-100 transition hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-white sm:opacity-0 sm:group-hover/video:opacity-100"><Maximize2 className="h-4 w-4" /></button>
        </div>
      ) : null}
      {expandedMedia !== null ? (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label={`Expanded ${label.toLowerCase()} ${expandedMedia === "video" ? "video" : "images"}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closeViewer(); }}>
          <button ref={closeButtonRef} type="button" onClick={closeViewer} aria-label="Close media viewer" className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"><X className="h-5 w-5" /></button>
          {typeof expandedMedia === "number" && images.length > 1 ? <button type="button" onClick={() => setExpandedMedia((expandedMedia - 1 + images.length) % images.length)} aria-label="Previous image" className="absolute left-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:left-6"><ChevronLeft className="h-6 w-6" /></button> : null}
          {expandedMedia === "video" && videoUrl ? <video src={videoUrl} controls autoPlay playsInline className="max-h-[90vh] max-w-[95vw] rounded-lg bg-black" /> : typeof expandedMedia === "number" ? <img src={images[expandedMedia]} alt={`${label} attachment ${expandedMedia + 1}`} className="max-h-[90vh] max-w-[95vw] object-contain" /> : null}
          {typeof expandedMedia === "number" && images.length > 1 ? <><button type="button" onClick={() => setExpandedMedia((expandedMedia + 1) % images.length)} aria-label="Next image" className="absolute right-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:right-6"><ChevronRight className="h-6 w-6" /></button><p className="absolute bottom-4 text-sm text-white/80" aria-live="polite">{expandedMedia + 1} of {images.length}</p></> : null}
        </div>
      ) : null}
    </>
  );
}

function formatPostDate(date: string): string {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsedDate);
}

export function PostCard({ post, hiddenMode = false, focusCommentId }: PostCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [editVisibility, setEditVisibility] = useState<PostVisibility>(post.visibility);
  const [editWorkSampleId, setEditWorkSampleId] = useState<string | null>(null);
  const [editWorkSampleChanged, setEditWorkSampleChanged] = useState(false);
  const [editCommentsEnabled, setEditCommentsEnabled] = useState(post.commentsEnabled);
  const [editImageUrls, setEditImageUrls] = useState<string[]>(post.imageUrls?.length ? post.imageUrls : post.imageUrl ? [post.imageUrl] : []);
  const [editImageFiles, setEditImageFiles] = useState<File[]>([]);
  const [editImagePreviews, setEditImagePreviews] = useState<string[]>([]);
  const [editMediaError, setEditMediaError] = useState<string | null>(null);
  const [isPinned, setIsPinned] = useState(post.isPinned);
  const [showComments, setShowComments] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const reactionHoldTimer = useRef<number | null>(null);
  const reactionCloseTimer = useRef<number | null>(null);
  const reactionHoldTriggered = useRef(false);
  const [showShareOptions, setShowShareOptions] = useState(false);
  const [showQuoteComposer, setShowQuoteComposer] = useState(false);
  const [quoteCommentary, setQuoteCommentary] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [showConnections, setShowConnections] = useState(false);

  const commentsAreOpen = showComments || Boolean(focusCommentId);

  useEffect(() => {
    function closePostPopovers(event: PointerEvent) {
      if (event.target instanceof Element && !event.target.closest("[data-post-actions]")) {
        setShowReactionPicker(false);
        setShowShareOptions(false);
        setShowConnections(false);
      }
    }
    document.addEventListener("pointerdown", closePostPopovers);
    return () => document.removeEventListener("pointerdown", closePostPopovers);
  }, []);

  useEffect(() => {
    if (!showQuoteComposer) return;
    function closeQuoteComposer(event: KeyboardEvent) {
      if (event.key === "Escape") setShowQuoteComposer(false);
    }
    document.addEventListener("keydown", closeQuoteComposer);
    return () => document.removeEventListener("keydown", closeQuoteComposer);
  }, [showQuoteComposer]);
  const [sharedWithName, setSharedWithName] = useState<string | null>(null);
  const [repostError, setRepostError] = useState<string | null>(null);

  const currentUserQuery = useCurrentUser();
  const isOwner = currentUserQuery.data?.id === post.author.userId;
  const myProfileQuery = useMyProfile(isOwner && isEditing);

  const likeMutation = useLikePost();
  const unlikeMutation = useUnlikePost();
  const updateMutation = useUpdatePost();
  const deleteMutation = useDeletePost();
  const shareMutation = useSharePost();
  const repostMutation = useRepostPost();
  const undoRepostMutation = useUndoRepost();
  const reactionMutation = useReactToPost();
  const bookmarkMutation = useTogglePostBookmark();
  const hidePostMutation = useHidePost();
  const connectionsQuery = useConnections("accepted", showConnections);

  const isLikePending = likeMutation.isPending || unlikeMutation.isPending || reactionMutation.isPending;
  const selectedWorkSample = myProfileQuery.data?.projects.find((project) => project.id === editWorkSampleId) ?? null;
  const selectedSampleIsPrivate = Boolean(selectedWorkSample && (selectedWorkSample.visibility === "private" || myProfileQuery.data?.visibility === "private"));
  const selectedSampleIsMembersOnly = Boolean(selectedWorkSample && (selectedWorkSample.visibility === "members" || myProfileQuery.data?.visibility === "members"));
  const workSampleVisibilityError = selectedSampleIsPrivate && editVisibility !== "private"
    ? "This work sample is private. Set the post to Only me to attach it."
    : selectedSampleIsMembersOnly && editVisibility === "public"
      ? "This work sample is visible to members. Set the post to My connections or Only me to attach it."
      : null;
  const postUrl = `${window.location.origin}${paths.posts}#post-${post.id}`;

  async function handleCopyLink() {
    setShareError(null);
    try {
      await navigator.clipboard.writeText(postUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setShareError("Could not copy the link. Check your browser permissions.");
    }
  }

  async function handleDeviceShare() {
    if (!navigator.share) return;
    try {
      await navigator.share({ title: `${post.author.displayName} on SkillBridge`, text: post.content, url: postUrl });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setShareError("Could not open the share dialog.");
      }
    }
  }

  async function handleShareWithConnection(userId: string, displayName: string) {
    setShareError(null);
    try {
      await shareMutation.mutateAsync({ postId: post.id, recipientId: userId });
      setSharedWithName(displayName);
    } catch {
      setShareError("Could not share this post. Please try again.");
    }
  }

  const encodedPostUrl = encodeURIComponent(postUrl);
  const encodedShareText = encodeURIComponent(post.content.slice(0, 240));

  async function handleLike() {
    try {
      if (post.isLikedByViewer) {
        await unlikeMutation.mutateAsync(post.id);
      } else {
        await likeMutation.mutateAsync(post.id);
      }
      setShowReactionPicker(false);
    } catch {
      // The mutation error is displayed below.
    }
  }

  async function handleReaction(reaction: PostReaction) {
    try {
      if (post.viewerReaction === reaction) await unlikeMutation.mutateAsync(post.id);
      else if (reaction === "like") await likeMutation.mutateAsync(post.id);
      else await reactionMutation.mutateAsync({ postId: post.id, reaction });
      setShowReactionPicker(false);
    } catch {
      // The mutation error is displayed below.
    }
  }

  function beginReactionHold() {
    reactionHoldTriggered.current = false;
    if (reactionHoldTimer.current !== null) window.clearTimeout(reactionHoldTimer.current);
    reactionHoldTimer.current = window.setTimeout(() => {
      reactionHoldTriggered.current = true;
      setShowReactionPicker(true);
    }, 450);
  }

  function endReactionHold() {
    if (reactionHoldTimer.current !== null) window.clearTimeout(reactionHoldTimer.current);
    reactionHoldTimer.current = null;
  }

  function scheduleReactionClose() {
    if (reactionCloseTimer.current !== null) window.clearTimeout(reactionCloseTimer.current);
    reactionCloseTimer.current = window.setTimeout(() => setShowReactionPicker(false), 300);
  }

  function keepReactionPickerOpen() {
    if (reactionCloseTimer.current !== null) window.clearTimeout(reactionCloseTimer.current);
    reactionCloseTimer.current = null;
  }

  async function handleRepost() {
    setRepostError(null);
    try {
      if (post.isRepostedByViewer) {
        await undoRepostMutation.mutateAsync(post.repostOf?.id ?? post.id);
      } else {
        await repostMutation.mutateAsync({ postId: post.repostOf?.id ?? post.id, commentary: "" });
      }
    } catch {
      setRepostError("Could not update your repost. Please try again.");
    }
  }

  async function handleQuoteRepost() {
    const commentary = quoteCommentary.trim();
    if (!commentary || commentary.length > 3000 || post.isRepostedByViewer) return;

    setRepostError(null);
    try {
      await repostMutation.mutateAsync({ postId: post.repostOf?.id ?? post.id, commentary });
      setShowQuoteComposer(false);
      setQuoteCommentary("");
    } catch {
      setRepostError("Could not repost this post. Please try again.");
    }
  }

  async function handleUpdate() {
    const trimmedContent = editContent.trim();

    if (!trimmedContent || trimmedContent.length > 3000) {
      return;
    }

    try {
      const uploadedImages = await Promise.all(editImageFiles.map(uploadPostMedia));
      await updateMutation.mutateAsync({
        postId: post.id,
        input: { content: trimmedContent, visibility: editVisibility, commentsEnabled: editCommentsEnabled, ...(editWorkSampleChanged ? { workSampleId: editWorkSampleId } : {}), ...(post.videoUrl ? {} : { imageUrls: [...editImageUrls, ...uploadedImages.map(({ mediaUrl }) => mediaUrl)] }) },
      });

      editImagePreviews.forEach((url) => URL.revokeObjectURL(url));
      setEditImageFiles([]);
      setEditImagePreviews([]);
      setEditWorkSampleChanged(false);
      setIsEditing(false);
    } catch {
      // The mutation error is displayed below.
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm(
      "Are you sure you want to delete this post? This action cannot be undone.",
    );

    if (!confirmed) {
      return;
    }

    try {
      await deleteMutation.mutateAsync(post.id);
    } catch {
      // The mutation error is displayed below.
    }
  }

  async function togglePin() {
    try { const response = await apiClient.patch<{ data: { isPinned: boolean } }>(`/posts/${post.id}/pin`, { pinned: !isPinned }); setIsPinned(response.data.data.isPinned); }
    catch { setEditMediaError("Could not update the pinned post. Please try again."); }
  }

  function cancelEditing() {
    setEditContent(post.content);
    setEditVisibility(post.visibility);
    setEditCommentsEnabled(post.commentsEnabled);
    setEditWorkSampleId(post.workSample?.id ?? null);
    setEditWorkSampleChanged(false);
    editImagePreviews.forEach((url) => URL.revokeObjectURL(url));
    setEditImageUrls(post.imageUrls?.length ? post.imageUrls : post.imageUrl ? [post.imageUrl] : []);
    setEditImageFiles([]);
    setEditImagePreviews([]);
    setEditMediaError(null);
    setIsEditing(false);
    updateMutation.reset();
  }

  function handleEditImageSelection(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (editImageUrls.length + editImageFiles.length + files.length > 10 || files.some((file) => !validTypes.includes(file.type) || file.size > 25 * 1024 * 1024)) {
      setEditMediaError("Choose up to 10 JPG, PNG, or WebP images, each no larger than 25 MB.");
      event.target.value = "";
      return;
    }
    setEditMediaError(null);
    setEditImageFiles((current) => [...current, ...files]);
    setEditImagePreviews((current) => [...current, ...files.map((file) => URL.createObjectURL(file))]);
    event.target.value = "";
  }

  return (
    <Card padding="md">
      <article id={`post-${post.id}`}>
        <div className="flex items-start gap-3">
          <Link
            to={profilePath(post.author.userId)}
            aria-label={`View ${post.author.displayName}'s profile`}
          >
            <Avatar
              name={post.author.displayName}
              src={post.author.avatarUrl}
              size="lg"
            />
          </Link>

          <div className="min-w-0 flex-1">
            <Link
              to={profilePath(post.author.userId)}
              className="font-semibold text-slate-900 hover:text-blue-700"
            >
              {post.author.displayName}
            </Link>

            {post.repostOf ? (
              <p className="mt-0.5 text-xs text-slate-500">
                Reposted from{" "}
                <Link to={profilePath(post.repostOf.author.userId)} className="font-medium text-blue-700 hover:underline">
                  {post.repostOf.author.displayName}
                </Link>
              </p>
            ) : null}

            {post.author.headline && (
              <p className="mt-0.5 text-sm text-slate-600">
                {post.author.headline}
              </p>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <time dateTime={post.createdAt}>
                {formatPostDate(post.createdAt)}
                {post.updatedAt !== post.createdAt && " · Edited"}
              </time>
              {post.visibility === "connections" ? <span>Connections</span> : null}
              {post.visibility === "private" ? <span>Only me</span> : null}
            </div>
            {post.isPinned ? (
              <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-700">
                <Pin className="h-3 w-3" aria-hidden="true" />
                Pinned to profile
              </p>
            ) : null}
          </div>

          {!isOwner && currentUserQuery.data?.onboardedAt ? (
            <FollowToggleButton
              userId={post.author.userId}
              isFollowing={post.author.isFollowedByViewer ?? false}
            />
          ) : null}

          {isOwner && (
            <div className="flex shrink-0 items-center gap-2">
              {!post.repostOf ? <button type="button" onClick={() => void togglePin()} className="text-sm font-medium text-slate-600 hover:text-blue-700">{isPinned ? "Unpin" : "Pin to profile"}</button> : null}
              {!isEditing && !post.repostOf && (
                <button
                  type="button"
                  onClick={() => {
                    setEditContent(post.content);
                    setEditVisibility(post.visibility);
                    setEditCommentsEnabled(post.commentsEnabled);
                    setEditWorkSampleId(post.workSample?.id ?? null);
                    setEditWorkSampleChanged(false);
                    setEditImageUrls(post.imageUrls?.length ? post.imageUrls : post.imageUrl ? [post.imageUrl] : []);
                    setEditImageFiles([]);
                    setEditImagePreviews([]);
                    setIsEditing(true);
                  }}
                  className="text-sm font-medium text-slate-600 hover:text-blue-700"
                >
                  Edit
                </button>
              )}

              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteMutation.isPending}
                className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete"}
              </button>
            </div>
          )}
          {hiddenMode ? <button type="button" onClick={() => hidePostMutation.mutate({ postId: post.id, hidden: false })} disabled={hidePostMutation.isPending} className="shrink-0 rounded-lg border border-brand/30 px-3 py-1.5 text-sm font-semibold text-brand hover:bg-brand/5 disabled:opacity-50">{hidePostMutation.isPending ? "Restoring…" : "Restore"}</button> : null}
          {!isOwner && currentUserQuery.data?.onboardedAt ? <ContentReportButton postId={post.id} /> : null}
        </div>

        <div className="mt-4">
          {isEditing ? (
            <div className="space-y-3">
              <Textarea
                label="Edit your post"
                value={editContent}
                onChange={(event) => setEditContent(event.target.value)}
                rows={4}
                maxLength={3000}
              />

              <label className="flex w-fit flex-col gap-1 text-sm font-medium text-slate-700">
                Who can see this post?
                <select
                  value={editVisibility}
                  onChange={(event) => setEditVisibility(event.target.value as PostVisibility)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  <option value="public">Anyone (public)</option>
                  <option value="connections">My connections</option>
                  <option value="private">Only me</option>
                </select>
              </label>

              <div className="space-y-2 rounded-xl border border-line p-3">
                <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
                  Attach a profile work sample
                  <select
                    aria-label="Attach a profile work sample"
                    value={editWorkSampleId ?? ""}
                    onChange={(event) => {
                      setEditWorkSampleId(event.target.value || null);
                      setEditWorkSampleChanged(true);
                    }}
                    disabled={myProfileQuery.isPending || updateMutation.isPending}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60"
                  >
                    <option value="">No work sample attached</option>
                    {myProfileQuery.data?.projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
                  </select>
                </label>
                <p className="text-xs text-muted">A selected sample appears as a clickable preview card in the feed post.</p>
                {selectedWorkSample && myProfileQuery.data ? <Link to={`${profilePath(myProfileQuery.data.userId)}?workId=${encodeURIComponent(selectedWorkSample.id)}#profile-work`} className="inline-flex text-xs font-semibold text-brand hover:underline">Preview {selectedWorkSample.title}</Link> : null}
                {myProfileQuery.isError ? <p role="alert" className="text-xs text-danger-strong">Could not load your profile work samples. Try again before saving.</p> : null}
                {workSampleVisibilityError ? <p role="alert" className="text-xs text-danger-strong">{workSampleVisibilityError}</p> : null}
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm text-ink">
                <input type="checkbox" checked={editCommentsEnabled} onChange={(event) => setEditCommentsEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-brand" />
                <span><span className="block font-medium">Allow comments</span><span className="mt-0.5 block text-xs text-muted">When off, people can still read existing comments but cannot add comments or replies.</span></span>
              </label>

              {!post.videoUrl ? <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700">Images ({editImageUrls.length + editImageFiles.length}/10)</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {editImageUrls.map((url, index) => <div key={`${url}-${index}`} className="relative"><img src={url} alt={`Post image ${index + 1}`} className="h-28 w-full rounded-lg object-cover" /><button type="button" onClick={() => setEditImageUrls((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove image ${index + 1}`} className="absolute right-1 top-1 rounded-full bg-white/95 px-2 py-1 text-xs font-semibold text-red-700 shadow">Remove</button></div>)}
                  {editImagePreviews.map((url, index) => <div key={url} className="relative"><img src={url} alt={`New post image ${index + 1}`} className="h-28 w-full rounded-lg object-cover" /><button type="button" onClick={() => { URL.revokeObjectURL(url); setEditImagePreviews((current) => current.filter((_, itemIndex) => itemIndex !== index)); setEditImageFiles((current) => current.filter((_, itemIndex) => itemIndex !== index)); }} aria-label={`Remove new image ${index + 1}`} className="absolute right-1 top-1 rounded-full bg-white/95 px-2 py-1 text-xs font-semibold text-red-700 shadow">Remove</button></div>)}
                </div>
                {editImageUrls.length + editImageFiles.length < 10 ? <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Add images<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={handleEditImageSelection} className="sr-only" /></label> : null}
                {editMediaError ? <p role="alert" className="text-sm text-red-600">{editMediaError}</p> : null}
              </div> : null}

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={handleUpdate}
                  loading={updateMutation.isPending}
                  disabled={!editContent.trim() || editContent.length > 3000 || Boolean(workSampleVisibilityError) || (editWorkSampleChanged && myProfileQuery.isError)}
                >
                  Save changes
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={cancelEditing}
                  disabled={updateMutation.isPending}
                >
                  Cancel
                </Button>
              </div>

              {updateMutation.isError && (
                <p role="alert" className="text-sm text-red-600">
                  {updateMutation.error instanceof Error
                    ? updateMutation.error.message
                    : "Unable to update this post."}
                </p>
              )}
            </div>
          ) : post.repostOf ? (
            <>
              {post.content.trim() ? <PostContent content={post.content} mentions={post.mentions} className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-800" /> : null}
              <PostMedia imageUrls={post.imageUrls} imageUrl={post.imageUrl} videoUrl={post.videoUrl} label="Repost commentary" />
              <div className="mt-4 overflow-hidden rounded-xl border border-line bg-page/50 p-3 sm:p-4">
                <div className="flex min-w-0 items-center gap-2">
                  <Link to={profilePath(post.repostOf.author.userId)} aria-label={`View ${post.repostOf.author.displayName}'s profile`} className="shrink-0">
                    <Avatar name={post.repostOf.author.displayName} src={post.repostOf.author.avatarUrl} size="sm" />
                  </Link>
                  <Link to={profilePath(post.repostOf.author.userId)} className="truncate text-sm font-semibold text-ink hover:text-brand hover:underline">
                    {post.repostOf.author.displayName}
                  </Link>
                </div>
                {post.repostOf.content.trim() ? <PostContent content={post.repostOf.content} mentions={post.repostOf.mentions} className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800" /> : null}
                <PostLinkPreview content={post.repostOf.content} />
                <PostMedia imageUrls={post.repostOf.imageUrls} imageUrl={post.repostOf.imageUrl} videoUrl={post.repostOf.videoUrl} label="Original post" />
                <LinkedWorkSampleCard workSample={post.repostOf.workSample} />
              </div>
            </>
          ) : (
            <>
              <PostContent content={post.content} mentions={post.mentions} className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-800" />
              <PostLinkPreview content={post.content} />
              <PostMedia imageUrls={post.imageUrls} imageUrl={post.imageUrl} videoUrl={post.videoUrl} label="Post" />
              <LinkedWorkSampleCard workSample={post.workSample} />
            </>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
          <button type="button" onClick={() => setShowReactions(true)} disabled={post.reactionsCount === 0} className="flex flex-wrap items-center gap-2 rounded text-left text-sm text-slate-500 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-default disabled:hover:text-slate-500" aria-label={`View people who reacted to this post; ${post.reactionsCount} total reactions`}>
            {reactionOptions.filter(({ key }) => post.reactionCounts[key] > 0).map(({ key, emoji, label }) => <span key={key} title={`${label}: ${post.reactionCounts[key]}`}>{emoji}</span>)}
            {post.reactionsCount === 0 ? <span>Be the first to react</span> : <span>{post.reactionsCount} {post.reactionsCount === 1 ? "reaction" : "reactions"}</span>}
          </button>

          <span className="flex items-center gap-2 text-sm text-slate-500">
            <span>{post.commentsCount} {post.commentsCount === 1 ? "comment" : "comments"}</span>
            <span aria-label={`${post.repostsCount} reposts`}>· {post.repostsCount} {post.repostsCount === 1 ? "repost" : "reposts"}</span>
            <span aria-label={`${post.sharesCount} in-app shares`}>· {post.sharesCount} {post.sharesCount === 1 ? "share" : "shares"}</span>
            {!post.commentsEnabled ? <span className="rounded-full bg-page px-2 py-0.5 text-xs text-muted">Off</span> : null}
          </span>
        </div>

        <div data-post-actions className="mt-3 grid grid-cols-4 items-center gap-1 border-t border-slate-100 pt-2 sm:flex sm:gap-3 sm:pt-3">
          <div className="relative min-w-0 flex-1" onPointerEnter={(event) => { if (event.pointerType === "mouse") { keepReactionPickerOpen(); setShowReactionPicker(true); } }} onPointerLeave={(event) => { if (event.pointerType === "mouse") scheduleReactionClose(); }} onContextMenu={(event) => event.preventDefault()}>
            <button type="button" onPointerDown={(event) => { if (event.pointerType !== "mouse") beginReactionHold(); }} onPointerUp={endReactionHold} onPointerLeave={endReactionHold} onClick={() => { if (reactionHoldTriggered.current) { reactionHoldTriggered.current = false; return; } void handleLike(); }} disabled={isLikePending} aria-pressed={Boolean(post.viewerReaction)} aria-label={post.viewerReaction ? `Reacted ${post.viewerReaction}; tap to remove` : "Like post; hover or press and hold for reactions"} className={`flex w-full min-w-0 items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-xs font-semibold transition disabled:opacity-50 sm:gap-2 sm:px-3 sm:text-sm ${post.viewerReaction ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100"}`}>
              {post.viewerReaction ? <span aria-hidden="true" className="text-base leading-none">{reactionOptions.find(({ key }) => key === post.viewerReaction)?.emoji}</span> : <ThumbsUp className="h-4 w-4" aria-hidden="true" />}<span>{post.viewerReaction ? reactionOptions.find(({ key }) => key === post.viewerReaction)?.label : "Like"}</span>
            </button>
            {showReactionPicker ? <div role="group" aria-label="Post reactions" onMouseEnter={keepReactionPickerOpen} onMouseLeave={scheduleReactionClose} className="absolute bottom-full left-0 z-30 mb-2 flex gap-1 rounded-full border border-line bg-surface p-2 shadow-card">{reactionOptions.map(({ key, emoji, label }) => <button key={key} type="button" title={label} aria-label={label} onClick={() => void handleReaction(key)} disabled={isLikePending} className={`grid h-10 w-10 place-items-center rounded-full text-xl transition hover:-translate-y-1 hover:bg-brand/10 disabled:opacity-50 ${post.viewerReaction === key ? "bg-brand/10" : ""}`}>{emoji}</button>)}</div> : null}
          </div>

          <button
            type="button"
            onClick={() => void handleRepost()}
            disabled={repostMutation.isPending || undoRepostMutation.isPending || (isOwner && !post.repostOf)}
            aria-pressed={post.isRepostedByViewer}
            className={`hidden min-w-0 items-center justify-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold transition disabled:opacity-50 sm:flex sm:px-3 ${post.isRepostedByViewer ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-100"}`}
          >
            <Repeat2 className="h-4 w-4" aria-hidden="true" />
            {repostMutation.isPending ? "Reposting…" : undoRepostMutation.isPending ? "Undoing…" : post.isRepostedByViewer ? "Reposted" : "Repost"}
          </button>

          <button
            type="button"
            onClick={() => setShowComments(!commentsAreOpen)}
            aria-expanded={commentsAreOpen}
            className="flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 sm:gap-2 sm:px-3 sm:text-sm"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span className="sm:hidden">{commentsAreOpen ? "Hide" : "Comment"}</span>
            <span className="hidden sm:inline">{commentsAreOpen ? "Hide comments" : "Comments"}</span>
          </button>

          <button
            type="button"
            onClick={() => bookmarkMutation.mutate({ postId: post.id, save: !post.isBookmarkedByViewer })}
            disabled={bookmarkMutation.isPending}
            aria-pressed={post.isBookmarkedByViewer}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition disabled:opacity-50 sm:gap-2 sm:px-3 sm:text-sm ${post.isBookmarkedByViewer ? "bg-amber-50 text-amber-700" : "text-slate-600 hover:bg-slate-100"}`}
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            {post.isBookmarkedByViewer ? "Saved" : "Save"}
          </button>

          <div className="relative min-w-0 sm:ml-auto">
            <button type="button" onClick={() => setShowShareOptions((value) => !value)} aria-expanded={showShareOptions} aria-haspopup="true" className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 sm:w-auto sm:gap-2 sm:px-3 sm:text-sm">
              <Share2 className="h-4 w-4" aria-hidden="true" /> Share
            </button>
            {showShareOptions && (
              <div className="absolute bottom-full right-0 z-20 mb-2 w-56 rounded-xl border border-line bg-surface p-2 shadow-card" role="menu" aria-label="Share post">
                {typeof navigator.share === "function" && <button type="button" role="menuitem" onClick={() => void handleDeviceShare()} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-page">Share with…</button>}
                {(!isOwner || post.repostOf) && !post.isRepostedByViewer ? <button type="button" role="menuitem" onClick={() => { setShowQuoteComposer(true); setShowShareOptions(false); setRepostError(null); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-page">Repost with your thoughts</button> : null}
                <button type="button" role="menuitem" onClick={() => void handleCopyLink()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-page">
                  {shareCopied ? <Check className="h-4 w-4 text-success-strong" /> : <Link2 className="h-4 w-4" />}
                  {shareCopied ? "Link copied" : "Copy post link"}
                </button>
                {hiddenMode ? <button type="button" role="menuitem" onClick={() => { hidePostMutation.mutate({ postId: post.id, hidden: false }); setShowShareOptions(false); }} disabled={hidePostMutation.isPending} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-page disabled:opacity-50">{hidePostMutation.isPending ? "Restoring post…" : "Restore to feed"}</button> : !isOwner ? <button type="button" role="menuitem" onClick={() => { hidePostMutation.mutate({ postId: post.id, hidden: true }); setShowShareOptions(false); }} disabled={hidePostMutation.isPending} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-page disabled:opacity-50">{hidePostMutation.isPending ? "Hiding post…" : "Hide this post"}</button> : null}
                <button type="button" role="menuitem" onClick={() => { setShowConnections((value) => !value); setShareError(null); setSharedWithName(null); }} aria-expanded={showConnections} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-page">Share with a connection</button>
                {showConnections && (
                  <div className="max-h-48 space-y-1 overflow-y-auto border-y border-line py-2" aria-label="Accepted connections">
                    {connectionsQuery.isLoading ? <p className="px-3 py-2 text-xs text-muted">Loading connections…</p> : null}
                    {connectionsQuery.isError ? <p className="px-3 py-2 text-xs text-danger-strong">Could not load connections.</p> : null}
                    {connectionsQuery.data?.filter((connection) => connection.status === "accepted").map((connection) => (
                      <button key={connection.id} type="button" onClick={() => void handleShareWithConnection(connection.user.userId, connection.user.displayName)} disabled={shareMutation.isPending} className="block w-full truncate rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-page disabled:opacity-50">
                        {shareMutation.isPending ? "Sharing…" : `Send to ${connection.user.displayName}`}
                      </button>
                    ))}
                    {connectionsQuery.isSuccess && connectionsQuery.data.filter((connection) => connection.status === "accepted").length === 0 && <p className="px-3 py-2 text-xs text-muted">Connect with someone before sharing a post.</p>}
                    {sharedWithName && <p role="status" className="px-3 py-2 text-xs text-success-strong">Shared with {sharedWithName}.</p>}
                  </div>
                )}
                <a role="menuitem" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedPostUrl}`} target="_blank" rel="noreferrer" className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-page">Share on LinkedIn</a>
                <a role="menuitem" href={`https://twitter.com/intent/tweet?url=${encodedPostUrl}&text=${encodedShareText}`} target="_blank" rel="noreferrer" className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-page">Share on X</a>
                <a role="menuitem" href={`https://wa.me/?text=${encodedShareText}%20${encodedPostUrl}`} target="_blank" rel="noreferrer" className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-page">Share on WhatsApp</a>
                {shareError && <p role="alert" className="px-3 py-2 text-xs text-danger-strong">{shareError}</p>}
              </div>
            )}
          </div>
          {(!isOwner || post.repostOf) ? <button type="button" onClick={() => void handleRepost()} disabled={repostMutation.isPending || undoRepostMutation.isPending} aria-pressed={post.isRepostedByViewer} className={`flex min-w-0 items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs font-semibold transition sm:hidden ${post.isRepostedByViewer ? "text-emerald-700" : "text-slate-600 hover:bg-slate-100"}`}><Repeat2 className="h-4 w-4" aria-hidden="true" />{post.isRepostedByViewer ? "Reposted" : "Repost"}</button> : null}
        </div>

        {commentsAreOpen && <CommentSection postId={post.id} commentsEnabled={post.commentsEnabled} focusCommentId={focusCommentId} />}

        {(likeMutation.isError || unlikeMutation.isError || reactionMutation.isError) && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            Unable to update your like. Please try again.
          </p>
        )}
        {bookmarkMutation.isError ? <p role="alert" className="mt-2 text-sm text-red-600">Could not update your saved posts. Please try again.</p> : null}
        {hidePostMutation.isError ? <p role="alert" className="mt-2 text-sm text-red-600">Could not {hiddenMode ? "restore" : "hide"} this post. Please try again.</p> : null}

        {repostError ? <p role="alert" className="mt-2 text-sm text-red-600">{repostError}</p> : null}

        {showQuoteComposer ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && !repostMutation.isPending) setShowQuoteComposer(false); }}>
            <section role="dialog" aria-modal="true" aria-labelledby={`quote-repost-title-${post.id}`} className="my-auto w-full max-w-xl rounded-2xl border border-line bg-surface p-4 shadow-2xl sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id={`quote-repost-title-${post.id}`} className="text-lg font-semibold text-ink">Repost with your thoughts</h2>
                <button type="button" onClick={() => setShowQuoteComposer(false)} disabled={repostMutation.isPending} aria-label="Close repost composer" className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-page disabled:opacity-50">Close</button>
              </div>
              <Textarea label="Your commentary" value={quoteCommentary} onChange={(event) => setQuoteCommentary(event.target.value)} maxLength={3000} rows={4} placeholder="Add your perspective…" autoFocus />
              <p className="mt-1 text-right text-xs text-muted">{quoteCommentary.length}/3000</p>
              <div className="mt-4 rounded-xl border border-line bg-page/50 p-3">
                <p className="text-xs font-medium text-muted">Original post by {post.repostOf?.author.displayName ?? post.author.displayName}</p>
                <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-sm text-ink">{post.repostOf?.content || post.content || "Shared a post"}</p>
              </div>
              {repostError ? <p role="alert" className="mt-3 text-sm text-danger-strong">{repostError}</p> : null}
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setShowQuoteComposer(false)} disabled={repostMutation.isPending}>Cancel</Button>
                <Button size="sm" onClick={() => void handleQuoteRepost()} loading={repostMutation.isPending} disabled={!quoteCommentary.trim() || quoteCommentary.length > 3000 || post.isRepostedByViewer}>Repost</Button>
              </div>
            </section>
          </div>
        ) : null}

        {deleteMutation.isError && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            Unable to delete this post. Please try again.
          </p>
        )}
      </article>
      {showReactions ? <PostReactionsDialog postId={post.id} onClose={() => setShowReactions(false)} /> : null}
    </Card>
  );
}
