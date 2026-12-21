import { GoogleGenAI } from '@google/genai';
import { asc, desc, eq, gte, sql } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import {
  aiActivityLogs,
  aiCacheEntries,
  aiCredentials,
  aiProviders,
  aiSettings,
  aiUsageLogs,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import {
  DEFAULT_AI_AUTOMATION_CONFIG,
  DEFAULT_TASK_MODELS,
} from '../../lib/aiDefaults.ts';
import type {
  AiAutomationConfig,
  AiComplexity,
  AiCredentialMasked,
  AiModelPricing,
  AiProviderItem,
  AiSettingsConfig,
  AiTaskRoutingConfig,
} from '../../types/ai.ts';
import {
  decryptApiKey,
  encryptApiKey,
  isSafeProviderBaseUrl,
  maskSecret,
  redactSecrets,
  sanitizePromptInput,
  sha256Hex,
} from './crypto.ts';

const inFlightRequests = new Map<string, Promise<AiRunResult>>();

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

function normalizeGeminiModel(model: string): string {
  const clean = (model || '').trim();
  if (!clean || DEPRECATED_GEMINI_MODELS.has(clean.toLowerCase())) {
    return 'gemini-helium';
  }
  return clean;
}

function estimateTokensFromText(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 4));
}

function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function logAiActivity(params: {
  actorUserId?: number | null;
  actorEmail?: string;
  action: string;
  taskType: string;
  summary: string;
  status?: 'success' | 'warning' | 'error' | 'blocked';
  tokensUsed?: number;
  metadataJson?: Record<string, unknown>;
}): Promise<void> {
  const entry = {
    actorUserId: params.actorUserId ?? null,
    actorEmail: params.actorEmail || 'system',
    action: params.action,
    taskType: params.taskType,
    summary: redactSecrets(params.summary).slice(0, 500),
    status: params.status || 'success',
    tokensUsed: params.tokensUsed ?? 0,
    metadataJson: params.metadataJson || {},
  };

  if (!isDbConfigured) {
    mockStore.aiActivityLogs.unshift({
      id: nextMockId(),
      ...entry,
      createdAt: new Date(),
    });
    if (mockStore.aiActivityLogs.length > 500) {
      mockStore.aiActivityLogs.length = 500;
    }
    return;
  }

  try {
    await db.insert(aiActivityLogs).values(entry);
  } catch (err) {
    console.error('AI activity log insert error:', err);
  }
}

export async function getAiSettings(): Promise<AiSettingsConfig> {
  if (!isDbConfigured) {
    return {
      ...mockStore.aiSettings,
      taskModelsJson: {
        ...DEFAULT_TASK_MODELS,
        ...(mockStore.aiSettings.taskModelsJson || {}),
      },
      automationConfigJson: {
        ...DEFAULT_AI_AUTOMATION_CONFIG,
        ...(mockStore.aiSettings.automationConfigJson || {}),
      },
    };
  }
  await ensureSeeded();
  const [row] = await db.select().from(aiSettings).limit(1);
  if (!row) {
    return {
      id: 1,
      defaultProviderSlug: 'gemini',
      fallbackOrderJson: ['gemini', 'openai', 'groq', 'openrouter'],
      taskModelsJson: { ...DEFAULT_TASK_MODELS },
      dailyTokenBudget: 150000,
      monthlyCostBudgetUsd: '15.00',
      maxResponseTokens: 1200,
      cacheTtlMinutes: 720,
      dedupeWindowSeconds: 60,
      enableAiForSimpleTasks: false,
      automationConfigJson: { ...DEFAULT_AI_AUTOMATION_CONFIG },
      updatedAt: new Date(),
    };
  }
  return {
    ...row,
    taskModelsJson: {
      ...DEFAULT_TASK_MODELS,
      ...(row.taskModelsJson || {}),
    } as Record<string, AiTaskRoutingConfig>,
    automationConfigJson: {
      ...DEFAULT_AI_AUTOMATION_CONFIG,
      ...(row.automationConfigJson || {}),
    } as AiAutomationConfig,
  };
}

export async function updateAiSettings(
  patch: Partial<{
    defaultProviderSlug: string;
    fallbackOrderJson: string[];
    taskModelsJson: Record<string, AiTaskRoutingConfig>;
    dailyTokenBudget: number;
    monthlyCostBudgetUsd: string;
    maxResponseTokens: number;
    cacheTtlMinutes: number;
    dedupeWindowSeconds: number;
    enableAiForSimpleTasks: boolean;
    automationConfigJson: AiAutomationConfig;
  }>,
): Promise<AiSettingsConfig> {
  if (!isDbConfigured) {
    mockStore.aiSettings = {
      ...mockStore.aiSettings,
      ...patch,
      updatedAt: new Date(),
    };
    return getAiSettings();
  }
  await ensureSeeded();
  const [existing] = await db.select().from(aiSettings).limit(1);
  if (!existing) {
    await db.insert(aiSettings).values({
      defaultProviderSlug: patch.defaultProviderSlug || 'gemini',
      fallbackOrderJson: patch.fallbackOrderJson || ['gemini', 'openai', 'groq', 'openrouter'],
      taskModelsJson: patch.taskModelsJson || DEFAULT_TASK_MODELS,
      dailyTokenBudget: patch.dailyTokenBudget ?? 150000,
      monthlyCostBudgetUsd: patch.monthlyCostBudgetUsd || '15.00',
      maxResponseTokens: patch.maxResponseTokens ?? 1200,
      cacheTtlMinutes: patch.cacheTtlMinutes ?? 720,
      dedupeWindowSeconds: patch.dedupeWindowSeconds ?? 60,
      enableAiForSimpleTasks: patch.enableAiForSimpleTasks ?? false,
      automationConfigJson: (patch.automationConfigJson ||
        DEFAULT_AI_AUTOMATION_CONFIG) as unknown as Record<
        string,
        { enabled: boolean; intervalHours: number; lastRunAt: string | null; lastStatus: string | null }
      >,
    });
  } else {
    const dbPatch: Record<string, unknown> = {
      ...patch,
      updatedAt: new Date(),
    };
    await db
      .update(aiSettings)
      .set(dbPatch)
      .where(eq(aiSettings.id, existing.id));
  }
  return getAiSettings();
}

