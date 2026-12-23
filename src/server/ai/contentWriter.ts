import { and, eq, lte, or } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import { apps, blogPosts } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import {
  DEFAULT_BLOCK_STYLE,
  DEFAULT_PAGE_STYLE,
  convertContentToDocument,
  createBlockId,
  extractPlainSummary,
  extractPostMeta,
  insertManagedAdBlocks,
  sanitizeAdUnitKey,
  serializePostDocument,
  type PostBlock,
  type PostDocumentV2,
  type PostFaqItem,
} from '../../lib/postBlocks.ts';
import type {
  AiTaskItem,
  BacklinkCandidatePost,
  GeneratedArticleSection,
  WriterSeoSuggestions,
} from '../../types/ai.ts';
import {
  resolveRequestedBacklinks,
  weaveMissingBacklinksIntoSections,
} from './blogBacklinks.ts';
import { sha256Hex } from './crypto.ts';
import {
  ensureSeoTagsRange,
  generateAiImageAltBatch,
} from './imageAltAndTagsService.ts';
import { logAiActivity, runAiTask } from './providers.ts';
import {
  createOrGetTask,
  getTaskWithCheckpoints,
  recordTaskError,
  saveCheckpoint,
  updateTask,
} from './taskManager.ts';

function slugify(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || `draft-${Date.now().toString(36)}`;
}

function safeParseJson<T>(raw: string): T | null {
  try {
    const clean = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(clean) as T;
  } catch {
    return null;
  }
}

export interface ArticleSectionPlan {
  key: string;
  label: string;
  kind: 'intro' | 'section' | 'conclusion' | 'faq' | 'custom';
  heading: string;
  enabled: boolean;
}

export interface OptimizePromptInput {
  topic: string;
  prompt: string;
  targetAudience?: string;
  tone?: string;
  category?: string;
  focusKeyword?: string;
  secondaryKeywords?: string[];
  articleLength?: 'short' | 'medium' | 'long';
  providerSlug?: string;
  model?: string;
  sections?: ArticleSectionPlan[];
  actorEmail?: string;
}

export async function optimizeWritingPrompt(input: OptimizePromptInput): Promise<{
  task: AiTaskItem;
  originalPrompt: string;
  optimizedPrompt: string;
  suggestedSections: ArticleSectionPlan[];
  usedAi: boolean;
  providerSlug: string;
  model: string;
  note?: string;
}> {
  const actorEmail = input.actorEmail || 'admin';
  const focusKw = (input.focusKeyword || input.topic).trim();
  const secondary = (input.secondaryKeywords || []).filter(Boolean).slice(0, 8);
  const lengthLabel =
    input.articleLength === 'short'
      ? '600–800 words'
      : input.articleLength === 'long'
        ? '1,500–2,000 words'
        : '1,000–1,300 words';

  const originalPrompt = input.prompt.trim() || `Write a helpful guide about ${input.topic}.`;
  const defaultSections: ArticleSectionPlan[] =
    input.sections && input.sections.length > 0
      ? input.sections
      : [
          { key: 'intro', label: 'Introduction', kind: 'intro', heading: '', enabled: true },
          {
            key: 'sec_1',
            label: 'Why It Matters',
            kind: 'section',
            heading: `Why ${focusKw} matters right now`,
            enabled: true,
          },
          {
            key: 'sec_2',
            label: 'Step-by-Step Guide',
            kind: 'section',
            heading: `Practical steps to apply ${focusKw}`,
            enabled: true,
          },
          {
            key: 'sec_3',
            label: 'Best Practices',
            kind: 'section',
            heading: 'Common mistakes and best practices',
            enabled: true,
          },
          { key: 'faq', label: 'FAQ Section', kind: 'faq', heading: 'Frequently Asked Questions', enabled: true },
          { key: 'conclusion', label: 'Conclusion & Takeaway', kind: 'conclusion', heading: 'Key takeaways', enabled: true },
        ];

  const deterministicOptimized = [
    `Write a structured, reader-first article for Thard Studio covering: "${input.topic}".`,
    `Audience: ${input.targetAudience || 'Mobile app users, makers, and productivity-minded readers'}.`,
    `Tone: ${input.tone || 'Clear, calm, practical, and authoritative without hype'}.`,
    `Target length: ${lengthLabel} (split strictly into the enabled sections only).`,
    `Primary focus keyword: "${focusKw}".${secondary.length ? ` Secondary terms: ${secondary.join(', ')}.` : ''}`,
    `User intent & instructions: ${originalPrompt}`,
    `Requirements: Use crisp paragraphs, scannable bullet points where helpful, zero fluff, zero invented statistics, and natural internal link opportunities to Thard Studio apps.`,
  ].join('\n');

  let optimizedPrompt = deterministicOptimized;
  let suggestedSections = defaultSections;
  let usedAi = false;
  let providerSlug = input.providerSlug || 'deterministic';
  let model = input.model || 'rule-based';
  let totalTokens = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let estimatedCostUsd = '0.000000';
  let note: string | undefined;

  const aiRes = await runAiTask({
    taskType: 'prompt_optimize',
    complexity: 'light',
    providerSlug: input.providerSlug,
    modelOverride: input.model,
    systemInstruction:
      'You are a senior content strategist and prompt engineer. Rewrite the user brief into a clear, token-efficient editorial writing prompt and propose concise article sections. Return strict JSON: {"optimizedPrompt": string, "headings": string[]}. Never invent metrics or guarantee rankings.',
    prompt: JSON.stringify({
      topic: input.topic,
      brief: originalPrompt,
      audience: input.targetAudience || 'General tech & mobile app readers',
      tone: input.tone || 'Practical, editorial, calm',
      length: lengthLabel,
      focusKeyword: focusKw,
      secondaryKeywords: secondary,
      category: input.category || 'Guides',
    }),
    expectJson: true,
    maxOutputTokens: 700,
    contentHash: sha256Hex(`opt|${input.topic}|${originalPrompt}|${focusKw}|${lengthLabel}`),
  });

  if (aiRes.ok) {
    usedAi = true;
    providerSlug = aiRes.providerSlug;
    model = aiRes.model;
    totalTokens = aiRes.totalTokens;
    promptTokens = aiRes.promptTokens;
    completionTokens = aiRes.completionTokens;
    estimatedCostUsd = aiRes.estimatedCostUsd;

    const parsed = safeParseJson<{ optimizedPrompt?: string; headings?: string[] }>(aiRes.text);
    if (parsed?.optimizedPrompt && parsed.optimizedPrompt.trim().length > 25) {
      optimizedPrompt = parsed.optimizedPrompt.trim();
    }
    if (!input.sections?.length && Array.isArray(parsed?.headings) && parsed.headings.length >= 2) {
      const dynamicMid: ArticleSectionPlan[] = parsed.headings
        .filter((h) => typeof h === 'string' && h.trim())
        .slice(0, 5)
        .map((heading, idx) => ({
          key: `sec_${idx + 1}`,
          label: heading.trim().slice(0, 40),
          kind: 'section',
          heading: heading.trim(),
          enabled: true,
        }));
      suggestedSections = [
        { key: 'intro', label: 'Introduction', kind: 'intro', heading: '', enabled: true },
        ...dynamicMid,
        { key: 'faq', label: 'FAQ Section', kind: 'faq', heading: 'Frequently Asked Questions', enabled: true },
        { key: 'conclusion', label: 'Conclusion & Takeaway', kind: 'conclusion', heading: 'Key takeaways', enabled: true },
      ];
    }
  } else {
    note = 'No live AI provider key available — built a structured prompt locally with 0 tokens.';
  }

  const enabledKeys = suggestedSections.filter((s) => s.enabled).map((s) => s.key);
  const { task } = await createOrGetTask({
    taskKey: `article_${slugify(input.topic)}`,
    taskType: 'blog_article',
    title: `Write Draft: ${input.topic}`.slice(0, 120),
    originalPrompt,
    optimizedPrompt,
    selectedProviderSlug: input.providerSlug || (usedAi ? providerSlug : 'gemini'),
    selectedModel: input.model || (usedAi ? model : 'gemini-helium'),
    remainingSteps: [...enabledKeys, 'seo_meta'],
    configJson: {
      topic: input.topic,
      category: input.category || 'Guides',
      focusKeyword: focusKw,
      secondaryKeywords: secondary,
      targetAudience: input.targetAudience || '',
      tone: input.tone || 'Clear and practical',
      articleLength: input.articleLength || 'medium',
      sections: suggestedSections,
    },
    status: 'awaiting_approval',
    actorEmail,
  });

  await updateTask(task.id, {
    totalPromptTokens: promptTokens,
    totalCompletionTokens: completionTokens,
    totalTokens,
    estimatedCostUsd,
    outputJson: {
      optimizedPrompt,
      suggestedSections,
      usedAi,
    },
  });

  await logAiActivity({
    actorEmail,
    action: 'WRITER_PROMPT_OPTIMIZED',
    taskType: 'prompt_optimize',
    summary: `Prepared optimized prompt for "${input.topic}" awaiting admin approval.`,
    tokensUsed: totalTokens,
  });

  const fresh = await getTaskWithCheckpoints(task.id);
  return {
    task: fresh?.task || task,
    originalPrompt,
    optimizedPrompt,
    suggestedSections,
    usedAi,
    providerSlug,
    model,
    note,
  };
}

