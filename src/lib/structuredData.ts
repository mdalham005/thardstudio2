export interface JsonLdAppInput {
  name?: string | null;
  slug: string;
  category?: string | null;
  shortDescription?: string | null;
  fullDescription?: string | null;
  iconUrl?: string | null;
  featureImageUrl?: string | null;
  screenshotsJson?: string[] | null;
  playStoreUrl?: string | null;
  appStoreUrl?: string | null;
  downloadLinksJson?: Array<{ label?: string; url?: string }> | null;
  changelogsJson?: Array<{ version?: string; releaseDate?: string; notes?: string }> | null;
}

export interface JsonLdPostInput {
  slug: string;
  title: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  excerpt: string;
  coverImage?: string | null;
  category?: string | null;
  authorName?: string | null;
  publishedAt?: Date | string | null;
  updatedAt?: Date | string | null;
  tags?: string[];
  showAuthorPublic?: boolean;
  readMinutes?: number;
}

export interface JsonLdSocialLink {
  platform?: string;
  url?: string;
}

function absUrl(origin: string, raw?: string | null): string {
  const val = (raw || '').trim();
  if (!val || val.startsWith('//')) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (!val.startsWith('/') && /^[a-z][a-z0-9+.-]*:/i.test(val)) return '';
  const base = origin.replace(/\/+$/, '');
  return `${base}${val.startsWith('/') ? val : `/${val}`}`;
}

export function inferOperatingSystems(app: JsonLdAppInput): string {
  const urls = [
    app.playStoreUrl,
    app.appStoreUrl,
    ...(app.downloadLinksJson || []).map((l) => l.url),
  ].filter((u): u is string => Boolean(u && u.trim()));

  const osList: string[] = [];
  if (
    app.playStoreUrl?.trim() ||
    urls.some((u) => /play\.google|apkpure|uptodown|aptoide|softonic|\.apk/i.test(u))
  ) {
    osList.push('Android');
  }
  if (
    app.appStoreUrl?.trim() ||
    urls.some((u) => /apps\.apple\.com|itunes\.apple|testflight/i.test(u))
  ) {
    osList.push('iOS');
  }
  return osList.length > 0 ? osList.join(', ') : 'Android, iOS';
}

export function collectAppStoreUrls(app: JsonLdAppInput): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const raw = [
    app.playStoreUrl,
    app.appStoreUrl,
    ...(app.downloadLinksJson || []).map((l) => l.url),
  ];
  for (const item of raw) {
    const val = (item || '').trim();
    if (!val || !/^https?:\/\//i.test(val) || seen.has(val)) continue;
    seen.add(val);
    out.push(val);
  }
  return out;
}

export function buildSoftwareAppSchema(
  origin: string,
  siteName: string,
  app: JsonLdAppInput,
  canonicalUrl?: string,
): Record<string, unknown> {
  const base = origin.replace(/\/+$/, '');
  const appName = (app.name || '').trim() || app.slug;
  const appUrl = canonicalUrl || `${base}/apps/${encodeURIComponent(app.slug)}`;
  const isGame = (app.category || '').toLowerCase().includes('game');
  const storeUrls = collectAppStoreUrls(app);
  const screenshots = (app.screenshotsJson || [])
    .map((s) => absUrl(base, s))
    .filter(Boolean)
    .slice(0, 6);
  const image = absUrl(base, app.featureImageUrl || screenshots[0] || app.iconUrl);
  const latestRelease = Array.isArray(app.changelogsJson)
    ? app.changelogsJson.find((c) => Boolean(c?.version?.trim()))
    : undefined;

  return {
    '@type': isGame ? 'GameApplication' : 'MobileApplication',
    '@id': `${appUrl}#software`,
    name: appName,
    applicationCategory: (app.category || '').trim() || (isGame ? 'GameApplication' : 'UtilitiesApplication'),
    operatingSystem: inferOperatingSystems(app),
    inLanguage: 'en',
    description: (app.shortDescription || '').trim() || `${appName} by ${siteName}.`,
    url: appUrl,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': appUrl,
    },
    ...(image ? { image } : {}),
    ...(screenshots.length > 0 ? { screenshot: screenshots } : {}),
    ...(storeUrls.length > 0 ? { downloadUrl: storeUrls[0], installUrl: storeUrls[0], sameAs: storeUrls } : {}),
    ...(latestRelease?.version ? { softwareVersion: latestRelease.version.trim() } : {}),
    ...(latestRelease?.notes ? { releaseNotes: latestRelease.notes.trim().slice(0, 500) } : {}),
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
    },
    creator: {
      '@type': 'Organization',
      name: siteName,
      url: base,
    },
    publisher: {
      '@type': 'Organization',
      name: siteName,
      url: base,
    },
  };
}