export async function listAiProviders(): Promise<AiProviderItem[]> {
  if (!isDbConfigured) {
    return [...mockStore.aiProviders].sort((a, b) => a.priority - b.priority);
  }
  await ensureSeeded();
  const rows = await db
    .select()
    .from(aiProviders)
    .orderBy(asc(aiProviders.priority), asc(aiProviders.id));
  return rows as AiProviderItem[];
}

export async function listMaskedCredentials(): Promise<AiCredentialMasked[]> {
  const providers = await listAiProviders();
  const providerMap = new Map(providers.map((p) => [p.id, p]));
  const today = todayUtcDate();

  if (!isDbConfigured) {
    return mockStore.aiCredentials
      .map((c) => {
        const prov = providerMap.get(c.providerId);
        return {
          id: c.id,
          providerId: c.providerId,
          providerSlug: prov?.slug,
          providerName: prov?.name,
          label: c.label,
          maskedKey: maskSecret(c.keyLast4),
          keyLast4: c.keyLast4,
          enabled: c.enabled,
          priority: c.priority,
          dailyTokenLimit: c.dailyTokenLimit,
          tokensUsedToday: c.lastResetDate === today ? c.tokensUsedToday : 0,
          lastResetDate: c.lastResetDate || today,
          errorCount: c.errorCount,
          cooldownUntil: c.cooldownUntil,
          lastUsedAt: c.lastUsedAt,
          lastError: c.lastError,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        };
      })
      .sort((a, b) => a.priority - b.priority);
  }

  await ensureSeeded();
  const rows = await db
    .select({
      id: aiCredentials.id,
      providerId: aiCredentials.providerId,
      label: aiCredentials.label,
      keyLast4: aiCredentials.keyLast4,
      enabled: aiCredentials.enabled,
      priority: aiCredentials.priority,
      dailyTokenLimit: aiCredentials.dailyTokenLimit,
      tokensUsedToday: aiCredentials.tokensUsedToday,
      lastResetDate: aiCredentials.lastResetDate,
      errorCount: aiCredentials.errorCount,
      cooldownUntil: aiCredentials.cooldownUntil,
      lastUsedAt: aiCredentials.lastUsedAt,
      lastError: aiCredentials.lastError,
      createdAt: aiCredentials.createdAt,
      updatedAt: aiCredentials.updatedAt,
    })
    .from(aiCredentials)
    .orderBy(asc(aiCredentials.priority), asc(aiCredentials.id));

  return rows.map((c) => {
    const prov = providerMap.get(c.providerId);
    return {
      ...c,
      providerSlug: prov?.slug,
      providerName: prov?.name,
      maskedKey: maskSecret(c.keyLast4),
      tokensUsedToday: c.lastResetDate === today ? c.tokensUsedToday : 0,
    };
  });
}