function buildDeterministicSection(
  topic: string,
  focusKeyword: string,
  section: ArticleSectionPlan,
): GeneratedArticleSection {
  if (section.kind === 'intro') {
    return {
      key: section.key,
      label: section.label,
      kind: 'intro',
      heading: '',
      body: `${topic} plays a practical role in helping people stay consistent, focused, and organized on mobile and web. In this guide, we break down ${focusKeyword} into clear steps you can apply right away without unnecessary complexity.`,
      hidden: false,
    };
  }
  if (section.kind === 'faq') {
    return {
      key: section.key,
      label: section.label,
      kind: 'faq',
      heading: section.heading || 'Frequently Asked Questions',
      body: '',
      hidden: false,
      faqs: [
        {
          question: `What is the best way to start with ${focusKeyword}?`,
          answer: `Start small with one repeatable daily habit, keep your setup lightweight, and review progress weekly rather than over-optimizing on day one.`,
        },
        {
          question: `How can I avoid common mistakes around ${focusKeyword}?`,
          answer: `Focus on clarity over feature bloat. Track only the signals that change your behavior and remove friction from the primary workflow.`,
        },
      ],
    };
  }
  if (section.kind === 'conclusion') {
    return {
      key: section.key,
      label: section.label,
      kind: 'conclusion',
      heading: section.heading || 'Key takeaways',
      body: `Building better routines with ${focusKeyword} comes down to simple tools, thoughtful defaults, and consistent iteration. Start with the smallest step from this guide today and refine your approach as you go.`,
      hidden: false,
    };
  }
  return {
    key: section.key,
    label: section.label,
    kind: section.kind,
    heading: section.heading || section.label,
    body: `When working on ${focusKeyword}, prioritize clarity, speed, and real-world usefulness.\n\n- Keep each step easy to execute in under two minutes.\n- Remove distractions and unnecessary settings that slow down daily use.\n- Review what worked each week and adjust your workflow incrementally.`,
    hidden: false,
  };
}

export interface WriterAdSettings {
  showAds?: boolean;
  showAutoAds?: boolean;
  adSlotCount?: number;
  adUnitKey?: string;
}

export interface WriterAdSummary {
  showAds: boolean;
  showAutoAds: boolean;
  insertedSlots: number;
  adUnitKey: string;
}

export interface WriterBacklinkSettings {
  includeBacklinks?: boolean;
  backlinkCount?: number;
  backlinkMode?: 'auto' | 'manual';
  selectedPostIds?: number[];
}

export interface WriterBacklinkSummary {
  enabled: boolean;
  insertedCount: number;
  links: Array<{ title: string; url: string }>;
}