export function buildHomeJsonLdGraph(params: {
  origin: string;
  siteName: string;
  description: string;
  logoUrl?: string | null;
  contactEmail?: string | null;
  socialLinks?: JsonLdSocialLink[];
  apps?: JsonLdAppInput[];
  faqItems?: Array<{ title: string; description: string }>;
  services?: Array<{ title: string; description: string }>;
}): Record<string, unknown> {
  const base = params.origin.replace(/\/+$/, '');
  const logoAbs = absUrl(base, params.logoUrl);
  const sameAs = (params.socialLinks || [])
    .map((s) => (s.url || '').trim())
    .filter((u) => /^https?:\/\//i.test(u));

  const knowsAbout = Array.from(
    new Set([
      'Mobile App Development',
      'iOS & Android Applications',
      ...(params.apps || []).map((a) => (a.category || '').trim()).filter(Boolean),
    ]),
  ).slice(0, 12);

  const orgNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': `${base}/#organization`,
    name: params.siteName,
    url: `${base}/`,
    description: params.description,
    knowsAbout,
    ...(logoAbs ? { logo: { '@type': 'ImageObject', url: logoAbs } } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(params.contactEmail?.trim()
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            email: params.contactEmail.trim(),
            contactType: 'customer support',
          },
        }
      : {}),
  };

  const graph: Array<Record<string, unknown>> = [
    orgNode,
    {
      '@type': 'WebSite',
      '@id': `${base}/#website`,
      name: params.siteName,
      url: `${base}/`,
      inLanguage: 'en',
      publisher: { '@id': `${base}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${base}/blog?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'WebPage',
      '@id': `${base}/#webpage`,
      url: `${base}/`,
      name: params.siteName,
      description: params.description,
      inLanguage: 'en',
      isPartOf: { '@id': `${base}/#website` },
      about: { '@id': `${base}/#organization` },
    },
  ];

  const visibleApps = params.apps || [];
  if (visibleApps.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': `${base}/#apps-catalog`,
      name: `${params.siteName} Mobile Apps`,
      numberOfItems: visibleApps.length,
      itemListElement: visibleApps.slice(0, 24).map((app, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${base}/apps/${encodeURIComponent(app.slug)}`,
        item: buildSoftwareAppSchema(base, params.siteName, app),
      })),
    });
  }

  const services = params.services || [];
  if (services.length > 0) {
    graph.push({
      '@type': 'OfferCatalog',
      '@id': `${base}/#services`,
      name: `${params.siteName} Capabilities`,
      itemListElement: services.slice(0, 12).map((srv) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          name: srv.title,
          description: srv.description,
          provider: { '@id': `${base}/#organization` },
        },
      })),
    });
  }

  const faqItems = params.faqItems || [];
  if (faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${base}/#faq`,
      mainEntity: faqItems.slice(0, 16).map((item) => ({
        '@type': 'Question',
        name: item.title,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.description,
        },
      })),
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export function buildAppsDirectoryJsonLdGraph(params: {
  origin: string;
  siteName: string;
  description: string;
  apps: JsonLdAppInput[];
}): Record<string, unknown> {
  const base = params.origin.replace(/\/+$/, '');
  const appsUrl = `${base}/apps`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${appsUrl}#webpage`,
        url: appsUrl,
        name: `Apps — ${params.siteName}`,
        description: params.description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', name: params.siteName, url: `${base}/` },
      },
      {
        '@type': 'ItemList',
        name: `${params.siteName} Apps Directory`,
        numberOfItems: params.apps.length,
        itemListElement: params.apps.slice(0, 30).map((app, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: `${base}/apps/${encodeURIComponent(app.slug)}`,
          item: buildSoftwareAppSchema(base, params.siteName, app),
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: params.siteName, item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: 'Apps', item: appsUrl },
        ],
      },
    ],
  };
}

