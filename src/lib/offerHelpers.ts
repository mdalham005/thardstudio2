import type { AppItem, CustomPage, OfferSettings } from '../types/cms.ts';

export function resolveOfferAppHref(app: AppItem, customPages: CustomPage[] = []): string {
  const byPage = customPages.find((p) => p.status === 'published' && p.linkedAppId === app.id);
  if (byPage) return `/${byPage.slug}`;
  if (app.linkedPageSlug?.trim()) {
    const slugMatch = customPages.find(
      (p) => p.status === 'published' && p.slug === app.linkedPageSlug!.trim(),
    );
    if (slugMatch) return `/${slugMatch.slug}`;
  }
  return `/apps/${app.slug}`;
}

export function buildAppOfferHeadline(app: AppItem): string {
  const name = app.name?.trim() || app.slug;
  const latest =
    Array.isArray(app.changelogsJson) && app.changelogsJson.length > 0
      ? app.changelogsJson[0]
      : null;
  if (latest?.version?.trim() && app.shortDescription?.trim()) {
    return `${name} ${latest.version.trim()} — ${app.shortDescription.trim()}`;
  }
  if (app.shortDescription?.trim()) {
    return `${name} — ${app.shortDescription.trim()}`;
  }
  if (latest?.version?.trim() && latest?.notes?.trim()) {
    return `${name} ${latest.version.trim()} — ${latest.notes.trim()}`;
  }
  return `Discover ${name} by Thard Studio`;
}

export function resolveOfferDisplay(
  offer: OfferSettings,
  apps: AppItem[] = [],
  customPages: CustomPage[] = [],
): {
  selectedApp: AppItem | undefined;
  text: string;
  linkLabel: string;
  linkHref: string;
} {
  const selectedApp = offer.appId ? apps.find((a) => a.id === offer.appId) : undefined;
  if (selectedApp) {
    const rawHref = (offer.linkHref || '').trim();
    const defaultAppHref = resolveOfferAppHref(selectedApp, customPages);
    const isDefaultAppPath =
      !rawHref ||
      rawHref === `/apps/${selectedApp.slug}` ||
      rawHref === defaultAppHref;
    return {
      selectedApp,
      text: (offer.text || '').trim() || buildAppOfferHeadline(selectedApp),
      linkLabel: (offer.linkLabel || '').trim() || 'Get the app',
      linkHref: isDefaultAppPath ? defaultAppHref : rawHref,
    };
  }
  return {
    selectedApp: undefined,
    text: (offer.text || '').trim(),
    linkLabel: (offer.linkLabel || '').trim() || 'Get the app',
    linkHref: (offer.linkHref || '').trim() || '#apps',
  };
}