function buildPostDocumentFromSections(params: {
  sections: GeneratedArticleSection[];
  seo: WriterSeoSuggestions;
  originalPrompt: string;
  optimizedPrompt: string;
  adSettings?: WriterAdSettings;
}): { doc: PostDocumentV2; adSummary: WriterAdSummary } {
  const rawBlocks: PostBlock[] = [];
  for (const sec of params.sections) {
    if (sec.kind === 'faq') {
      continue; // FAQs are stored in meta.faqs so JSON-LD + public FAQ accordion stay synced
    }
    rawBlocks.push({
      id: createBlockId(),
      type: 'text',
      heading: sec.heading || '',
      headingSize: sec.kind === 'intro' ? 'sm' : 'md',
      body: sec.body || '',
      fontSize: 'base',
      style: { ...DEFAULT_BLOCK_STYLE },
      hidden: Boolean(sec.hidden),
    });
  }

  const showAds = params.adSettings?.showAds !== false;
  const showAutoAds = showAds && params.adSettings?.showAutoAds !== false;
  const requestedSlots = showAds ? Math.max(0, Math.min(3, Math.floor(Number(params.adSettings?.adSlotCount) || 0))) : 0;
  const cleanAdKey = sanitizeAdUnitKey(params.adSettings?.adUnitKey);

  const inserted = insertManagedAdBlocks(rawBlocks, {
    adUnitKey: cleanAdKey,
    adSlotCount: requestedSlots,
  });

  const doc: PostDocumentV2 = {
    version: 2,
    pageStyle: { ...DEFAULT_PAGE_STYLE },
    meta: {
      coverAlt: params.seo.coverAlt || '',
      labels: params.seo.tags.slice(0, 12),
      seoTags: params.seo.tags.slice(0, 25),
      canonicalUrl: '',
      noIndex: false,
      showLabelsPublic: false,
      showExcerptPublic: true,
      showAuthorPublic: false,
      metaTitle: params.seo.metaTitle,
      focusKeyword: params.seo.focusKeyword,
      secondaryKeywords: params.seo.secondaryKeywords,
      ogTitle: params.seo.seoTitle,
      ogDescription: params.seo.metaDescription,
      faqs: params.seo.faqs,
      showFaqsPublic: true,
      showAds,
      showAutoAds,
      originalPrompt: params.originalPrompt,
      optimizedPrompt: params.optimizedPrompt,
    },
    blocks: inserted.blocks,
  };

  return {
    doc,
    adSummary: {
      showAds,
      showAutoAds,
      insertedSlots: inserted.insertedCount,
      adUnitKey: inserted.adUnitKey,
    },
  };
}

