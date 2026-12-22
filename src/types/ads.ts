export type AdFormatType =
  | 'html'
  | 'script'
  | 'adsense'
  | 'iframe'
  | 'banner'
  | 'native'
  | 'custom';

export type AdPlacementType =
  | 'post_inline'
  | 'post_top'
  | 'post_bottom'
  | 'global'
  | 'sidebar'
  | 'custom';

export type AdRenderMode = 'iframe' | 'direct';
export type AdAlignOption = 'left' | 'center' | 'right' | 'full';
export type AdDeviceTarget = 'all' | 'desktop' | 'mobile';

export interface AdUnitUsedPost {
  id: number;
  title: string;
  slug: string;
  status: string;
  kind?: 'post' | 'page';
}

export interface AdUnitItem {
  id: number;
  key: string;
  name: string;
  adType: AdFormatType;
  placement: AdPlacementType;
  code: string;
  renderMode: AdRenderMode;
  deviceTarget: AdDeviceTarget;
  enabled: boolean;
  label: string;
  showLabel: boolean;
  align: AdAlignOption;
  maxWidth: number;
  minHeight: number;
  notes: string;
  usedInPosts?: number;
  usedPosts?: AdUnitUsedPost[];
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface AdUnitSummaryItem {
  id: number;
  key: string;
  name: string;
  adType: AdFormatType;
  placement: AdPlacementType;
  renderMode: AdRenderMode;
  deviceTarget: AdDeviceTarget;
  enabled: boolean;
  label: string;
  showLabel: boolean;
  align: AdAlignOption;
  maxWidth: number;
  minHeight: number;
  hasCode: boolean;
  usedInPosts?: number;
  usedPosts?: AdUnitUsedPost[];
}

export interface AdEventRecord {
  id: number;
  adUnitKey: string;
  eventType: 'impression' | 'click';
  pagePath: string;
  pageType: 'post' | 'page' | 'other';
  deviceType: 'desktop' | 'mobile';
  createdAt: string | Date;
}

export interface AdAnalyticsUnitRow {
  key: string;
  name: string;
  adType: string;
  placement: string;
  enabled: boolean;
  impressions: number;
  clicks: number;
  ctr: number;
}

export interface AdAnalyticsPageRow {
  pagePath: string;
  pageType: 'post' | 'page' | 'other';
  title: string;
  impressions: number;
  clicks: number;
  ctr: number;
}

export interface AdAnalyticsDayRow {
  date: string;
  impressions: number;
  clicks: number;
}

export interface AdAnalyticsResponse {
  range: '7d' | '30d' | '90d' | 'all';
  totals: {
    impressions: number;
    clicks: number;
    ctr: number;
    trackedUnits: number;
    desktopImpressions: number;
    mobileImpressions: number;
    desktopClicks: number;
    mobileClicks: number;
  };
  byUnit: AdAnalyticsUnitRow[];
  byPage: AdAnalyticsPageRow[];
  byDay: AdAnalyticsDayRow[];
}

export interface AdsTxtInvalidLine {
  file: 'ads.txt' | 'app-ads.txt';
  lineNumber: number;
  raw: string;
  reason: string;
}

export interface AdsTxtAuditResult {
  status: 'pass' | 'warn' | 'fail';
  adsTxtConfigured: boolean;
  appAdsTxtConfigured: boolean;
  adsTxtValidEntries: number;
  appAdsTxtValidEntries: number;
  invalidLines: AdsTxtInvalidLine[];
  detectedPublisherIds: string[];
  declaredPublisherIds: string[];
  missingPublisherIds: string[];
  hasEnabledAdSense: boolean;
  hasEnabledUnits: boolean;
  recommendations: string[];
  sampleLines: string[];
  checkedAt: string;
}

export const AD_FORMAT_OPTIONS: ReadonlyArray<{ value: AdFormatType; label: string; hint: string }> = [
  { value: 'adsense', label: 'Google AdSense', hint: 'AdSense <ins> + script snippet' },
  { value: 'html', label: 'HTML Ad Code', hint: 'Standard HTML / link / styled unit' },
  { value: 'script', label: 'JavaScript / Script Tag', hint: 'Third-party ad network <script> tags' },
  { value: 'iframe', label: 'Iframe Embed', hint: 'Embedded iframe ad tag' },
  { value: 'banner', label: 'Image / Banner HTML', hint: 'Linked banner creative markup' },
  { value: 'native', label: 'Native / Sponsored Card', hint: 'Native recommendation or widget code' },
  { value: 'custom', label: 'Custom Format', hint: 'Any other ad format or markup' },
];

export const AD_PLACEMENT_OPTIONS: ReadonlyArray<{ value: AdPlacementType; label: string; desc: string }> = [
  { value: 'post_inline', label: 'In-Post Block Slot', desc: 'Shown wherever selected by an Ad block inside a post' },
  { value: 'post_top', label: 'Auto: Top of Every Post', desc: 'Automatically shown before article content when enabled' },
  { value: 'post_bottom', label: 'Auto: Bottom of Every Post', desc: 'Automatically shown after article content when enabled' },
  { value: 'sidebar', label: 'Sidebar Slot', desc: 'Reusable slot for article/page sidebars' },
  { value: 'global', label: 'Global / Multi-Page', desc: 'Can be referenced across posts and pages' },
  { value: 'custom', label: 'Custom Placement', desc: 'Manually assigned via Ad block key' },
];

export const AD_DEVICE_OPTIONS: ReadonlyArray<{ value: AdDeviceTarget; label: string }> = [
  { value: 'all', label: 'All Devices' },
  { value: 'desktop', label: 'Desktop Only (≥768px)' },
  { value: 'mobile', label: 'Mobile Only (<768px)' },
];

export const AD_CODE_TEMPLATES: Record<string, { label: string; adType: AdFormatType; renderMode: AdRenderMode; maxWidth: number; minHeight: number; code: string }> = {
  adsense: {
    label: 'Google AdSense Responsive',
    adType: 'adsense',
    renderMode: 'direct',
    maxWidth: 0,
    minHeight: 90,
    code: `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX" crossorigin="anonymous"></script>\n<ins class="adsbygoogle"\n  style="display:block"\n  data-ad-client="ca-pub-XXXXXXXXXXXXXXXX"\n  data-ad-slot="XXXXXXXXXX"\n  data-ad-format="auto"\n  data-full-width-responsive="true"></ins>\n<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>`,
  },
  banner: {
    label: 'Responsive HTML Banner',
    adType: 'banner',
    renderMode: 'iframe',
    maxWidth: 728,
    minHeight: 90,
    code: `<a href="https://example.com" target="_blank" rel="noopener noreferrer sponsored" style="display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;max-width:728px;padding:16px 22px;border-radius:14px;background:linear-gradient(135deg,#111827,#4c1d95);color:#fff;text-decoration:none;font-family:system-ui,sans-serif;box-sizing:border-box;">\n  <div>\n    <div style="font-size:15px;font-weight:700;margin-bottom:2px;">Your Sponsor Headline</div>\n    <div style="font-size:12px;opacity:.85;">Short supporting tagline for readers.</div>\n  </div>\n  <span style="padding:8px 14px;border-radius:10px;background:#f58a4f;color:#111827;font-size:12px;font-weight:700;white-space:nowrap;">Learn more</span>\n</a>`,
  },
  iframe: {
    label: 'Iframe Embed Slot',
    adType: 'iframe',
    renderMode: 'iframe',
    maxWidth: 728,
    minHeight: 250,
    code: `<iframe src="https://example.com/ad-frame" width="100%" height="250" style="border:0;overflow:hidden;" loading="lazy" title="Sponsored Content"></iframe>`,
  },
  native: {
    label: 'Native Sponsored Card',
    adType: 'native',
    renderMode: 'iframe',
    maxWidth: 640,
    minHeight: 110,
    code: `<div style="width:100%;padding:16px 18px;border:1px solid #e5e7eb;border-radius:14px;background:#fffaf5;font-family:system-ui,sans-serif;box-sizing:border-box;">\n  <div style="font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#ea580c;margin-bottom:6px;">Sponsored</div>\n  <div style="font-size:15px;font-weight:700;color:#111827;margin-bottom:4px;">Recommended Tool for Builders</div>\n  <div style="font-size:13px;color:#4b5563;margin-bottom:10px;">Explain how this partner product helps your readers solve a concrete problem.</div>\n  <a href="https://example.com" target="_blank" rel="noopener noreferrer sponsored" style="font-size:12px;font-weight:700;color:#6d28d9;text-decoration:none;">Visit partner →</a>\n</div>`,
  },
};
