import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router";

import { paths, profilePath } from "../../app/paths";
import { Avatar } from "../../components/ui/Avatar";
import { Textarea } from "../../components/ui/Textarea";
import { useMyProfile } from "../profiles/profileQueries";
import { useGlobalSearch } from "../search/searchQueries";
import { useTrendingHashtags } from "../discover/discoverQueries";
import { PostLinkPreview } from "./PostLinkPreview";
import { useCreatePost, useCreatePostDraft, useDeletePostDraft, usePostDrafts, usePublishPostDraft, useUpdatePostDraft } from "./postsQueries";
import { uploadPostMedia } from "./postsService";
import type { PostVisibility } from "./posts.types";

const MAX_POST_LENGTH = 3000;
const MAX_MEDIA_SIZE = 25 * 1024 * 1024;
const MAX_VIDEO_DURATION = 90;

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm"];

type MediaType = "image" | "video";

interface PostComposerProps {
  initialContent?: string;
  initialWorkSampleId?: string | null;
  initialWorkSampleTitle?: string | null;
  initialWorkSampleOwnerId?: string | null;
  onPostPublished?: () => void;
}

export function PostComposer({
  initialContent = "",
  initialWorkSampleId = null,
  initialWorkSampleTitle = null,
  initialWorkSampleOwnerId = null,
  onPostPublished,
}: PostComposerProps) {
  const [content, setContent] = useState(() => initialContent);
  const [workSampleId, setWorkSampleId] = useState<string | null>(() => initialWorkSampleId);
  const [workSampleTitle, setWorkSampleTitle] = useState<string | null>(() => initialWorkSampleTitle);
  const [workSampleOwnerId, setWorkSampleOwnerId] = useState<string | null>(() => initialWorkSampleOwnerId);
  const [visibility, setVisibility] = useState<PostVisibility>(() => initialWorkSampleId ? "connections" : "public");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviewUrls, setImagePreviewUrls] = useState<string[]>([]);
  const [savedImageUrls, setSavedImageUrls] = useState<string[]>([]);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<MediaType | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [showDrafts, setShowDrafts] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionStart, setMentionStart] = useState<number | null>(null);
  const [mentionCursor, setMentionCursor] = useState(0);
  const [mentionUserIds, setMentionUserIds] = useState<string[]>([]);
  const [hashtagQuery, setHashtagQuery] = useState("");
  const [hashtagStart, setHashtagStart] = useState<number | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  const profileQuery = useMyProfile();
  const createPostMutation = useCreatePost();
  const draftsQuery = usePostDrafts();
  const createDraftMutation = useCreatePostDraft();
  const updateDraftMutation = useUpdatePostDraft();
  const deleteDraftMutation = useDeletePostDraft();
  const publishDraftMutation = usePublishPostDraft();

  const profile = profileQuery.data;
  const mentionResults = useGlobalSearch(mentionQuery, Boolean(mentionQuery));
  const trendingHashtags = useTrendingHashtags(hashtagStart !== null);
  const trimmedContent = content.trim();
  const remainingCharacters = MAX_POST_LENGTH - content.length;
  const isBusy = createPostMutation.isPending || createDraftMutation.isPending || updateDraftMutation.isPending || deleteDraftMutation.isPending || publishDraftMutation.isPending || isUploadingMedia;

  function handleContentChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const next = event.target.value;
    const cursor = event.target.selectionStart;
    setMentionCursor(cursor);
    setContent(next);
    const beforeCursor = next.slice(0, cursor);
    const mentionMatch = beforeCursor.match(/(?:^|\s)@([\p{L}\p{N}_]{2,30})$/u);
    const hashtagMatch = beforeCursor.match(/(?:^|\s)#([\p{L}\p{N}_]{0,30})$/u);
    if (mentionMatch) {
      setMentionQuery(mentionMatch[1]); setMentionStart(cursor - mentionMatch[1].length - 1);
      setHashtagQuery(""); setHashtagStart(null);
    } else if (hashtagMatch) {
      setMentionQuery(""); setMentionStart(null);
      setHashtagQuery(hashtagMatch[1]); setHashtagStart(cursor - hashtagMatch[1].length - 1);
    } else {
      setMentionQuery(""); setMentionStart(null); setHashtagQuery(""); setHashtagStart(null);
    }
  }

  function insertMention(userId: string, name: string) {
    if (mentionStart === null) return;
    const next = `${content.slice(0, mentionStart)}@${name} ${content.slice(mentionCursor)}`;
    setContent(next); setMentionQuery(""); setMentionStart(null);
    setHashtagQuery(""); setHashtagStart(null);
    setMentionCursor(mentionStart + name.length + 2);
    setMentionUserIds((current) => current.includes(userId) ? current : [...current, userId]);
  }

  function insertHashtag(tag: string) {
    if (hashtagStart === null) return;
    const next = `${content.slice(0, hashtagStart)}#${tag} ${content.slice(mentionCursor)}`;
    setContent(next); setHashtagQuery(""); setHashtagStart(null);
    setMentionCursor(hashtagStart + tag.length + 2);
  }

  useEffect(() => {
    return () => {
      if (mediaPreviewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(mediaPreviewUrl);
      }
    };
  }, [mediaPreviewUrl]);

  async function handleMediaChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);
    const file = selectedFiles[0];

    if (!file) return;

    setMediaError(null);
    setSubmitError(null);

    if (file.size > MAX_MEDIA_SIZE) {
      setMediaError("The selected file must not exceed 25 MB.");
      event.target.value = "";
      return;
    }

    const isImage = ALLOWED_IMAGE_TYPES.includes(file.type);
    const isVideo = ALLOWED_VIDEO_TYPES.includes(file.type);

    if (!isImage && !isVideo) {
      setMediaError("Choose a JPEG, PNG, WebP, MP4, or WebM file.");
      event.target.value = "";
      return;
    }

    if (selectedFiles.length > 1) {
      if (selectedFiles.length > 10 || !selectedFiles.every((item) => ALLOWED_IMAGE_TYPES.includes(item.type))) {
        setMediaError("Choose up to 10 images. A video must be selected alone."); event.target.value = ""; return;
      }
      if (selectedFiles.some((item) => item.size > MAX_MEDIA_SIZE)) { setMediaError("Each image must not exceed 25 MB."); event.target.value = ""; return; }
      setImageFiles(selectedFiles); setImagePreviewUrls(selectedFiles.map((item) => URL.createObjectURL(item))); setSavedImageUrls([]);
      setMediaFile(null); setMediaUrl(null); setMediaType("image"); setMediaPreviewUrl(null); return;
    }

    const previewUrl = URL.createObjectURL(file);

    if (isVideo) {
      try {
        const duration = await new Promise<number>((resolve, reject) => {
          const video = document.createElement("video");

          video.preload = "metadata";
          video.onloadedmetadata = () => resolve(video.duration);
          video.onerror = () => reject(new Error("Unable to read video."));
          video.src = previewUrl;
        });

        if (!Number.isFinite(duration)) {
          throw new Error("We couldn't verify this video's duration.");
        }

        if (duration > MAX_VIDEO_DURATION) {
          throw new Error("Videos must be 90 seconds or shorter.");
        }
      } catch (error) {
        URL.revokeObjectURL(previewUrl);
        setMediaError(
          error instanceof Error
            ? error.message
            : "Unable to verify this video.",
        );
        event.target.value = "";
        return;
      }
    }

    setMediaFile(file);
    setImageFiles([]); setImagePreviewUrls([]); setSavedImageUrls(isImage ? [mediaUrl ?? ""].filter(Boolean) : []);
    setMediaUrl(null);
    setMediaType(isImage ? "image" : "video");
    setMediaPreviewUrl(previewUrl);
  }

  function removeMedia() {
    setMediaFile(null);
    setImageFiles([]); setImagePreviewUrls([]); setSavedImageUrls([]);
    setMediaUrl(null);
    setMediaType(null);
    setMediaPreviewUrl(null);
    if (mediaInputRef.current) mediaInputRef.current.value = "";
    setMediaError(null);
    setSubmitError(null);
  }

  async function resolveMediaUrls() {
    if (imageFiles.length) {
      setIsUploadingMedia(true);
      try { const uploaded = await Promise.all(imageFiles.map(uploadPostMedia)); const imageUrls = uploaded.map((item) => item.mediaUrl); return { imageUrl: imageUrls[0] ?? null, imageUrls, videoUrl: null }; }
      finally { setIsUploadingMedia(false); }
    }
    if (savedImageUrls.length) return { imageUrl: savedImageUrls[0], imageUrls: savedImageUrls, videoUrl: null };
    if (!mediaFile) {
      return {
        imageUrl: mediaType === "image" ? mediaUrl : null,
        videoUrl: mediaType === "video" ? mediaUrl : null,
      };
    }

    setIsUploadingMedia(true);
    try {
      const uploadedMedia = await uploadPostMedia(mediaFile);
      return {
        imageUrl: uploadedMedia.mediaType === "image" ? uploadedMedia.mediaUrl : null,
        videoUrl: uploadedMedia.mediaType === "video" ? uploadedMedia.mediaUrl : null,
      };
    } finally {
      setIsUploadingMedia(false);
    }
  }

  function clearComposer() {
    setContent("");
    setWorkSampleId(null);
    setWorkSampleTitle(null);
    setWorkSampleOwnerId(null);
    setMentionUserIds([]);
    setMentionQuery(""); setMentionStart(null); setHashtagQuery(""); setHashtagStart(null);
    setVisibility("public");
    setActiveDraftId(null);
    removeMedia();
  }

  async function handleSaveDraft() {
    if ((!trimmedContent && !workSampleId && !mediaFile && !mediaUrl && !imageFiles.length && !savedImageUrls.length) || isBusy) return;
    setSubmitError(null);
    try {
      const media = await resolveMediaUrls();
      const input = { content: trimmedContent, workSampleId, visibility, mentionUserIds, ...media };
      const savedDraft = activeDraftId
        ? await updateDraftMutation.mutateAsync({ draftId: activeDraftId, input })
        : await createDraftMutation.mutateAsync(input);
      setActiveDraftId(savedDraft.id);
      setWorkSampleId(savedDraft.workSampleId);
      setWorkSampleTitle(savedDraft.workSample?.title ?? null);
      setWorkSampleOwnerId(savedDraft.workSample?.owner.userId ?? null);
      setMediaFile(null);
      setImageFiles([]); setImagePreviewUrls([]); setSavedImageUrls(savedDraft.imageUrls ?? []);
      const savedMediaUrl = savedDraft.imageUrl ?? savedDraft.videoUrl;
      setMediaUrl(savedMediaUrl);
      setMediaType(savedDraft.imageUrl ? "image" : savedDraft.videoUrl ? "video" : null);
      setMediaPreviewUrl(savedMediaUrl);
    } catch (error) {
      const apiMessage = isAxiosError<{ error?: { message?: string } }>(error) ? error.response?.data?.error?.message : null;
      setSubmitError(apiMessage ?? (error instanceof Error ? error.message : "We couldn't save this draft. Please try again."));
    }
  }

  function confirmDiscardComposerChanges() {
    if (!activeDraftId) return trimmedContent || workSampleId || mediaFile || mediaUrl || imageFiles.length || savedImageUrls.length
      ? window.confirm("Replace this unsaved post with another draft? Your current changes will be lost.")
      : true;

    const savedDraft = draftsQuery.data?.find(({ id }) => id === activeDraftId);
    if (!savedDraft) return trimmedContent || mediaFile || mediaUrl || imageFiles.length || savedImageUrls.length
      ? window.confirm("Replace this unsaved post with another draft? Your current changes will be lost.")
      : true;

    const savedMediaUrl = savedDraft.imageUrl ?? savedDraft.videoUrl;
    const hasChanges = Boolean(mediaFile)
      || trimmedContent !== savedDraft.content
      || workSampleId !== savedDraft.workSampleId
      || visibility !== savedDraft.visibility
      || mentionUserIds.some((id) => !savedDraft.mentionUserIds.includes(id))
      || savedDraft.mentionUserIds.some((id) => !mentionUserIds.includes(id))
      || mediaUrl !== savedMediaUrl;
    return !hasChanges || window.confirm("Discard your unsaved draft changes?");
  }

  function loadDraft(draft: NonNullable<typeof draftsQuery.data>[number]) {
    if (!confirmDiscardComposerChanges()) return;
    setContent(draft.content);
    setWorkSampleId(draft.workSampleId);
    setWorkSampleTitle(draft.workSample?.title ?? null);
    setWorkSampleOwnerId(draft.workSample?.owner.userId ?? null);
    setMentionUserIds(draft.mentionUserIds ?? []);
    setMentionQuery(""); setMentionStart(null); setHashtagQuery(""); setHashtagStart(null);
    setVisibility(draft.visibility);
    setActiveDraftId(draft.id);
    setMediaFile(null);
    setImageFiles([]); setImagePreviewUrls([]); setSavedImageUrls(draft.imageUrls ?? (draft.imageUrl ? [draft.imageUrl] : []));
    const savedMediaUrl = draft.imageUrl ?? draft.videoUrl;
    setMediaUrl(savedMediaUrl);
    setMediaType(draft.imageUrl ? "image" : draft.videoUrl ? "video" : null);
    setMediaPreviewUrl(savedMediaUrl);
    setSubmitError(null);
    setShowDrafts(false);
  }

  async function handleDeleteDraft(draftId: string) {
    setSubmitError(null);
    try {
      await deleteDraftMutation.mutateAsync(draftId);
      if (activeDraftId === draftId) setActiveDraftId(null);
    } catch (error) {
      const apiMessage = isAxiosError<{ error?: { message?: string } }>(error) ? error.response?.data?.error?.message : null;
      setSubmitError(apiMessage ?? "We couldn't delete this draft. Please try again.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if ((!trimmedContent && !workSampleId && !mediaFile && !mediaUrl && !imageFiles.length && !savedImageUrls.length) || isBusy) {
      return;
    }

    setMediaError(null);
    setSubmitError(null);

    try {
      const media = await resolveMediaUrls();
      if (activeDraftId) {
        await updateDraftMutation.mutateAsync({ draftId: activeDraftId, input: { content: trimmedContent, workSampleId, visibility, mentionUserIds, ...media } });
        await publishDraftMutation.mutateAsync(activeDraftId);
      } else {
        await createPostMutation.mutateAsync({ content: trimmedContent, workSampleId, visibility, mentionUserIds, ...media });
      }

      clearComposer();
      onPostPublished?.();
    } catch (error) {
      const apiMessage = isAxiosError<{ error?: { message?: string } }>(error)
        ? error.response?.data?.error?.message
        : null;
      setSubmitError(
        apiMessage ??
          (error instanceof Error
            ? error.message
            : "We couldn't upload the media or publish your post. Please try again."),
      );
    }
  }

  const errorMessage =
    createPostMutation.error instanceof Error
      ? createPostMutation.error.message
      : "We couldn't publish your post. Please try again.";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <Link to={paths.myProfile} aria-label="View your profile" className="shrink-0 rounded-full">
          <Avatar name={profile?.displayName ?? "Your profile"} src={profile?.avatarUrl} size="lg" />
        </Link>

        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-slate-900">
            Share an update
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Share your ideas, progress, or something useful with the community.
          </p>
          <Link to={paths.savedPosts} className="mt-2 inline-flex text-sm font-semibold text-blue-700 hover:underline">View saved posts</Link>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600" aria-live="polite">
          {activeDraftId ? "Editing a saved draft" : "Start a new post"}
        </p>
        <div className="flex gap-2">
          {activeDraftId ? <button type="button" onClick={() => { if (confirmDiscardComposerChanges()) clearComposer(); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">New post</button> : null}
          <button
            type="button"
            onClick={() => setShowDrafts((open) => !open)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            aria-expanded={showDrafts}
          >
            Drafts{draftsQuery.data?.length ? ` (${draftsQuery.data.length})` : ""}
          </button>
        </div>
      </div>

      {showDrafts ? (
        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          {draftsQuery.isLoading ? <p className="text-sm text-slate-600">Loading drafts…</p> : null}
          {draftsQuery.isError ? <p role="alert" className="text-sm text-red-600">Drafts could not be loaded.</p> : null}
          {draftsQuery.data?.length === 0 ? <p className="text-sm text-slate-600">You have no saved drafts.</p> : null}
          <ul className="space-y-2">
            {draftsQuery.data?.map((draft) => (
              <li key={draft.id} className="flex items-center gap-2 rounded-lg bg-white p-2">
                <button type="button" onClick={() => loadDraft(draft)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-medium text-slate-800">{draft.content || (draft.workSample?.title ? `Work sample: ${draft.workSample.title}` : draft.imageUrl ? "Photo draft" : "Video draft")}</span>
                  <span className="block text-xs text-slate-500">Saved {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(draft.updatedAt))}</span>
                </button>
                <button type="button" onClick={() => void handleDeleteDraft(draft.id)} disabled={isBusy} className="rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">Delete</button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-4">
        {workSampleId ? <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/20 bg-brand/5 p-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">Work sample attached</p>
            {workSampleTitle ? <p className="mt-1 truncate text-sm font-semibold text-ink">{workSampleTitle}</p> : <p className="mt-1 text-sm text-ink">This post will link to the original work sample.</p>}
            {workSampleOwnerId ? <Link to={`${profilePath(workSampleOwnerId)}?workId=${encodeURIComponent(workSampleId)}#profile-work`} className="mt-1 inline-flex text-xs font-semibold text-brand hover:underline">View selected work sample</Link> : null}
          </div>
          <button type="button" onClick={() => { setWorkSampleId(null); setWorkSampleTitle(null); setWorkSampleOwnerId(null); }} disabled={isBusy} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-surface">Remove</button>
        </div> : null}
        <Textarea
          label="What's on your mind?"
          placeholder="What would you like to share with the SkillBridge community?"
          rows={4}
          value={content}
          maxLength={MAX_POST_LENGTH}
          onChange={handleContentChange}
          disabled={isBusy}
          className="min-h-28"
        />
        <PostLinkPreview content={content} composer />
        {mentionQuery && mentionStart !== null ? <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg" role="listbox" aria-label="Mention suggestions">
          {mentionResults.isPending ? <p className="px-3 py-2 text-sm text-slate-500">Searching people…</p> : null}
          {mentionResults.data?.groups.people.map((person) => <button key={person.id} type="button" role="option" onMouseDown={(event) => event.preventDefault()} onClick={() => insertMention(person.id, person.title)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-50"><Avatar name={person.title} src={person.imageUrl} size="sm" /><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{person.title}</span><span className="block truncate text-xs text-slate-500">{person.description}</span></span></button>)}
          {mentionResults.isSuccess && mentionResults.data.groups.people.length === 0 ? <p className="px-3 py-2 text-sm text-slate-500">No matching people found.</p> : null}
        </div> : null}
        {hashtagStart !== null ? <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg" role="listbox" aria-label="Hashtag suggestions">
          {trendingHashtags.isPending ? <p className="px-3 py-2 text-sm text-slate-500">Finding popular hashtags…</p> : null}
          {trendingHashtags.data?.filter(({ tag }) => !hashtagQuery || tag.toLowerCase().startsWith(hashtagQuery.toLowerCase())).map(({ tag, postCount }) => <button key={tag} type="button" role="option" onMouseDown={(event) => event.preventDefault()} onClick={() => insertHashtag(tag)} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-slate-50"><span className="font-semibold text-blue-700">#{tag}</span><span className="text-xs text-slate-500">{postCount} {postCount === 1 ? "post" : "posts"}</span></button>)}
          {trendingHashtags.isSuccess && !trendingHashtags.data.some(({ tag }) => !hashtagQuery || tag.toLowerCase().startsWith(hashtagQuery.toLowerCase())) ? <p className="px-3 py-2 text-sm text-slate-500">No matching trending tag. Keep typing to use your hashtag.</p> : null}
        </div> : null}

        <label className="mt-3 flex w-fit flex-col gap-1 text-sm font-medium text-slate-700">
          Who can see this post?
          <select
            value={visibility}
            onChange={(event) => setVisibility(event.target.value as PostVisibility)}
            disabled={isBusy}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <option value="public">Anyone (public)</option>
            <option value="connections">My connections</option>
            <option value="private">Only me</option>
          </select>
          <span className="text-xs font-normal text-slate-500">Your profile privacy setting may further limit access.</span>
        </label>

        {imagePreviewUrls.length || savedImageUrls.length ? <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{(imagePreviewUrls.length ? imagePreviewUrls : savedImageUrls).map((url, index) => <img key={`${url}-${index}`} src={url} alt={`Image preview ${index + 1}`} className="h-32 w-full rounded-xl border border-slate-200 object-cover" />)}<button type="button" onClick={removeMedia} disabled={isBusy} className="col-span-full rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50">Remove all images</button></div> : null}
        {mediaPreviewUrl && mediaType && (
          <div className="relative mt-4 overflow-hidden rounded-xl border border-slate-200">
            {mediaType === "image" ? (
              <img
                src={mediaPreviewUrl}
                alt="Selected post attachment preview"
                className="max-h-80 w-full object-contain"
              />
            ) : (
              <video
                src={mediaPreviewUrl}
                controls
                preload="metadata"
                className="max-h-80 w-full bg-black"
              />
            )}

            <button
              type="button"
              onClick={removeMedia}
              disabled={isBusy}
              className="absolute right-2 top-2 rounded-lg bg-black/70 px-3 py-1.5 text-sm font-medium text-white hover:bg-black disabled:opacity-50"
            >
              Remove media
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
            <span>📎 Add photo or video</span>
            <input
              ref={mediaInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              onChange={handleMediaChange}
              disabled={isBusy}
              className="sr-only"
            />
          </label>

          <p className="text-xs text-slate-500">
            Maximum 25 MB · Videos up to 90 seconds
          </p>
        </div>

        {mediaError && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {mediaError}
          </p>
        )}

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            className={`text-xs ${
              remainingCharacters < 100 ? "text-amber-600" : "text-slate-500"
            }`}
          >
            {remainingCharacters} characters remaining
          </p>

          <div className="flex flex-wrap gap-2 sm:justify-end">
            <button
              type="button"
              onClick={() => void handleSaveDraft()}
              disabled={(!trimmedContent && !workSampleId && !mediaFile && !mediaUrl && !imageFiles.length && !savedImageUrls.length) || isBusy}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createDraftMutation.isPending || updateDraftMutation.isPending || isUploadingMedia ? "Saving draft…" : activeDraftId ? "Save draft changes" : "Save draft"}
            </button>
            <button
              type="submit"
              disabled={(!trimmedContent && !workSampleId && !mediaFile && !mediaUrl && !imageFiles.length && !savedImageUrls.length) || isBusy}
              className="inline-flex items-center justify-center rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isUploadingMedia
                ? "Uploading media..."
                : createPostMutation.isPending || publishDraftMutation.isPending
                  ? "Publishing..."
                  : activeDraftId ? "Publish draft" : "Publish post"}
            </button>
          </div>
        </div>

        {(submitError || createPostMutation.isError) && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {submitError ?? errorMessage}
          </p>
        )}
      </form>
    </section>
  );
}