export async function generateArticleWithCheckpoints(input: {
  taskId: number;
  approved: boolean;
  optimizedPrompt?: string;
  sections?: ArticleSectionPlan[];
  providerSlug?: string;
  model?: string;
  adSettings?: WriterAdSettings;
  backlinkSettings?: WriterBacklinkSettings;
  actorUserId?: number | null;
  actorName?: string;
  actorEmail?: string;
}): Promise<{
  task: AiTaskItem;
  sections: GeneratedArticleSection[];
  seo: WriterSeoSuggestions;
  draftPostId: number;
  usedAi: boolean;
  resumedFromCheckpoint: boolean;
  adSummary: WriterAdSummary;
  backlinkSummary: WriterBacklinkSummary;
}> {
  if (!input.approved) {
    throw new Error('Explicit prompt approval is required before generating the full article.');
  }

  const record = await getTaskWithCheckpoints(input.taskId);
  if (!record) {
    throw new Error('AI writing task not found.');
  }

  const { task, checkpoints } = record;
  const actorEmail = input.actorEmail || task.actorEmail || 'admin';
  const cfg = task.configJson as {
    topic?: string;
    category?: string;
    focusKeyword?: string;
    secondaryKeywords?: string[];
    tone?: string;
    articleLength?: string;
    sections?: ArticleSectionPlan[];
  };

  const topic = cfg.topic || task.title.replace(/^Write Draft:\s*/i, '');
  const focusKeyword = (cfg.focusKeyword || topic).trim();
  const secondaryKeywords = Array.isArray(cfg.secondaryKeywords) ? cfg.secondaryKeywords : [];
  const category = cfg.category || 'Guides';
  const approvedPrompt = (input.optimizedPrompt || task.optimizedPrompt || task.originalPrompt).trim();
  const rawSections =
    input.sections && input.sections.length > 0
      ? input.sections
      : Array.isArray(cfg.sections)
        ? cfg.sections
        : [];
  // TOKEN-SAVING RULE: strictly generate ONLY enabled sections
  const enabledSections = rawSections.filter((s) => s.enabled);
  if (enabledSections.length === 0) {
    throw new Error('Select at least one enabled section before generating.');
  }

  const preferredProvider = input.providerSlug || task.selectedProviderSlug || 'gemini';
  const preferredModel = input.model || task.selectedModel;

  // Recover any completed sections from checkpoints
  const cpMap = new Map<string, Record<string, unknown>>();
  for (const cp of checkpoints) {
    cpMap.set(cp.stepKey, cp.contentJson);
  }
  const resumedFromCheckpoint = cpMap.size > 0;

  await updateTask(task.id, {
    status: 'running',
    optimizedPrompt: approvedPrompt,
    selectedProviderSlug: preferredProvider,
    selectedModel: preferredModel,
    configJson: { ...cfg, sections: rawSections },
  });

  const backlinkTargets: BacklinkCandidatePost[] =
    input.backlinkSettings?.includeBacklinks === false
      ? []
      : await resolveRequestedBacklinks({
          topic,
          category,
          keywords: [focusKeyword, ...secondaryKeywords],
          excludePostId: task.draftPostId ?? null,
          includeBacklinks: true,
          backlinkMode: input.backlinkSettings?.backlinkMode || 'auto',
          backlinkCount: input.backlinkSettings?.backlinkCount || 2,
          selectedPostIds: input.backlinkSettings?.selectedPostIds || [],
        });

  const bodySectionKeys = enabledSections
    .filter((s) => s.kind === 'section' || s.kind === 'custom')
    .map((s) => s.key);

  const generatedSections: GeneratedArticleSection[] = [];
  const completedSteps = new Set<string>(task.completedStepsJson || []);
  let totalPromptTokens = task.totalPromptTokens || 0;
  let totalCompletionTokens = task.totalCompletionTokens || 0;
  let totalTokens = task.totalTokens || 0;
  let totalCostUsd = Number(task.estimatedCostUsd || 0) || 0;
  let usedAi = false;
  let lastProviderSlug = preferredProvider;
  let lastModel = preferredModel;

  for (const sec of enabledSections) {
    const existingCp = cpMap.get(sec.key);
    if (existingCp && existingCp['section']) {
      generatedSections.push(existingCp['section'] as GeneratedArticleSection);
      completedSteps.add(sec.key);
      continue;
    }

    // Check if task was paused or cancelled mid-run
    const latestState = await getTaskWithCheckpoints(task.id);
    if (latestState && (latestState.task.status === 'paused' || latestState.task.status === 'cancelled')) {
      return {
        task: latestState.task,
        sections: generatedSections,
        seo: await generateSeoAssist({
          title: topic,
          excerpt: generatedSections[0]?.body?.slice(0, 155) || topic,
          contentText: generatedSections.map((s) => `${s.heading} ${s.body}`).join('\n'),
          focusKeyword,
          secondaryKeywords,
          useAi: false,
        }),
        draftPostId: latestState.task.draftPostId || 0,
        usedAi,
        resumedFromCheckpoint,
        adSummary: {
          showAds: input.adSettings?.showAds !== false,
          showAutoAds: input.adSettings?.showAds !== false && input.adSettings?.showAutoAds !== false,
          insertedSlots: 0,
          adUnitKey: sanitizeAdUnitKey(input.adSettings?.adUnitKey),
        },
        backlinkSummary: {
          enabled: input.backlinkSettings?.includeBacklinks !== false,
          insertedCount: 0,
          links: [],
        },
      };
    }

    const remaining = enabledSections
      .map((s) => s.key)
      .filter((k) => !completedSteps.has(k));

    await updateTask(task.id, {
      currentStep: sec.key,
      remainingStepsJson: [...remaining, 'seo_meta'],
    });

    const secSystem =
      sec.kind === 'faq'
        ? 'You write concise, accurate FAQ entries for a tech & mobile app blog. Return strict JSON: {"heading": string, "faqs": [{"question": string, "answer": string}]} with 3–4 helpful Q&As. No hype, no invented stats.'
        : 'You write clear, engaging, human-sounding blog sections in Markdown (paragraphs and optional bullet lists, no H1). Return strict JSON: {"heading": string, "body": string}. Do not repeat the article title.';

    const bodyIdx = bodySectionKeys.indexOf(sec.key);
    const assignedBacklinks =
      bodyIdx >= 0 && backlinkTargets.length > 0
        ? backlinkTargets.filter((_, bIdx) => bIdx % Math.max(1, bodySectionKeys.length) === bodyIdx)
        : [];
    const backlinkInstruction =
      assignedBacklinks.length > 0
        ? `Naturally include Markdown internal link(s) back to these existing related blog post(s): ${assignedBacklinks
            .map((b) => `[${b.title}](${b.url})`)
            .join(', ')}.`
        : '';

    const secPrompt = [
      `Approved editorial brief:\n${approvedPrompt.slice(0, 2200)}`,
      `Article topic: ${topic}`,
      `Focus keyword: ${focusKeyword}`,
      `Write ONLY this single section: "${sec.label}" (kind: ${sec.kind}, suggested heading: "${sec.heading || sec.label}").`,
      sec.kind === 'intro' ? 'Keep heading empty ("") and write a crisp 2-paragraph opening hook.' : '',
      sec.kind === 'conclusion' ? 'Write a concise takeaway paragraph plus a subtle next-step note.' : '',
      backlinkInstruction,
      `Keep it concise and token-efficient.`,
    ]
      .filter(Boolean)
      .join('\n');

    const aiRes = await runAiTask({
      taskType: 'blog_draft',
      complexity: 'standard',
      providerSlug: preferredProvider,
      modelOverride: preferredModel || undefined,
      systemInstruction: secSystem,
      prompt: secPrompt,
      expectJson: true,
      maxOutputTokens: 650,
      contentHash: sha256Hex(`sec|${task.id}|${sec.key}|${approvedPrompt}`),
    });

    let sectionData: GeneratedArticleSection;
    if (aiRes.ok) {
      usedAi = true;
      lastProviderSlug = aiRes.providerSlug;
      lastModel = aiRes.model;
      totalPromptTokens += aiRes.promptTokens;
      totalCompletionTokens += aiRes.completionTokens;
      totalTokens += aiRes.totalTokens;
      totalCostUsd += Number(aiRes.estimatedCostUsd || 0) || 0;

      const parsed = safeParseJson<{
        heading?: string;
        body?: string;
        faqs?: Array<{ question: string; answer: string }>;
      }>(aiRes.text);

      if (sec.kind === 'faq') {
        const faqs = Array.isArray(parsed?.faqs)
          ? parsed.faqs
              .filter((f) => f && f.question && f.answer)
              .map((f) => ({
                question: String(f.question).trim().slice(0, 220),
                answer: String(f.answer).trim().slice(0, 600),
              }))
              .slice(0, 5)
          : [];
        sectionData = {
          key: sec.key,
          label: sec.label,
          kind: 'faq',
          heading: parsed?.heading?.trim() || sec.heading || 'Frequently Asked Questions',
          body: '',
          hidden: false,
          faqs: faqs.length > 0 ? faqs : buildDeterministicSection(topic, focusKeyword, sec).faqs,
        };
      } else {
        sectionData = {
          key: sec.key,
          label: sec.label,
          kind: sec.kind,
          heading:
            sec.kind === 'intro'
              ? ''
              : parsed?.heading?.trim() || sec.heading || sec.label,
          body: parsed?.body?.trim() || aiRes.text.trim(),
          hidden: false,
        };
      }
    } else {
      await recordTaskError({
        taskId: task.id,
        stepKey: sec.key,
        providerSlug: preferredProvider,
        model: preferredModel || 'default',
        message: aiRes.error || 'AI provider unavailable — used structured fallback',
      });
      sectionData = buildDeterministicSection(topic, focusKeyword, sec);
    }

    generatedSections.push(sectionData);
    completedSteps.add(sec.key);

    await saveCheckpoint({
      taskId: task.id,
      stepKey: sec.key,
      providerSlug: lastProviderSlug,
      model: lastModel,
      contentJson: { section: sectionData },
      tokensUsed: aiRes.ok ? aiRes.totalTokens : 0,
    });

    await updateTask(task.id, {
      currentProviderSlug: lastProviderSlug,
      currentModel: lastModel,
      completedStepsJson: Array.from(completedSteps),
      remainingStepsJson: enabledSections
        .map((s) => s.key)
        .filter((k) => !completedSteps.has(k)),
      totalPromptTokens,
      totalCompletionTokens,
      totalTokens,
      estimatedCostUsd: totalCostUsd.toFixed(6),
      outputJson: {
        ...(task.outputJson || {}),
        sections: generatedSections,
      },
    });
  }

  // Guarantee every requested backlink to existing related posts is present across sections
  let appliedBacklinks: BacklinkCandidatePost[] = [];
  if (input.backlinkSettings?.includeBacklinks !== false && backlinkTargets.length > 0) {
    const eligibleIndices = generatedSections
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => !s.hidden && (s.kind === 'section' || s.kind === 'custom'))
      .map(({ idx }) => idx);
    const conclusionIdx = generatedSections.findIndex((s) => !s.hidden && s.kind === 'conclusion');
    const targetIndices =
      eligibleIndices.length > 0
        ? eligibleIndices
        : generatedSections
            .map((s, idx) => ({ s, idx }))
            .filter(({ s }) => !s.hidden && s.kind !== 'faq')
            .map(({ idx }) => idx);

    if (targetIndices.length > 0) {
      const woven = weaveMissingBacklinksIntoSections({
        sections: targetIndices.map((idx) => generatedSections[idx]),
        conclusion: conclusionIdx >= 0 ? generatedSections[conclusionIdx].body : '',
        targets: backlinkTargets,
      });
      targetIndices.forEach((secIdx, i) => {
        generatedSections[secIdx] = woven.sections[i];
      });
      if (conclusionIdx >= 0 && woven.conclusion) {
        generatedSections[conclusionIdx] = {
          ...generatedSections[conclusionIdx],
          body: woven.conclusion,
        };
      }
      appliedBacklinks = woven.usedTargets;
    }
  }

  // Generate SEO metadata (reuses checkpoint if present)
  const faqSection = generatedSections.find((s) => s.kind === 'faq' && !s.hidden);
  const plainBody = generatedSections
    .filter((s) => !s.hidden && s.kind !== 'faq')
    .map((s) => `${s.heading} ${s.body}`)
    .join('\n\n');
  const introText = generatedSections.find((s) => s.kind === 'intro' && !s.hidden)?.body || plainBody;

  const seo = await generateSeoAssist({
    title: topic,
    excerpt: introText.slice(0, 155),
    contentText: plainBody,
    focusKeyword,
    secondaryKeywords,
    existingFaqs: faqSection?.faqs || [],
    useAi: usedAi,
    providerSlug: preferredProvider,
  });

  if (appliedBacklinks.length > 0) {
    const existingUrls = new Set(seo.internalLinks.map((l) => l.url));
    const backlinkEntries = appliedBacklinks
      .filter((b) => !existingUrls.has(b.url))
      .map((b) => ({
        title: b.title,
        url: b.url,
        reason: `Backlink to related ${b.category} post`,
      }));
    seo.internalLinks = [...backlinkEntries, ...seo.internalLinks].slice(0, 8);
  }

  if (faqSection?.faqs?.length && seo.faqs.length === 0) {
    seo.faqs = faqSection.faqs;
  }

  completedSteps.add('seo_meta');

  // Create or update DRAFT blog post (NEVER auto-publish)
  const { doc, adSummary } = buildPostDocumentFromSections({
    sections: generatedSections,
    seo,
    originalPrompt: task.originalPrompt,
    optimizedPrompt: approvedPrompt,
    adSettings: input.adSettings,
  });
  const serializedContent = serializePostDocument(doc);
  const excerpt = introText.replace(/\s+/g, ' ').trim().slice(0, 180) || topic;
  const coverImage = '/src/assets/images/blog_habit_design_1797594592921.jpg';
  const baseSlug = slugify(seo.slug || topic);

  let draftPostId = task.draftPostId || 0;
  if (!isDbConfigured) {
    const existingPost = draftPostId
      ? mockStore.blogPosts.find((p) => p.id === draftPostId)
      : undefined;
    if (existingPost) {
      existingPost.title = topic;
      existingPost.category = category;
      existingPost.excerpt = excerpt;
      existingPost.content = serializedContent;
      existingPost.seoTitle = seo.seoTitle;
      existingPost.seoDescription = seo.metaDescription;
      existingPost.status = 'draft';
      existingPost.updatedAt = new Date();
    } else {
      const slugTaken = mockStore.blogPosts.some((p) => p.slug === baseSlug);
      const uniqueSlug = slugTaken ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;
      const newPost = {
        id: nextMockId(),
        pageId: null,
        linkedAppId: null,
        title: topic,
        slug: uniqueSlug,
        category,
        excerpt,
        content: serializedContent,
        coverImage,
        authorName: input.actorName || 'Thard Studio Team',
        authorAvatar: null,
        seoTitle: seo.seoTitle,
        seoDescription: seo.metaDescription,
        status: 'draft' as const,
        publishedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.blogPosts.unshift(newPost);
      draftPostId = newPost.id;
    }
  } else {
    await ensureSeeded();
    if (draftPostId) {
      await db
        .update(blogPosts)
        .set({
          title: topic,
          category,
          excerpt,
          content: serializedContent,
          seoTitle: seo.seoTitle,
          seoDescription: seo.metaDescription,
          status: 'draft',
          updatedAt: new Date(),
        })
        .where(eq(blogPosts.id, draftPostId));
    } else {
      const existingSlug = await db
        .select({ id: blogPosts.id })
        .from(blogPosts)
        .where(eq(blogPosts.slug, baseSlug))
        .limit(1);
      const uniqueSlug = existingSlug.length
        ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
        : baseSlug;
      const [inserted] = await db
        .insert(blogPosts)
        .values({
          pageId: null,
          linkedAppId: null,
          title: topic,
          slug: uniqueSlug,
          category,
          excerpt,
          content: serializedContent,
          coverImage,
          authorName: input.actorName || 'Thard Studio Team',
          authorAvatar: null,
          seoTitle: seo.seoTitle,
          seoDescription: seo.metaDescription,
          status: 'draft',
          publishedAt: new Date(),
        })
        .returning({ id: blogPosts.id });
      draftPostId = inserted.id;
    }
  }

  const finalTask = await updateTask(task.id, {
    status: 'completed',
    currentStep: '',
    remainingStepsJson: [],
    completedStepsJson: Array.from(completedSteps),
    draftPostId,
    outputJson: {
      sections: generatedSections,
      seo,
      draftPostId,
      usedAi,
      adSummary,
    },
  });

  const backlinkSummary: WriterBacklinkSummary = {
    enabled: input.backlinkSettings?.includeBacklinks !== false,
    insertedCount: appliedBacklinks.length,
    links: appliedBacklinks.map((b) => ({ title: b.title, url: b.url })),
  };

  await logAiActivity({
    actorUserId: input.actorUserId ?? null,
    actorEmail,
    action: 'WRITER_DRAFT_GENERATED',
    taskType: 'blog_draft',
    summary: `Saved draft "${topic}" (#${draftPostId}) with ${generatedSections.length} sections, backlinks=${backlinkSummary.insertedCount}, ads=${adSummary.showAds ? 'on' : 'off'}, autoAds=${adSummary.showAutoAds ? 'on' : 'off'}, inlineSlots=${adSummary.insertedSlots} (strictly draft, not published).`,
    tokensUsed: totalTokens,
  });

  return {
    task: finalTask || task,
    sections: generatedSections,
    seo,
    draftPostId,
    usedAi,
    resumedFromCheckpoint,
    adSummary,
    backlinkSummary,
  };
}