export async function createCredential(input: {
  providerId: number;
  label: string;
  apiKey: string;
  priority: number;
  dailyTokenLimit: number;
  enabled: boolean;
}): Promise<AiCredentialMasked> {
  const enc = encryptApiKey(input.apiKey);
  const today = todayUtcDate();

  if (!isDbConfigured) {
    const created = {
      id: nextMockId(),
      providerId: input.providerId,
      label: input.label.trim(),
      ...enc,
      enabled: input.enabled,
      priority: input.priority,
      dailyTokenLimit: input.dailyTokenLimit,
      tokensUsedToday: 0,
      lastResetDate: today,
      errorCount: 0,
      cooldownUntil: null as Date | null,
      lastUsedAt: null as Date | null,
      lastError: null as string | null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockStore.aiCredentials.push(created);
    const list = await listMaskedCredentials();
    return list.find((c) => c.id === created.id)!;
  }

  await ensureSeeded();
  const [created] = await db
    .insert(aiCredentials)
    .values({
      providerId: input.providerId,
      label: input.label.trim(),
      ...enc,
      enabled: input.enabled,
      priority: input.priority,
      dailyTokenLimit: input.dailyTokenLimit,
      tokensUsedToday: 0,
      lastResetDate: today,
    })
    .returning({ id: aiCredentials.id });

  const list = await listMaskedCredentials();
  return list.find((c) => c.id === created.id)!;
}

export async function updateCredential(
  id: number,
  patch: Partial<{
    label: string;
    apiKey: string;
    enabled: boolean;
    priority: number;
    dailyTokenLimit: number;
    resetCooldown: boolean;
  }>,
): Promise<AiCredentialMasked | null> {
  const updateFields: Record<string, unknown> = {
    updatedAt: new Date(),
  };
  if (patch.label !== undefined) updateFields['label'] = patch.label.trim();
  if (patch.enabled !== undefined) updateFields['enabled'] = patch.enabled;
  if (patch.priority !== undefined) updateFields['priority'] = patch.priority;
  if (patch.dailyTokenLimit !== undefined) updateFields['dailyTokenLimit'] = patch.dailyTokenLimit;
  if (patch.resetCooldown) {
    updateFields['cooldownUntil'] = null;
    updateFields['errorCount'] = 0;
    updateFields['lastError'] = null;
  }
  if (patch.apiKey && patch.apiKey.trim().length > 4) {
    Object.assign(updateFields, encryptApiKey(patch.apiKey));
  }

  if (!isDbConfigured) {
    const idx = mockStore.aiCredentials.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    mockStore.aiCredentials[idx] = {
      ...mockStore.aiCredentials[idx],
      ...updateFields,
    } as (typeof mockStore.aiCredentials)[number];
    const list = await listMaskedCredentials();
    return list.find((c) => c.id === id) || null;
  }

  await ensureSeeded();
  const [updated] = await db
    .update(aiCredentials)
    .set(updateFields)
    .where(eq(aiCredentials.id, id))
    .returning({ id: aiCredentials.id });
  if (!updated) return null;
  const list = await listMaskedCredentials();
  return list.find((c) => c.id === id) || null;
}

export async function deleteCredential(id: number): Promise<boolean> {
  if (!isDbConfigured) {
    const before = mockStore.aiCredentials.length;
    mockStore.aiCredentials = mockStore.aiCredentials.filter((c) => c.id !== id);
    return mockStore.aiCredentials.length < before;
  }
  await ensureSeeded();
  const deleted = await db
    .delete(aiCredentials)
    .where(eq(aiCredentials.id, id))
    .returning({ id: aiCredentials.id });
  return deleted.length > 0;
}

export async function createCredentialsBulk(input: {
  providerId: number;
  entries: Array<{ label?: string; apiKey: string; dailyTokenLimit?: number }>;
  startingPriority?: number;
  dailyTokenLimit: number;
  enabled: boolean;
}): Promise<{ created: AiCredentialMasked[]; skippedCount: number }> {
  const existing = await listMaskedCredentials();
  const providerCreds = existing.filter((c) => c.providerId === input.providerId);
  const highestPriority = providerCreds.reduce((max, c) => Math.max(max, c.priority), 0);
  let nextPriority =
    typeof input.startingPriority === 'number' && input.startingPriority >= 1
      ? input.startingPriority
      : highestPriority + 1;

  const providers = await listAiProviders();
  const providerName = providers.find((p) => p.id === input.providerId)?.name || 'AI Provider';

  const createdIds: number[] = [];
  let skippedCount = 0;
  let seqNum = providerCreds.length + 1;
  const today = todayUtcDate();

  for (const item of input.entries) {
    const cleanKey = (item.apiKey || '').trim();
    if (cleanKey.length < 8) {
      skippedCount += 1;
      continue;
    }
    const label = (item.label || '').trim() || `${providerName} Key ${seqNum}`;
    seqNum += 1;
    const enc = encryptApiKey(cleanKey);
    const tokenLimit =
      typeof item.dailyTokenLimit === 'number' && item.dailyTokenLimit >= 0
        ? item.dailyTokenLimit
        : input.dailyTokenLimit;

    if (!isDbConfigured) {
      const id = nextMockId();
      mockStore.aiCredentials.push({
        id,
        providerId: input.providerId,
        label,
        ...enc,
        enabled: input.enabled,
        priority: nextPriority,
        dailyTokenLimit: tokenLimit,
        tokensUsedToday: 0,
        lastResetDate: today,
        errorCount: 0,
        cooldownUntil: null,
        lastUsedAt: null,
        lastError: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      createdIds.push(id);
    } else {
      await ensureSeeded();
      const [row] = await db
        .insert(aiCredentials)
        .values({
          providerId: input.providerId,
          label,
          ...enc,
          enabled: input.enabled,
          priority: nextPriority,
          dailyTokenLimit: tokenLimit,
          tokensUsedToday: 0,
          lastResetDate: today,
        })
        .returning({ id: aiCredentials.id });
      createdIds.push(row.id);
    }
    nextPriority += 1;
  }

  const refreshed = await listMaskedCredentials();
  const createdSet = new Set(createdIds);
  return {
    created: refreshed.filter((c) => createdSet.has(c.id)),
    skippedCount,
  };
}

export async function testSingleCredential(credentialId: number): Promise<{
  ok: boolean;
  providerSlug: string;
  label: string;
  maskedKey: string;
  model: string;
  latencyMs: number;
  error?: string;
}> {
  const providers = await listAiProviders();
  const rawCred = !isDbConfigured
    ? mockStore.aiCredentials.find((c) => c.id === credentialId)
    : (await (ensureSeeded(), db.select().from(aiCredentials).where(eq(aiCredentials.id, credentialId)).limit(1)))[0];

  if (!rawCred) {
    throw new Error('Credential not found');
  }
  const provider = providers.find((p) => p.id === rawCred.providerId);
  if (!provider) {
    throw new Error('Associated provider not found');
  }

  const model = provider.defaultLightModel || provider.defaultStandardModel;
  const started = Date.now();
  let decrypted = '';
  try {
    decrypted = decryptApiKey(rawCred.encryptedApiKey, rawCred.keyIv, rawCred.keyAuthTag);
  } catch {
    return {
      ok: false,
      providerSlug: provider.slug,
      label: rawCred.label,
      maskedKey: maskSecret(rawCred.keyLast4),
      model,
      latencyMs: Date.now() - started,
      error: 'Failed to decrypt stored key. Verify AI_MASTER_ENCRYPTION_KEY has not changed.',
    };
  }

  try {
    if (provider.providerType === 'gemini') {
      await invokeGemini({
        apiKey: decrypted,
        model,
        systemInstruction: 'Reply with strictly one word: OK.',
        prompt: 'Key verification ping.',
      });
    } else if (provider.providerType === 'anthropic') {
      await invokeAnthropic({
        baseUrl: provider.baseUrl || 'https://api.anthropic.com',
        apiKey: decrypted,
        model,
        systemInstruction: 'Reply with strictly one word: OK.',
        prompt: 'Key verification ping.',
        maxTokens: 16,
      });
    } else {
      await invokeOpenAiCompatible({
        baseUrl: provider.baseUrl || 'https://api.openai.com/v1',
        apiKey: decrypted,
        model,
        systemInstruction: 'Reply with strictly one word: OK.',
        prompt: 'Key verification ping.',
        maxTokens: 16,
      });
    }

    const latencyMs = Date.now() - started;
    await updateCredential(credentialId, { resetCooldown: true });
    if (!isDbConfigured) {
      const c = mockStore.aiCredentials.find((x) => x.id === credentialId);
      if (c) c.lastUsedAt = new Date();
    } else {
      await db
        .update(aiCredentials)
        .set({ lastUsedAt: new Date(), updatedAt: new Date() })
        .where(eq(aiCredentials.id, credentialId));
    }

    return {
      ok: true,
      providerSlug: provider.slug,
      label: rawCred.label,
      maskedKey: maskSecret(rawCred.keyLast4),
      model,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const cleanErr = redactSecrets(err instanceof Error ? err.message : String(err));
    if (!isDbConfigured) {
      const c = mockStore.aiCredentials.find((x) => x.id === credentialId);
      if (c) {
        c.errorCount += 1;
        c.lastError = cleanErr;
      }
    } else {
      await db
        .update(aiCredentials)
        .set({
          errorCount: sql`${aiCredentials.errorCount} + 1`,
          lastError: cleanErr,
          updatedAt: new Date(),
        })
        .where(eq(aiCredentials.id, credentialId));
    }
    return {
      ok: false,
      providerSlug: provider.slug,
      label: rawCred.label,
      maskedKey: maskSecret(rawCred.keyLast4),
      model,
      latencyMs,
      error: cleanErr,
    };
  }
}

export async function upsertCustomProvider(input: {
  id?: number;
  slug: string;
  name: string;
  providerType: 'gemini' | 'openai' | 'anthropic' | 'openai_compatible';
  baseUrl: string;
  enabled: boolean;
  isDefault: boolean;
  priority: number;
  defaultLightModel: string;
  defaultStandardModel: string;
  defaultAdvancedModel: string;
  rateLimitRpm: number;
  modelsJson?: AiModelPricing[];
}): Promise<AiProviderItem> {
  if (input.baseUrl && !isSafeProviderBaseUrl(input.baseUrl)) {
    throw new Error('Provider Base URL must be a valid public HTTPS endpoint.');
  }

  if (!isDbConfigured) {
    if (input.isDefault) {
      mockStore.aiProviders.forEach((p) => {
        p.isDefault = false;
      });
    }
    if (input.id) {
      const idx = mockStore.aiProviders.findIndex((p) => p.id === input.id);
      if (idx === -1) throw new Error('Provider not found');
      mockStore.aiProviders[idx] = {
        ...mockStore.aiProviders[idx],
        ...input,
        modelsJson: input.modelsJson || mockStore.aiProviders[idx].modelsJson,
        updatedAt: new Date(),
      };
      return mockStore.aiProviders[idx];
    }
    const created: AiProviderItem = {
      id: nextMockId(),
      slug: input.slug.toLowerCase(),
      name: input.name,
      providerType: input.providerType,
      baseUrl: input.baseUrl,
      enabled: input.enabled,
      isDefault: input.isDefault,
      priority: input.priority,
      defaultLightModel: input.defaultLightModel,
      defaultStandardModel: input.defaultStandardModel,
      defaultAdvancedModel: input.defaultAdvancedModel,
      modelsJson: input.modelsJson || [
        {
          id: input.defaultLightModel,
          label: input.defaultLightModel,
          tier: 'light',
          inputPer1MTokensUsd: null,
          outputPer1MTokensUsd: null,
          freeTierAvailable: false,
          pricingNote: 'Custom provider pricing — verify billing on your provider dashboard.',
        },
      ],
      rateLimitRpm: input.rateLimitRpm,
      status: 'ready',
      lastError: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockStore.aiProviders.push(created);
    return created;
  }

  await ensureSeeded();
  if (input.isDefault) {
    await db.update(aiProviders).set({ isDefault: false });
  }
  if (input.id) {
    const [existing] = await db
      .select()
      .from(aiProviders)
      .where(eq(aiProviders.id, input.id))
      .limit(1);
    if (!existing) throw new Error('Provider not found');
    const [updated] = await db
      .update(aiProviders)
      .set({
        name: input.name,
        providerType: input.providerType,
        baseUrl: input.baseUrl,
        enabled: input.enabled,
        isDefault: input.isDefault,
        priority: input.priority,
        defaultLightModel: input.defaultLightModel,
        defaultStandardModel: input.defaultStandardModel,
        defaultAdvancedModel: input.defaultAdvancedModel,
        rateLimitRpm: input.rateLimitRpm,
        ...(input.modelsJson ? { modelsJson: input.modelsJson } : {}),
        updatedAt: new Date(),
      })
      .where(eq(aiProviders.id, input.id))
      .returning();
    return updated as AiProviderItem;
  }

  const [created] = await db
    .insert(aiProviders)
    .values({
      slug: input.slug.toLowerCase(),
      name: input.name,
      providerType: input.providerType,
      baseUrl: input.baseUrl,
      enabled: input.enabled,
      isDefault: input.isDefault,
      priority: input.priority,
      defaultLightModel: input.defaultLightModel,
      defaultStandardModel: input.defaultStandardModel,
      defaultAdvancedModel: input.defaultAdvancedModel,
      rateLimitRpm: input.rateLimitRpm,
      modelsJson: input.modelsJson || [
        {
          id: input.defaultLightModel,
          label: input.defaultLightModel,
          tier: 'light',
          inputPer1MTokensUsd: null,
          outputPer1MTokensUsd: null,
          freeTierAvailable: false,
          pricingNote: 'Custom provider pricing — verify billing on your provider dashboard.',
        },
      ],
      status: 'ready',
    })
    .returning();
  return created as AiProviderItem;
}

export interface AiExecutionOptions {
  taskType: string;
  complexity?: AiComplexity;
  systemInstruction: string;
  prompt: string;
  jsonSchema?: Record<string, unknown>;
  expectJson?: boolean;
  contentHash?: string;
  bypassCache?: boolean;
  providerSlug?: string;
  modelOverride?: string;
  maxOutputTokens?: number;
}

export interface AiRunResult {
  ok: boolean;
  text: string;
  providerSlug: string;
  model: string;
  cached: boolean;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: string;
  latencyMs: number;
  error?: string;
}

function calculateCostUsd(
  provider: AiProviderItem,
  modelId: string,
  promptTokens: number,
  completionTokens: number,
): string {
  const modelMeta = provider.modelsJson?.find((m) => m.id === modelId);
  if (
    !modelMeta ||
    modelMeta.inputPer1MTokensUsd === null ||
    modelMeta.outputPer1MTokensUsd === null
  ) {
    return '0.000000';
  }
  const cost =
    (promptTokens / 1_000_000) * modelMeta.inputPer1MTokensUsd +
    (completionTokens / 1_000_000) * modelMeta.outputPer1MTokensUsd;
  return cost.toFixed(6);
}

export async function recordUsageLog(entry: {
  providerSlug: string;
  credentialId: number | null;
  model: string;
  taskType: string;
  complexity: AiComplexity;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: string;
  cached: boolean;
  latencyMs: number;
  status: string;
  errorMessage?: string | null;
}): Promise<void> {
  if (!isDbConfigured) {
    mockStore.aiUsageLogs.unshift({
      id: nextMockId(),
      ...entry,
      errorMessage: entry.errorMessage ?? null,
      createdAt: new Date(),
    });
    if (mockStore.aiUsageLogs.length > 1000) {
      mockStore.aiUsageLogs.length = 1000;
    }
    return;
  }
  try {
    await db.insert(aiUsageLogs).values({
      ...entry,
      errorMessage: entry.errorMessage ?? null,
    });
  } catch (err) {
    console.error('Failed to insert AI usage log:', err);
  }
}

async function getDailyTokensConsumed(): Promise<number> {
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  if (!isDbConfigured) {
    return mockStore.aiUsageLogs
      .filter((l) => !l.cached && new Date(l.createdAt) >= todayStart)
      .reduce((acc, l) => acc + l.totalTokens, 0);
  }

  const rows = await db
    .select({ totalTokens: aiUsageLogs.totalTokens })
    .from(aiUsageLogs)
    .where(gte(aiUsageLogs.createdAt, todayStart));
  return rows.reduce((sum, r) => sum + (r.totalTokens || 0), 0);
}

async function invokeGemini(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  prompt: string;
  expectJson?: boolean;
  jsonSchema?: Record<string, unknown>;
}): Promise<{ text: string; promptTokens: number; completionTokens: number }> {
  const model = normalizeGeminiModel(params.model);
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const payload: Record<string, unknown> = {
    model,
    input: sanitizePromptInput(params.prompt, 12000),
    system_instruction: sanitizePromptInput(params.systemInstruction, 2000),
    store: false,
  };

  if (params.expectJson || params.jsonSchema) {
    payload['response_format'] = params.jsonSchema
      ? {
          type: 'text',
          mime_type: 'application/json',
          schema: params.jsonSchema,
        }
      : {
          type: 'text',
          mime_type: 'application/json',
        };
  }

  const interaction = (await ai.interactions.create(
    payload as unknown as Parameters<typeof ai.interactions.create>[0],
  )) as {
    output_text?: string;
    usage?: {
      total_input_tokens?: number;
      total_output_tokens?: number;
      input_tokens?: number;
      output_tokens?: number;
    };
  };

  const text = (interaction.output_text || '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty response');
  }
  const promptTokens =
    interaction.usage?.total_input_tokens ??
    interaction.usage?.input_tokens ??
    estimateTokensFromText(params.systemInstruction + params.prompt);
  const completionTokens =
    interaction.usage?.total_output_tokens ??
    interaction.usage?.output_tokens ??
    estimateTokensFromText(text);

  return { text, promptTokens, completionTokens };
}

async function invokeAnthropic(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  prompt: string;
  maxTokens: number;
}): Promise<{ text: string; promptTokens: number; completionTokens: number }> {
  const cleanBase = (params.baseUrl || 'https://api.anthropic.com').replace(/\/+$/, '');
  if (!isSafeProviderBaseUrl(cleanBase)) {
    throw new Error('Blocked unsafe Anthropic endpoint URL');
  }
  const endpoint = cleanBase.endsWith('/v1')
    ? `${cleanBase}/messages`
    : `${cleanBase}/v1/messages`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': params.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: params.maxTokens,
        system: sanitizePromptInput(params.systemInstruction, 2000),
        messages: [
          { role: 'user', content: sanitizePromptInput(params.prompt, 12000) },
        ],
      }),
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
      error?: { message?: string };
    } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {};
    }

    if (!res.ok) {
      const msg = parsed?.error?.message || `HTTP ${res.status} Anthropic upstream error`;
      const err = new Error(redactSecrets(msg)) as Error & { statusCode?: number };
      err.statusCode = res.status;
      throw err;
    }

    const text = (parsed.content || [])
      .filter((c) => c.type === 'text' && c.text)
      .map((c) => c.text || '')
      .join('\n')
      .trim();

    if (!text) {
      throw new Error('Anthropic returned an empty response');
    }

    const promptTokens =
      parsed.usage?.input_tokens ??
      estimateTokensFromText(params.systemInstruction + params.prompt);
    const completionTokens =
      parsed.usage?.output_tokens ?? estimateTokensFromText(text);

    return { text, promptTokens, completionTokens };
  } finally {
    clearTimeout(timeout);
  }
}

