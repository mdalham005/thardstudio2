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
