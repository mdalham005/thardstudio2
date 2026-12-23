export type AiProviderType = 'gemini' | 'openai_compatible';
export type AiComplexity = 'light' | 'standard' | 'advanced';

export interface AiModelPricing {
  id: string;
  label: string;
  tier: AiComplexity;
  inputPer1MTokensUsd: number | null;
  outputPer1MTokensUsd: number | null;
  freeTierAvailable: boolean;
  pricingNote: string;
}

export interface AiProviderItem {
  id: number;
  slug: string;
  name: string;
  providerType: AiProviderType;
  baseUrl: string;
  enabled: boolean;
  isDefault: boolean;
  priority: number;
  defaultLightModel: string;
  defaultStandardModel: string;
  defaultAdvancedModel: string;
  modelsJson: AiModelPricing[];
  rateLimitRpm: number;
  status: string;
  lastError: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AiCredentialMasked {
  id: number;
  providerId: number;
  providerSlug?: string;
  providerName?: string;
  label: string;
  maskedKey: string;
  keyLast4: string;
  enabled: boolean;
  priority: number;
  dailyTokenLimit: number;
  tokensUsedToday: number;
  lastResetDate: string;
  errorCount: number;
  cooldownUntil: string | Date | null;
  lastUsedAt: string | Date | null;
  lastError: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AiTaskRoutingConfig {
  complexity: AiComplexity;
  providerSlug: string;
  model: string;
}

export interface AiAutomationJobConfig {
  enabled: boolean;
  intervalHours: number;
  lastRunAt: string | null;
  lastStatus: string | null;
}

export interface AiAutomationConfig {
  dailyHealthCheck: AiAutomationJobConfig;
  weeklySeoAudit: AiAutomationJobConfig;
  trendDiscovery: AiAutomationJobConfig;
  weeklyBlogIdeas: AiAutomationJobConfig;
  monthlyContentGap: AiAutomationJobConfig;
  outdatedPostDetection: AiAutomationJobConfig;
  brokenLinkMonitor: AiAutomationJobConfig;
  securityCheck: AiAutomationJobConfig;
}

export interface AiSettingsConfig {
  id: number;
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
  updatedAt: string | Date;
}

export interface AiUsageLogItem {
  id: number;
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
  errorMessage: string | null;
  createdAt: string | Date;
}

export interface PageSeoIssue {
  severity: 'critical' | 'warning' | 'info';
  code: string;
  title: string;
  description: string;
  fix: string;
}

export interface PageSeoScoreItem {
  id: number;
  reportId: number;
  entityType: string;
  entityId: number | null;
  url: string;
  title: string;
  score: number;
  wordCount: number;
  focusKeyword: string;
  keywordDensity: string;
  metaTitleLength: number;
  metaDescriptionLength: number;
  h1Count: number;
  h2Count: number;
  missingAltCount: number;
  internalLinksCount: number;
  hasCanonical: boolean;
  hasOgTags: boolean;
  hasSchema: boolean;
  isThinContent: boolean;
  isOutdated: boolean;
  issuesJson: PageSeoIssue[];
  recommendationsJson: string[];
  aiEnhanced: boolean;
  contentHash: string;
  updatedAt: string | Date;
}

export interface SeoAuditSummary {
  duplicateTitles: Array<{ title: string; urls: string[] }>;
  duplicateDescriptions: Array<{ description: string; urls: string[] }>;
  sitemapRecommendations: string[];
  robotsRecommendations: string[];
  schemaRecommendations: string[];
  internalLinkOpportunities: Array<{
    fromUrl: string;
    fromTitle: string;
    toUrl: string;
    toTitle: string;
    reason: string;
  }>;
  technicalChecks: Array<{
    name: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }>;
}

export interface SeoAuditReportItem {
  id: number;
  overallScore: number;
  analyzedCount: number;
  criticalCount: number;
  warningCount: number;
  passedCount: number;
  duplicateTitlesCount: number;
  duplicateDescriptionsCount: number;
  robotsStatus: string;
  sitemapStatus: string;
  structuredDataStatus: string;
  summaryJson: SeoAuditSummary;
  createdAt: string | Date;
}

export interface AiRecommendationItem {
  id: number;
  category: string;
  title: string;
  reason: string;
  seoBenefit: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  suggestedAction: string;
  keywordsJson: string[];
  relatedContentJson: Array<{ title: string; url: string; type: string }>;
  status: 'open' | 'pending' | 'in_progress' | 'applied' | 'completed' | 'dismissed';
  source: 'deterministic' | 'ai';
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AiBlogIdeaItem {
  id: number;
  title: string;
  focusKeyword: string;
  secondaryKeywordsJson: string[];
  searchIntent: string;
  suggestedCategory: string;
  slug: string;
  metaDescription: string;
  headingsJson: string[];
  outlineJson: string[];
  relatedInternalLinksJson: Array<{ title: string; url: string }>;
  whyPublish: string;
  trendRelevance: string;
  trendSource: string;
  isVerifiedTrend: boolean;
  opportunityScore: number;
  isFavorite: boolean;
  status: 'idea' | 'draft_created' | 'published' | 'dismissed';
  draftPostId: number | null;
  createdAt: string | Date;
}

export interface HealthCheckDetail {
  id: string;
  category: 'health' | 'security';
  name: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  metric?: string;
  recommendedFix?: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
}

export interface WebsiteHealthReportItem {
  id: number;
  healthScore: number;
  securityScore: number;
  uptimeStatus: string;
  avgResponseMs: number;
  dbLatencyMs: number;
  brokenLinksCount: number;
  httpErrorsCount: number;
  missingMetaCount: number;
  outdatedDepsCount: number;
  checksJson: HealthCheckDetail[];
  createdAt: string | Date;
}

export interface SecurityAlertItem {
  id: number;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;
  title: string;
  description: string;
  recommendedFix: string;
  requiresApproval: boolean;
  status: 'open' | 'acknowledged' | 'resolved';
  resolvedBy: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AiActivityLogItem {
  id: number;
  actorUserId: number | null;
  actorEmail: string;
  action: string;
  taskType: string;
  summary: string;
  status: string;
  tokensUsed: number;
  metadataJson: Record<string, unknown>;
  createdAt: string | Date;
}

// ============================================================================
// V5: PERSISTENT AI TASK MANAGER, BLOG WRITER & IMAGE PROMPT STUDIO
// ============================================================================

export type AiTaskStatus =
  | 'pending'
  | 'awaiting_approval'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface AiTaskErrorEntry {
  at: string;
  stepKey: string;
  providerSlug: string;
  model: string;
  message: string;
}

export interface AiTaskItem {
  id: number;
  taskKey: string;
  idempotencyKey: string;
  taskType: string;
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
  maxRetries: number;
  errorHistoryJson: AiTaskErrorEntry[];
  status: AiTaskStatus;
  draftPostId: number | null;
  actorEmail: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AiTaskCheckpointItem {
  id: number;
  taskId: number;
  stepKey: string;
  providerSlug: string;
  model: string;
  contentJson: Record<string, unknown>;
  tokensUsed: number;
  createdAt: string | Date;
}

export type AiImagePurpose =
  | 'featured_image'
  | 'blog_thumbnail'
  | 'blog_cover'
  | 'section_illustration'
  | 'social_media'
  | 'custom';

export interface AiImagePromptItem {
  id: number;
  postId: number | null;
  title: string;
  purpose: AiImagePurpose;
  visualStyle: string;
  aspectRatio: string;
  sourceContext: string;
  generatedPrompt: string;
  editedPrompt: string;
  providerSlug: string;
  model: string;
  imageUrl: string | null;
  estimatedCostUsd: string;
  status: 'prompt_ready' | 'approved' | 'generated' | 'saved' | 'failed';
  targetTool?: 'both' | 'chatgpt' | 'gemini';
  placement?: string;
  altText?: string;
  whyNeeded?: string;
  blogTitle?: string;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface GeneratedArticleSection {
  key: string;
  label: string;
  kind: 'intro' | 'section' | 'conclusion' | 'faq' | 'custom';
  heading: string;
  body: string;
  hidden: boolean;
  faqs?: Array<{ question: string; answer: string }>;
}

export interface WriterSeoSuggestions {
  seoTitle: string;
  metaTitle: string;
  metaDescription: string;
  slug: string;
  focusKeyword: string;
  secondaryKeywords: string[];
  tags: string[];
  coverAlt: string;
  internalLinks: Array<{ title: string; url: string; reason: string }>;
  faqs: Array<{ question: string; answer: string }>;
}

// ============================================================================
// AI BLOG IDEAS: SAVED POST REQUIREMENTS & COMPLETE POST GENERATION
// ============================================================================

export type BlogPostArticleLength = 'short' | 'medium' | 'long';

export type BlogPostSeoStrength = 'regular' | 'normal' | 'strong';

export type BlogPostContentFormat =
  | 'guide'
  | 'listicle'
  | 'tutorial'
  | 'comparison'
  | 'thought_leadership'
  | 'case_study';

export type BlogPostCoverAspectRatio = '16:9' | '4:3' | '1:1' | '3:4' | '9:16';

export interface BlogPostRequirements {
  targetAudience: string;
  language: string;
  tone: string;
  articleLength: BlogPostArticleLength;
  seoStrength?: BlogPostSeoStrength;
  contentFormat: BlogPostContentFormat;
  primaryKeyword: string;
  secondaryKeywords: string[];
  seoPreferences: {
    includeKeywordInTitle: boolean;
    includeKeywordInIntro: boolean;
    keywordDensityTarget: string;
    includeSchemaFaq: boolean;
    includeMetaTags: boolean;
  };
  includeFaqs: boolean;
  faqCount: number;
  includeCodeBlocks?: boolean;
  includePromptBlock?: boolean;
  includeBacklinks?: boolean;
  backlinkCount?: number;
  backlinkMode?: 'auto' | 'manual';
  selectedBacklinkPostIds?: number[];
  internalLinkingNotes: string;
  externalLinkingNotes: string;
  customInstructions: string;
  coverImage: {
    enabled: boolean;
    autoGenerate: boolean;
    style: string;
    aspectRatio: BlogPostCoverAspectRatio;
    customPrompt: string;
    providerSlug: 'gemini';
  };
  updatedAt?: string;
}

export interface BacklinkCandidatePost {
  id: number;
  title: string;
  slug: string;
  category: string;
  url: string;
  relevanceScore?: number;
}

export interface CompletePostSection {
  key: string;
  label: string;
  kind: 'section';
  heading: string;
  body: string;
}

export interface CompletePostCoverImage {
  prompt: string;
  imageUrl: string;
  filename: string;
  altText: string;
  caption: string;
  aspectRatio: BlogPostCoverAspectRatio;
  style: string;
  providerSlug: 'gemini';
  generatedByAi: boolean;
  promptRecordId?: number | null;
  note?: string;
}

export interface CompletePostDraftPayload {
  ideaId: number;
  existingPostId?: number | null;
  title: string;
  metaTitle: string;
  metaDescription: string;
  slug: string;
  category: string;
  tags: string[];
  focusKeyword: string;
  secondaryKeywords: string[];
  excerpt: string;
  intro: string;
  sections: CompletePostSection[];
  conclusion: string;
  faqs: Array<{ question: string; answer: string }>;
  htmlContent: string;
  coverImage: CompletePostCoverImage;
  appliedBacklinks?: BacklinkCandidatePost[];
  usedAi: boolean;
  tokensUsed: number;
  note?: string;
}

// ============================================================================
// SMART INTERNAL LINK SUGGESTIONS & BULK POST SCHEDULING
// ============================================================================

export type InternalLinkTargetType = 'blog_post' | 'app' | 'page';

export interface InternalLinkSuggestion {
  id: string;
  targetType: InternalLinkTargetType;
  targetId: number;
  title: string;
  url: string;
  category: string;
  score: number;
  reason: string;
  suggestedAnchor: string;
  suggestedSentence: string;
  matchedBlockId: string | null;
  matchedBlockHeading: string | null;
  inlineAnchorMatch: boolean;
  alreadyLinked: boolean;
}

export interface InternalLinkAnalyzeResult {
  existingLinksCount: number;
  alreadyLinkedUrls: string[];
  suggestions: InternalLinkSuggestion[];
  analyzedWordCount: number;
  usedAi: boolean;
  tokensUsed: number;
}

export interface ApplyInternalLinkInput {
  url: string;
  anchorText: string;
  sentence?: string;
  blockId?: string | null;
}

export interface ApplyInternalLinksResult {
  ok: true;
  postId: number | null;
  addedCount: number;
  skippedCount: number;
  updatedContent: string;
  appliedLinks: Array<{
    url: string;
    anchorText: string;
    mode: 'inline' | 'contextual';
    blockId: string | null;
  }>;
}

export interface BulkScheduleIdeasResultItem {
  ideaId: number;
  title: string;
  postId: number | null;
  slug: string;
  status: 'scheduled' | 'draft' | 'failed';
  publishedAt: string | null;
  internalLinksAdded: number;
  usedAi: boolean;
  tokensUsed: number;
  error?: string;
}

export interface BulkSchedulePostsResultItem {
  postId: number;
  title: string;
  slug: string;
  status: 'scheduled' | 'draft' | 'published' | 'failed';
  publishedAt: string | null;
  internalLinksAdded: number;
  error?: string;
}
