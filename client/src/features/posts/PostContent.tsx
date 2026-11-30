import { Link } from "react-router";

import { paths } from "../../app/paths";

interface PostContentProps {
  content: string;
  className?: string;
}

export function PostContent({ content, className }: PostContentProps) {
  const parts = content.split(/(#[\p{L}\p{N}_]{2,})/gu);

  return (
    <p className={className}>
      {parts.map((part, index) =>
        part.startsWith("#") ? (
          <Link
            key={`${part}-${index}`}
            to={`${paths.search}?q=${encodeURIComponent(part)}`}
            className="font-medium text-brand hover:underline"
          >
            {part}
          </Link>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </p>
  );
}