async function invokeOpenAiCompatible(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  prompt: string;
  maxTokens: number;
  expectJson?: boolean;
}): Promise<{ text: string; promptTokens: number; completionTokens: number }> {
  const cleanBase = params.baseUrl.replace(/\/+$/, '');
  if (!isSafeProviderBaseUrl(cleanBase)) {
    throw new Error('Blocked unsafe AI provider endpoint URL');
  }

  const endpoint = `${cleanBase}/chat/completions`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);

  try {
    const body: Record<string, unknown> = {
      model: params.model,
      messages: [
        { role: 'system', content: sanitizePromptInput(params.systemInstruction, 2000) },
        { role: 'user', content: sanitizePromptInput(params.prompt, 12000) },
      ],
      max_tokens: params.maxTokens,
      temperature: 0.3,
    };

    if (params.expectJson && cleanBase.includes('api.openai.com')) {
      body['response_format'] = { type: 'json_object' };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      error?: { message?: string; code?: string };
    } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {};
    }

    if (!res.ok) {
      const msg = parsed?.error?.message || `HTTP ${res.status} upstream error`;
      const err = new Error(redactSecrets(msg)) as Error & { statusCode?: number };
      err.statusCode = res.status;
      throw err;
    }

    const content = (parsed.choices?.[0]?.message?.content || '').trim();
    if (!content) {
      throw new Error('Provider returned an empty completion');
    }

    const promptTokens =
      parsed.usage?.prompt_tokens ??
      estimateTokensFromText(params.systemInstruction + params.prompt);
    const completionTokens =
      parsed.usage?.completion_tokens ?? estimateTokensFromText(content);

    return { text: content, promptTokens, completionTokens };
  } finally {
    clearTimeout(timeout);
  }
}

