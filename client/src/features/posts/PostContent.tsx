import { Link } from "react-router";

import { paths, profilePath } from "../../app/paths";
import type { PostMention } from "./posts.types";

interface PostContentProps {
  content: string;
  mentions?: PostMention[];
  className?: string;
}

interface ContentToken {
  start: number;
  end: number;
  type: "hashtag" | "mention";
  value: string;
  userId?: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function PostContent({ content, mentions = [], className }: PostContentProps) {
  const tokens: ContentToken[] = [];
  for (const match of content.matchAll(/#[\p{L}\p{N}_]{2,}/gu)) {
    if (match.index !== undefined) {
      tokens.push({ start: match.index, end: match.index + match[0].length, type: "hashtag", value: match[0] });
    }
  }

  for (const mention of mentions) {
    const name = mention.displayName.trim();
    if (!name) continue;
    const pattern = new RegExp(`(^|\\s)@(${escapeRegExp(name)})(?=$|[^\\p{L}\\p{N}_])`, "giu");
    for (const match of content.matchAll(pattern)) {
      if (match.index !== undefined) {
        const start = match.index + match[1].length;
        tokens.push({ start, end: start + match[0].length - match[1].length, type: "mention", value: match[0].slice(match[1].length), userId: mention.userId });
      }
    }
  }

  tokens.sort((left, right) => left.start - right.start || right.end - left.end);
  const visibleTokens: ContentToken[] = [];
  let tokenEnd = 0;
  for (const token of tokens) {
    if (token.start < tokenEnd) continue;
    visibleTokens.push(token);
    tokenEnd = token.end;
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const token of visibleTokens) {
    if (token.start > cursor) parts.push(<span key={`text-${cursor}`}>{content.slice(cursor, token.start)}</span>);
    if (token.type === "mention" && token.userId) {
      parts.push(<Link key={`mention-${token.start}-${token.userId}`} to={profilePath(token.userId)} aria-label={`View ${token.value.slice(1)}'s profile`} className="font-medium text-brand hover:underline">{token.value}</Link>);
    } else {
      parts.push(<Link key={`hashtag-${token.start}`} to={`${paths.search}?q=${encodeURIComponent(token.value)}`} className="font-medium text-brand hover:underline">{token.value}</Link>);
    }
    cursor = token.end;
  }
  if (cursor < content.length) parts.push(<span key={`text-${cursor}`}>{content.slice(cursor)}</span>);

  return (
    <p className={className}>{parts}</p>
  );
}
