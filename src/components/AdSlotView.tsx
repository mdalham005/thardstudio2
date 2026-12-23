import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AdPostBlock } from '../lib/postBlocks.ts';
import { isSafeHref } from '../lib/safeUrl.ts';
import type { AdPlacementType, AdUnitItem } from '../types/ads.ts';

type PublicAdUnit = Omit<AdUnitItem, 'notes' | 'createdAt' | 'updatedAt'>;

let cachedAds: PublicAdUnit[] | null = null;
let inflightAds: Promise<PublicAdUnit[]> | null = null;

export function invalidatePublicAdsCache(): void {
  cachedAds = null;
  inflightAds = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('thard-ads-updated'));
  }
}

async function fetchPublicAds(): Promise<PublicAdUnit[]> {
  if (cachedAds) return cachedAds;
  if (inflightAds) return inflightAds;
  inflightAds = fetch('/api/public/ads')
    .then(async (res) => {
      if (!res.ok) return [];
      const data = (await res.json()) as { ads?: PublicAdUnit[] };
      const list = Array.isArray(data.ads) ? data.ads : [];
      cachedAds = list;
      return list;
    })
    .catch(() => [])
    .finally(() => {
      inflightAds = null;
    });
  return inflightAds;
}

export function usePublicAds(): { ads: PublicAdUnit[]; loaded: boolean } {
  const [ads, setAds] = useState<PublicAdUnit[]>(() => cachedAds || []);
  const [loaded, setLoaded] = useState<boolean>(() => cachedAds !== null);

  useEffect(() => {
    let active = true;
    const load = () => {
      fetchPublicAds().then((list) => {
        if (!active) return;
        setAds(list);
        setLoaded(true);
      });
    };
    load();

    const onUpdated = () => {
      cachedAds = null;
      inflightAds = null;
      load();
    };
    window.addEventListener('thard-ads-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('thard-ads-updated', onUpdated);
    };
  }, []);

  return { ads, loaded };
}

function detectPageMeta(): { pagePath: string; pageType: 'post' | 'page' | 'other'; deviceType: 'desktop' | 'mobile' } {
  if (typeof window === 'undefined') {
    return { pagePath: '/', pageType: 'other', deviceType: 'desktop' };
  }
  const pagePath = (window.location.pathname || '/').slice(0, 200);
  const parts = pagePath.split('/').filter(Boolean);
  const pageType: 'post' | 'page' | 'other' =
    parts[0] === 'blog' && parts.length >= 2
      ? 'post'
      : parts.length >= 2 && parts[0] !== 'admin' && parts[0] !== 'apps'
        ? 'post'
        : parts.length === 1 && parts[0] !== 'admin' && parts[0] !== 'blog' && parts[0] !== 'apps'
          ? 'page'
          : 'other';
  const deviceType: 'desktop' | 'mobile' = window.innerWidth < 768 ? 'mobile' : 'desktop';
  return { pagePath, pageType, deviceType };
}

function sendAdEvent(adUnitKey: string, eventType: 'impression' | 'click'): void {
  if (typeof window === 'undefined' || !adUnitKey) return;
  if (window.location.pathname.startsWith('/admin')) return;
  const meta = detectPageMeta();
  const body = JSON.stringify({
    adUnitKey,
    eventType,
    pagePath: meta.pagePath,
    pageType: meta.pageType,
    deviceType: meta.deviceType,
  });
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon('/api/public/ads/event', blob)) return;
    }
  } catch {
    // Fallback to fetch below
  }
  void fetch('/api/public/ads/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {});
}

