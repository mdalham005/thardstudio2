import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface NavLinkItem {
  label: string;
  href: string;
  openInNewTab?: boolean;
}

export interface FooterLinkItem {
  label: string;
  href: string;
}

export interface FooterLinkGroup {
  title: string;
  links: FooterLinkItem[];
}

export interface SocialLinkItem {
  platform: string;
  url: string;
}

export interface PhoneMockupItem {
  title: string;
  subtitle: string;
  metric: string;
}

export interface AppDownloadLink {
  label: string;
  url: string;
  iconKey: string;
  iconOnly?: boolean;
}

export interface AppChangelogItem {
  version: string;
  releaseDate: string;
  notes: string;
}

export interface HeaderConfig {
  showLogo: boolean;
  showBrandName: boolean;
  sticky: boolean;
  transparentOnHero: boolean;
  backgroundColor: string;
  textColor: string;
  borderBottom: boolean;
  topMargin: 'none' | 'sm' | 'md' | 'lg';
  paddingY: 'compact' | 'normal' | 'spacious';
  alignment: 'between' | 'center' | 'left';
  showContactButton: boolean;
  showCtaButton: boolean;
  ctaLabel: string;
  ctaHref: string;
  showMoreMenu?: boolean;
  moreMenuLabel?: string;
  moreMenuIncludeCustomPages?: boolean;
  moreMenuLinks?: NavLinkItem[];
}

export interface FooterConfig {
  theme: 'light' | 'warm' | 'dark' | 'custom';
  backgroundColor: string;
  textColor: string;
  showBrandColumn: boolean;
  showLogo: boolean;
  showBrandName: boolean;
  showDescription: boolean;
  showSocialLinks: boolean;
  columnsCount: 2 | 3 | 4;
  paddingY: 'compact' | 'normal' | 'spacious';
  showTagline: boolean;
  showCopyright: boolean;
  copyrightText: string;
  showPrivacyLink: boolean;
  privacyLinkLabel: string;
  bottomNote: string;
}

export interface PrivacyPolicyConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  lastUpdated: string;
  content: string;
  seoTitle: string;
  seoDescription: string;
}

export interface AboutUsPrinciple {
  title: string;
  description: string;
}

export interface AboutUsMember {
  name: string;
  role: string;
  bio: string;
  avatarUrl?: string;
}

export interface AboutUsConfig {
  enabled: boolean;
  kicker: string;
  title: string;
  subtitle: string;
  heroImageUrl: string;
  heroImageAlt: string;
  foundedLabel: string;
  locationLabel: string;
  storyHeading: string;
  storyContent: string;
  principlesHeading: string;
  principles: AboutUsPrinciple[];
  teamHeading: string;
  teamSubtitle: string;
  teamMembers: AboutUsMember[];
  showAppStats: boolean;
  showWorkflowSection: boolean;
  showServicesSection: boolean;
  ctaHeading: string;
  ctaDescription: string;
  ctaButtonLabel: string;
  ctaButtonHref: string;
  seoTitle: string;
  seoDescription: string;
}

