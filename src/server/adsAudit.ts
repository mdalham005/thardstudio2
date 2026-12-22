import type { AdsTxtAuditResult, AdsTxtInvalidLine } from '../types/ads.ts';

export interface AuditableAdUnit {
  key: string;
  name: string;
  adType: string;
  code: string;
  enabled: boolean;
}

const VARIABLE_DIRECTIVE_RE = /^(CONTACT|SUBDOMAIN|INVENTORYPARTNERDOMAIN|OWNERDOMAIN|MANAGERDOMAIN)=.+$/i;
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const PUB_ID_IN_CODE_RE = /\b(?:ca-)?(pub-\d{10,22})\b/gi;
const PLACEHOLDER_PUB_RE = /pub-x{6,}|ca-pub-x{6,}/i;

export function extractPublisherIdsFromCode(code: string): string[] {
  if (!code || PLACEHOLDER_PUB_RE.test(code)) return [];
  const found = new Set<string>();
  let match: RegExpExecArray | null;
  const re = new RegExp(PUB_ID_IN_CODE_RE.source, 'gi');
  while ((match = re.exec(code)) !== null) {
    const pubId = (match[1] || '').toLowerCase();
    if (pubId) found.add(pubId);
  }
  return Array.from(found);
}

function parseAdsTxtFile(
  rawText: string,
  file: 'ads.txt' | 'app-ads.txt',
): {
  validEntries: number;
  invalidLines: AdsTxtInvalidLine[];
  declaredPublisherIds: Set<string>;
} {
  const lines = (rawText || '').split(/\r?\n/);
  let validEntries = 0;
  const invalidLines: AdsTxtInvalidLine[] = [];
  const declaredPublisherIds = new Set<string>();

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const rawLine = lines[i];
    // Strip inline comments after data (IAB allows # comment)
    const withoutComment = rawLine.split('#')[0].trim();
    if (!withoutComment) continue;

    if (VARIABLE_DIRECTIVE_RE.test(withoutComment)) {
      validEntries += 1;
      continue;
    }

    const parts = withoutComment.split(',').map((p) => p.trim());
    if (parts.length < 3 || parts.length > 4) {
      invalidLines.push({
        file,
        lineNumber,
        raw: rawLine.trim().slice(0, 120),
        reason: 'Expected 3 or 4 comma-separated fields: domain, publisher_id, DIRECT|RESELLER[, cert_id]',
      });
      continue;
    }

    const [domain, pubId, relationship, certId] = parts;
    if (!DOMAIN_RE.test(domain)) {
      invalidLines.push({
        file,
        lineNumber,
        raw: rawLine.trim().slice(0, 120),
        reason: `Invalid domain "${domain || '(empty)'}"`,
      });
      continue;
    }

    if (!pubId || /\s/.test(pubId)) {
      invalidLines.push({
        file,
        lineNumber,
        raw: rawLine.trim().slice(0, 120),
        reason: 'Missing or whitespace-containing publisher account ID',
      });
      continue;
    }

    const relUpper = relationship.toUpperCase();
    if (relUpper !== 'DIRECT' && relUpper !== 'RESELLER') {
      invalidLines.push({
        file,
        lineNumber,
        raw: rawLine.trim().slice(0, 120),
        reason: `Relationship must be DIRECT or RESELLER (found "${relationship || '(empty)'}")`,
      });
      continue;
    }

    if (certId !== undefined && /\s/.test(certId)) {
      invalidLines.push({
        file,
        lineNumber,
        raw: rawLine.trim().slice(0, 120),
        reason: 'Certification authority ID must not contain whitespace',
      });
      continue;
    }

    validEntries += 1;
    const pubMatch = pubId.toLowerCase().match(/(?:ca-)?(pub-\d{10,22})/);
    if (pubMatch?.[1]) {
      declaredPublisherIds.add(pubMatch[1]);
    }
  }

  return { validEntries, invalidLines, declaredPublisherIds };
}

