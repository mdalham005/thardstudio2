import type { AiAutomationConfig, AiModelPricing } from '../types/ai.ts';

export const DEFAULT_AI_AUTOMATION_CONFIG: AiAutomationConfig = {
  dailyHealthCheck: { enabled: true, intervalHours: 24, lastRunAt: null, lastStatus: null },
  weeklySeoAudit: { enabled: true, intervalHours: 168, lastRunAt: null, lastStatus: null },
  trendDiscovery: { enabled: true, intervalHours: 24, lastRunAt: null, lastStatus: null },
  weeklyBlogIdeas: { enabled: true, intervalHours: 168, lastRunAt: null, lastStatus: null },
  monthlyContentGap: { enabled: true, intervalHours: 720, lastRunAt: null, lastStatus: null },
  outdatedPostDetection: { enabled: true, intervalHours: 168, lastRunAt: null, lastStatus: null },
  brokenLinkMonitor: { enabled: true, intervalHours: 24, lastRunAt: null, lastStatus: null },
  securityCheck: { enabled: true, intervalHours: 24, lastRunAt: null, lastStatus: null },
};

export const DEFAULT_TASK_MODELS: Record<
  string,
  { complexity: 'light' | 'standard' | 'advanced'; providerSlug: string; model: string }
> = {
  seo_title: { complexity: 'light', providerSlug: 'gemini', model: 'gemini-3.5-flash-lite' },
  meta_description: { complexity: 'light', providerSlug: 'gemini', model: 'gemini-3.5-flash-lite' },
  keyword_cluster: { complexity: 'light', providerSlug: 'gemini', model: 'gemini-3.5-flash-lite' },
  prompt_optimize: { complexity: 'light', providerSlug: 'gemini', model: 'gemini-3.5-flash-lite' },
  section_action: { complexity: 'standard', providerSlug: 'gemini', model: 'gemini-helium' },
  blog_ideas: { complexity: 'standard', providerSlug: 'gemini', model: 'gemini-helium' },
  seo_analysis: { complexity: 'standard', providerSlug: 'gemini', model: 'gemini-helium' },
  recommendations: { complexity: 'standard', providerSlug: 'gemini', model: 'gemini-helium' },
  admin_assistant: { complexity: 'standard', providerSlug: 'gemini', model: 'gemini-helium' },
  full_article: { complexity: 'advanced', providerSlug: 'gemini', model: 'gemini-helium' },
  image_prompt: { complexity: 'light', providerSlug: 'gemini', model: 'gemini-3.5-flash-lite' },
  image_generation: { complexity: 'standard', providerSlug: 'gemini', model: 'gemini-3.1-flash-lite-image' },
};

export interface BuiltInProviderSeed {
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
  modelsJson: AiModelPricing[];
}

