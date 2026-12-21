import { asc, desc, eq } from 'drizzle-orm';
import { db, isDbConfigured } from '../../db/index.ts';
import { mockStore, nextMockId } from '../../db/mockStore.ts';
import { aiTaskCheckpoints, aiTasks } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import type {
  AiTaskCheckpointItem,
  AiTaskErrorEntry,
  AiTaskItem,
  AiTaskStatus,
} from '../../types/ai.ts';
import { redactSecrets } from './crypto.ts';
import { logAiActivity } from './providers.ts';

function genIdempotencyKey(taskType: string, keyHint?: string): string {
  const base = (keyHint || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .slice(0, 80);
  return `${taskType}:${base}`;
}

export async function createOrGetTask(input: {
  taskKey: string;
  idempotencyKey?: string;
  taskType: string;
  title: string;
  originalPrompt?: string;
  optimizedPrompt?: string;
  selectedProviderSlug?: string;
  selectedModel?: string;
  remainingSteps?: string[];
  configJson?: Record<string, unknown>;
  status?: AiTaskStatus;
  draftPostId?: number | null;
  actorEmail?: string;
}): Promise<{ task: AiTaskItem; reused: boolean }> {
  const idempotencyKey = input.idempotencyKey?.trim() || genIdempotencyKey(input.taskType);

  if (!isDbConfigured) {
    const existing = mockStore.aiTasks.find((t) => t.idempotencyKey === idempotencyKey);
    if (existing) {
      return { task: existing, reused: true };
    }
    const now = new Date();
    const task: AiTaskItem = {
      id: nextMockId(),
      taskKey: input.taskKey,
      idempotencyKey,
      taskType: input.taskType,
      title: input.title.slice(0, 200),
      originalPrompt: input.originalPrompt || '',
      optimizedPrompt: input.optimizedPrompt || '',
      selectedProviderSlug: input.selectedProviderSlug || 'gemini',
      selectedModel: input.selectedModel || 'gemini-helium',
      currentProviderSlug: input.selectedProviderSlug || 'gemini',
      currentModel: input.selectedModel || 'gemini-helium',
      completedStepsJson: [],
      currentStep: input.remainingSteps?.[0] || '',
      remainingStepsJson: input.remainingSteps || [],
      outputJson: {},
      configJson: input.configJson || {},
      totalPromptTokens: 0,
      totalCompletionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: '0.000000',
      retryCount: 0,
      maxRetries: 3,
      errorHistoryJson: [],
      status: input.status || 'pending',
      draftPostId: input.draftPostId ?? null,
      actorEmail: input.actorEmail || 'admin',
      createdAt: now,
      updatedAt: now,
    };
    mockStore.aiTasks.unshift(task);
    if (mockStore.aiTasks.length > 200) mockStore.aiTasks.length = 200;
    return { task, reused: false };
  }

  await ensureSeeded();
  const [existing] = await db
    .select()
    .from(aiTasks)
    .where(eq(aiTasks.idempotencyKey, idempotencyKey))
    .limit(1);
  if (existing) {
    return { task: existing as unknown as AiTaskItem, reused: true };
  }

  const [created] = await db
    .insert(aiTasks)
    .values({
      taskKey: input.taskKey,
      idempotencyKey,
      taskType: input.taskType,
      title: input.title.slice(0, 200),
      originalPrompt: input.originalPrompt || '',
      optimizedPrompt: input.optimizedPrompt || '',
      selectedProviderSlug: input.selectedProviderSlug || 'gemini',
      selectedModel: input.selectedModel || 'gemini-helium',
      currentProviderSlug: input.selectedProviderSlug || 'gemini',
      currentModel: input.selectedModel || 'gemini-helium',
      completedStepsJson: [],
      currentStep: input.remainingSteps?.[0] || '',
      remainingStepsJson: input.remainingSteps || [],
      outputJson: {},
      configJson: input.configJson || {},
      status: input.status || 'pending',
      draftPostId: input.draftPostId ?? null,
      actorEmail: input.actorEmail || 'admin',
    })
    .returning();

  return { task: created as unknown as AiTaskItem, reused: false };
}

export async function listTasks(options?: {
  status?: string;
  taskType?: string;
  limit?: number;
}): Promise<AiTaskItem[]> {
  const limit = Math.min(Math.max(options?.limit || 60, 1), 200);
  let rows: AiTaskItem[];

  if (!isDbConfigured) {
    rows = [...mockStore.aiTasks].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  } else {
    await ensureSeeded();
    rows = (await db
      .select()
      .from(aiTasks)
      .orderBy(desc(aiTasks.updatedAt))
      .limit(limit)) as unknown as AiTaskItem[];
  }

  if (options?.status && options.status !== 'all') {
    rows = rows.filter((r) => r.status === options.status);
  }
  if (options?.taskType && options.taskType !== 'all') {
    rows = rows.filter((r) => r.taskType === options.taskType);
  }
  return rows.slice(0, limit);
}

export async function getTaskWithCheckpoints(taskId: number): Promise<{
  task: AiTaskItem;
  checkpoints: AiTaskCheckpointItem[];
} | null> {
  if (!isDbConfigured) {
    const task = mockStore.aiTasks.find((t) => t.id === taskId);
    if (!task) return null;
    const checkpoints = mockStore.aiTaskCheckpoints
      .filter((c) => c.taskId === taskId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return { task, checkpoints };
  }

  await ensureSeeded();
  const [task] = await db.select().from(aiTasks).where(eq(aiTasks.id, taskId)).limit(1);
  if (!task) return null;
  const checkpoints = await db
    .select()
    .from(aiTaskCheckpoints)
    .where(eq(aiTaskCheckpoints.taskId, taskId))
    .orderBy(asc(aiTaskCheckpoints.createdAt));

  return {
    task: task as unknown as AiTaskItem,
    checkpoints: checkpoints as unknown as AiTaskCheckpointItem[],
  };
}

export async function updateTask(
  taskId: number,
  patch: Partial<{
    title: string;
    originalPrompt: string;
    optimizedPrompt: string;
    selectedProviderSlug: string;
    selectedModel: string;
    currentProviderSlug: string;
    currentModel: string;
    completedStepsJson: string[];
    currentStep: string;
    remainingStepsJson: string[];
    outputJson: Record<string, unknown>;
    configJson: Record<string, unknown>;
    totalPromptTokens: number;
    totalCompletionTokens: number;
    totalTokens: number;
    estimatedCostUsd: string;
    retryCount: number;
    errorHistoryJson: AiTaskErrorEntry[];
    status: AiTaskStatus;
    draftPostId: number | null;
  }>,
): Promise<AiTaskItem | null> {
  if (!isDbConfigured) {
    const idx = mockStore.aiTasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return null;
    mockStore.aiTasks[idx] = {
      ...mockStore.aiTasks[idx],
      ...patch,
      updatedAt: new Date(),
    };
    return mockStore.aiTasks[idx];
  }

  await ensureSeeded();
  const [updated] = await db
    .update(aiTasks)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(aiTasks.id, taskId))
    .returning();
  return updated ? (updated as unknown as AiTaskItem) : null;
}

export async function saveCheckpoint(input: {
  taskId: number;
  stepKey: string;
  providerSlug: string;
  model: string;
  contentJson: Record<string, unknown>;
  tokensUsed: number;
}): Promise<AiTaskCheckpointItem> {
  if (!isDbConfigured) {
    const cp: AiTaskCheckpointItem = {
      id: nextMockId(),
      taskId: input.taskId,
      stepKey: input.stepKey,
      providerSlug: input.providerSlug,
      model: input.model,
      contentJson: input.contentJson,
      tokensUsed: input.tokensUsed,
      createdAt: new Date(),
    };
    mockStore.aiTaskCheckpoints.push(cp);
    return cp;
  }

  await ensureSeeded();
  const [created] = await db
    .insert(aiTaskCheckpoints)
    .values({
      taskId: input.taskId,
      stepKey: input.stepKey,
      providerSlug: input.providerSlug,
      model: input.model,
      contentJson: input.contentJson,
      tokensUsed: input.tokensUsed,
    })
    .returning();
  return created as unknown as AiTaskCheckpointItem;
}

export async function recordTaskError(input: {
  taskId: number;
  stepKey: string;
  providerSlug: string;
  model: string;
  message: string;
  status?: AiTaskStatus;
}): Promise<AiTaskItem | null> {
  const existing = await getTaskWithCheckpoints(input.taskId);
  if (!existing) return null;
  const entry: AiTaskErrorEntry = {
    at: new Date().toISOString(),
    stepKey: input.stepKey,
    providerSlug: input.providerSlug,
    model: input.model,
    message: redactSecrets(input.message).slice(0, 400),
  };
  const nextHistory = [...(existing.task.errorHistoryJson || []), entry].slice(-20);
  return updateTask(input.taskId, {
    errorHistoryJson: nextHistory,
    retryCount: (existing.task.retryCount || 0) + 1,
    ...(input.status ? { status: input.status } : {}),
  });
}

export async function pauseTask(taskId: number, actorEmail = 'admin'): Promise<AiTaskItem | null> {
  const updated = await updateTask(taskId, { status: 'paused' });
  if (updated) {
    await logAiActivity({
      actorEmail,
      action: 'AI_TASK_PAUSED',
      taskType: updated.taskType,
      summary: `Paused task "${updated.title}" at step "${updated.currentStep || 'start'}".`,
    });
  }
  return updated;
}

export async function cancelTask(taskId: number, actorEmail = 'admin'): Promise<AiTaskItem | null> {
  const updated = await updateTask(taskId, { status: 'cancelled' });
  if (updated) {
    await logAiActivity({
      actorEmail,
      action: 'AI_TASK_CANCELLED',
      taskType: updated.taskType,
      summary: `Cancelled task "${updated.title}".`,
      status: 'warning',
    });
  }
  return updated;
}

export async function switchTaskProvider(
  taskId: number,
  providerSlug: string,
  model?: string,
  actorEmail = 'admin',
): Promise<AiTaskItem | null> {
  const existing = await getTaskWithCheckpoints(taskId);
  if (!existing) return null;
  const nextModel = model?.trim() || existing.task.currentModel;
  const updated = await updateTask(taskId, {
    currentProviderSlug: providerSlug,
    currentModel: nextModel,
    selectedProviderSlug: providerSlug,
    selectedModel: nextModel,
  });
  if (updated) {
    await logAiActivity({
      actorEmail,
      action: 'AI_TASK_PROVIDER_SWITCHED',
      taskType: updated.taskType,
      summary: `Switched task "${updated.title}" provider to ${providerSlug} (${nextModel}).`,
    });
  }
  return updated;
}
