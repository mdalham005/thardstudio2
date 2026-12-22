import { and, desc, eq, lte, or } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore } from '../../db/mockStore.ts';
import { blogPosts, customPages } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import type { BacklinkCandidatePost } from '../../types/ai.ts';

interface RawPostCandidate {
  id: number;
  pageId: number | null;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  publishedAt: Date | string;
}

function tokenize(raw: string): Set<string> {
  const tokens = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return new Set(tokens);
}

export async function listRankedBacklinkCandidates(params: {
  topic?: string;
  category?: string;
  keywords?: string[];
  excludePostId?: number | null;
  excludeSlug?: string;
  limit?: number;
}): Promise<BacklinkCandidatePost[]> {
  const now = new Date();
  const nowTime = now.getTime();
  let rawPosts: RawPostCandidate[] = [];
  const pageSlugMap = new Map<number, string>();

  if (!isDbConfigured) {
    for (const pg of mockStore.customPages) {
      if (pg.status === 'published') pageSlugMap.set(pg.id, pg.slug);
    }
    rawPosts = mockStore.blogPosts
      .filter(
        (p) =>
          p.status === 'published' ||
          (p.status === 'scheduled' && new Date(p.publishedAt).getTime() <= nowTime),
      )
      .map((p) => ({
        id: p.id,
        pageId: p.pageId ?? null,
        title: p.title,
        slug: p.slug,
        category: p.category || 'Guides',
        excerpt: p.excerpt || '',
        publishedAt: p.publishedAt,
      }));
  } else {
    await ensureSeeded();
    const [pageRows, postRows] = await Promise.all([
      db
        .select({ id: customPages.id, slug: customPages.slug })
        .from(customPages)
        .where(eq(customPages.status, 'published')),
      db
        .select({
          id: blogPosts.id,
          pageId: blogPosts.pageId,
          title: blogPosts.title,
          slug: blogPosts.slug,
          category: blogPosts.category,
          excerpt: blogPosts.excerpt,
          publishedAt: blogPosts.publishedAt,
        })
        .from(blogPosts)
        .where(
          or(
            eq(blogPosts.status, 'published'),
            and(eq(blogPosts.status, 'scheduled'), lte(blogPosts.publishedAt, now)),
          ),
        )
        .orderBy(desc(blogPosts.publishedAt))
        .limit(80),
    ]);
    for (const pg of pageRows) pageSlugMap.set(pg.id, pg.slug);
    rawPosts = postRows;
  }

  const queryTokens = tokenize(
    [params.topic || '', params.category || '', ...(params.keywords || [])].join(' '),
  );
  const targetCategory = (params.category || '').trim().toLowerCase();
  const cleanExcludeSlug = (params.excludeSlug || '').trim().toLowerCase();

  const scored: BacklinkCandidatePost[] = [];
  for (const post of rawPosts) {
    if (params.excludePostId && post.id === params.excludePostId) continue;
    if (cleanExcludeSlug && post.slug.toLowerCase() === cleanExcludeSlug) continue;
    if (post.pageId !== null && post.pageId !== undefined && !pageSlugMap.has(post.pageId)) {
      continue;
    }

    const parentSlug = post.pageId ? pageSlugMap.get(post.pageId) : undefined;
    const url = parentSlug ? `/${parentSlug}/${post.slug}` : `/blog/${post.slug}`;

    let score = 0;
    if (targetCategory && (post.category || '').toLowerCase() === targetCategory) {
      score += 4;
    }
    const postTokens = tokenize(`${post.title} ${post.category} ${post.excerpt}`);
    for (const tok of queryTokens) {
      if (postTokens.has(tok)) score += 2;
    }
    if (queryTokens.size === 0) score += 1;

    scored.push({
      id: post.id,
      title: post.title,
      slug: post.slug,
      category: post.category || 'Guides',
      url,
      relevanceScore: score,
    });
  }

  scored.sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));
  const limit = Math.max(1, Math.min(80, params.limit ?? 50));
  return scored.slice(0, limit);
}