export function buildAppDetailJsonLdGraph(params: {
  origin: string;
  siteName: string;
  app: JsonLdAppInput;
  canonicalUrl?: string;
}): Record<string, unknown> {
  const base = params.origin.replace(/\/+$/, '');
  const appName = (params.app.name || '').trim() || params.app.slug;
  const fullUrl = params.canonicalUrl || `${base}/apps/${encodeURIComponent(params.app.slug)}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildSoftwareAppSchema(base, params.siteName, params.app, fullUrl),
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: params.siteName, item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: 'Apps', item: `${base}/apps` },
          { '@type': 'ListItem', position: 3, name: appName, item: fullUrl },
        ],
      },
    ],
  };
}

export function buildBlogCollectionJsonLdGraph(params: {
  origin: string;
  siteName: string;
  title: string;
  description: string;
  pageUrl: string;
  posts: Array<{ slug: string; title: string; excerpt: string; parentSlug?: string | null }>;
  breadcrumbName: string;
}): Record<string, unknown> {
  const base = params.origin.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${params.pageUrl}#webpage`,
        url: params.pageUrl,
        name: params.title,
        description: params.description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', name: params.siteName, url: `${base}/` },
      },
      ...(params.posts.length > 0
        ? [
            {
              '@type': 'ItemList',
              numberOfItems: params.posts.length,
              itemListElement: params.posts.slice(0, 24).map((post, idx) => {
                const postUrl = post.parentSlug
                  ? `${base}/${encodeURIComponent(post.parentSlug)}/${encodeURIComponent(post.slug)}`
                  : `${base}/blog/${encodeURIComponent(post.slug)}`;
                return {
                  '@type': 'ListItem',
                  position: idx + 1,
                  url: postUrl,
                  name: post.title,
                };
              }),
            },
          ]
        : []),
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: params.siteName, item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: params.breadcrumbName, item: params.pageUrl },
        ],
      },
    ],
  };
}

export function buildWebPageBreadcrumbJsonLdGraph(params: {
  origin: string;
  siteName: string;
  title: string;
  description: string;
  pageUrl: string;
  crumbs: Array<{ name: string; url: string }>;
}): Record<string, unknown> {
  const base = params.origin.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${params.pageUrl}#webpage`,
        url: params.pageUrl,
        name: params.title,
        description: params.description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', name: params.siteName, url: `${base}/` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: params.crumbs.map((c, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: c.name,
          item: c.url,
        })),
      },
    ],
  };
}

export function buildAboutPageJsonLdGraph(params: {
  origin: string;
  siteName: string;
  title: string;
  description: string;
  pageUrl: string;
  logoUrl?: string | null;
  imageUrl?: string | null;
  socialLinks?: JsonLdSocialLink[];
  teamMembers?: Array<{ name: string; role: string }>;
  appsCount?: number;
}): Record<string, unknown> {
  const base = params.origin.replace(/\/+$/, '');
  const logoAbs = absUrl(base, params.logoUrl);
  const imgAbs = absUrl(base, params.imageUrl);
  const sameAs = (params.socialLinks || [])
    .map((s) => (s.url || '').trim())
    .filter((u) => /^https?:\/\//i.test(u));

  const orgNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': `${base}/#organization`,
    name: params.siteName,
    url: `${base}/`,
    description: params.description,
    ...(logoAbs ? { logo: { '@type': 'ImageObject', url: logoAbs } } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(params.teamMembers && params.teamMembers.length > 0
      ? {
          member: params.teamMembers
            .filter((m) => m.name?.trim())
            .slice(0, 12)
            .map((m) => ({
              '@type': 'Person',
              name: m.name.trim(),
              ...(m.role?.trim() ? { jobTitle: m.role.trim() } : {}),
            })),
        }
      : {}),
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [
      orgNode,
      {
        '@type': 'AboutPage',
        '@id': `${params.pageUrl}#webpage`,
        url: params.pageUrl,
        name: params.title,
        description: params.description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', name: params.siteName, url: `${base}/` },
        mainEntity: { '@id': `${base}/#organization` },
        ...(imgAbs ? { primaryImageOfPage: { '@type': 'ImageObject', url: imgAbs } } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: params.siteName, item: `${base}/` },
          { '@type': 'ListItem', position: 2, name: 'About Us', item: params.pageUrl },
        ],
      },
    ],
  };
}
