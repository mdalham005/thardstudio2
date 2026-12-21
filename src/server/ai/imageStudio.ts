import { GoogleGenAI } from '@google/genai';
import { desc, eq } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import { aiImagePrompts, blogPosts, mediaItems } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import type { AiImagePromptItem, AiImagePurpose } from '../../types/ai.ts';
import { redactSecrets, sanitizePromptInput } from './crypto.ts';
import {
  getActiveApiKeyForProvider,
  logAiActivity,
  recordUsageLog,
  runAiTask,
} from './providers.ts';

const VALID_ASPECT_RATIOS = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';

function normalizeAspectRatio(ratio?: string): string {
  const clean = (ratio || '16:9').trim();
  return VALID_ASPECT_RATIOS.has(clean) ? clean : '16:9';
}

export async function listImagePrompts(): Promise<AiImagePromptItem[]> {
  if (!isDbConfigured) {
    return [...mockStore.aiImagePrompts].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }
  await ensureSeeded();
  return (await db
    .select()
    .from(aiImagePrompts)
    .orderBy(desc(aiImagePrompts.updatedAt))
    .limit(60)) as unknown as AiImagePromptItem[];
}

export async function generateImagePrompt(input: {
  title: string;
  purpose: AiImagePurpose;
  visualStyle: string;
  aspectRatio: string;
  sourceContext: string;
  postId?: number | null;
  providerSlug?: string;
  actorEmail?: string;
}): Promise<{ item: AiImagePromptItem; usedAi: boolean }> {
  const actorEmail = input.actorEmail || 'admin';
  const aspectRatio = normalizeAspectRatio(input.aspectRatio);
  const purposeLabel = input.purpose.replace(/_/g, ' ');

  const deterministicPrompt = [
    `Create a clean, high-resolution ${input.visualStyle} ${purposeLabel} representing "${input.title}".`,
    input.sourceContext ? `Context: ${input.sourceContext.slice(0, 320)}.` : '',
    `Composition: Balanced focal point, generous breathing room, crisp lighting, cohesive warm-minimal editorial palette (off-white, charcoal, subtle terracotta/violet accents).`,
    `Aspect ratio: ${aspectRatio}. Avoid text overlays, watermarks, distorted UI mockups, or cluttered backgrounds.`,
  ]
    .filter(Boolean)
    .join(' ');

  let finalPrompt = deterministicPrompt;
  let usedAi = false;
  let tokensUsed = 0;

  const aiRes = await runAiTask({
    taskType: 'image_prompt',
    complexity: 'light',
    providerSlug: input.providerSlug,
    systemInstruction:
      'You are an editorial art director. Craft a single vivid, concise image-generation prompt (60–110 words) with NO text/words rendered inside the image, clean lighting, strong composition, and exact visual style. Return plain prompt text only.',
    prompt: `Title: ${input.title}\nPurpose: ${purposeLabel}\nStyle: ${input.visualStyle}\nAspect Ratio: ${aspectRatio}\nContext: ${input.sourceContext.slice(0, 600)}`,
    maxOutputTokens: 260,
  });

  if (aiRes.ok && aiRes.text.trim().length > 20) {
    finalPrompt = aiRes.text.trim().replace(/^["']|["']$/g, '');
    usedAi = true;
    tokensUsed = aiRes.totalTokens;
  }

  const now = new Date();
  let item: AiImagePromptItem;
  if (!isDbConfigured) {
    item = {
      id: nextMockId(),
      postId: input.postId ?? null,
      title: input.title.slice(0, 160),
      purpose: input.purpose,
      visualStyle: input.visualStyle.slice(0, 100),
      aspectRatio,
      sourceContext: input.sourceContext.slice(0, 1000),
      generatedPrompt: finalPrompt,
      editedPrompt: finalPrompt,
      providerSlug: input.providerSlug || 'gemini',
      model: input.providerSlug === 'openai' ? 'gpt-image-1' : DEFAULT_GEMINI_IMAGE_MODEL,
      imageUrl: null,
      estimatedCostUsd: '0.000000',
      status: 'prompt_ready',
      createdAt: now,
      updatedAt: now,
    };
    mockStore.aiImagePrompts.unshift(item);
  } else {
    await ensureSeeded();
    const [created] = await db
      .insert(aiImagePrompts)
      .values({
        postId: input.postId ?? null,
        title: input.title.slice(0, 160),
        purpose: input.purpose,
        visualStyle: input.visualStyle.slice(0, 100),
        aspectRatio,
        sourceContext: input.sourceContext.slice(0, 1000),
        generatedPrompt: finalPrompt,
        editedPrompt: finalPrompt,
        providerSlug: input.providerSlug || 'gemini',
        model: input.providerSlug === 'openai' ? 'gpt-image-1' : DEFAULT_GEMINI_IMAGE_MODEL,
        status: 'prompt_ready',
      })
      .returning();
    item = created as unknown as AiImagePromptItem;
  }

  await logAiActivity({
    actorEmail,
    action: 'IMAGE_PROMPT_CREATED',
    taskType: 'image_prompt',
    summary: `Prepared ${purposeLabel} prompt for "${input.title}" (awaiting approval before image generation).`,
    tokensUsed,
  });

  return { item, usedAi };
}

export async function generateImageFromPrompt(input: {
  id: number;
  approved: boolean;
  editedPrompt?: string;
  providerSlug?: 'gemini' | 'openai';
  aspectRatio?: string;
  actorEmail?: string;
}): Promise<AiImagePromptItem> {
  if (!input.approved) {
    throw new Error('Confirm and approve the image prompt before generating an image.');
  }

  const actorEmail = input.actorEmail || 'admin';
  const existing = !isDbConfigured
    ? mockStore.aiImagePrompts.find((p) => p.id === input.id)
    : (await (ensureSeeded(), db.select().from(aiImagePrompts).where(eq(aiImagePrompts.id, input.id)).limit(1)))[0];
  if (!existing) throw new Error('Image prompt record not found.');

  const promptText = sanitizePromptInput(
    input.editedPrompt || existing.editedPrompt || existing.generatedPrompt,
    1800,
  );
  const aspectRatio = normalizeAspectRatio(input.aspectRatio || existing.aspectRatio);
  const preferred = input.providerSlug || (existing.providerSlug === 'openai' ? 'openai' : 'gemini');

  const keyInfo =
    (await getActiveApiKeyForProvider(preferred)) ||
    (preferred === 'gemini'
      ? await getActiveApiKeyForProvider('openai')
      : await getActiveApiKeyForProvider('gemini'));

  if (!keyInfo) {
    throw new Error(
      'No active Gemini or OpenAI API key configured for image generation. Add a key in AI System & API → Providers & Keys.',
    );
  }

  const started = Date.now();
  let imageUrl = '';
  let modelUsed = DEFAULT_GEMINI_IMAGE_MODEL;
  let estimatedCostUsd = '0.020000';

  try {
    if (keyInfo.provider.slug === 'gemini') {
      modelUsed = DEFAULT_GEMINI_IMAGE_MODEL;
      estimatedCostUsd = '0.020000';
      const ai = new GoogleGenAI({
        apiKey: keyInfo.apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const interaction = (await ai.interactions.create({
        model: modelUsed,
        input: promptText,
        response_format: {
          type: 'image',
          aspect_ratio: aspectRatio,
        },
        store: false,
      } as unknown as Parameters<typeof ai.interactions.create>[0])) as {
        output_image?: { data?: string; mime_type?: string };
        steps?: Array<{
          content?: Array<{ type?: string; data?: string; mime_type?: string }>;
        }>;
      };

      const img =
        interaction.output_image?.data
          ? interaction.output_image
          : interaction.steps
              ?.flatMap((s) => s.content || [])
              .find((c) => c.type === 'image' && c.data);

      if (!img?.data) {
        throw new Error('Image provider returned no image payload.');
      }
      const mime = img.mime_type || 'image/png';
      imageUrl = `data:${mime};base64,${img.data}`;
    } else {
      modelUsed = 'gpt-image-1';
      estimatedCostUsd = '0.040000';
      const sizeMap: Record<string, string> = {
        '1:1': '1024x1024',
        '16:9': '1536x1024',
        '4:3': '1024x1024',
        '3:4': '1024x1536',
        '9:16': '1024x1536',
      };
      const res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${keyInfo.apiKey}`,
        },
        body: JSON.stringify({
          model: modelUsed,
          prompt: promptText,
          n: 1,
          size: sizeMap[aspectRatio] || '1024x1024',
        }),
      });
      const data = (await res.json()) as {
        data?: Array<{ b64_json?: string; url?: string }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(redactSecrets(data?.error?.message || `OpenAI image HTTP ${res.status}`));
      }
      const entry = data.data?.[0];
      if (entry?.b64_json) {
        imageUrl = `data:image/png;base64,${entry.b64_json}`;
      } else if (entry?.url) {
        imageUrl = entry.url;
      } else {
        throw new Error('OpenAI returned no image data.');
      }
    }

    const latencyMs = Date.now() - started;
    await recordUsageLog({
      providerSlug: keyInfo.provider.slug,
      credentialId: keyInfo.credentialId,
      model: modelUsed,
      taskType: 'image_generation',
      complexity: 'advanced',
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd,
      cached: false,
      latencyMs,
      status: 'success',
    });

    await logAiActivity({
      actorEmail,
      action: 'IMAGE_GENERATED',
      taskType: 'image_generation',
      summary: `Generated image for "${existing.title}" via ${keyInfo.provider.slug} (${modelUsed}).`,
    });

    const patch = {
      editedPrompt: promptText,
      aspectRatio,
      providerSlug: keyInfo.provider.slug,
      model: modelUsed,
      imageUrl,
      estimatedCostUsd,
      status: 'generated' as const,
      updatedAt: new Date(),
    };

    if (!isDbConfigured) {
      Object.assign(existing, patch);
      return existing as AiImagePromptItem;
    }
    const [updated] = await db
      .update(aiImagePrompts)
      .set(patch)
      .where(eq(aiImagePrompts.id, existing.id))
      .returning();
    return updated as unknown as AiImagePromptItem;
  } catch (err) {
    const cleanErr = redactSecrets(err instanceof Error ? err.message : String(err));
    await recordUsageLog({
      providerSlug: keyInfo.provider.slug,
      credentialId: keyInfo.credentialId,
      model: modelUsed,
      taskType: 'image_generation',
      complexity: 'advanced',
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: '0.000000',
      cached: false,
      latencyMs: Date.now() - started,
      status: 'error',
      errorMessage: cleanErr,
    });
    if (!isDbConfigured) {
      existing.status = 'failed';
      existing.updatedAt = new Date();
    } else {
      await db
        .update(aiImagePrompts)
        .set({ status: 'failed', updatedAt: new Date() })
        .where(eq(aiImagePrompts.id, existing.id));
    }
    throw new Error(cleanErr);
  }
}

export async function saveGeneratedImageToMedia(
  id: number,
  altText?: string,
  actorEmail = 'admin',
): Promise<{ mediaId: number; url: string }> {
  const existing = !isDbConfigured
    ? mockStore.aiImagePrompts.find((p) => p.id === id)
    : (await (ensureSeeded(), db.select().from(aiImagePrompts).where(eq(aiImagePrompts.id, id)).limit(1)))[0];
  if (!existing || !existing.imageUrl) {
    throw new Error('Generated image not found. Generate an image first.');
  }

  const rawUrl = existing.imageUrl.trim();
  const dataUriMatch = /^data:(image\/(png|jpeg|jpg|webp|gif));base64,(.+)$/i.exec(rawUrl);
  let mimeType = 'image/png';
  let ext = 'png';
  let sizeBytes = 0;

  if (dataUriMatch) {
    const rawSub = dataUriMatch[2].toLowerCase();
    mimeType = rawSub === 'jpg' ? 'image/jpeg' : `image/${rawSub}`;
    ext = rawSub === 'jpeg' ? 'jpg' : rawSub;
    sizeBytes = Buffer.byteLength(dataUriMatch[3], 'base64');
  } else {
    const pathPart = rawUrl.split(/[?#]/)[0].toLowerCase();
    if (pathPart.endsWith('.jpg') || pathPart.endsWith('.jpeg')) {
      mimeType = 'image/jpeg';
      ext = 'jpg';
    } else if (pathPart.endsWith('.webp')) {
      mimeType = 'image/webp';
      ext = 'webp';
    } else if (pathPart.endsWith('.gif')) {
      mimeType = 'image/gif';
      ext = 'gif';
    }
  }

  const baseName =
    existing.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) ||
    'studio-visual';
  const filename = `${baseName}.${ext}`;
  const alt = (altText || existing.title).slice(0, 180);

  let mediaId = 0;
  if (!isDbConfigured) {
    const entry = {
      id: nextMockId(),
      filename,
      url: existing.imageUrl,
      mimeType,
      sizeBytes,
      altText: alt,
      createdAt: new Date(),
    };
    mockStore.mediaItems.unshift(entry);
    mediaId = entry.id;
    existing.status = 'saved';
    existing.updatedAt = new Date();
  } else {
    const [inserted] = await db
      .insert(mediaItems)
      .values({
        filename,
        url: existing.imageUrl,
        mimeType,
        sizeBytes,
        altText: alt,
      })
      .returning({ id: mediaItems.id });
    mediaId = inserted.id;
    await db
      .update(aiImagePrompts)
      .set({ status: 'saved', updatedAt: new Date() })
      .where(eq(aiImagePrompts.id, existing.id));
  }

  await logAiActivity({
    actorEmail,
    action: 'IMAGE_SAVED_MEDIA',
    taskType: 'image_generation',
    summary: `Saved AI-generated image "${existing.title}" to Media Library (#${mediaId}).`,
  });

  return { mediaId, url: existing.imageUrl };
}

export async function applyImageToPostCover(
  id: number,
  postId: number,
  actorEmail = 'admin',
): Promise<{ ok: boolean; postId: number }> {
  const existing = !isDbConfigured
    ? mockStore.aiImagePrompts.find((p) => p.id === id)
    : (await (ensureSeeded(), db.select().from(aiImagePrompts).where(eq(aiImagePrompts.id, id)).limit(1)))[0];
  if (!existing || !existing.imageUrl) {
    throw new Error('Generated image not found.');
  }

  if (!isDbConfigured) {
    const post = mockStore.blogPosts.find((p) => p.id === postId);
    if (!post) throw new Error('Target blog post not found.');
    post.coverImage = existing.imageUrl;
    post.updatedAt = new Date();
    existing.postId = postId;
    existing.status = 'saved';
    existing.updatedAt = new Date();
  } else {
    const [updated] = await db
      .update(blogPosts)
      .set({ coverImage: existing.imageUrl, updatedAt: new Date() })
      .where(eq(blogPosts.id, postId))
      .returning({ id: blogPosts.id });
    if (!updated) throw new Error('Target blog post not found.');
    await db
      .update(aiImagePrompts)
      .set({ postId, status: 'saved', updatedAt: new Date() })
      .where(eq(aiImagePrompts.id, existing.id));
  }

  await logAiActivity({
    actorEmail,
    action: 'IMAGE_SET_COVER',
    taskType: 'image_generation',
    summary: `Set generated image "${existing.title}" as featured cover on post #${postId}.`,
  });

  return { ok: true, postId };
}
