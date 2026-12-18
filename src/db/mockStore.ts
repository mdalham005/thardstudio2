import {
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_HEADER_CONFIG,
  DEFAULT_PRIVACY_POLICY,
} from '../lib/siteDefaults.ts';
import type { AppDownloadLink } from './schema.ts';

const now = Date.now();
let seq = 100;
export const nextMockId = () => ++seq;

export const mockStore = {
  siteSettings: {
    id: 1,
    brandName: 'Thard Studio',
    tagline: 'Discover, explore & enjoy daily!',
    description:
      'Thard Studio creates innovative, user-friendly apps that make everyday life smarter, easier, and enjoyable. Discover, explore & enjoy daily!',
    logoUrl: null as string | null,
    seoTitle: 'Thard Studio — Apps That Make Everyday Life Smarter and Easier',
    seoDescription:
      'Thard Studio creates innovative, user-friendly apps that make everyday life smarter, easier, and enjoyable. Discover, explore & enjoy daily!',
    navLinksJson: [
      { label: 'Our apps', href: '#apps' },
      { label: 'How we work', href: '#how-we-work' },
      { label: 'Services', href: '#services' },
      { label: 'Pricing', href: '#pricing' },
      { label: 'FAQ', href: '#faq' },
      { label: 'Blog', href: '/blog' },
    ],
    footerLinksJson: [
      {
        title: 'Apps',
        links: [
          { label: 'PulseDaily', href: '#apps' },
          { label: 'SpendWise', href: '#apps' },
          { label: 'CalmNotes', href: '#apps' },
          { label: 'SleepTide', href: '#apps' },
        ],
      },
      {
        title: 'Studio',
        links: [
          { label: 'How we work', href: '#how-we-work' },
          { label: 'Services', href: '#services' },
          { label: 'Pricing', href: '#pricing' },
          { label: 'Blog', href: '/blog' },
        ],
      },
      {
        title: 'Connect',
        links: [
          { label: 'Contact us', href: '#contact' },
          { label: 'FAQ', href: '#faq' },
          { label: 'Privacy Policy', href: '/privacy-policy' },
        ],
      },
    ],
    socialLinksJson: [
      { platform: 'X', url: 'https://x.com/thardstudio' },
      { platform: 'Instagram', url: 'https://instagram.com/thardstudio' },
      { platform: 'GitHub', url: 'https://github.com/thardstudio' },
      { platform: 'LinkedIn', url: 'https://linkedin.com/company/thardstudio' },
    ],
    heroVisible: true,
    offerBarVisible: true,
    logoStripVisible: true,
    appsVisible: true,
    upcomingAppsVisible: true,
    howWeWorkVisible: true,
    servicesVisible: true,
    pricingVisible: true,
    faqVisible: true,
    blogVisible: true,
    contactVisible: true,
    headerConfigJson: DEFAULT_HEADER_CONFIG,
    footerConfigJson: DEFAULT_FOOTER_CONFIG,
    privacyPolicyJson: DEFAULT_PRIVACY_POLICY,
    updatedAt: new Date(now),
  },
  heroSettings: {
    id: 1,
    line1: 'Apps that make',
    line2Gradient: 'everyday life',
    line3: 'smarter and easier',
    paragraph:
      'Thard Studio creates innovative, user-friendly apps that make everyday life smarter, easier, and enjoyable. Discover, explore & enjoy daily!',
    primaryBtnLabel: 'Explore our apps',
    primaryBtnHref: '#apps',
    secondaryBtnLabel: 'View on Play Store',
    secondaryBtnHref: 'https://play.google.com/store/apps',
    perksJson: ['Free to download', 'No sign-up required', 'Updated regularly'],
    ratingScore: '5.0 / 5.0',
    ratingLabel: 'Loved by our users',
    phoneAppName: 'PulseDaily',
    phoneStatLabel: 'Daily Momentum',
    phoneStatValue: '94%',
    phoneItemsJson: [
      { title: 'Morning focus sprint', subtitle: '08:30 · Completed', metric: '45m' },
      { title: 'Hydration & walk', subtitle: '12:15 · On track', metric: '6/8' },
      { title: 'Evening journal', subtitle: '21:00 · Scheduled', metric: '10m' },
    ],
    floatingCardAppName: 'CalmNotes',
    floatingCardText: 'Organize groceries, ideas, and daily reminders in one calm space.',
    updatedAt: new Date(now),
  },
  offerSettings: {
    id: 1,
    enabled: true,
    text: 'PulseDaily 2.4 just launched with interactive lock-screen widgets and offline sync',
    linkLabel: 'Get the app',
    linkHref: '#apps',
    endsAt: new Date(now + 14 * 24 * 60 * 60 * 1000).toISOString() as string | null,
    updatedAt: new Date(now),
  },
  apps: [
    {
      id: 1,
      name: 'PulseDaily',
      slug: 'pulsedaily',
      category: 'Habits & Focus',
      shortDescription:
        'Build lasting routines with gentle reminders, streak protection, and calm daily planning.',
      iconKey: 'flame',
      iconUrl: null as string | null,
      iconOnly: false,
      accentColor: '#7c3aed',
      screenshotsJson: ['/src/assets/images/app_showcase_screens_1797594593048.jpg'],
      appStoreUrl: 'https://apps.apple.com',
      playStoreUrl: 'https://play.google.com',
      downloadLinksJson: [] as AppDownloadLink[],
      featuredInHero: true,
      visible: true,
      sortOrder: 1,
      createdAt: new Date(now),
    },
    {
      id: 2,
      name: 'SpendWise',
      slug: 'spendwise',
      category: 'Personal Finance',
      shortDescription:
        'Track everyday expenses in two taps with instant category budgets and zero bank logins.',
      iconKey: 'wallet',
      iconUrl: null as string | null,
      iconOnly: false,
      accentColor: '#f58a4f',
      screenshotsJson: ['/src/assets/images/app_showcase_screens_1797594593048.jpg'],
      appStoreUrl: 'https://apps.apple.com',
      playStoreUrl: 'https://play.google.com',
      downloadLinksJson: [] as AppDownloadLink[],
      featuredInHero: true,
      visible: true,
      sortOrder: 2,
      createdAt: new Date(now),
    },
    {
      id: 3,
      name: 'CalmNotes',
      slug: 'calmnotes',
      category: 'Notes & Lists',
      shortDescription:
        'Capture quick thoughts, checklists, and voice memos in an uncluttered workspace.',
      iconKey: 'notebook',
      iconUrl: null as string | null,
      iconOnly: false,
      accentColor: '#db2777',
      screenshotsJson: ['/src/assets/images/app_showcase_screens_1797594593048.jpg'],
      appStoreUrl: 'https://apps.apple.com',
      playStoreUrl: 'https://play.google.com',
      downloadLinksJson: [] as AppDownloadLink[],
      featuredInHero: true,
      visible: true,
      sortOrder: 3,
      createdAt: new Date(now),
    },
    {
      id: 4,
      name: 'SleepTide',
      slug: 'sleeptide',
      category: 'Wellness & Audio',
      shortDescription:
        'Blend spatial rain, warm ambient tones, and gentle wake-up chimes for deeper rest.',
      iconKey: 'moon',
      iconUrl: null as string | null,
      iconOnly: false,
      accentColor: '#4f46e5',
      screenshotsJson: ['/src/assets/images/app_showcase_screens_1797594593048.jpg'],
      appStoreUrl: 'https://apps.apple.com',
      playStoreUrl: 'https://play.google.com',
      downloadLinksJson: [] as AppDownloadLink[],
      featuredInHero: true,
      visible: true,
      sortOrder: 4,
      createdAt: new Date(now),
    },
  ],
  upcomingApps: [
    {
      id: 1,
      name: 'FocusLoop',
      slug: 'focusloop',
      tagline:
        'Pomodoro timer and ambient noise blocks built for distraction-free study sessions.',
      testingStage: 'Closed Testing',
      platform: 'Android · Google Play',
      iconKey: 'zap',
      iconUrl: null as string | null,
      accentColor: '#7c3aed',
      targetRelease: 'Coming Q2',
      spotsNote: '35 of 100 tester seats open',
      ctaLabel: 'Join Closed Test',
      ctaUrl: '#contact',
      googleGroupLabel: '1. Join Google Group',
      googleGroupUrl: 'https://groups.google.com',
      playStoreLabel: '2. Open Play Store Link',
      playStoreUrl: 'https://play.google.com/apps/testing',
      popupNote:
        'First join the Google Group using your Play Store email, then tap the Play Store link to opt in and download.',
      visible: true,
      sortOrder: 1,
      createdAt: new Date(now),
    },
    {
      id: 2,
      name: 'DayBrief',
      slug: 'daybrief',
      tagline:
        'A calm morning digest pairing your calendar events with three daily priorities.',
      testingStage: 'Private Beta',
      platform: 'Android · Google Play',
      iconKey: 'calendar',
      iconUrl: null as string | null,
      accentColor: '#f58a4f',
      targetRelease: 'Beta Wave 2',
      spotsNote: 'Invite access via Google Group',
      ctaLabel: 'Join Closed Test',
      ctaUrl: '#contact',
      googleGroupLabel: '1. Join Google Group',
      googleGroupUrl: 'https://groups.google.com',
      playStoreLabel: '2. Open Play Store Link',
      playStoreUrl: 'https://play.google.com/apps/testing',
      popupNote:
        'Join the closed tester Google Group first, then use the Play Store link to become a tester and download.',
      visible: true,
      sortOrder: 2,
      createdAt: new Date(now),
    },
  ],
  sectionsItems: [
    {
      id: 1,
      sectionType: 'how_we_work' as 'how_we_work' | 'services' | 'faq',
      stepLabel: '01' as string | null,
      title: 'Everyday Idea & Research',
      description:
        'We start by observing real daily friction—the tiny routines people repeat every morning and evening—and strip away everything unnecessary.',
      iconKey: 'lightbulb' as string | null,
      sortOrder: 1,
    },
    {
      id: 2,
      sectionType: 'how_we_work' as const,
      stepLabel: '02',
      title: 'Crafted Design & Native Build',
      description:
        'Every gesture, micro-interaction, and typography scale is prototyped on real phones before writing fast, privacy-first iOS and Android code.',
      iconKey: 'layers',
      sortOrder: 2,
    },
    {
      id: 3,
      sectionType: 'how_we_work' as const,
      stepLabel: '03',
      title: 'Launch, Listen & Polish',
      description:
        'Shipping is only day one. We ship thoughtful updates every month shaped directly by community feedback and real-world usage.',
      iconKey: 'rocket',
      sortOrder: 3,
    },
    {
      id: 4,
      sectionType: 'services' as const,
      stepLabel: '01',
      title: 'Product & App UI/UX Design',
      description:
        'End-to-end mobile interface systems, interactive prototypes, and Apple/Google store visual kits tailored for high retention.',
      iconKey: 'palette',
      sortOrder: 1,
    },
    {
      id: 5,
      sectionType: 'services' as const,
      stepLabel: '02',
      title: 'iOS & Android Development',
      description:
        'Smooth 60fps native and cross-platform apps with offline-first storage, clean APIs, and App Store / Play Store submission.',
      iconKey: 'smartphone',
      sortOrder: 2,
    },
    {
      id: 6,
      sectionType: 'services' as const,
      stepLabel: '03',
      title: 'Maintenance & Continuous Care',
      description:
        'OS compatibility updates, performance tuning, analytics insights, and rapid feature iterations for growing product teams.',
      iconKey: 'shield',
      sortOrder: 3,
    },
    {
      id: 7,
      sectionType: 'faq' as const,
      stepLabel: null,
      title: 'Are Thard Studio apps free to download and use?',
      description:
        'Yes! Every Thard Studio consumer app is free to download on both the App Store and Google Play, with core daily features available right away—no forced sign-up required.',
      iconKey: null,
      sortOrder: 1,
    },
    {
      id: 8,
      sectionType: 'faq' as const,
      stepLabel: null,
      title: 'Do I need to create an account to use your apps?',
      description:
        'No. We design our apps to work immediately on your device so you can start tracking habits, notes, or budgets within seconds.',
      iconKey: null,
      sortOrder: 2,
    },
    {
      id: 9,
      sectionType: 'faq' as const,
      stepLabel: null,
      title: 'Can teams hire Thard Studio to design and build a custom app?',
      description:
        'Yes. Alongside our flagship consumer apps, we partner with founders and growing brands to design, engineer, and maintain iOS and Android products.',
      iconKey: null,
      sortOrder: 3,
    },
    {
      id: 10,
      sectionType: 'faq' as const,
      stepLabel: null,
      title: 'How often do you release updates?',
      description:
        'We ship quality improvements and new features regularly—typically every 2 to 4 weeks—based directly on user feedback.',
      iconKey: null,
      sortOrder: 4,
    },
    {
      id: 11,
      sectionType: 'faq' as const,
      stepLabel: null,
      title: 'How do you handle user privacy?',
      description:
        'Your data belongs to you. We never sell personal data, keep cloud sync optional, and store sensitive entries locally or encrypted in transit.',
      iconKey: null,
      sortOrder: 5,
    },
  ],
  pricingPlans: [
    {
      id: 1,
      name: 'Design Sprint',
      audience: 'For early-stage ideas & MVPs',
      price: '$2,900',
      period: 'per 2-week sprint',
      description:
        'Rapidly turn a concept into a clickable mobile prototype and developer-ready design system.',
      featuresJson: [
        'Complete iOS & Android UI kit',
        'Interactive Figma prototype',
        'Up to 18 core app screens',
        'App Store icon & visual direction',
      ],
      ctaLabel: 'Book a sprint',
      ctaHref: '#contact',
      highlighted: false,
      sortOrder: 1,
    },
    {
      id: 2,
      name: 'Full App Build',
      audience: 'For founders launching v1.0',
      price: '$7,500',
      period: 'per project',
      description:
        'From concept to App Store & Google Play launch with custom backend APIs and analytics.',
      featuresJson: [
        'Everything in Design Sprint',
        'iOS & Android production build',
        'Cloud sync, auth & push notifications',
        'Store submission & launch QA',
      ],
      ctaLabel: 'Start your app',
      ctaHref: '#contact',
      highlighted: true,
      sortOrder: 2,
    },
    {
      id: 3,
      name: 'Studio Care',
      audience: 'For live apps scaling daily',
      price: '$2,400',
      period: 'per month',
      description:
        'Dedicated ongoing engineering, OS updates, crash monitoring, and monthly feature releases.',
      featuresJson: [
        'Bi-weekly feature & polish releases',
        'iOS & Android OS upgrade readiness',
        'Performance & crash diagnostics',
        'Priority Slack & email support',
      ],
      ctaLabel: 'Partner with us',
      ctaHref: '#contact',
      highlighted: false,
      sortOrder: 3,
    },
  ],
  customPages: [] as Array<{
    id: number;
    title: string;
    slug: string;
    subtitle: string;
    body: string;
    coverImage: string | null;
    showInNav: boolean;
    status: 'draft' | 'published';
    seoTitle: string;
    seoDescription: string;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }>,
  blogPosts: [
    {
      id: 1,
      pageId: null as number | null,
      title: 'Why Calm Interfaces Win Daily Habit Apps',
      slug: 'why-calm-interfaces-win-daily-habit-apps',
      category: 'Product Design',
      excerpt:
        'How removing visual clutter, gamified guilt, and mandatory sign-ups helped PulseDaily double 30-day retention.',
      content: `## Designing for 7:00 AM clarity

Most productivity apps treat every morning like an emergency dashboard. Bright red badges, loud streak warnings, and five-step onboarding wizards create friction before a user has even finished their coffee.

At **Thard Studio**, we follow a simple principle: *an everyday tool should feel like a quiet desk, not a cockpit*.

### Three rules we use across every app

- **Zero forced sign-up**: Open the app and log your first habit, note, or expense in under three seconds.
- **Warm, legible hierarchy**: High-contrast typography paired with generous spacing reduces cognitive fatigue.
- **Gentle feedback loops**: Celebrate consistency without punishing a single missed day.

> "The best mobile utility disappears into your routine—until you realize how much smoother your week feels."

When we shipped PulseDaily 2.0 with these principles, organic word-of-mouth referrals jumped immediately because people genuinely enjoyed opening the app each morning.`,
      coverImage: '/src/assets/images/blog_habit_design_1797594592921.jpg',
      authorName: 'Maya Lin',
      authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg' as string | null,
      seoTitle: 'Why Calm Interfaces Win Daily Habit Apps | Thard Studio',
      seoDescription:
        'How removing visual clutter and mandatory sign-ups creates higher daily retention in mobile apps.',
      status: 'published' as 'draft' | 'published' | 'scheduled',
      publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
    },
    {
      id: 2,
      pageId: null as number | null,
      title: 'Inside Our 4-Week Mobile Sketch-to-Store Workflow',
      slug: 'inside-our-4-week-mobile-sketch-to-store-workflow',
      category: 'Engineering',
      excerpt:
        'A behind-the-scenes look at how we take an everyday utility from paper grid sketches to smooth iOS and Android builds.',
      content: `## From grid paper to Pocket

Every Thard Studio release begins away from code editors. We sketch core flows on grid paper first because paper forces honesty: if a screen feels cramped at marker scale, it will feel overwhelming on a phone.

### Week-by-week rhythm

1. **Week 1 — Core loop**: Define the single action users repeat daily and strip secondary tabs.
2. **Week 2 — Tactile prototype**: Test thumb reachability, gesture physics, and dark/light surface balance on physical devices.
3. **Week 3 — Offline-first build**: Implement local persistence first so taps feel instant even on subway rides.
4. **Week 4 — Store polish**: Craft clear screenshots, accessibility labels, and reduced-motion fallbacks.

Keeping the team small and focused lets us ship software that feels cohesive down to the smallest button spring.`,
      coverImage: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
      authorName: 'Maya Lin',
      authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg' as string | null,
      seoTitle: 'Inside Our 4-Week Mobile Sketch-to-Store Workflow | Thard Studio',
      seoDescription:
        'See how Thard Studio takes mobile apps from early wireframes to polished iOS and Android releases.',
      status: 'published' as 'draft' | 'published' | 'scheduled',
      publishedAt: new Date(now - 6 * 24 * 60 * 60 * 1000),
      createdAt: new Date(now - 6 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now - 6 * 24 * 60 * 60 * 1000),
    },
    {
      id: 3,
      pageId: null as number | null,
      title: 'Crafting Tactile Audio & Focus Timers in SleepTide',
      slug: 'crafting-tactile-audio-and-focus-timers-in-sleeptide',
      category: 'Studio News',
      excerpt:
        'How subtle ambient soundscapes and warm visual pacing help users wind down and focus without screen fatigue.',
      content: `## Soundscapes built for rest and deep work

SleepTide started as an internal experiment: we wanted a sound mixer that didn't blind you at midnight with neon sliders or bury simple rain loops behind subscription popups.

### Key engineering highlights

- **Gapless spatial audio**: Seamless cross-fades with near-zero battery drain.
- **Warm dim-first UI**: Soft twilight palettes designed for dark bedrooms.
- **Smart fade-out timers**: Audio gently tapers off over three minutes rather than stopping abruptly.

Discover, explore & enjoy daily—whether you are starting a morning focus sprint or winding down for sleep.`,
      coverImage: '/src/assets/images/blog_focus_flow_1797594592072.jpg',
      authorName: 'Maya Lin',
      authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg' as string | null,
      seoTitle: 'Crafting Tactile Audio & Focus Timers in SleepTide | Thard Studio',
      seoDescription:
        'Explore the design and engineering behind SleepTide’s gapless ambient audio and restful UI.',
      status: 'published' as 'draft' | 'published' | 'scheduled',
      publishedAt: new Date(now - 12 * 24 * 60 * 60 * 1000),
      createdAt: new Date(now - 12 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now - 12 * 24 * 60 * 60 * 1000),
    },
    {
      id: 4,
      pageId: null as number | null,
      title: 'What We Learned Launching Four Consumer Apps in One Year',
      slug: 'what-we-learned-launching-four-consumer-apps',
      category: 'Studio News',
      excerpt:
        'Lessons on scope discipline, App Store storytelling, and listening to everyday feedback across our app suite.',
      content: `## Small apps, high craft

Launching **PulseDaily**, **SpendWise**, **CalmNotes**, and **SleepTide** taught us that users reward focus over feature sprawl. Each app solves one slice of daily life cleanly—and that clarity makes every update faster to ship.`,
      coverImage: '/src/assets/images/app_showcase_screens_1797594593048.jpg',
      authorName: 'Maya Lin',
      authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg' as string | null,
      seoTitle: 'What We Learned Launching Four Consumer Apps | Thard Studio',
      seoDescription:
        'Studio lessons on focus, design systems, and shipping user-friendly mobile apps.',
      status: 'published' as 'draft' | 'published' | 'scheduled',
      publishedAt: new Date(now - 20 * 24 * 60 * 60 * 1000),
      createdAt: new Date(now - 20 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now - 20 * 24 * 60 * 60 * 1000),
    },
  ],
  contactMessages: [
    {
      id: 1,
      name: 'Elena Rostova',
      email: 'elena@northstar.co',
      subject: 'Custom iOS & Android companion app',
      message:
        'Hi Thard Studio team! We love the polish in CalmNotes and would love to discuss a 6-week build for our wellness brand.',
      isRead: false,
      createdAt: new Date(now),
    },
    {
      id: 2,
      name: 'Marcus Chen',
      email: 'marcus@brightleaf.io',
      subject: 'PulseDaily team feedback',
      message:
        'Just wanted to say PulseDaily 2.4 widgets are super crisp. Our whole product group uses it daily!',
      isRead: true,
      createdAt: new Date(now),
    },
  ],
  mediaItems: [
    {
      id: 1,
      filename: 'blog_habit_design.jpg',
      url: '/src/assets/images/blog_habit_design_1797594592921.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 245000,
      altText: 'Minimalist desk with smartphone running PulseDaily',
      createdAt: new Date(now),
    },
    {
      id: 2,
      filename: 'blog_mobile_craft.jpg',
      url: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 268000,
      altText: 'Product designer sketching mobile UI wireframes',
      createdAt: new Date(now),
    },
    {
      id: 3,
      filename: 'blog_focus_flow.jpg',
      url: '/src/assets/images/blog_focus_flow_1797594592072.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 231000,
      altText: 'Headphones, espresso, and phone in calm workspace',
      createdAt: new Date(now),
    },
    {
      id: 4,
      filename: 'app_showcase_screens.jpg',
      url: '/src/assets/images/app_showcase_screens_1797594593048.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 218000,
      altText: 'Three smartphones showcasing Thard Studio apps',
      createdAt: new Date(now),
    },
    {
      id: 5,
      filename: 'studio_team_avatar.jpg',
      url: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 142000,
      altText: 'Thard Studio founder portrait',
      createdAt: new Date(now),
    },
  ],
  users: [
    {
      id: 1,
      uid: null as string | null,
      name: 'Studio Admin',
      email: 'mdaside111@gmail.com',
      passwordHash: null as string | null,
      role: 'admin' as 'admin' | 'editor',
      avatarUrl: '/src/assets/images/studio_team_avatar_1797594593930.jpg' as string | null,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    },
  ],
  siteVisits: [] as Array<{ id: number; path: string; referrer: string | null; visitedAt: Date }>,
};