export function auditAdsTxtConfig(input: {
  adsTxt: string;
  appAdsTxt: string;
  units: AuditableAdUnit[];
}): AdsTxtAuditResult {
  const adsTxt = (input.adsTxt || '').trim();
  const appAdsTxt = (input.appAdsTxt || '').trim();

  const adsParsed = parseAdsTxtFile(adsTxt, 'ads.txt');
  const appAdsParsed = parseAdsTxtFile(appAdsTxt, 'app-ads.txt');

  const enabledUnits = (input.units || []).filter(
    (u) => u.enabled && (u.code || '').trim().length > 0,
  );
  const hasEnabledUnits = enabledUnits.length > 0;
  const hasEnabledAdSense = enabledUnits.some(
    (u) =>
      u.adType === 'adsense' ||
      /ca-pub-\d{10,}|googlesyndication\.com/i.test(u.code || ''),
  );

  const detectedSet = new Set<string>();
  for (const unit of enabledUnits) {
    for (const id of extractPublisherIdsFromCode(unit.code || '')) {
      detectedSet.add(id);
    }
  }
  const detectedPublisherIds = Array.from(detectedSet);
  const declaredPublisherIds = Array.from(adsParsed.declaredPublisherIds);
  const missingPublisherIds = detectedPublisherIds.filter(
    (id) => !adsParsed.declaredPublisherIds.has(id),
  );

  const invalidLines = [...adsParsed.invalidLines, ...appAdsParsed.invalidLines];
  const recommendations: string[] = [];
  const sampleLines: string[] = [];

  if (missingPublisherIds.length > 0) {
    for (const id of missingPublisherIds) {
      sampleLines.push(`google.com, ${id}, DIRECT, f08c47fec0942fa0`);
    }
    recommendations.push(
      `Add missing AdSense publisher ID${missingPublisherIds.length === 1 ? '' : 's'} (${missingPublisherIds.join(', ')}) to /ads.txt so Google AdSense and authorized buyers verify your inventory.`,
    );
  }

  if (hasEnabledAdSense && !adsTxt) {
    recommendations.push(
      'Active AdSense units detected, but /ads.txt is empty. Paste your authorized seller line in Settings → Ads & Verification or Growth & SEO.',
    );
    if (sampleLines.length === 0) {
      sampleLines.push('google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0');
    }
  } else if (hasEnabledUnits && !adsTxt) {
    recommendations.push(
      'You have active ad units configured while /ads.txt is empty. If using programmatic ad networks, publish an ads.txt declaration.',
    );
  }

  if (invalidLines.length > 0) {
    recommendations.push(
      `Fix ${invalidLines.length} malformed line${invalidLines.length === 1 ? '' : 's'} in ads.txt / app-ads.txt (line ${invalidLines[0].lineNumber} in ${invalidLines[0].file}).`,
    );
  }

  // Check if any enabled adsense unit still has XXXXX placeholder
  const placeholderAdSenseUnits = enabledUnits.filter(
    (u) => u.adType === 'adsense' && PLACEHOLDER_PUB_RE.test(u.code || ''),
  );
  if (placeholderAdSenseUnits.length > 0) {
    recommendations.push(
      `Replace placeholder ca-pub-XXXXXXXXXXXXXXXX IDs in ${placeholderAdSenseUnits.map((u) => `"${u.name}"`).join(', ')}.`,
    );
  }

  let status: 'pass' | 'warn' | 'fail' = 'pass';
  if (
    missingPublisherIds.length > 0 ||
    (hasEnabledAdSense && (!adsTxt || adsParsed.validEntries === 0)) ||
    invalidLines.some((l) => l.file === 'ads.txt')
  ) {
    status = missingPublisherIds.length > 0 || (hasEnabledAdSense && !adsTxt) ? 'fail' : 'warn';
  } else if (invalidLines.length > 0 || placeholderAdSenseUnits.length > 0 || (hasEnabledUnits && !adsTxt)) {
    status = 'warn';
  }

  return {
    status,
    adsTxtConfigured: adsTxt.length > 0,
    appAdsTxtConfigured: appAdsTxt.length > 0,
    adsTxtValidEntries: adsParsed.validEntries,
    appAdsTxtValidEntries: appAdsParsed.validEntries,
    invalidLines: invalidLines.slice(0, 20),
    detectedPublisherIds,
    declaredPublisherIds,
    missingPublisherIds,
    hasEnabledAdSense,
    hasEnabledUnits,
    recommendations,
    sampleLines,
    checkedAt: new Date().toISOString(),
  };
}