export async function resolveRequestedBacklinks(params: {
  topic?: string;
  category?: string;
  keywords?: string[];
  excludePostId?: number | null;
  excludeSlug?: string;
  includeBacklinks?: boolean;
  backlinkMode?: 'auto' | 'manual';
  backlinkCount?: number;
  selectedPostIds?: number[];
}): Promise<BacklinkCandidatePost[]> {
  if (params.includeBacklinks === false) return [];

  const candidates = await listRankedBacklinkCandidates({
    topic: params.topic,
    category: params.category,
    keywords: params.keywords,
    excludePostId: params.excludePostId,
    excludeSlug: params.excludeSlug,
    limit: 80,
  });
  if (candidates.length === 0) return [];

  const count = Math.max(1, Math.min(8, Math.round(Number(params.backlinkCount) || 2)));
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const chosen: BacklinkCandidatePost[] = [];
  const chosenIds = new Set<number>();

  // Respect manually selected multiple posts first
  if (Array.isArray(params.selectedPostIds) && params.selectedPostIds.length > 0) {
    for (const id of params.selectedPostIds) {
      const match = byId.get(id);
      if (match && !chosenIds.has(match.id)) {
        chosen.push(match);
        chosenIds.add(match.id);
      }
    }
  }

  // If mode is auto (or manual didn't fill requested count when auto fallback allowed)
  if (params.backlinkMode !== 'manual' || chosen.length === 0) {
    for (const cand of candidates) {
      if (chosen.length >= count) break;
      if (!chosenIds.has(cand.id)) {
        chosen.push(cand);
        chosenIds.add(cand.id);
      }
    }
  }

  return chosen.slice(0, params.backlinkMode === 'manual' && chosen.length > 0 ? Math.max(count, chosen.length) : count);
}

const CONTEXTUAL_TEMPLATES = [
  (t: BacklinkCandidatePost) =>
    `For a deeper look at this workflow, explore our guide on [${t.title}](${t.url}).`,
  (t: BacklinkCandidatePost) =>
    `You can also pair this approach with our article [${t.title}](${t.url}).`,
  (t: BacklinkCandidatePost) =>
    `If you found these tips helpful, check out [${t.title}](${t.url}) for related strategies.`,
  (t: BacklinkCandidatePost) =>
    `To see how these ideas fit together in practice, read [${t.title}](${t.url}).`,
];

export function weaveMissingBacklinksIntoSections<T extends { heading: string; body: string }>(params: {
  sections: T[];
  conclusion?: string;
  targets: BacklinkCandidatePost[];
}): {
  sections: T[];
  conclusion: string;
  usedTargets: BacklinkCandidatePost[];
} {
  const targets = params.targets || [];
  if (targets.length === 0 || params.sections.length === 0) {
    return {
      sections: params.sections,
      conclusion: params.conclusion || '',
      usedTargets: [],
    };
  }

  const nextSections = params.sections.map((s) => ({ ...s }));
  let nextConclusion = params.conclusion || '';

  const combinedLower = () =>
    [
      ...nextSections.map((s) => s.body || ''),
      nextConclusion,
    ]
      .join('\n')
      .toLowerCase();

  const existingCombined = combinedLower();
  const missing: BacklinkCandidatePost[] = [];
  const alreadyPresent: BacklinkCandidatePost[] = [];

  for (const target of targets) {
    const urlLower = target.url.toLowerCase();
    const slugTail = `/${target.slug.toLowerCase()}`;
    if (existingCombined.includes(urlLower) || existingCombined.includes(slugTail)) {
      alreadyPresent.push(target);
    } else {
      missing.push(target);
    }
  }

  // Spread missing backlinks cleanly across body sections (starting from section index 0/1)
  const eligibleIndices = nextSections.map((_, idx) => idx);
  let remainingOverflow: BacklinkCandidatePost[] = [];

  missing.forEach((target, idx) => {
    if (idx < eligibleIndices.length) {
      // Spread across middle-to-end sections first, then section 0
      const targetSecIdx = eligibleIndices.length > 1
        ? (idx + 1) % eligibleIndices.length
        : eligibleIndices[0];
      const tpl = CONTEXTUAL_TEMPLATES[idx % CONTEXTUAL_TEMPLATES.length];
      const sentence = tpl(target);
      const currBody = (nextSections[targetSecIdx].body || '').trim();
      nextSections[targetSecIdx].body = currBody ? `${currBody}\n\n${sentence}` : sentence;
    } else {
      remainingOverflow.push(target);
    }
  });

  if (remainingOverflow.length > 0) {
    const listMd = [
      `**Related posts to explore next:**`,
      ...remainingOverflow.map((t) => `- [${t.title}](${t.url})`),
    ].join('\n');
    if (nextConclusion.trim()) {
      nextConclusion = `${nextConclusion.trim()}\n\n${listMd}`;
    } else {
      const lastIdx = nextSections.length - 1;
      const currLast = (nextSections[lastIdx].body || '').trim();
      nextSections[lastIdx].body = currLast ? `${currLast}\n\n${listMd}` : listMd;
    }
  }

  return {
    sections: nextSections,
    conclusion: nextConclusion,
    usedTargets: [...alreadyPresent, ...missing],
  };
}
