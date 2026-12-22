export interface NavLinkItem {
  label: string;
  href: string;
  openInNewTab?: boolean;
}

export interface FooterLinkGroup {
  title: string;
  links: NavLinkItem[];
}

export interface SocialLinkItem {
  platform: string;
  url: string;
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
  showMoreMenu: boolean;
  moreMenuLabel: string;
  moreMenuIncludeCustomPages: boolean;
  moreMenuLinks: NavLinkItem[];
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

export interface SiteSettings {
  id: number;
  brandName: string;
  tagline: string;
  description: string;
  logoUrl: string | null;
  seoTitle: string;
  seoDescription: string;
  navLinksJson: NavLinkItem[];
  footerLinksJson: FooterLinkGroup[];
  socialLinksJson: SocialLinkItem[];
  heroVisible: boolean;
  offerBarVisible: boolean;
  logoStripVisible: boolean;
  appsVisible: boolean;
  upcomingAppsVisible: boolean;
  waitlistVisible?: boolean;
  appsWaitlistVisible?: boolean;
  howWeWorkVisible: boolean;
  servicesVisible: boolean;
  pricingVisible: boolean;
  faqVisible: boolean;
  blogVisible: boolean;
  contactVisible: boolean;
  headerConfigJson?: HeaderConfig | null;
  footerConfigJson?: FooterConfig | null;
  privacyPolicyJson?: PrivacyPolicyConfig | null;
  aboutUsJson?: AboutUsConfig | null;
  appAdsTxt?: string;
  adsTxt?: string;
  robotsTxt?: string;
  savedCategoriesJson?: string[];
  notificationSettingsJson?: NotificationSettings | null;
}

export interface PhoneMockupItem {
  title: string;
  subtitle: string;
  metric: string;
}

export interface HeroSettings {
  id: number;
  line1: string;
  line2Gradient: string;
  line3: string;
  paragraph: string;
  primaryBtnLabel: string;
  primaryBtnHref: string;
  secondaryBtnLabel: string;
  secondaryBtnHref: string;
  perksJson: string[];
  ratingScore: string;
  ratingLabel: string;
  phoneAppName: string;
  phoneStatLabel: string;
  phoneStatValue: string;
  phoneItemsJson: PhoneMockupItem[];
  floatingCardAppId: number | null;
  floatingCardAppName: string;
  floatingCardText: string;
}

export interface OfferSettings {
  id: number;
  enabled: boolean;
  appId: number | null;
  text: string;
  linkLabel: string;
  linkHref: string;
  endsAt: string | null;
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

export interface AppItem {
  id: number;
  name: string;
  heroTitle?: string;
  slug: string;
  category: string;
  shortDescription: string;
  fullDescription?: string;
  iconKey: string;
  iconUrl: string | null;
  iconOnly?: boolean;
  accentColor: string;
  videoUrl?: string;
  featureImageUrl?: string;
  screenshotsJson: string[];
  changelogsJson?: AppChangelogItem[];
  appStoreUrl: string;
  playStoreUrl: string;
  downloadLinksJson?: AppDownloadLink[];
  privacyEnabled?: boolean;
  privacySlug?: string;
  privacyPolicy?: string;
  dataDeletionEnabled?: boolean;
  dataDeletionSlug?: string;
  dataDeletionInfo?: string;
  supportEmail?: string;
  linkedPageSlug?: string;
  featuredInHero: boolean;
  visible?: boolean;
  sortOrder: number;
}

export interface UpcomingAppItem {
  id: number;
  linkedAppId?: number | null;
  name: string;
  slug: string;
  tagline: string;
  testingStage: string;
  platform: string;
  iconKey: string;
  iconUrl: string | null;
  accentColor: string;
  targetRelease: string;
  spotsNote: string;
  ctaLabel: string;
  ctaUrl: string;
  googleGroupLabel: string;
  googleGroupUrl: string;
  playStoreLabel: string;
  playStoreUrl: string;
  popupNote: string;
  visible: boolean;
  sortOrder: number;
}

export interface SectionItem {
  id: number;
  sectionType: 'how_we_work' | 'services' | 'faq';
  title: string;
  description: string;
  iconKey: string | null;
  stepLabel: string | null;
  sortOrder: number;
}

export interface PricingPlan {
  id: number;
  name: string;
  audience: string;
  price: string;
  period: string;
  description: string;
  featuresJson: string[];
  ctaLabel: string;
  ctaHref: string;
  highlighted: boolean;
  sortOrder: number;
}

export interface CustomPage {
  id: number;
  title: string;
  slug: string;
  subtitle: string;
  body: string;
  coverImage: string | null;
  coverSize?: 'sm' | 'md' | 'lg' | 'full';
  linkedAppId?: number | null;
  showInNav: boolean;
  status: 'draft' | 'published';
  seoTitle: string;
  seoDescription: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface BlogPost {
  id: number;
  pageId: number | null;
  linkedAppId?: number | null;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: string;
  coverImage: string;
  authorName: string;
  authorAvatar: string | null;
  seoTitle: string;
  seoDescription: string;
  status: 'draft' | 'published' | 'scheduled' | 'archived';
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  parentSlug?: string | null;
  matchedTags?: string[];
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface MediaItem {
  id: number;
  filename: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  altText: string;
  createdAt: string;
}

export interface AdminUserItem {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'editor';
  avatarUrl: string | null;
  hasPassword?: boolean;
  createdAt: string;
}

export interface PublicSiteData {
  siteSettings: SiteSettings;
  heroSettings: HeroSettings;
  offerSettings: OfferSettings;
  apps: AppItem[];
  upcomingApps: UpcomingAppItem[];
  howWeWork: SectionItem[];
  services: SectionItem[];
  faq: SectionItem[];
  pricingPlans: PricingPlan[];
  customPages: CustomPage[];
  latestPosts: BlogPost[];
}

export interface BetaSubscriber {
  id: number;
  email: string;
  name: string;
  upcomingAppId: number | null;
  appName: string;
  platform: string;
  createdAt: string;
}

export interface UrlRedirect {
  id: number;
  fromPath: string;
  toPath: string;
  statusCode: number;
  hits: number;
  createdAt: string;
}

export interface AuthorOption {
  id: number;
  name: string;
  avatarUrl: string | null;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'editor';
  avatarUrl?: string | null;
}
