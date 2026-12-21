import type { AiAutomationConfig } from '../../types/ai.ts';
import { generateBlogIdeas } from './blogIdeasEngine.ts';
import { runHealthAndSecurityScan } from './healthSecurityMonitor.ts';
import { getAiSettings, logAiActivity, updateAiSettings } from './providers.ts';
import { generateRecommendations } from './recommendationsEngine.ts';
import { runFullSeoAudit } from './seoAnalyzer.ts';
import { discoverLiveTrends } from './trendService.ts';

export type AutomationJobKey = keyof AiAutomationConfig;

let schedulerStarted = false;
let schedulerInterval: ReturnType<typeof setInterval> | null = null;
const activeJobs = new Set<string>();

export async function runAutomationJob(
  jobKey: AutomationJobKey,
  triggerType: 'scheduled' | 'manual' = 'manual',
  actorEmail = 'scheduler',
): Promise<{ jobKey: AutomationJobKey; status: string; message: string }> {
  if (activeJobs.has(jobKey)) {
    return { jobKey, status: 'skipped', message: 'Job is already running.' };
  }
  activeJobs.add(jobKey);

  try {
    let message = 'Completed';
    switch (jobKey) {
      case 'dailyHealthCheck':
      case 'brokenLinkMonitor':
      case 'securityCheck': {
        const res = await runHealthAndSecurityScan(actorEmail);
        message = `Health ${res.report.healthScore}/100 · Security ${res.report.securityScore}/100`;
        break;
      }
      case 'weeklySeoAudit':
      case 'outdatedPostDetection': {
        const res = await runFullSeoAudit(actorEmail);
        message = `SEO ${res.report.overallScore}/100 across ${res.report.analyzedCount} URLs`;
        break;
      }
      case 'trendDiscovery': {
        const res = await discoverLiveTrends([], true);
        message = `Discovered ${res.verifiedCount} verified live trend topics`;
        break;
      }
      case 'weeklyBlogIdeas': {
        const res = await generateBlogIdeas({ count: 10, useAi: true, actorEmail });
        message = `Generated ${res.newlyCreatedCount} non-duplicate blog ideas`;
        break;
      }
      case 'monthlyContentGap': {
        const res = await generateRecommendations({ useAi: true, actorEmail });
        message = `Updated ${res.recommendations.length} content/SEO recommendations`;
        break;
      }
    }

    const settings = await getAiSettings();
    const updatedConfig: AiAutomationConfig = {
      ...settings.automationConfigJson,
      [jobKey]: {
        ...settings.automationConfigJson[jobKey],
        lastRunAt: new Date().toISOString(),
        lastStatus: `ok (${triggerType}): ${message}`,
      },
    };
    await updateAiSettings({ automationConfigJson: updatedConfig });

    return { jobKey, status: 'ok', message };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Automation job failed';
    try {
      const settings = await getAiSettings();
      const updatedConfig: AiAutomationConfig = {
        ...settings.automationConfigJson,
        [jobKey]: {
          ...settings.automationConfigJson[jobKey],
          lastRunAt: new Date().toISOString(),
          lastStatus: `error: ${errMsg.slice(0, 120)}`,
        },
      };
      await updateAiSettings({ automationConfigJson: updatedConfig });
    } catch {
      // ignore secondary persistence error
    }
    await logAiActivity({
      actorEmail,
      action: 'AUTOMATION_JOB_FAILED',
      taskType: jobKey,
      summary: `Job ${jobKey} failed: ${errMsg}`,
      status: 'error',
    });
    return { jobKey, status: 'error', message: errMsg };
  } finally {
    activeJobs.delete(jobKey);
  }
}

async function checkDueAutomationJobs(): Promise<void> {
  try {
    const settings = await getAiSettings();
    const now = Date.now();
    const config = settings.automationConfigJson;

    for (const [rawKey, job] of Object.entries(config)) {
      if (!job?.enabled) continue;
      const lastRun = job.lastRunAt ? new Date(job.lastRunAt).getTime() : 0;
      const intervalMs = Math.max(1, job.intervalHours || 24) * 3_600_000;
      if (now - lastRun >= intervalMs) {
        await runAutomationJob(rawKey as AutomationJobKey, 'scheduled', 'scheduler');
      }
    }
  } catch (err) {
    console.error('AI scheduler tick error:', err);
  }
}

export function startAiScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;

  // Run an initial background health + SEO baseline 8 seconds after boot if never run
  setTimeout(() => {
    void (async () => {
      try {
        const settings = await getAiSettings();
        if (!settings.automationConfigJson.dailyHealthCheck.lastRunAt) {
          await runAutomationJob('dailyHealthCheck', 'scheduled', 'scheduler');
        }
        if (!settings.automationConfigJson.weeklySeoAudit.lastRunAt) {
          await runAutomationJob('weeklySeoAudit', 'scheduled', 'scheduler');
        }
      } catch {
        // ignore startup background check errors
      }
    })();
  }, 8000);

  schedulerInterval = setInterval(() => {
    void checkDueAutomationJobs();
  }, 60 * 60_000);
  if (typeof schedulerInterval.unref === 'function') {
    schedulerInterval.unref();
  }
}
