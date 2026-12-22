import type {
  AboutUsConfig,
  FooterConfig,
  HeaderConfig,
  PrivacyPolicyConfig,
} from '../types/cms.ts';

export const DEFAULT_HEADER_CONFIG: HeaderConfig = {
  showLogo: true,
  showBrandName: true,
  sticky: false,
  transparentOnHero: true,
  backgroundColor: '',
  textColor: '',
  borderBottom: true,
  topMargin: 'none',
  paddingY: 'normal',
  alignment: 'between',
  showContactButton: true,
  showCtaButton: false,
  ctaLabel: 'Get Started',
  ctaHref: '#contact',
  showMoreMenu: true,
  moreMenuLabel: 'More',
  moreMenuIncludeCustomPages: true,
  moreMenuLinks: [
    { label: 'About Us', href: '/about' },
    { label: 'Apps', href: '/apps' },
    { label: 'Changelog', href: '/changelog' },
    { label: 'Privacy Policy', href: '/privacy-policy' },
    { label: 'Contact', href: '#contact' },
  ],
};

export const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  theme: 'light',
  backgroundColor: '',
  textColor: '',
  showBrandColumn: true,
  showLogo: true,
  showBrandName: true,
  showDescription: true,
  showSocialLinks: true,
  columnsCount: 3,
  paddingY: 'normal',
  showTagline: true,
  showCopyright: true,
  copyrightText: '',
  showPrivacyLink: true,
  privacyLinkLabel: 'Privacy Policy',
  bottomNote: '',
};

export const DEFAULT_PRIVACY_POLICY: PrivacyPolicyConfig = {
  enabled: true,
  title: 'Privacy Policy',
  subtitle:
    'How Thard Studio collects, protects, and minimizes data across our website and mobile apps.',
  lastUpdated: 'December 2026',
  seoTitle: 'Privacy Policy — Thard Studio',
  seoDescription:
    'Learn how Thard Studio respects your privacy across our mobile applications and website.',
  content: `## Our Privacy Commitment

At **Thard Studio**, we design everyday mobile apps and digital tools that respect your attention and personal data from day one. We believe useful software should work smoothly without invasive tracking or unnecessary accounts.

## 1. Information We Collect

- **Local-first app data**: Core entries you create inside our apps (such as habits, notes, focus timers, or expenses) stay stored directly on your device unless you explicitly opt into cloud backup.
- **Contact messages**: When you reach out using our website contact form, we collect your name, email address, subject, and message strictly to respond to your inquiry.
- **Basic site analytics**: We record lightweight, aggregated page-view counts so we can understand which guides and app pages are helpful without selling or sharing visitor profiles.

## 2. How We Use Information

We use the limited information you voluntarily provide to:

1. Reply to support requests, closed testing inquiries, and studio partnership messages.
2. Improve app reliability, accessibility, and release quality across iOS and Android updates.
3. Maintain security and prevent spam or abuse on our public forms.

## 3. Data Sharing & Third Parties

We **never sell, rent, or trade** your personal information. Third-party services—such as Apple App Store, Google Play Store, or Google Groups for closed testing—operate under their own respective privacy policies when you choose to open their links.

## 4. Your Rights & Choices

You may request to review, update, or delete any contact inquiry you have sent to us at any time. Simply reach out via our [Contact section](/#contact) with the email address you used to write to us.

## 5. Updates to This Policy

We may occasionally update this Privacy Policy as we ship new apps or features. Any changes will be reflected on this page with an updated revision date.`,
};

export function normalizeHeaderConfig(raw?: Partial<HeaderConfig> | null): HeaderConfig {
  const merged = { ...DEFAULT_HEADER_CONFIG, ...(raw || {}) };
  return {
    ...merged,
    showMoreMenu: merged.showMoreMenu !== false,
    moreMenuLabel: merged.moreMenuLabel?.trim() || 'More',
    moreMenuIncludeCustomPages: merged.moreMenuIncludeCustomPages !== false,
    moreMenuLinks: Array.isArray(raw?.moreMenuLinks)
      ? raw.moreMenuLinks.map((item) => ({
          ...item,
          openInNewTab: Boolean(item?.openInNewTab),
        }))
      : DEFAULT_HEADER_CONFIG.moreMenuLinks,
  };
}