export async function runSectionAction(input: {
  action: 'regenerate' | 'improve' | 'expand' | 'shorten' | 'rewrite';
  topic: string;
  section: GeneratedArticleSection;
  instruction?: string;
  providerSlug?: string;
  actorEmail?: string;
}): Promise<{ section: GeneratedArticleSection; usedAi: boolean; tokensUsed: number }> {
  const actorEmail = input.actorEmail || 'admin';
  const promptMap: Record<typeof input.action, string> = {
    regenerate: 'Write a fresh, engaging replacement for this section with a sharper angle.',
    improve: 'Improve clarity, readability, scannability, and flow while preserving core meaning.',
    expand: 'Expand this section with concrete practical steps and examples (roughly 1.5x length).',
    shorten: 'Tighten this section by ~40% while keeping the key insights intact.',
    rewrite: 'Rewrite this section in a crisp, natural editorial voice.',
  };

  const aiRes = await runAiTask({
    taskType: 'section_action',
    complexity: 'light',
    providerSlug: input.providerSlug,
    systemInstruction:
      input.section.kind === 'faq'
        ? 'Edit this FAQ section. Return strict JSON: {"heading": string, "faqs": [{"question": string, "answer": string}]}.'
        : 'Edit only the provided blog section. Return strict JSON: {"heading": string, "body": string}. Keep Markdown clean without H1.',
    prompt: [
      `Article topic: ${input.topic}`,
      `Action: ${promptMap[input.action]}`,
      input.instruction ? `Extra guidance: ${input.instruction}` : '',
      `Current heading: ${input.section.heading}`,
      input.section.kind === 'faq'
        ? `Current FAQs: ${JSON.stringify(input.section.faqs || [])}`
        : `Current body:\n${input.section.body}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    expectJson: true,
    bypassCache: true,
    maxOutputTokens: 600,
  });

  if (aiRes.ok) {
    const parsed = safeParseJson<{
      heading?: string;
      body?: string;
      faqs?: Array<{ question: string; answer: string }>;
    }>(aiRes.text);
    await logAiActivity({
      actorEmail,
      action: `WRITER_SECTION_${input.action.toUpperCase()}`,
      taskType: 'section_action',
      summary: `Applied "${input.action}" to section "${input.section.label}".`,
      tokensUsed: aiRes.totalTokens,
    });
    if (input.section.kind === 'faq') {
      return {
        section: {
          ...input.section,
          heading: parsed?.heading?.trim() || input.section.heading,
          faqs:
            Array.isArray(parsed?.faqs) && parsed.faqs.length > 0
              ? parsed.faqs.slice(0, 6)
              : input.section.faqs,
        },
        usedAi: true,
        tokensUsed: aiRes.totalTokens,
      };
    }
    return {
      section: {
        ...input.section,
        heading:
          input.section.kind === 'intro'
            ? ''
            : parsed?.heading?.trim() || input.section.heading,
        body: parsed?.body?.trim() || aiRes.text.trim(),
      },
      usedAi: true,
      tokensUsed: aiRes.totalTokens,
    };
  }

  // Deterministic fallback when no live AI key is active
  let fallbackBody = input.section.body;
  if (input.action === 'shorten') {
    const sentences = fallbackBody.split(/(?<=[.!?])\s+/);
    fallbackBody = sentences.slice(0, Math.max(1, Math.ceil(sentences.length * 0.6))).join(' ');
  } else if (input.action === 'expand') {
    fallbackBody = `${fallbackBody}\n\nPractical tip: Start with a small, measurable test on your own workflow and refine after seven days of real use.`;
  } else if (input.action === 'improve' || input.action === 'rewrite') {
    fallbackBody = fallbackBody.replace(/\s{2,}/g, ' ').trim();
  }

  return {
    section: { ...input.section, body: fallbackBody },
    usedAi: false,
    tokensUsed: 0,
  };
}

export async function generateSeoAssist(input: {
  title: string;
  excerpt?: string;
  contentText?: string;
  focusKeyword?: string;
  secondaryKeywords?: string[];
  existingFaqs?: PostFaqItem[];
  useAi?: boolean;
  providerSlug?: string;
  actorEmail?: string;
}): Promise<WriterSeoSuggestions> {
  const allApps = !isDbConfigured
    ? mockStore.apps.filter((a) => a.visible)
    : await (ensureSeeded(), db.select().from(apps).where(eq(apps.visible, true)));
  const now = new Date();
  const nowTime = now.getTime();
  const allPosts = !isDbConfigured
    ? mockStore.blogPosts.filter(
        (p) =>
          p.status === 'published' ||
          (p.status === 'scheduled' && new Date(p.publishedAt).getTime() <= nowTime),
      )
    : await db
        .select()
        .from(blogPosts)
        .where(
          or(
            eq(blogPosts.status, 'published'),
            and(eq(blogPosts.status, 'scheduled'), lte(blogPosts.publishedAt, now)),
          ),
        );

  const title = input.title.trim() || 'Untitled Guide';
  const focusKeyword = (
    input.focusKeyword?.trim() ||
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 3)
      .join(' ') ||
    'mobile app guide'
  ).trim();

  const seoTitle = title.length <= 58 ? `${title} | Thard Studio` : title.slice(0, 58);
  const metaTitle = title.slice(0, 60);
  const cleanExcerpt = (input.excerpt || input.contentText || title)
    .replace(/[#*_`[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const metaDescription =
    cleanExcerpt.length >= 110
      ? cleanExcerpt.slice(0, 155)
      : `${cleanExcerpt}. Practical tips, structured workflow steps, and key takeaways from Thard Studio.`.slice(0, 158);
  const slug = slugify(title);
  const secondaryKeywords = Array.from(
    new Set([
      ...(input.secondaryKeywords || []),
      `${focusKeyword} tips`,
      `${focusKeyword} guide`,
      `${focusKeyword} workflow`,
      `how to ${focusKeyword}`,
      `${focusKeyword} best practices`,
    ]),
  )
    .filter(Boolean)
    .slice(0, 8);
  const tags = ensureSeoTagsRange({
    title,
    focusKeyword,
    secondaryKeywords,
    bodySample: `${cleanExcerpt}\n${input.contentText || ''}`,
    minTags: 10,
    maxTarget: 14,
    hardCap: 25,
  });
  const fallbackAltRes = await generateAiImageAltBatch({
    postTitle: title,
    focusKeyword,
    images: [
      {
        key: 'cover',
        contextHeading: title,
        contextBody: cleanExcerpt.slice(0, 220),
      },
    ],
    useAi: false,
  });
  const defaultCoverAlt =
    fallbackAltRes.results[0]?.altText ||
    `Minimalist editorial illustration depicting ${focusKeyword} for ${title}`.slice(0, 155);

  const lcContent = `${title} ${input.contentText || ''}`.toLowerCase();
  const internalLinks: Array<{ title: string; url: string; reason: string }> = [];
  for (const app of allApps) {
    if (
      lcContent.includes(app.name.toLowerCase()) ||
      lcContent.includes(app.category.toLowerCase())
    ) {
      internalLinks.push({
        title: app.name,
        url: `/apps/${app.slug}`,
        reason: `Relevant ${app.category} app in your catalog.`,
      });
    }
    if (internalLinks.length >= 3) break;
  }
  if (internalLinks.length === 0 && allApps[0]) {
    internalLinks.push({
      title: allApps[0].name,
      url: `/apps/${allApps[0].slug}`,
      reason: 'Featured app internal link for discovery.',
    });
  }
  for (const post of allPosts.slice(0, 6)) {
    if (post.title.toLowerCase() !== title.toLowerCase() && internalLinks.length < 4) {
      internalLinks.push({
        title: post.title,
        url: `/blog/${post.slug}`,
        reason: `Related published article in ${post.category}.`,
      });
    }
  }

  const base: WriterSeoSuggestions = {
    seoTitle,
    metaTitle,
    metaDescription,
    slug,
    focusKeyword,
    secondaryKeywords,
    tags,
    coverAlt: defaultCoverAlt,
    internalLinks: internalLinks.slice(0, 4),
    faqs:
      input.existingFaqs && input.existingFaqs.length > 0
        ? input.existingFaqs
        : [
            {
              question: `How do I get started with ${focusKeyword}?`,
              answer: `Begin with one focused step outlined above, keep the workflow minimal, and iterate after a week of real use.`,
            },
          ],
  };

  if (input.useAi === false) return base;

  const aiRes = await runAiTask({
    taskType: 'seo_meta',
    complexity: 'light',
    providerSlug: input.providerSlug,
    systemInstruction:
      'You are a technical SEO editor. Return strict JSON {"seoTitle","metaTitle","metaDescription","slug","focusKeyword","secondaryKeywords":string[],"tags":string[],"coverAlt","faqs":[{"question","answer"}]}. Keep seoTitle <=60 chars and metaDescription 120-158 chars. Generate between 10 and 14 unique, relevant SEO keyword tags in "tags" (minimum 10). Write a concise, descriptive 8-16 word accessible ALT text in "coverAlt" without starting with "image of" or "picture of".',
    prompt: JSON.stringify({
      title,
      focusKeyword,
      excerpt: cleanExcerpt.slice(0, 300),
      bodySample: (input.contentText || '').slice(0, 1100),
    }),
    expectJson: true,
    maxOutputTokens: 700,
    contentHash: sha256Hex(`seoassistv2|${title}|${focusKeyword}|${cleanExcerpt.slice(0, 120)}`),
  });

  if (!aiRes.ok) return base;

  const parsed = safeParseJson<Partial<WriterSeoSuggestions>>(aiRes.text);
  if (!parsed) return base;

  if (input.actorEmail) {
    await logAiActivity({
      actorEmail: input.actorEmail,
      action: 'SEO_ASSIST_GENERATED',
      taskType: 'seo_meta',
      summary: `Generated SEO metadata assist for "${title}".`,
      tokensUsed: aiRes.totalTokens,
    });
  }

  const finalSecondary =
    Array.isArray(parsed.secondaryKeywords) && parsed.secondaryKeywords.length > 0
      ? parsed.secondaryKeywords.slice(0, 10)
      : base.secondaryKeywords;
  const finalFocus = (parsed.focusKeyword || base.focusKeyword).slice(0, 80);
  const finalTags = ensureSeoTagsRange({
    title,
    focusKeyword: finalFocus,
    secondaryKeywords: finalSecondary,
    existingTags: Array.isArray(parsed.tags) ? parsed.tags : base.tags,
    bodySample: `${cleanExcerpt}\n${input.contentText || ''}`,
    minTags: 10,
    maxTarget: 14,
    hardCap: 25,
  });
  const parsedCoverAlt = (parsed.coverAlt || '')
    .replace(/^(image|picture|photo|graphic)\s+of\s+/i, '')
    .trim();

  return {
    seoTitle: (parsed.seoTitle || base.seoTitle).slice(0, 70),
    metaTitle: (parsed.metaTitle || base.metaTitle).slice(0, 70),
    metaDescription: (parsed.metaDescription || base.metaDescription).slice(0, 160),
    slug: slugify(parsed.slug || base.slug),
    focusKeyword: finalFocus,
    secondaryKeywords: finalSecondary,
    tags: finalTags,
    coverAlt: (parsedCoverAlt.length >= 8 ? parsedCoverAlt : base.coverAlt).slice(0, 180),
    internalLinks: base.internalLinks,
    faqs:
      Array.isArray(parsed.faqs) && parsed.faqs.length > 0
        ? parsed.faqs.slice(0, 5)
        : base.faqs,
  };
}

export interface PostOptimizationDiff {
  postId: number;
  title: string;
  slug: string;
  current: {
    seoTitle: string;
    metaTitle: string;
    seoDescription: string;
    focusKeyword: string;
    coverAlt: string;
    tags: string[];
    faqsCount: number;
    wordCount: number;
    missingImageAltCount: number;
  };
  suggested: WriterSeoSuggestions;
  recommendations: string[];
}

export async function analyzePostOptimizationDiff(
  postId: number,
  useAi = true,
  actorEmail = 'admin',
): Promise<PostOptimizationDiff> {
  const post = !isDbConfigured
    ? mockStore.blogPosts.find((p) => p.id === postId)
    : (await (ensureSeeded(), db.select().from(blogPosts).where(eq(blogPosts.id, postId)).limit(1)))[0];
  if (!post) throw new Error('Blog post not found.');

  const doc = convertContentToDocument(post.content);
  const meta = extractPostMeta(post.content);
  const plainText = extractPlainSummary(post.content);
  const wordCount = plainText.split(/\s+/).filter(Boolean).length;
  const missingImageAltCount = doc.blocks.filter(
    (b) => !b.hidden && (b.type === 'image' || b.type === 'image_text') && !b.alt.trim(),
  ).length;

  const suggested = await generateSeoAssist({
    title: post.title,
    excerpt: post.excerpt,
    contentText: plainText,
    focusKeyword: meta.focusKeyword,
    secondaryKeywords: meta.secondaryKeywords,
    existingFaqs: meta.faqs,
    useAi,
    actorEmail,
  });

  const recommendations: string[] = [];
  if (!post.seoTitle || post.seoTitle.length < 30 || post.seoTitle.length > 65) {
    recommendations.push('Update SEO title into the ideal 35–60 character snippet window.');
  }
  if (!post.seoDescription || post.seoDescription.length < 110 || post.seoDescription.length > 160) {
    recommendations.push('Refine meta description to 120–158 characters for stronger search CTR.');
  }
  if (!meta.coverAlt) {
    recommendations.push('Add descriptive cover image ALT text.');
  }
  if (missingImageAltCount > 0) {
    recommendations.push(`Add missing ALT text on ${missingImageAltCount} inline image block(s).`);
  }
  if (wordCount < 350) {
    recommendations.push(`Post has ${wordCount} words — consider expanding depth with an extra H2 section.`);
  }
  if (!meta.faqs?.length) {
    recommendations.push('Add structured FAQ items to emit valid FAQPage schema markup.');
  }

  return {
    postId: post.id,
    title: post.title,
    slug: post.slug,
    current: {
      seoTitle: post.seoTitle || '',
      metaTitle: meta.metaTitle || post.seoTitle || '',
      seoDescription: post.seoDescription || '',
      focusKeyword: meta.focusKeyword || '',
      coverAlt: meta.coverAlt || '',
      tags: meta.seoTags || [],
      faqsCount: meta.faqs?.length || 0,
      wordCount,
      missingImageAltCount,
    },
    suggested,
    recommendations,
  };
}

export async function applyPostOptimization(input: {
  postId: number;
  approved: boolean;
  applyFields: {
    seoTitle?: boolean;
    metaTitle?: boolean;
    seoDescription?: boolean;
    focusKeyword?: boolean;
    coverAlt?: boolean;
    tags?: boolean;
    faqs?: boolean;
  };
  suggested: Partial<WriterSeoSuggestions>;
  actorEmail?: string;
}): Promise<{ ok: boolean; postId: number }> {
  if (!input.approved) {
    throw new Error('Administrator approval is required before modifying an existing post.');
  }
  const actorEmail = input.actorEmail || 'admin';
  const post = !isDbConfigured
    ? mockStore.blogPosts.find((p) => p.id === input.postId)
    : (await (ensureSeeded(), db.select().from(blogPosts).where(eq(blogPosts.id, input.postId)).limit(1)))[0];
  if (!post) throw new Error('Blog post not found.');

  const doc = convertContentToDocument(post.content);
  const nextMeta = { ...(doc.meta || {}) } as NonNullable<PostDocumentV2['meta']>;
  let nextSeoTitle = post.seoTitle;
  let nextSeoDescription = post.seoDescription;

  if (input.applyFields.seoTitle && input.suggested.seoTitle) {
    nextSeoTitle = input.suggested.seoTitle.slice(0, 120);
  }
  if (input.applyFields.metaTitle && input.suggested.metaTitle) {
    nextMeta.metaTitle = input.suggested.metaTitle.slice(0, 120);
  }
  if (input.applyFields.seoDescription && input.suggested.metaDescription) {
    nextSeoDescription = input.suggested.metaDescription.slice(0, 220);
    nextMeta.ogDescription = nextSeoDescription;
  }
  if (input.applyFields.focusKeyword && input.suggested.focusKeyword) {
    nextMeta.focusKeyword = input.suggested.focusKeyword.slice(0, 80);
  }
  if (input.applyFields.coverAlt && input.suggested.coverAlt) {
    nextMeta.coverAlt = input.suggested.coverAlt.slice(0, 200);
  }
  if (input.applyFields.tags && Array.isArray(input.suggested.tags)) {
    nextMeta.seoTags = input.suggested.tags.slice(0, 25);
  }
  if (input.applyFields.faqs && Array.isArray(input.suggested.faqs)) {
    nextMeta.faqs = input.suggested.faqs.slice(0, 10);
    nextMeta.showFaqsPublic = true;
  }

  doc.meta = nextMeta;
  const serialized = serializePostDocument(doc);

  if (!isDbConfigured) {
    post.seoTitle = nextSeoTitle;
    post.seoDescription = nextSeoDescription;
    post.content = serialized;
    post.updatedAt = new Date();
  } else {
    await db
      .update(blogPosts)
      .set({
        seoTitle: nextSeoTitle,
        seoDescription: nextSeoDescription,
        content: serialized,
        updatedAt: new Date(),
      })
      .where(eq(blogPosts.id, post.id));
  }

  await logAiActivity({
    actorEmail,
    action: 'POST_OPTIMIZATION_APPLIED',
    taskType: 'seo_meta',
    summary: `Applied approved SEO optimization fields to post "${post.title}" (#${post.id}).`,
  });

  return { ok: true, postId: post.id };
}