export const BUILTIN_AI_PROVIDERS: BuiltInProviderSeed[] = [
  {
    slug: 'gemini',
    name: 'Google Gemini',
    providerType: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com',
    enabled: true,
    isDefault: true,
    priority: 1,
    defaultLightModel: 'gemini-3.5-flash-lite',
    defaultStandardModel: 'gemini-helium',
    defaultAdvancedModel: 'gemini-helium',
    rateLimitRpm: 60,
    modelsJson: [
      {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash Lite',
        tier: 'light',
        inputPer1MTokensUsd: 0.10,
        outputPer1MTokensUsd: 0.40,
        freeTierAvailable: true,
        pricingNote: 'Free tier available (rate-limited); low-cost light model for metadata & keywords.',
      },
      {
        id: 'gemini-helium',
        label: 'Gemini Helium (Flash)',
        tier: 'standard',
        inputPer1MTokensUsd: 0.30,
        outputPer1MTokensUsd: 2.50,
        freeTierAvailable: true,
        pricingNote: 'Free tier available (rate-limited); balanced speed & reasoning for SEO, ideas & chat.',
      },
      {
        id: 'gemini-4-neon',
        label: 'Gemini 4 Neon (Pro)',
        tier: 'advanced',
        inputPer1MTokensUsd: 1.25,
        outputPer1MTokensUsd: 10.0,
        freeTierAvailable: false,
        pricingNote: 'Paid API key required — advanced deep SEO synthesis & long-form drafting.',
      },
      {
        id: 'gemini-4-carbon',
        label: 'Gemini 4 Carbon',
        tier: 'advanced',
        inputPer1MTokensUsd: 2.0,
        outputPer1MTokensUsd: 12.0,
        freeTierAvailable: false,
        pricingNote: 'Paid API key required — highest reasoning depth.',
      },
    ],
  },
  {
    slug: 'openai',
    name: 'OpenAI ChatGPT',
    providerType: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    enabled: true,
    isDefault: false,
    priority: 2,
    defaultLightModel: 'gpt-4o-mini',
    defaultStandardModel: 'gpt-4o-mini',
    defaultAdvancedModel: 'gpt-4o',
    rateLimitRpm: 60,
    modelsJson: [
      {
        id: 'gpt-4o-mini',
        label: 'GPT-4o mini',
        tier: 'light',
        inputPer1MTokensUsd: 0.15,
        outputPer1MTokensUsd: 0.60,
        freeTierAvailable: false,
        pricingNote: 'Pay-as-you-go API billing (verify current OpenAI rates before high volume).',
      },
      {
        id: 'gpt-4.1-mini',
        label: 'GPT-4.1 mini',
        tier: 'standard',
        inputPer1MTokensUsd: 0.40,
        outputPer1MTokensUsd: 1.60,
        freeTierAvailable: false,
        pricingNote: 'Pay-as-you-go API billing — fast structured JSON & SEO writing.',
      },
      {
        id: 'gpt-4o',
        label: 'GPT-4o',
        tier: 'advanced',
        inputPer1MTokensUsd: 2.50,
        outputPer1MTokensUsd: 10.0,
        freeTierAvailable: false,
        pricingNote: 'Pay-as-you-go flagship model — check OpenAI pricing dashboard for live rates.',
      },
    ],
  },
  {
    slug: 'anthropic',
    name: 'Anthropic Claude',
    providerType: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    enabled: true,
    isDefault: false,
    priority: 3,
    defaultLightModel: 'claude-3-5-haiku-latest',
    defaultStandardModel: 'claude-3-5-sonnet-latest',
    defaultAdvancedModel: 'claude-3-5-sonnet-latest',
    rateLimitRpm: 50,
    modelsJson: [
      {
        id: 'claude-3-5-haiku-latest',
        label: 'Claude 3.5 Haiku',
        tier: 'light',
        inputPer1MTokensUsd: 0.80,
        outputPer1MTokensUsd: 4.0,
        freeTierAvailable: false,
        pricingNote: 'Paid Anthropic API key required — fast, concise SEO and editorial tasks.',
      },
      {
        id: 'claude-3-5-sonnet-latest',
        label: 'Claude 3.5 Sonnet',
        tier: 'advanced',
        inputPer1MTokensUsd: 3.0,
        outputPer1MTokensUsd: 15.0,
        freeTierAvailable: false,
        pricingNote: 'Paid Anthropic API key required — strong long-form writing & structured analysis.',
      },
    ],
  },
  {
    slug: 'groq',
    name: 'Groq (Llama / Fast Inference)',
    providerType: 'openai_compatible',
    baseUrl: 'https://api.groq.com/openai/v1',
    enabled: true,
    isDefault: false,
    priority: 4,
    defaultLightModel: 'llama-3.1-8b-instant',
    defaultStandardModel: 'llama-3.3-70b-versatile',
    defaultAdvancedModel: 'llama-3.3-70b-versatile',
    rateLimitRpm: 30,
    modelsJson: [
      {
        id: 'llama-3.1-8b-instant',
        label: 'Llama 3.1 8B Instant',
        tier: 'light',
        inputPer1MTokensUsd: 0.05,
        outputPer1MTokensUsd: 0.08,
        freeTierAvailable: true,
        pricingNote: 'Free tier available with RPM/TPM caps; ultra-fast lightweight metadata generation.',
      },
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B Versatile',
        tier: 'standard',
        inputPer1MTokensUsd: 0.59,
        outputPer1MTokensUsd: 0.79,
        freeTierAvailable: true,
        pricingNote: 'Free tier available with rate limits; strong fallback for SEO & topic ideation.',
      },
    ],
  },
  {
    slug: 'openrouter',
    name: 'OpenRouter (Multi-Model Gateway)',
    providerType: 'openai_compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    enabled: true,
    isDefault: false,
    priority: 5,
    defaultLightModel: 'meta-llama/llama-3.2-3b-instruct:free',
    defaultStandardModel: 'qwen/qwen-2.5-72b-instruct',
    defaultAdvancedModel: 'anthropic/claude-3.5-sonnet',
    rateLimitRpm: 20,
    modelsJson: [
      {
        id: 'meta-llama/llama-3.2-3b-instruct:free',
        label: 'Llama 3.2 3B (:free)',
        tier: 'light',
        inputPer1MTokensUsd: 0,
        outputPer1MTokensUsd: 0,
        freeTierAvailable: true,
        pricingNote: 'Community :free route (strict rate caps; verify availability in OpenRouter).',
      },
      {
        id: 'qwen/qwen-2.5-72b-instruct',
        label: 'Qwen 2.5 72B Instruct',
        tier: 'standard',
        inputPer1MTokensUsd: null,
        outputPer1MTokensUsd: null,
        freeTierAvailable: false,
        pricingNote: 'Variable marketplace pricing — check OpenRouter model card before running.',
      },
      {
        id: 'anthropic/claude-3.5-sonnet',
        label: 'Claude 3.5 Sonnet (via OpenRouter)',
        tier: 'advanced',
        inputPer1MTokensUsd: 3.0,
        outputPer1MTokensUsd: 15.0,
        freeTierAvailable: false,
        pricingNote: 'Paid OpenRouter credits required.',
      },
    ],
  },
];