export function normalizeFooterConfig(raw?: Partial<FooterConfig> | null): FooterConfig {
  const merged = { ...DEFAULT_FOOTER_CONFIG, ...(raw || {}) };
  if (merged.columnsCount !== 2 && merged.columnsCount !== 3 && merged.columnsCount !== 4) {
    merged.columnsCount = 3;
  }
  return merged;
}

export const DEFAULT_ABOUT_US: AboutUsConfig = {
  enabled: true,
  kicker: 'About Thard Studio',
  title: 'We design calm mobile apps built for everyday clarity.',
  subtitle:
    'Thard Studio is an independent mobile product studio crafting fast, offline-first utilities and consumer apps for iOS and Android—without cluttered feeds or forced accounts.',
  heroImageUrl: '/src/assets/images/about_studio_workspace_1797954300851.jpg',
  heroImageAlt: 'Thard Studio product designers sketching mobile interfaces and testing apps at a sunlit desk',
  foundedLabel: 'Est. 2024',
  locationLabel: 'Remote-First Studio',
  storyHeading: 'Why we build focused everyday tools',
  storyContent: `Most mobile utilities start simple and slowly turn noisy—crowded by popups, mandatory sign-up walls, and bloated menus. **Thard Studio** was founded around the opposite idea: everyday tools should open instantly, work cleanly offline, and stay out of your way once the job is done.

Across **PulseDaily**, **SpendWise**, **CalmNotes**, and **SleepTide**, our small multidisciplinary team handles research, interface typography, native engineering, and ongoing monthly polish under one roof.

Whether we are launching a consumer utility for hundreds of thousands of downloads or partnering with a product founder on a custom mobile build, we ship with the same standard: predictable speed, respectful privacy, and interfaces that feel calm at 7:00 AM and midnight alike.`,
  principlesHeading: 'How we make product decisions',
  principles: [
    {
      title: 'Local-first speed and offline reliability',
      description:
        'Core actions save directly on-device with zero network wait—whether you are checking off habits on a morning commute or logging notes mid-flight.',
    },
    {
      title: 'Respectful software without dark patterns',
      description:
        'No manipulative streak traps, no invasive ad trackers, and no forced accounts just to try basic features.',
    },
    {
      title: 'Focused scope shipped consistently',
      description:
        'Each release solves one daily problem thoroughly, backed by biweekly quality updates shaped directly by reader and tester feedback.',
    },
  ],
  teamHeading: 'People behind the studio',
  teamSubtitle:
    'A compact design and engineering crew building consumer mobile software and client product sprints.',
  teamMembers: [
    {
      name: 'Maya Lin',
      role: 'Lead Product Designer',
      bio: 'Shapes visual systems, typography hierarchy, and calm interaction patterns across the Thard Studio app suite.',
      avatarUrl: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
    },
    {
      name: 'Liam Carter',
      role: 'Mobile Systems Engineer',
      bio: 'Leads offline-first storage architecture, low-latency gesture animations, and iOS & Android release pipelines.',
      avatarUrl: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
    },
    {
      name: 'Nadia Patel',
      role: 'Product Quality & Community',
      bio: 'Runs closed Google Play testing waves, release notes, and user research loops before every public rollout.',
      avatarUrl: '/src/assets/images/blog_focus_flow_1797594592072.jpg',
    },
  ],
  showAppStats: true,
  showWorkflowSection: true,
  showServicesSection: true,
  ctaHeading: 'Building a mobile product together?',
  ctaDescription:
    'Explore our published iOS and Android apps or reach out to collaborate on a focused design sprint or full mobile build.',
  ctaButtonLabel: 'Contact our studio',
  ctaButtonHref: '/#contact',
  seoTitle: 'About Us — Thard Studio',
  seoDescription:
    'Meet the independent design and engineering team behind Thard Studio and our calm, offline-first iOS and Android apps.',
};

export function normalizePrivacyPolicy(
  raw?: Partial<PrivacyPolicyConfig> | null,
): PrivacyPolicyConfig {
  return { ...DEFAULT_PRIVACY_POLICY, ...(raw || {}) };
}

export function normalizeAboutUs(raw?: Partial<AboutUsConfig> | null): AboutUsConfig {
  const merged = { ...DEFAULT_ABOUT_US, ...(raw || {}) };
  return {
    ...merged,
    principles: Array.isArray(raw?.principles) ? raw.principles : DEFAULT_ABOUT_US.principles,
    teamMembers: Array.isArray(raw?.teamMembers) ? raw.teamMembers : DEFAULT_ABOUT_US.teamMembers,
  };
}