export async function runAiTask(options: AiExecutionOptions): Promise<AiRunResult> {
  const settings = await getAiSettings();
  const taskRouting = settings.taskModelsJson?.[options.taskType];
  const complexity: AiComplexity =
    options.complexity || taskRouting?.complexity || 'standard';
  const maxTokens = Math.min(
    options.maxOutputTokens || settings.maxResponseTokens || 1200,
    4000,
  );

  const normalizedPrompt = sanitizePromptInput(options.prompt, 12000);
  const normalizedSystem = sanitizePromptInput(options.systemInstruction, 2000);
  const contentHash =
    options.contentHash || sha256Hex(`${normalizedSystem}\n${normalizedPrompt}`);
  const cacheKey = sha256Hex(
    `${options.taskType}|${complexity}|${options.providerSlug || ''}|${options.modelOverride || ''}|${contentHash}`,
  );

  // 1. Response cache lookup (huge token savings!)
  if (!options.bypassCache && settings.cacheTtlMinutes > 0) {
    const now = new Date();
    if (!isDbConfigured) {
      const cached = mockStore.aiCacheEntries.find(
        (c) => c.cacheKey === cacheKey && new Date(c.expiresAt) > now,
      );
      if (cached) {
        cached.hits += 1;
        await recordUsageLog({
          providerSlug: 'cache',
          credentialId: null,
          model: cached.model,
          taskType: options.taskType,
          complexity,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          estimatedCostUsd: '0.000000',
          cached: true,
          latencyMs: 1,
          status: 'cached',
        });
        return {
          ok: true,
          text: cached.responseText,
          providerSlug: 'cache',
          model: cached.model,
          cached: true,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          estimatedCostUsd: '0.000000',
          latencyMs: 1,
        };
      }
    } else {
      const [cached] = await db
        .select()
        .from(aiCacheEntries)
        .where(eq(aiCacheEntries.cacheKey, cacheKey))
        .limit(1);
      if (cached && new Date(cached.expiresAt) > now) {
        await db
          .update(aiCacheEntries)
          .set({ hits: sql`${aiCacheEntries.hits} + 1` })
          .where(eq(aiCacheEntries.id, cached.id));
        await recordUsageLog({
          providerSlug: 'cache',
          credentialId: null,
          model: cached.model,
          taskType: options.taskType,
          complexity,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          estimatedCostUsd: '0.000000',
          cached: true,
          latencyMs: 2,
          status: 'cached',
        });
        return {
          ok: true,
          text: cached.responseText,
          providerSlug: 'cache',
          model: cached.model,
          cached: true,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          estimatedCostUsd: '0.000000',
          latencyMs: 2,
        };
      }
    }
  }

  // 2. Coalesce duplicate in-flight identical requests
  const inflight = inFlightRequests.get(cacheKey);
  if (inflight) {
    return inflight;
  }

  const executionPromise = (async (): Promise<AiRunResult> => {
    const usedToday = await getDailyTokensConsumed();
    if (settings.dailyTokenBudget > 0 && usedToday >= settings.dailyTokenBudget) {
      return {
        ok: false,
        text: '',
        providerSlug: 'none',
        model: 'none',
        cached: false,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        estimatedCostUsd: '0.000000',
        latencyMs: 0,
        error: `Daily AI token budget (${settings.dailyTokenBudget.toLocaleString()} tokens) reached. Increase budget in AI Settings or rely on deterministic analysis.`,
      };
    }

    const providers = await listAiProviders();
    const enabledProviders = providers.filter((p) => p.enabled);
    const preferredSlug =
      options.providerSlug || taskRouting?.providerSlug || settings.defaultProviderSlug || 'gemini';

    const orderedSlugs = Array.from(
      new Set([
        preferredSlug,
        ...(settings.fallbackOrderJson || []),
        ...enabledProviders.map((p) => p.slug),
      ]),
    );

    const today = todayUtcDate();
    const rawCreds = isDbConfigured
      ? await db.select().from(aiCredentials).orderBy(asc(aiCredentials.priority), asc(aiCredentials.id))
      : [...mockStore.aiCredentials].sort((a, b) => a.priority - b.priority);

    const errors: string[] = [];

    for (const slug of orderedSlugs) {
      const provider = enabledProviders.find((p) => p.slug === slug);
      if (!provider) continue;

      const selectedModel =
        options.modelOverride ||
        (slug === taskRouting?.providerSlug && taskRouting?.model
          ? taskRouting.model
          : complexity === 'light'
            ? provider.defaultLightModel
            : complexity === 'advanced'
              ? provider.defaultAdvancedModel
              : provider.defaultStandardModel);

      // Gather key candidates for this provider (DB encrypted keys first, then server env key fallback)
      const nowTime = Date.now();
      const candidateKeys: Array<{ credentialId: number | null; apiKey: string; label: string }> = [];

      for (const cred of rawCreds) {
        if (cred.providerId !== provider.id || !cred.enabled) continue;
        if (cred.cooldownUntil && new Date(cred.cooldownUntil).getTime() > nowTime) continue;
        const used = cred.lastResetDate === today ? cred.tokensUsedToday : 0;
        if (cred.dailyTokenLimit > 0 && used >= cred.dailyTokenLimit) continue;
        try {
          const decrypted = decryptApiKey(
            cred.encryptedApiKey,
            cred.keyIv,
            cred.keyAuthTag,
          );
          if (decrypted.trim()) {
            candidateKeys.push({
              credentialId: cred.id,
              apiKey: decrypted.trim(),
              label: cred.label,
            });
          }
        } catch {
          errors.push(`${provider.name} (${cred.label}): failed to decrypt stored key`);
        }
      }

      if (provider.slug === 'gemini') {
        const envGeminiKey = (process.env['GEMINI_API_KEY'] || '').trim();
        if (envGeminiKey && envGeminiKey !== 'MY_GEMINI_API_KEY') {
          candidateKeys.push({
            credentialId: null,
            apiKey: envGeminiKey,
            label: 'Server Environment Key',
          });
        }
      } else if (provider.slug === 'openai') {
        const envOpenAiKey = (process.env['OPENAI_API_KEY'] || '').trim();
        if (envOpenAiKey) {
          candidateKeys.push({
            credentialId: null,
            apiKey: envOpenAiKey,
            label: 'Server Environment Key',
          });
        }
      } else if (provider.slug === 'anthropic') {
        const envAnthropicKey = (process.env['ANTHROPIC_API_KEY'] || '').trim();
        if (envAnthropicKey) {
          candidateKeys.push({
            credentialId: null,
            apiKey: envAnthropicKey,
            label: 'Server Environment Key',
          });
        }
      }

      for (const keyCandidate of candidateKeys) {
        const started = Date.now();
        try {
          const response =
            provider.providerType === 'gemini'
              ? await invokeGemini({
                  apiKey: keyCandidate.apiKey,
                  model: selectedModel,
                  systemInstruction: normalizedSystem,
                  prompt: normalizedPrompt,
                  expectJson: options.expectJson,
                  jsonSchema: options.jsonSchema,
                })
              : provider.providerType === 'anthropic'
                ? await invokeAnthropic({
                    baseUrl: provider.baseUrl || 'https://api.anthropic.com',
                    apiKey: keyCandidate.apiKey,
                    model: selectedModel,
                    systemInstruction: normalizedSystem,
                    prompt: normalizedPrompt,
                    maxTokens,
                  })
                : await invokeOpenAiCompatible({
                    baseUrl: provider.baseUrl || 'https://api.openai.com/v1',
                    apiKey: keyCandidate.apiKey,
                    model: selectedModel,
                    systemInstruction: normalizedSystem,
                    prompt: normalizedPrompt,
                    maxTokens,
                    expectJson: options.expectJson,
                  });

          const latencyMs = Date.now() - started;
          const totalTokens = response.promptTokens + response.completionTokens;
          const costUsd = calculateCostUsd(
            provider,
            selectedModel,
            response.promptTokens,
            response.completionTokens,
          );

          // Update credential telemetry
          if (keyCandidate.credentialId) {
            if (!isDbConfigured) {
              const c = mockStore.aiCredentials.find((x) => x.id === keyCandidate.credentialId);
              if (c) {
                const prevToday = c.lastResetDate === today ? c.tokensUsedToday : 0;
                c.tokensUsedToday = prevToday + totalTokens;
                c.lastResetDate = today;
                c.lastUsedAt = new Date();
                c.errorCount = 0;
                c.lastError = null;
                c.cooldownUntil = null;
              }
            } else {
              const c = rawCreds.find((x) => x.id === keyCandidate.credentialId);
              const prevToday = c && c.lastResetDate === today ? c.tokensUsedToday : 0;
              await db
                .update(aiCredentials)
                .set({
                  tokensUsedToday: prevToday + totalTokens,
                  lastResetDate: today,
                  lastUsedAt: new Date(),
                  errorCount: 0,
                  lastError: null,
                  cooldownUntil: null,
                  updatedAt: new Date(),
                })
                .where(eq(aiCredentials.id, keyCandidate.credentialId));
            }
          }

          await recordUsageLog({
            providerSlug: provider.slug,
            credentialId: keyCandidate.credentialId,
            model: selectedModel,
            taskType: options.taskType,
            complexity,
            promptTokens: response.promptTokens,
            completionTokens: response.completionTokens,
            totalTokens,
            estimatedCostUsd: costUsd,
            cached: false,
            latencyMs,
            status: slug === preferredSlug ? 'success' : 'fallback',
          });

          // Cache response for token reuse
          if (!options.bypassCache && settings.cacheTtlMinutes > 0) {
            const expiresAt = new Date(Date.now() + settings.cacheTtlMinutes * 60_000);
            if (!isDbConfigured) {
              const existingIdx = mockStore.aiCacheEntries.findIndex((c) => c.cacheKey === cacheKey);
              const entry = {
                id: nextMockId(),
                cacheKey,
                taskType: options.taskType,
                contentHash,
                model: selectedModel,
                responseText: response.text,
                promptTokensSaved: totalTokens,
                hits: 0,
                expiresAt,
                createdAt: new Date(),
              };
              if (existingIdx >= 0) mockStore.aiCacheEntries[existingIdx] = entry;
              else mockStore.aiCacheEntries.push(entry);
            } else {
              await db
                .insert(aiCacheEntries)
                .values({
                  cacheKey,
                  taskType: options.taskType,
                  contentHash,
                  model: selectedModel,
                  responseText: response.text,
                  promptTokensSaved: totalTokens,
                  hits: 0,
                  expiresAt,
                })
                .onConflictDoUpdate({
                  target: aiCacheEntries.cacheKey,
                  set: {
                    responseText: response.text,
                    model: selectedModel,
                    promptTokensSaved: totalTokens,
                    expiresAt,
                  },
                });
            }
          }

          return {
            ok: true,
            text: response.text,
            providerSlug: provider.slug,
            model: selectedModel,
            cached: false,
            promptTokens: response.promptTokens,
            completionTokens: response.completionTokens,
            totalTokens,
            estimatedCostUsd: costUsd,
            latencyMs,
          };
        } catch (err) {
          const latencyMs = Date.now() - started;
          const cleanErr = redactSecrets(err instanceof Error ? err.message : String(err));
          errors.push(`${provider.name} (${keyCandidate.label}): ${cleanErr}`);
          const isRateLimit =
            /429|quota|rate|resource_exhausted|limit/i.test(cleanErr);
          const cooldownMs = isRateLimit ? 5 * 60_000 : 60_000;
          const nextCooldown = new Date(Date.now() + cooldownMs);

          if (keyCandidate.credentialId) {
            if (!isDbConfigured) {
              const c = mockStore.aiCredentials.find((x) => x.id === keyCandidate.credentialId);
              if (c) {
                c.errorCount += 1;
                c.lastError = cleanErr;
                c.cooldownUntil = nextCooldown;
              }
            } else {
              await db
                .update(aiCredentials)
                .set({
                  errorCount: sql`${aiCredentials.errorCount} + 1`,
                  lastError: cleanErr,
                  cooldownUntil: nextCooldown,
                  updatedAt: new Date(),
                })
                .where(eq(aiCredentials.id, keyCandidate.credentialId));
            }
          }

          await recordUsageLog({
            providerSlug: provider.slug,
            credentialId: keyCandidate.credentialId,
            model: selectedModel,
            taskType: options.taskType,
            complexity,
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            estimatedCostUsd: '0.000000',
            cached: false,
            latencyMs,
            status: 'error',
            errorMessage: cleanErr,
          });
        }
      }
    }

    return {
      ok: false,
      text: '',
      providerSlug: 'none',
      model: 'none',
      cached: false,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: '0.000000',
      latencyMs: 0,
      error:
        errors[0] ||
        'No active AI API credential configured. Add a Gemini, OpenAI, Groq, or OpenRouter key in AI Provider Management (or ensure GEMINI_API_KEY is configured on the server).',
    };
  })();

  inFlightRequests.set(cacheKey, executionPromise);
  try {
    return await executionPromise;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

export async function getAiUsageStats() {
  const logs = !isDbConfigured
    ? [...mockStore.aiUsageLogs].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
    : await db
        .select()
        .from(aiUsageLogs)
        .orderBy(desc(aiUsageLogs.createdAt))
        .limit(300);

  const cacheCount = !isDbConfigured
    ? mockStore.aiCacheEntries.length
    : (await db.select().from(aiCacheEntries)).length;

  let totalTokens = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let totalCostUsd = 0;
  let cacheHits = 0;
  let errorsCount = 0;
  const byProvider: Record<string, { requests: number; tokens: number; costUsd: number; errors: number }> = {};
  const byTask: Record<string, { requests: number; tokens: number }> = {};

  for (const l of logs) {
    if (l.cached) {
      cacheHits += 1;
    } else if (l.status === 'error') {
      errorsCount += 1;
    }
    totalTokens += l.totalTokens || 0;
    promptTokens += l.promptTokens || 0;
    completionTokens += l.completionTokens || 0;
    totalCostUsd += Number(l.estimatedCostUsd || 0) || 0;

    if (!byProvider[l.providerSlug]) {
      byProvider[l.providerSlug] = { requests: 0, tokens: 0, costUsd: 0, errors: 0 };
    }
    byProvider[l.providerSlug].requests += 1;
    byProvider[l.providerSlug].tokens += l.totalTokens || 0;
    byProvider[l.providerSlug].costUsd += Number(l.estimatedCostUsd || 0) || 0;
    if (l.status === 'error') byProvider[l.providerSlug].errors += 1;

    if (!byTask[l.taskType]) {
      byTask[l.taskType] = { requests: 0, tokens: 0 };
    }
    byTask[l.taskType].requests += 1;
    byTask[l.taskType].tokens += l.totalTokens || 0;
  }

  return {
    summary: {
      totalRequests: logs.length,
      totalTokens,
      promptTokens,
      completionTokens,
      estimatedCostUsd: totalCostUsd.toFixed(6),
      cacheHits,
      cachedEntriesCount: cacheCount,
      errorsCount,
    },
    byProvider,
    byTask,
    recentLogs: logs.slice(0, 100),
  };
}

export async function getActiveApiKeyForProvider(
  slug: string,
): Promise<{ apiKey: string; credentialId: number | null; provider: AiProviderItem } | null> {
  const providers = await listAiProviders();
  const provider = providers.find((p) => p.slug === slug && p.enabled);
  if (!provider) return null;

  const today = todayUtcDate();
  const nowTime = Date.now();
  const rawCreds = isDbConfigured
    ? await db.select().from(aiCredentials).orderBy(asc(aiCredentials.priority), asc(aiCredentials.id))
    : [...mockStore.aiCredentials].sort((a, b) => a.priority - b.priority);

  for (const cred of rawCreds) {
    if (cred.providerId !== provider.id || !cred.enabled) continue;
    if (cred.cooldownUntil && new Date(cred.cooldownUntil).getTime() > nowTime) continue;
    const used = cred.lastResetDate === today ? cred.tokensUsedToday : 0;
    if (cred.dailyTokenLimit > 0 && used >= cred.dailyTokenLimit) continue;
    try {
      const decrypted = decryptApiKey(
        cred.encryptedApiKey,
        cred.keyIv,
        cred.keyAuthTag,
      );
      if (decrypted.trim()) {
        return { apiKey: decrypted.trim(), credentialId: cred.id, provider };
      }
    } catch {
      continue;
    }
  }

  if (slug === 'gemini') {
    const envKey = (process.env['GEMINI_API_KEY'] || '').trim();
    if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
      return { apiKey: envKey, credentialId: null, provider };
    }
  } else if (slug === 'openai') {
    const envKey = (process.env['OPENAI_API_KEY'] || '').trim();
    if (envKey) {
      return { apiKey: envKey, credentialId: null, provider };
    }
  } else if (slug === 'anthropic') {
    const envKey = (process.env['ANTHROPIC_API_KEY'] || '').trim();
    if (envKey) {
      return { apiKey: envKey, credentialId: null, provider };
    }
  }

  return null;
}