export interface NotificationSettings {
  enabled: boolean;
  notifyEmail: string;
  notifyOnContact: boolean;
  notifyOnWaitlist: boolean;
  sendTesterConfirmation: boolean;
  fromName: string;
  fromEmail: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('editor'), // 'admin' | 'editor'
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  brandName: text('brand_name').notNull(),
  tagline: text('tagline').notNull(),
  description: text('description').notNull(),
  logoUrl: text('logo_url'),
  seoTitle: text('seo_title').notNull(),
  seoDescription: text('seo_description').notNull(),
  navLinksJson: jsonb('nav_links_json').$type<NavLinkItem[]>().notNull(),
  footerLinksJson: jsonb('footer_links_json').$type<FooterLinkGroup[]>().notNull(),
  socialLinksJson: jsonb('social_links_json').$type<SocialLinkItem[]>().notNull(),
  heroVisible: boolean('hero_visible').default(true).notNull(),
  offerBarVisible: boolean('offer_bar_visible').default(true).notNull(),
  logoStripVisible: boolean('logo_strip_visible').default(true).notNull(),
  appsVisible: boolean('apps_visible').default(true).notNull(),
  upcomingAppsVisible: boolean('upcoming_apps_visible').default(true).notNull(),
  waitlistVisible: boolean('waitlist_visible').default(true).notNull(),
  appsWaitlistVisible: boolean('apps_waitlist_visible').default(true).notNull(),
  howWeWorkVisible: boolean('how_we_work_visible').default(true).notNull(),
  servicesVisible: boolean('services_visible').default(true).notNull(),
  pricingVisible: boolean('pricing_visible').default(true).notNull(),
  faqVisible: boolean('faq_visible').default(true).notNull(),
  blogVisible: boolean('blog_visible').default(true).notNull(),
  contactVisible: boolean('contact_visible').default(true).notNull(),
  headerConfigJson: jsonb('header_config_json').$type<HeaderConfig>(),
  footerConfigJson: jsonb('footer_config_json').$type<FooterConfig>(),
  privacyPolicyJson: jsonb('privacy_policy_json').$type<PrivacyPolicyConfig>(),
  aboutUsJson: jsonb('about_us_json').$type<AboutUsConfig>(),
  appAdsTxt: text('app_ads_txt').default('').notNull(),
  adsTxt: text('ads_txt').default('').notNull(),
  robotsTxt: text('robots_txt').default('').notNull(),
  adminIpsJson: jsonb('admin_ips_json').$type<string[]>().default([]).notNull(),
  savedCategoriesJson: jsonb('saved_categories_json').$type<string[]>().default([]).notNull(),
  notificationSettingsJson: jsonb('notification_settings_json').$type<NotificationSettings>(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const heroSettings = pgTable('hero_settings', {
  id: serial('id').primaryKey(),
  line1: text('line1').notNull(),
  line2Gradient: text('line2_gradient').notNull(),
  line3: text('line3').notNull(),
  paragraph: text('paragraph').notNull(),
  primaryBtnLabel: text('primary_btn_label').notNull(),
  primaryBtnHref: text('primary_btn_href').notNull(),
  secondaryBtnLabel: text('secondary_btn_label').notNull(),
  secondaryBtnHref: text('secondary_btn_href').notNull(),
  perksJson: jsonb('perks_json').$type<string[]>().notNull(),
  ratingScore: text('rating_score').notNull(),
  ratingLabel: text('rating_label').notNull(),
  phoneAppName: text('phone_app_name').notNull(),
  phoneStatLabel: text('phone_stat_label').notNull(),
  phoneStatValue: text('phone_stat_value').notNull(),
  phoneItemsJson: jsonb('phone_items_json').$type<PhoneMockupItem[]>().notNull(),
  floatingCardAppId: integer('floating_card_app_id'),
  floatingCardAppName: text('floating_card_app_name').notNull(),
  floatingCardText: text('floating_card_text').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const offerSettings = pgTable('offer_settings', {
  id: serial('id').primaryKey(),
  enabled: boolean('enabled').default(true).notNull(),
  appId: integer('app_id'),
  text: text('text').notNull(),
  linkLabel: text('link_label').notNull(),
  linkHref: text('link_href').notNull(),
  endsAt: timestamp('ends_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const apps = pgTable('apps', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  heroTitle: text('hero_title').default('').notNull(),
  slug: text('slug').notNull().unique(),
  category: text('category').notNull(),
  shortDescription: text('short_description').default('').notNull(),
  fullDescription: text('full_description').default('').notNull(),
  iconKey: text('icon_key').notNull(),
  iconUrl: text('icon_url'),
  iconOnly: boolean('icon_only').default(false).notNull(),
  accentColor: text('accent_color').notNull(),
  videoUrl: text('video_url').default('').notNull(),
  featureImageUrl: text('feature_image_url').default('').notNull(),
  screenshotsJson: jsonb('screenshots_json').$type<string[]>().notNull(),
  changelogsJson: jsonb('changelogs_json').$type<AppChangelogItem[]>().default([]).notNull(),
  appStoreUrl: text('app_store_url').default('').notNull(),
  playStoreUrl: text('play_store_url').default('').notNull(),
  downloadLinksJson: jsonb('download_links_json').$type<AppDownloadLink[]>().default([]).notNull(),
  privacyEnabled: boolean('privacy_enabled').default(false).notNull(),
  privacySlug: text('privacy_slug').default('privacy').notNull(),
  privacyPolicy: text('privacy_policy').default('').notNull(),
  dataDeletionEnabled: boolean('data_deletion_enabled').default(false).notNull(),
  dataDeletionSlug: text('data_deletion_slug').default('delete-account').notNull(),
  dataDeletionInfo: text('data_deletion_info').default('').notNull(),
  supportEmail: text('support_email').default('').notNull(),
  linkedPageSlug: text('linked_page_slug').default('').notNull(),
  featuredInHero: boolean('featured_in_hero').default(true).notNull(),
  visible: boolean('visible').default(true).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const upcomingApps = pgTable('upcoming_apps', {
  id: serial('id').primaryKey(),
  linkedAppId: integer('linked_app_id'),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  tagline: text('tagline').default('').notNull(),
  testingStage: text('testing_stage').default('Closed Testing').notNull(),
  platform: text('platform').default('Android · Google Play').notNull(),
  iconKey: text('icon_key').default('sparkles').notNull(),
  iconUrl: text('icon_url'),
  accentColor: text('accent_color').default('#7c3aed').notNull(),
  targetRelease: text('target_release').default('Coming Soon').notNull(),
  spotsNote: text('spots_note').default('').notNull(),
  ctaLabel: text('cta_label').default('Join Closed Test').notNull(),
  ctaUrl: text('cta_url').default('#contact').notNull(),
  googleGroupLabel: text('google_group_label').default('1. Join Google Group').notNull(),
  googleGroupUrl: text('google_group_url').default('').notNull(),
  playStoreLabel: text('play_store_label').default('2. Get App on Play Store').notNull(),
  playStoreUrl: text('play_store_url').default('').notNull(),
  popupNote: text('popup_note').default('').notNull(),
  visible: boolean('visible').default(true).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sectionsItems = pgTable('sections_items', {
  id: serial('id').primaryKey(),
  sectionType: text('section_type').notNull(), // 'how_we_work' | 'services' | 'faq'
  title: text('title').notNull(),
  description: text('description').notNull(),
  iconKey: text('icon_key'),
  stepLabel: text('step_label'),
  sortOrder: integer('sort_order').default(0).notNull(),
});

export const pricingPlans = pgTable('pricing_plans', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  audience: text('audience').notNull(),
  price: text('price').notNull(),
  period: text('period').notNull(),
  description: text('description').notNull(),
  featuresJson: jsonb('features_json').$type<string[]>().notNull(),
  ctaLabel: text('cta_label').notNull(),
  ctaHref: text('cta_href').notNull(),
  highlighted: boolean('highlighted').default(false).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
});

export const customPages = pgTable('custom_pages', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  subtitle: text('subtitle').notNull(),
  body: text('body').notNull().default(''),
  coverImage: text('cover_image'),
  coverSize: text('cover_size').notNull().default('md'),
  linkedAppId: integer('linked_app_id'),
  showInNav: boolean('show_in_nav').default(true).notNull(),
  status: text('status').notNull().default('published'), // 'draft' | 'published'
  seoTitle: text('seo_title').notNull(),
  seoDescription: text('seo_description').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const blogPosts = pgTable('blog_posts', {
  id: serial('id').primaryKey(),
  pageId: integer('page_id').references(() => customPages.id, { onDelete: 'set null' }),
  linkedAppId: integer('linked_app_id'),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  category: text('category').notNull(),
  excerpt: text('excerpt').notNull(),
  content: text('content').notNull(),
  coverImage: text('cover_image').notNull(),
  authorName: text('author_name').notNull(),
  authorAvatar: text('author_avatar'),
  seoTitle: text('seo_title').notNull(),
  seoDescription: text('seo_description').notNull(),
  status: text('status').notNull().default('published'), // 'draft' | 'published' | 'scheduled'
  publishedAt: timestamp('published_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mediaItems = pgTable('media_items', {
  id: serial('id').primaryKey(),
  filename: text('filename').notNull(),
  url: text('url').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').default(0).notNull(),
  altText: text('alt_text').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteVisits = pgTable('site_visits', {
  id: serial('id').primaryKey(),
  path: text('path').notNull(),
  referrer: text('referrer'),
  ipAddress: text('ip_address'),
  deviceType: text('device_type'),
  browser: text('browser'),
  country: text('country'),
  visitedAt: timestamp('visited_at').defaultNow().notNull(),
});

export const appDownloadClicks = pgTable('app_download_clicks', {
  id: serial('id').primaryKey(),
  appId: integer('app_id').notNull(),
  appSlug: text('app_slug').notNull(),
  appName: text('app_name').notNull(),
  storeLabel: text('store_label').notNull(),
  storeKey: text('store_key').notNull(),
  targetUrl: text('target_url').notNull(),
  sourcePath: text('source_path').default('/').notNull(),
  ipAddress: text('ip_address'),
  deviceType: text('device_type'),
  browser: text('browser'),
  country: text('country'),
  clickedAt: timestamp('clicked_at').defaultNow().notNull(),
});

export const betaSubscribers = pgTable('beta_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  name: text('name').default('').notNull(),
  upcomingAppId: integer('upcoming_app_id'),
  appName: text('app_name').default('').notNull(),
  platform: text('platform').default('Android').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const urlRedirects = pgTable('url_redirects', {
  id: serial('id').primaryKey(),
  fromPath: text('from_path').notNull().unique(),
  toPath: text('to_path').notNull(),
  statusCode: integer('status_code').default(301).notNull(),
  hits: integer('hits').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ============================================================================
// AI MANAGEMENT, SEO, CONTENT RECOMMENDATIONS, HEALTH & SECURITY TABLES
// ============================================================================

export const aiProviders = pgTable('ai_providers', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  providerType: text('provider_type').notNull().default('openai_compatible'), // 'gemini' | 'openai_compatible'
  baseUrl: text('base_url').notNull().default(''),
  enabled: boolean('enabled').default(true).notNull(),
  isDefault: boolean('is_default').default(false).notNull(),
  priority: integer('priority').default(10).notNull(),
  defaultLightModel: text('default_light_model').notNull(),
  defaultStandardModel: text('default_standard_model').notNull(),
  defaultAdvancedModel: text('default_advanced_model').notNull(),
  modelsJson: jsonb('models_json').$type<Array<{
    id: string;
    label: string;
    tier: 'light' | 'standard' | 'advanced';
    inputPer1MTokensUsd: number | null;
    outputPer1MTokensUsd: number | null;
    freeTierAvailable: boolean;
    pricingNote: string;
  }>>().default([]).notNull(),
  rateLimitRpm: integer('rate_limit_rpm').default(30).notNull(),
  status: text('status').default('ready').notNull(),
  lastError: text('last_error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiCredentials = pgTable('ai_credentials', {
  id: serial('id').primaryKey(),
  providerId: integer('provider_id').references(() => aiProviders.id, { onDelete: 'cascade' }).notNull(),
  label: text('label').notNull(),
  encryptedApiKey: text('encrypted_api_key').notNull(),
  keyIv: text('key_iv').notNull(),
  keyAuthTag: text('key_auth_tag').notNull(),
  keyLast4: text('key_last4').notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  priority: integer('priority').default(1).notNull(),
  dailyTokenLimit: integer('daily_token_limit').default(250000).notNull(),
  tokensUsedToday: integer('tokens_used_today').default(0).notNull(),
  lastResetDate: text('last_reset_date').default('').notNull(),
  errorCount: integer('error_count').default(0).notNull(),
  cooldownUntil: timestamp('cooldown_until'),
  lastUsedAt: timestamp('last_used_at'),
  lastError: text('last_error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiUsageLogs = pgTable('ai_usage_logs', {
  id: serial('id').primaryKey(),
  providerSlug: text('provider_slug').notNull(),
  credentialId: integer('credential_id'),
  model: text('model').notNull(),
  taskType: text('task_type').notNull(),
  complexity: text('complexity').notNull().default('light'),
  promptTokens: integer('prompt_tokens').default(0).notNull(),
  completionTokens: integer('completion_tokens').default(0).notNull(),
  totalTokens: integer('total_tokens').default(0).notNull(),
  estimatedCostUsd: text('estimated_cost_usd').default('0.000000').notNull(),
  cached: boolean('cached').default(false).notNull(),
  latencyMs: integer('latency_ms').default(0).notNull(),
  status: text('status').default('success').notNull(),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiCacheEntries = pgTable('ai_cache_entries', {
  id: serial('id').primaryKey(),
  cacheKey: text('cache_key').notNull().unique(),
  taskType: text('task_type').notNull(),
  contentHash: text('content_hash').notNull(),
  model: text('model').notNull(),
  responseText: text('response_text').notNull(),
  promptTokensSaved: integer('prompt_tokens_saved').default(0).notNull(),
  hits: integer('hits').default(0).notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const seoAuditReports = pgTable('seo_audit_reports', {
  id: serial('id').primaryKey(),
  overallScore: integer('overall_score').default(0).notNull(),
  analyzedCount: integer('analyzed_count').default(0).notNull(),
  criticalCount: integer('critical_count').default(0).notNull(),
  warningCount: integer('warning_count').default(0).notNull(),
  passedCount: integer('passed_count').default(0).notNull(),
  duplicateTitlesCount: integer('duplicate_titles_count').default(0).notNull(),
  duplicateDescriptionsCount: integer('duplicate_descriptions_count').default(0).notNull(),
  robotsStatus: text('robots_status').default('ok').notNull(),
  sitemapStatus: text('sitemap_status').default('ok').notNull(),
  structuredDataStatus: text('structured_data_status').default('ok').notNull(),
  summaryJson: jsonb('summary_json').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pageSeoScores = pgTable('page_seo_scores', {
  id: serial('id').primaryKey(),
  reportId: integer('report_id').references(() => seoAuditReports.id, { onDelete: 'cascade' }).notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  url: text('url').notNull(),
  title: text('title').notNull(),
  score: integer('score').default(0).notNull(),
  wordCount: integer('word_count').default(0).notNull(),
  focusKeyword: text('focus_keyword').default('').notNull(),
  keywordDensity: text('keyword_density').default('0.0%').notNull(),
  metaTitleLength: integer('meta_title_length').default(0).notNull(),
  metaDescriptionLength: integer('meta_description_length').default(0).notNull(),
  h1Count: integer('h1_count').default(0).notNull(),
  h2Count: integer('h2_count').default(0).notNull(),
  missingAltCount: integer('missing_alt_count').default(0).notNull(),
  internalLinksCount: integer('internal_links_count').default(0).notNull(),
  hasCanonical: boolean('has_canonical').default(true).notNull(),
  hasOgTags: boolean('has_og_tags').default(true).notNull(),
  hasSchema: boolean('has_schema').default(true).notNull(),
  isThinContent: boolean('is_thin_content').default(false).notNull(),
  isOutdated: boolean('is_outdated').default(false).notNull(),
  issuesJson: jsonb('issues_json').$type<Array<{
    severity: 'critical' | 'warning' | 'info';
    code: string;
    title: string;
    description: string;
    fix: string;
  }>>().default([]).notNull(),
  recommendationsJson: jsonb('recommendations_json').$type<string[]>().default([]).notNull(),
  aiEnhanced: boolean('ai_enhanced').default(false).notNull(),
  contentHash: text('content_hash').default('').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiRecommendations = pgTable('ai_recommendations', {
  id: serial('id').primaryKey(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  reason: text('reason').notNull(),
  seoBenefit: text('seo_benefit').notNull(),
  priority: text('priority').default('medium').notNull(),
  suggestedAction: text('suggested_action').notNull(),
  keywordsJson: jsonb('keywords_json').$type<string[]>().default([]).notNull(),
  relatedContentJson: jsonb('related_content_json').$type<Array<{ title: string; url: string; type: string }>>().default([]).notNull(),
  status: text('status').default('open').notNull(),
  source: text('source').default('deterministic').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiBlogIdeas = pgTable('ai_blog_ideas', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  focusKeyword: text('focus_keyword').notNull(),
  secondaryKeywordsJson: jsonb('secondary_keywords_json').$type<string[]>().default([]).notNull(),
  searchIntent: text('search_intent').default('informational').notNull(),
  suggestedCategory: text('suggested_category').default('Guides').notNull(),
  slug: text('slug').notNull(),
  metaDescription: text('meta_description').notNull(),
  headingsJson: jsonb('headings_json').$type<string[]>().default([]).notNull(),
  outlineJson: jsonb('outline_json').$type<string[]>().default([]).notNull(),
  relatedInternalLinksJson: jsonb('related_internal_links_json').$type<Array<{ title: string; url: string }>>().default([]).notNull(),
  whyPublish: text('why_publish').notNull(),
  trendRelevance: text('trend_relevance').default('').notNull(),
  trendSource: text('trend_source').default('site_content_analysis').notNull(),
  isVerifiedTrend: boolean('is_verified_trend').default(false).notNull(),
  opportunityScore: integer('opportunity_score').default(70).notNull(),
  isFavorite: boolean('is_favorite').default(false).notNull(),
  status: text('status').default('idea').notNull(), // 'idea' | 'draft_created' | 'dismissed'
  draftPostId: integer('draft_post_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const websiteHealthReports = pgTable('website_health_reports', {
  id: serial('id').primaryKey(),
  healthScore: integer('health_score').default(100).notNull(),
  securityScore: integer('security_score').default(100).notNull(),
  uptimeStatus: text('uptime_status').default('healthy').notNull(),
  avgResponseMs: integer('avg_response_ms').default(0).notNull(),
  dbLatencyMs: integer('db_latency_ms').default(0).notNull(),
  brokenLinksCount: integer('broken_links_count').default(0).notNull(),
  httpErrorsCount: integer('http_errors_count').default(0).notNull(),
  missingMetaCount: integer('missing_meta_count').default(0).notNull(),
  outdatedDepsCount: integer('outdated_deps_count').default(0).notNull(),
  checksJson: jsonb('checks_json').$type<Array<{
    id: string;
    category: 'health' | 'security';
    name: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
    metric?: string;
    recommendedFix?: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
  }>>().default([]).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const securityAlerts = pgTable('security_alerts', {
  id: serial('id').primaryKey(),
  severity: text('severity').default('medium').notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  recommendedFix: text('recommended_fix').notNull(),
  requiresApproval: boolean('requires_approval').default(true).notNull(),
  status: text('status').default('open').notNull(), // 'open' | 'acknowledged' | 'resolved'
  resolvedBy: text('resolved_by'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiActivityLogs = pgTable('ai_activity_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id'),
  actorEmail: text('actor_email').default('system').notNull(),
  action: text('action').notNull(),
  taskType: text('task_type').notNull(),
  summary: text('summary').notNull(),
  status: text('status').default('success').notNull(),
  tokensUsed: integer('tokens_used').default(0).notNull(),
  metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiSettings = pgTable('ai_settings', {
  id: serial('id').primaryKey(),
  defaultProviderSlug: text('default_provider_slug').default('gemini').notNull(),
  fallbackOrderJson: jsonb('fallback_order_json').$type<string[]>().default(['gemini', 'groq', 'cerebras', 'sambanova', 'mistral', 'github-models', 'huggingface', 'openrouter', 'cohere', 'nvidia-nim', 'zhipu']).notNull(),
  taskModelsJson: jsonb('task_models_json').$type<Record<string, { complexity: 'light' | 'standard' | 'advanced'; providerSlug: string; model: string }>>().default({}).notNull(),
  dailyTokenBudget: integer('daily_token_budget').default(150000).notNull(),
  monthlyCostBudgetUsd: text('monthly_cost_budget_usd').default('15.00').notNull(),
  maxResponseTokens: integer('max_response_tokens').default(1200).notNull(),
  cacheTtlMinutes: integer('cache_ttl_minutes').default(720).notNull(),
  dedupeWindowSeconds: integer('dedupe_window_seconds').default(60).notNull(),
  enableAiForSimpleTasks: boolean('enable_ai_for_simple_tasks').default(false).notNull(),
  automationConfigJson: jsonb('automation_config_json').$type<Record<string, { enabled: boolean; intervalHours: number; lastRunAt: string | null; lastStatus: string | null }>>().default({}).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ============================================================================
// V5: PERSISTENT AI TASK MANAGER, CHECKPOINTS & IMAGE PROMPT STUDIO
// ============================================================================

export const aiTasks = pgTable('ai_tasks', {
  id: serial('id').primaryKey(),
  taskKey: text('task_key').notNull(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  taskType: text('task_type').notNull(),
  title: text('title').notNull(),
  originalPrompt: text('original_prompt').default('').notNull(),
  optimizedPrompt: text('optimized_prompt').default('').notNull(),
  selectedProviderSlug: text('selected_provider_slug').default('gemini').notNull(),
  selectedModel: text('selected_model').default('gemini-helium').notNull(),
  currentProviderSlug: text('current_provider_slug').default('gemini').notNull(),
  currentModel: text('current_model').default('gemini-helium').notNull(),
  completedStepsJson: jsonb('completed_steps_json').$type<string[]>().default([]).notNull(),
  currentStep: text('current_step').default('').notNull(),
  remainingStepsJson: jsonb('remaining_steps_json').$type<string[]>().default([]).notNull(),
  outputJson: jsonb('output_json').$type<Record<string, unknown>>().default({}).notNull(),
  configJson: jsonb('config_json').$type<Record<string, unknown>>().default({}).notNull(),
  totalPromptTokens: integer('total_prompt_tokens').default(0).notNull(),
  totalCompletionTokens: integer('total_completion_tokens').default(0).notNull(),
  totalTokens: integer('total_tokens').default(0).notNull(),
  estimatedCostUsd: text('estimated_cost_usd').default('0.000000').notNull(),
  retryCount: integer('retry_count').default(0).notNull(),
  maxRetries: integer('max_retries').default(3).notNull(),
  errorHistoryJson: jsonb('error_history_json').$type<Array<{
    at: string;
    stepKey: string;
    providerSlug: string;
    model: string;
    message: string;
  }>>().default([]).notNull(),
  status: text('status').default('pending').notNull(),
  draftPostId: integer('draft_post_id'),
  actorEmail: text('actor_email').default('admin').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiTaskCheckpoints = pgTable('ai_task_checkpoints', {
  id: serial('id').primaryKey(),
  taskId: integer('task_id').references(() => aiTasks.id, { onDelete: 'cascade' }).notNull(),
  stepKey: text('step_key').notNull(),
  providerSlug: text('provider_slug').notNull(),
  model: text('model').notNull(),
  contentJson: jsonb('content_json').$type<Record<string, unknown>>().default({}).notNull(),
  tokensUsed: integer('tokens_used').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiImagePrompts = pgTable('ai_image_prompts', {
  id: serial('id').primaryKey(),
  postId: integer('post_id'),
  title: text('title').notNull(),
  purpose: text('purpose').default('featured_image').notNull(),
  visualStyle: text('visual_style').default('Editorial photography').notNull(),
  aspectRatio: text('aspect_ratio').default('16:9').notNull(),
  sourceContext: text('source_context').default('').notNull(),
  generatedPrompt: text('generated_prompt').default('').notNull(),
  editedPrompt: text('edited_prompt').default('').notNull(),
  providerSlug: text('provider_slug').default('gemini').notNull(),
  model: text('model').default('gemini-3.1-flash-lite-image').notNull(),
  imageUrl: text('image_url'),
  estimatedCostUsd: text('estimated_cost_usd').default('0.000000').notNull(),
  status: text('status').default('prompt_ready').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ============================================================================
// ADS MANAGER (Centralized ad codes referenced by post ad blocks)
// ============================================================================

export const adUnits = pgTable('ad_units', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  adType: text('ad_type').default('html').notNull(), // 'html' | 'script' | 'adsense' | 'iframe' | 'banner' | 'native' | 'custom'
  placement: text('placement').default('post_inline').notNull(), // 'post_inline' | 'post_top' | 'post_bottom' | 'global' | 'sidebar' | 'custom'
  code: text('code').default('').notNull(),
  renderMode: text('render_mode').default('iframe').notNull(), // 'iframe' | 'direct'
  deviceTarget: text('device_target').default('all').notNull(), // 'all' | 'desktop' | 'mobile'
  enabled: boolean('enabled').default(true).notNull(),
  label: text('label').default('Advertisement').notNull(),
  showLabel: boolean('show_label').default(true).notNull(),
  align: text('align').default('center').notNull(), // 'left' | 'center' | 'right' | 'full'
  maxWidth: integer('max_width').default(0).notNull(),
  minHeight: integer('min_height').default(0).notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adEvents = pgTable('ad_events', {
  id: serial('id').primaryKey(),
  adUnitKey: text('ad_unit_key').notNull(),
  eventType: text('event_type').notNull(), // 'impression' | 'click'
  pagePath: text('page_path').default('/').notNull(),
  pageType: text('page_type').default('other').notNull(), // 'post' | 'page' | 'other'
  deviceType: text('device_type').default('desktop').notNull(), // 'desktop' | 'mobile'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
