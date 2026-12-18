import type { FooterConfig, HeaderConfig, PrivacyPolicyConfig } from '../types/cms.ts';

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
    { label: 'Apps', href: '/apps' },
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
      ? raw.moreMenuLinks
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

export function normalizePrivacyPolicy(
  raw?: Partial<PrivacyPolicyConfig> | null,
): PrivacyPolicyConfig {
  return { ...DEFAULT_PRIVACY_POLICY, ...(raw || {}) };
}