const AT_OPTIONS_OR_DOC_WRITE_RE = /\batOptions\s*=|\bdocument\.write\s*\(/i;
const EXTERNAL_SCRIPT_RE = /<script[^>]+src=/i;

function isIsolatedScriptTag(code: string): boolean {
  return AT_OPTIONS_OR_DOC_WRITE_RE.test(code || '');
}

function hasExternalScriptTag(code: string): boolean {
  return EXTERNAL_SCRIPT_RE.test(code || '');
}

function detectAtOptionsDimensions(code: string): { width?: number; height?: number } {
  if (!code || !/\batOptions\s*=/i.test(code)) return {};
  const wMatch = code.match(/['"]?width['"]?\s*:\s*(\d{2,4})/i);
  const hMatch = code.match(/['"]?height['"]?\s*:\s*(\d{2,4})/i);
  const width = wMatch ? Number(wMatch[1]) : undefined;
  const height = hMatch ? Number(hMatch[1]) : undefined;
  return {
    width: width && width >= 40 && width <= 2000 ? width : undefined,
    height: height && height >= 40 && height <= 1200 ? height : undefined,
  };
}

function buildSandboxedSrcDoc(rawCode: string, minHeight: number): string {
  const safeMin = Math.max(40, Math.min(1200, minHeight || 90));
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="object-src 'none'; base-uri 'none';" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    font-family: system-ui, -apple-system, sans-serif;
    overflow: hidden;
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: ${safeMin}px;
  }
  img, video { max-width: 100%; height: auto; }
  iframe { max-width: 100%; border: 0; border-radius: 0; display: block; }
  .ad-root { width: 100%; display: flex; justify-content: center; align-items: center; overflow: visible; }
</style>
</head>
<body>
<div class="ad-root" id="ad-root">${rawCode}</div>
<script>
  (function () {
    function sendHeight() {
      var root = document.getElementById('ad-root') || document.body;
      var innerFrame = root.querySelector('iframe');
      var frameH = innerFrame ? (Number(innerFrame.getAttribute('height')) || innerFrame.offsetHeight || 0) : 0;
      var h = Math.max(frameH, root.offsetHeight, root.scrollHeight, ${safeMin});
      if (h > 0 && h <= 1600) {
        parent.postMessage({ type: 'thard-ad-height', height: Math.ceil(h) }, '*');
      }
    }
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (target && target.closest && target.closest('a, button, [data-ad-click]')) {
        parent.postMessage({ type: 'thard-ad-click' }, '*');
      }
    }, true);
    window.addEventListener('load', sendHeight);
    setTimeout(sendHeight, 300);
    setTimeout(sendHeight, 1200);
    setTimeout(sendHeight, 2500);
    if (window.ResizeObserver) {
      new ResizeObserver(sendHeight).observe(document.body);
    }
  })();
</script>
</body>
</html>`;
}

function DirectAdMount({ code, onAdClick }: { code: string; onAdClick?: () => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.replaceChildren();

    // Mount admin-authored Ads Manager snippet and clone <script> nodes so networks like AdSense execute.
    const template = document.createElement('template');
    template.innerHTML = code;
    const fragment = template.content.cloneNode(true) as DocumentFragment;
    const allElements = Array.from(fragment.querySelectorAll('*'));
    for (const node of allElements) {
      for (const attr of Array.from(node.attributes)) {
        const attrName = attr.name.toLowerCase();
        if (attrName.startsWith('on') || attrName === 'srcdoc') {
          node.removeAttribute(attr.name);
          continue;
        }
        if (
          (attrName === 'href' ||
            attrName === 'src' ||
            attrName === 'action' ||
            attrName === 'formaction' ||
            attrName === 'xlink:href') &&
          attr.value.trim() &&
          !isSafeHref(attr.value)
        ) {
          node.removeAttribute(attr.name);
        }
      }
    }

    const scripts = Array.from(fragment.querySelectorAll('script'));

    for (const oldScript of scripts) {
      const replacement = document.createElement('script');
      for (const attr of Array.from(oldScript.attributes)) {
        if (attr.name.toLowerCase() === 'src' && !isSafeHref(attr.value)) {
          continue;
        }
        replacement.setAttribute(attr.name, attr.value);
      }
      if (oldScript.textContent) {
        replacement.textContent = oldScript.textContent;
      }
      oldScript.parentNode?.replaceChild(replacement, oldScript);
    }

    el.appendChild(fragment);

    return () => {
      el.replaceChildren();
    };
  }, [code]);

  return (
    <div
      ref={containerRef}
      onClick={(e) => {
        const el = e.target as HTMLElement | null;
        if (el && el.closest('a, button, iframe, [data-ad-click]')) {
          onAdClick?.();
        }
      }}
      className="w-full flex justify-center overflow-visible"
    />
  );
}

export function AdUnitRenderer({
  unit,
  alignOverride,
  labelOverride = 'inherit',
  forceSandbox = false,
  ignoreDeviceTarget = false,
  trackEvents = true,
  className = '',
}: {
  unit: PublicAdUnit;
  alignOverride?: 'left' | 'center' | 'right' | 'full';
  labelOverride?: 'inherit' | 'show' | 'hide';
  forceSandbox?: boolean;
  ignoreDeviceTarget?: boolean;
  trackEvents?: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const impressionSentRef = useRef(false);
  const lastClickAtRef = useRef(0);
  const pointerInsideRef = useRef(false);
  const isAtOptions = useMemo(() => isIsolatedScriptTag(unit.code), [unit.code]);
  const hasExternalScript = useMemo(() => hasExternalScriptTag(unit.code), [unit.code]);
  const atDims = useMemo(() => detectAtOptionsDimensions(unit.code), [unit.code]);
  const shouldTrack = trackEvents && !forceSandbox && !ignoreDeviceTarget;
  const effectiveRenderMode = forceSandbox || isAtOptions ? 'iframe' : unit.renderMode;
  const useLiveFrameUrl =
    !forceSandbox &&
    effectiveRenderMode === 'iframe' &&
    (isAtOptions || hasExternalScript) &&
    Boolean(unit.key);
  const baseHeight = Math.max(40, unit.minHeight > 0 ? unit.minHeight : atDims.height || 90);
  const [iframeHeight, setIframeHeight] = useState<number>(baseHeight);
  const eagerRender = forceSandbox || ignoreDeviceTarget;
  const [shouldRenderCreative, setShouldRenderCreative] = useState<boolean>(eagerRender);

  useEffect(() => {
    if (eagerRender) {
      setShouldRenderCreative(true);
      return;
    }
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldRenderCreative(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRenderCreative(true);
          observer.disconnect();
        }
      },
      { rootMargin: '350px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [eagerRender, unit.key]);

  const recordClick = () => {
    if (!shouldTrack) return;
    const now = Date.now();
    if (now - lastClickAtRef.current < 2000) return;
    lastClickAtRef.current = now;
    sendAdEvent(unit.key, 'click');
  };

  useEffect(() => {
    setIframeHeight(baseHeight);
  }, [baseHeight, unit.code, unit.key]);

  useEffect(() => {
    impressionSentRef.current = false;
  }, [unit.key]);

  useEffect(() => {
    if (!shouldTrack || !unit.enabled || !unit.code.trim() || impressionSentRef.current) return;
    const el = containerRef.current;
    if (!el) return;

    const fireOnce = () => {
      if (impressionSentRef.current) return;
      impressionSentRef.current = true;
      sendAdEvent(unit.key, 'impression');
    };

    if (typeof IntersectionObserver === 'undefined') {
      fireOnce();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          fireOnce();
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldTrack, unit.code, unit.enabled, unit.key]);

  useEffect(() => {
    if (!shouldTrack || effectiveRenderMode !== 'iframe') return;
    const onBlur = () => {
      if (pointerInsideRef.current && document.activeElement === iframeRef.current) {
        recordClick();
      }
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [shouldTrack, effectiveRenderMode, unit.key]);

  const srcDoc = useMemo(
    () =>
      effectiveRenderMode === 'iframe' && !useLiveFrameUrl
        ? buildSandboxedSrcDoc(unit.code, baseHeight)
        : '',
    [unit.code, baseHeight, effectiveRenderMode, useLiveFrameUrl],
  );

  useEffect(() => {
    if (effectiveRenderMode !== 'iframe') return;
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.origin !== 'null' && event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; height?: number } | null;
      if (data?.type === 'thard-ad-height' && typeof data.height === 'number') {
        const clamped = Math.max(40, Math.min(1600, Math.ceil(data.height)));
        setIframeHeight(clamped);
      } else if (data?.type === 'thard-ad-click') {
        recordClick();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [effectiveRenderMode, shouldTrack, unit.key]);

  const effectiveAlign = alignOverride || unit.align || 'center';
  const showLabel =
    labelOverride === 'show' ? true : labelOverride === 'hide' ? false : unit.showLabel !== false;

  const alignClass =
    effectiveAlign === 'left'
      ? 'mr-auto'
      : effectiveAlign === 'right'
        ? 'ml-auto'
        : 'mx-auto';

  const maxWidthStyle =
    effectiveAlign === 'full'
      ? '100%'
      : unit.maxWidth > 0
        ? `${Math.max(unit.maxWidth, atDims.width || 0)}px`
        : atDims.width
          ? `${atDims.width}px`
          : '100%';

  const deviceClass = ignoreDeviceTarget
    ? ''
    : unit.deviceTarget === 'desktop'
      ? 'hidden md:block'
      : unit.deviceTarget === 'mobile'
        ? 'block md:hidden'
        : '';

  if (!unit.enabled || !unit.code.trim()) return null;

  return (
    <aside
      ref={containerRef}
      aria-label={unit.label || 'Advertisement'}
      data-ad-unit={unit.key}
      onMouseEnter={() => {
        pointerInsideRef.current = true;
      }}
      onMouseLeave={() => {
        pointerInsideRef.current = false;
      }}
      className={`w-full ${deviceClass} ${className}`}
    >
      <div className={`w-full ${alignClass}`} style={{ maxWidth: maxWidthStyle }}>
        {showLabel && (
          <div className="text-[10px] font-semibold uppercase tracking-widest text-neutral-500 text-center mb-1.5 select-none">
            {unit.label || 'Advertisement'}
          </div>
        )}
        <div
          style={{ minHeight: unit.minHeight > 0 ? `${unit.minHeight}px` : `${baseHeight}px` }}
          className="w-full overflow-visible rounded-none"
        >
          {!shouldRenderCreative ? null : effectiveRenderMode === 'iframe' ? (
            useLiveFrameUrl ? (
              <iframe
                ref={iframeRef}
                title={unit.label || unit.name || 'Advertisement'}
                src={`/api/public/ads/frame/${encodeURIComponent(unit.key)}`}
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
                referrerPolicy="no-referrer-when-downgrade"
                loading="lazy"
                scrolling="no"
                style={{ width: '100%', height: `${iframeHeight}px`, border: '0', display: 'block' }}
              />
            ) : (
              <iframe
                ref={iframeRef}
                title={unit.label || unit.name || 'Advertisement'}
                srcDoc={srcDoc}
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer-when-downgrade"
                loading="lazy"
                scrolling="no"
                style={{ width: '100%', height: `${iframeHeight}px`, border: '0', display: 'block' }}
              />
            )
          ) : (
            <DirectAdMount code={unit.code} onAdClick={recordClick} />
          )}
        </div>
      </div>
    </aside>
  );
}

export function AdBlockView({
  block,
  preview = false,
  forceSandbox = false,
}: {
  block: AdPostBlock;
  preview?: boolean;
  forceSandbox?: boolean;
}) {
  const { ads, loaded } = usePublicAds();
  const unit = useMemo(
    () => (block.adUnitKey ? ads.find((a) => a.key === block.adUnitKey) || null : null),
    [ads, block.adUnitKey],
  );

  if (!block.adUnitKey) {
    if (!preview) return null;
    return (
      <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 px-4 py-5 text-center text-xs text-amber-800">
        <strong>Ad Slot Unassigned</strong> — Select an Ad Unit from Ads Manager in this block settings.
      </div>
    );
  }

  if (!loaded) {
    return preview ? (
      <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-5 text-center text-xs text-neutral-500">
        Loading ad slot <span className="font-mono">{block.adUnitKey}</span>…
      </div>
    ) : null;
  }

  if (!unit) {
    if (!preview) return null;
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-5 text-center text-xs text-neutral-500">
        Ad unit <span className="font-mono font-semibold">{block.adUnitKey}</span> is disabled, empty, or deleted in Ads Manager.
      </div>
    );
  }

  return (
    <div className="w-full space-y-1.5">
      {preview && unit.deviceTarget !== 'all' && (
        <div className="text-[10px] font-semibold text-neutral-500 text-center">
          Shown live on {unit.deviceTarget === 'desktop' ? 'Desktop only (≥768px)' : 'Mobile only (<768px)'}
        </div>
      )}
      <AdUnitRenderer
        unit={unit}
        alignOverride={block.align}
        labelOverride={block.labelOverride}
        forceSandbox={forceSandbox || preview}
        ignoreDeviceTarget={preview}
      />
    </div>
  );
}

export function AutoPostAds({
  placement,
  className = '',
}: {
  placement: Extract<AdPlacementType, 'post_top' | 'post_bottom'>;
  className?: string;
}) {
  const { ads } = usePublicAds();
  const matching = useMemo(
    () => ads.filter((a) => a.placement === placement && a.enabled && a.code.trim().length > 0),
    [ads, placement],
  );

  if (matching.length === 0) return null;
  return (
    <div className={`space-y-4 ${className}`}>
      {matching.map((unit) => (
        <AdUnitRenderer key={unit.id} unit={unit} />
      ))}
    </div>
  );
}
