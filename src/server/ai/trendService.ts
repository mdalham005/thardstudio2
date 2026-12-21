export interface TrendTopic {
  topic: string;
  source: string;
  isVerifiedTrend: boolean;
  trafficNote: string;
  relevanceScore: number;
  categoryHint: string;
  publishedAt?: string;
}

export interface TrendDiscoveryResult {
  trends: TrendTopic[];
  fetchedAt: string;
  verifiedCount: number;
  sourcesChecked: string[];
  errors: string[];
}

const CACHE_TTL_MS = 30 * 60_000;
let cachedResult: { timestamp: number; data: TrendDiscoveryResult } | null = null;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function scoreTopicRelevance(title: string, siteKeywords: string[]): {
  score: number;
  categoryHint: string;
} {
  const lower = title.toLowerCase();
  let score = 52;
  let categoryHint = 'Industry Trend';

  const techTerms = [
    'app', 'mobile', 'android', 'ios', 'ai', 'productivity', 'design', 'ui', 'ux',
    'software', 'focus', 'habit', 'wellness', 'sleep', 'budget', 'finance', 'notes',
    'privacy', 'security', 'google', 'apple', 'developer', 'launch', 'workflow', 'tool',
  ];
  for (const term of techTerms) {
    if (lower.includes(term)) {
      score += 6;
      if (['design', 'ui', 'ux'].includes(term)) categoryHint = 'Product Design';
      else if (['habit', 'focus', 'wellness', 'sleep', 'notes', 'budget'].includes(term)) categoryHint = 'Daily Productivity';
      else if (['android', 'ios', 'mobile', 'developer', 'app'].includes(term)) categoryHint = 'Mobile Engineering';
      else if (['privacy', 'security'].includes(term)) categoryHint = 'Privacy & Security';
    }
  }
  for (const kw of siteKeywords) {
    const clean = kw.toLowerCase().trim();
    if (clean.length >= 3 && lower.includes(clean)) {
      score += 14;
    }
  }
  return { score: Math.min(98, score), categoryHint };
}

async function fetchGoogleTrendsRss(siteKeywords: string[]): Promise<{
  items: TrendTopic[];
  error?: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch('https://trends.google.com/trending/rss?geo=US', {
      signal: controller.signal,
      headers: { 'User-Agent': 'ThardStudio-SEO-Monitor/1.0' },
    });
    if (!res.ok) {
      return { items: [], error: `Google Trends RSS returned HTTP ${res.status}` };
    }
    const xml = await res.text();
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
    const topics: TrendTopic[] = [];
    for (const block of itemMatches.slice(0, 20)) {
      const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(block);
      const trafficMatch = /<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/i.exec(block);
      const pubDateMatch = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(block);
      const topic = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
      if (!topic) continue;
      const { score, categoryHint } = scoreTopicRelevance(topic, siteKeywords);
      topics.push({
        topic,
        source: 'Google Trends RSS (US)',
        isVerifiedTrend: true,
        trafficNote: trafficMatch ? decodeXmlEntities(trafficMatch[1]) : 'Trending search query',
        relevanceScore: score,
        categoryHint,
        publishedAt: pubDateMatch ? decodeXmlEntities(pubDateMatch[1]) : undefined,
      });
    }
    return { items: topics };
  } catch (err) {
    return {
      items: [],
      error: `Google Trends RSS unavailable (${err instanceof Error ? err.message : 'network error'})`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchHackerNewsTrends(siteKeywords: string[]): Promise<{
  items: TrendTopic[];
  error?: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
      signal: controller.signal,
    });
    if (!res.ok) {
      return { items: [], error: `Hacker News API returned HTTP ${res.status}` };
    }
    const ids = (await res.json()) as number[];
    const topIds = Array.isArray(ids) ? ids.slice(0, 14) : [];
    const details = await Promise.all(
      topIds.map(async (id) => {
        const c = new AbortController();
        const t = setTimeout(() => c.abort(), 3000);
        try {
          const itemRes = await fetch(
            `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
            { signal: c.signal },
          );
          if (!itemRes.ok) return null;
          return (await itemRes.json()) as { title?: string; score?: number; time?: number } | null;
        } catch {
          return null;
        } finally {
          clearTimeout(t);
        }
      }),
    );

    const topics: TrendTopic[] = [];
    for (const item of details) {
      if (!item?.title) continue;
      const { score, categoryHint } = scoreTopicRelevance(item.title, siteKeywords);
      topics.push({
        topic: item.title.trim(),
        source: 'Hacker News Top Stories',
        isVerifiedTrend: true,
        trafficNote: `${item.score || 0} community points`,
        relevanceScore: Math.min(99, score + (item.score && item.score > 150 ? 8 : 0)),
        categoryHint,
        publishedAt: item.time ? new Date(item.time * 1000).toISOString() : undefined,
      });
    }
    return { items: topics };
  } catch (err) {
    return {
      items: [],
      error: `Hacker News feed unavailable (${err instanceof Error ? err.message : 'network error'})`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function discoverLiveTrends(
  siteKeywords: string[] = [],
  forceRefresh = false,
): Promise<TrendDiscoveryResult> {
  if (!forceRefresh && cachedResult && Date.now() - cachedResult.timestamp < CACHE_TTL_MS) {
    return cachedResult.data;
  }

  const [googleRes, hnRes] = await Promise.all([
    fetchGoogleTrendsRss(siteKeywords),
    fetchHackerNewsTrends(siteKeywords),
  ]);

  const combined = [...hnRes.items, ...googleRes.items];
  const deduped: TrendTopic[] = [];
  const seen = new Set<string>();

  for (const item of combined.sort((a, b) => b.relevanceScore - a.relevanceScore)) {
    const key = item.topic.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  const errors = [googleRes.error, hnRes.error].filter((e): e is string => Boolean(e));

  const data: TrendDiscoveryResult = {
    trends: deduped.slice(0, 30),
    fetchedAt: new Date().toISOString(),
    verifiedCount: deduped.length,
    sourcesChecked: ['Google Trends RSS (US)', 'Hacker News Top Stories'],
    errors,
  };

  cachedResult = { timestamp: Date.now(), data };
  return data;
}
