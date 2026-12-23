import { Link } from 'react-router-dom';
import { extractPostMeta } from '../lib/postBlocks.ts';
import { prefetchRoute } from '../lib/routePrefetch.ts';
import type { BlogPost } from '../types/cms.ts';
import { ResilientImage } from './ResilientImage.tsx';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function BlogPostCard({
  post,
  to,
  headingTag = 'h3',
}: {
  post: BlogPost;
  to: string;
  headingTag?: 'h2' | 'h3';
}) {
  const postMeta = extractPostMeta(post.content);
  const Heading = headingTag;

  return (
    <Link
      to={to}
      onMouseEnter={() => prefetchRoute(to)}
      onFocus={() => prefetchRoute(to)}
      className="group w-full h-full rounded-[18px] bg-[#f7f5fc] border border-[#e7e2f4] p-2.5 sm:p-3 overflow-hidden hover:-translate-y-1 hover:bg-[#f2eefb] hover:border-[#d3c9ef] hover:shadow-[0_14px_32px_-16px_rgba(124,58,237,0.24)] transition-[transform,background-color,border-color] duration-200 flex flex-col"
    >
      <div className="aspect-[16/10] w-full rounded-[12px] overflow-hidden bg-neutral-950/[0.04] shrink-0">
        <ResilientImage
          src={post.coverImage}
          alt={postMeta.coverAlt || post.title}
          width={640}
          height={400}
          className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
          fallbackClassName="w-full h-full"
        />
      </div>

      <div className="pt-2.5 px-0.5 flex flex-col flex-1 min-w-0">
        <Heading className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-neutral-950 group-hover:text-[#7c3aed] transition-colors line-clamp-2 leading-snug">
          {post.title}
        </Heading>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-neutral-600">
          {postMeta.showAuthorPublic && (
            <>
              <span className="font-semibold text-neutral-700 truncate max-w-[140px]">
                {post.authorName}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <time dateTime={post.publishedAt} className="whitespace-nowrap">
            {formatDate(post.publishedAt)}
          </time>
          {postMeta.showLabelsPublic &&
            postMeta.labels.slice(0, 1).map((label) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#7c3aed]">{label}</span>
              </span>
            ))}
        </div>

        {postMeta.showExcerptPublic !== false && post.excerpt?.trim() && (
          <p className="mt-1.5 text-xs text-neutral-600 leading-relaxed line-clamp-3">
            {post.excerpt}
          </p>
        )}
      </div>
    </Link>
  );
}
