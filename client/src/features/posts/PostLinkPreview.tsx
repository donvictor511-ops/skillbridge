import { useQuery } from "@tanstack/react-query";
import { getPostLinkPreview } from "./postsService";

function findPostLink(content: string): string | null {
  const match = content.match(/https:\/\/[^\s<>"']+/i)?.[0].replace(/[),.!?]+$/, "");
  if (!match) return null;
  try {
    const url = new URL(match);
    if (url.origin === window.location.origin) return null;
    return url.toString();
  } catch { return null; }
}

export function PostLinkPreview({ content, composer = false }: { content: string; composer?: boolean }) {
  const url = findPostLink(content);
  const preview = useQuery({
    queryKey: ["posts", "link-preview", url],
    queryFn: ({ signal }) => getPostLinkPreview(url!, signal),
    enabled: Boolean(url),
    retry: false,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
  });

  if (!url) return null;
  if (preview.isPending) return composer ? <p className="mt-2 text-xs text-slate-500" role="status">Preparing link preview…</p> : null;
  if (!preview.data) return null;
  return (
    <a href={preview.data.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="mt-3 block overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 hover:bg-slate-50">
      <div className="p-3">
        <p className="text-xs font-medium text-slate-500">{preview.data.siteName}</p>
        <p className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900">{preview.data.title}</p>
        {preview.data.description ? <p className="mt-1 line-clamp-3 text-xs leading-5 text-slate-600">{preview.data.description}</p> : null}
        <p className="mt-2 truncate text-xs text-blue-700">{new URL(preview.data.url).hostname}</p>
      </div>
    </a>
  );
}
