# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Role-Based Data Exposure | `src/server/ai/routes.ts` & `src/server/ai/assistantService.ts` | 125, 210 / 20 | `GET /api/admin/ai/overview` and `POST /api/admin/ai/assistant/ask` returned security alerts, health scan telemetry, API credential availability counts, billing totals, and admin activity logs to signed-in `editor` accounts instead of restricting those fields to administrators. | High | Fixed | Checked `req.authUser?.role === 'admin'` before querying or serializing health, security, credential, billing, or activity-log records, and partitioned assistant cache hashes by role. |
| Outbound Probe SSRF & Host Spoofing | `src/server/ai/routes.ts` & `src/server/ai/healthSecurityMonitor.ts` | 895 / 81 | Health scan route accepted arbitrary `X-Forwarded-Host` / `X-Forwarded-Proto` headers and probed any HTTP/HTTPS origin derived from them when local loopback probes differed. | High | Fixed | Removed untrusted forwarded-header origin construction from `/health/scan` and restricted probe origins and forwarded `Host` headers to the configured `APP_URL` origin or active local loopback port. |
| Public Origin Spoofing | `server.ts` | 576 | When `APP_URL` was set, unrecognized non-local `X-Forwarded-Host` values fell through to construct public origins for `/robots.txt`, `/sitemap.xml`, `/rss.xml`, and canonical meta tags. | Medium | Fixed | Enforced `parsedEnv.origin` whenever `APP_URL` is configured for non-local traffic so arbitrary forwarded host headers cannot poison public metadata feeds. |
| Same-Origin Ad Iframe Sandbox Bypass | `src/components/AdSlotView.tsx` & `src/server/adsRouter.ts` | 430 / 383 | Same-origin `/api/public/ads/frame/:key` iframes combined `allow-scripts` and `allow-same-origin` without frame-ancestors CSP, letting embedded ad scripts access parent browsing context on the same origin. | High | Fixed | Removed `allow-same-origin` from the iframe sandbox, added `frame-ancestors 'self'; object-src 'none'; base-uri 'none'` CSP headers on ad frame responses, computed `targetOrigin` from `document.referrer`, and enforced `event.origin` validation in the parent listener. |
| Direct Ad DOM Attribute Sanitization | `src/components/AdSlotView.tsx` | 200 | Direct-mode ad HTML cloned elements into the container without stripping inline `on*` event attributes, `srcdoc`, or unsafe URL schemes from non-script elements. | Medium | Fixed | Added a pre-mount sanitization pass on cloned template fragments to strip `on*` attributes, `srcdoc`, and unsafe `javascript:`/`vbscript:`/`data:` URLs on attributes. |
| JSON-LD Script Tag Escaping | `server.ts` | 8984 | Server-side SEO injection escaped `<` in JSON-LD but omitted `>` and Unicode line/paragraph separators (`\u2028`, `\u2029`). | Low | Fixed | Switched JSON-LD serialization to `serializeSafeInlineJson` so `<`, `>`, `\u2028`, and `\u2029` are all safely Unicode-escaped. |
| Client Link & Favicon Scheme Validation | `src/lib/safeUrl.ts`, `SiteShell.tsx`, `OfferBar.tsx`, `ShareControl.tsx`, `seoHead.ts`, `server.ts` | 1 / 138 / 49 / 15 / 42 / 707 | Several navigation, offer-bar, social, share-URL, and `/favicon.ico` redirect paths rendered or redirected configured URLs without blocking `javascript:`, `vbscript:`, `data:`, control characters, or `/\` backslash paths. | Medium | Fixed | Added shared strict client URL validators (`isSafeHref`, `toSafeHref`, `isInternalSafePath`), blocked `data:image/svg+xml` in favicon validation, and enforced `isSafeUrl` (excluding `#` and `mailto:`) on `/favicon.ico` redirects. |
| Imported HTML Container & Attribute Stripping | `src/lib/postImport.ts` | 730 | HTML post importer left `<svg>`, `<math>`, `<form>`, `<base>`, `<meta>`, `<link>`, inline `on*` attributes, and unsafe attribute URLs intact inside parsed drafts before conversion. | Medium | Fixed | Expanded dangerous container stripping in both DOM and fallback parsers and removed `on*`, `srcdoc`, and non-allowlisted URL attribute values from imported DOM trees. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password & Session Integrity | `src/lib/security.ts`, `src/middleware/auth.ts`, `src/lib/authContext.tsx` | Passwords use `crypto.scryptSync` with 16-byte per-user random salts and constant-time `timingSafeEqual`; bearer tokens use HMAC-SHA256 verification and remain in JavaScript memory without browser storage persistence. |
| API Keys & AI Credentials | `src/server/ai/crypto.ts`, `src/server/ai/providers.ts` | Provider API keys are encrypted at rest with AES-256-GCM, redacted from error logs, never returned in full over APIs, and custom OpenAI-compatible provider URLs enforce HTTPS while blocking loopback, `.local`/`.internal`, and private/link-local IP ranges. |
| Media Upload Hardening | `server.ts` | Uploads allow only PNG/JPEG/GIF/WebP (blocking SVG), verify binary magic headers (`isValidImageMagic`), cap size at 5 MB, use generated UUID filenames, and verify `uploads/` directory containment before file deletion or serving. |
| Rich HTML & CSV Exports | `src/lib/safeHtml.ts`, `server.ts` | Rich content is parsed via `DOMParser` into a strict element/attribute/CSS whitelist (`renderSafeHtmlToReact`), and CSV downloads escape formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`). |
| Dependency Security | `package.json`, `bun.lock` | `bun audit` verified zero vulnerable runtime packages; direct `esbuild` is `>=0.25.0` (only the offline `drizzle-kit` migration CLI pulls `esbuild@0.18.20` internally and is never executed as a network dev server). |

---

## PoC Verification

### Unprivileged Access to Admin AI Telemetry
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Role-Based Scoping |
| Impact | High |
| Affected File | `src/server/ai/routes.ts:125` & `src/server/ai/assistantService.ts:20` |
| Test Scenario | Sign in as an `editor` user and call `GET /api/admin/ai/overview` and `POST /api/admin/ai/assistant/ask` asking `"Analyze my website security."` |

#### How It Was Fixed
Role checking (`req.authUser?.role === 'admin'`) now gates queries and serialized responses in both `/overview` and `askAdminAssistant`, and separates assistant cache keys by role (`admin` vs `editor`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /api/admin/ai/overview` authenticates the bearer token via `requireAuth` with `role === 'editor'`. | Request enters handler with `isAdmin = false` |
| 2 | `src/server/ai/routes.ts:132` skips `getHealthHistory()`, `listMaskedCredentials()`, `getAiUsageStats()`, and `aiActivityLogs`. | Sensitive records are not queried |
| 3 | Response populates `healthScore: null`, `securityScore: null`, `recentAlerts: []`, `recentActivity: []`, `hasDedicatedMasterKey: false`. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Editor accounts receive SEO and content workflows while infrastructure security, billing, credential counts, and admin activity logs remain restricted to administrators.

---

### Health Probe SSRF & Spoofed Forwarded Host Poisoning
#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Origin Validation |
| Impact | High |
| Affected File | `src/server/ai/routes.ts:893`, `src/server/ai/healthSecurityMonitor.ts:81`, `server.ts:576` |
| Test Scenario | Send `POST /api/admin/ai/health/scan` or `GET /robots.txt` with `X-Forwarded-Host: 169.254.169.254` or `evil.example`. |

#### How It Was Fixed
Removed client-controlled `X-Forwarded-Host`/`X-Forwarded-Proto` fallback construction from `/health/scan`, constrained `isValidProbeOrigin` and `isAllowedProbeHost` to `APP_URL` or active local loopback port, and locked `resolvePublicOrigin` to `APP_URL` when configured.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Spoofed `X-Forwarded-Host: 169.254.169.254` reaches `POST /api/admin/ai/health/scan` or `GET /robots.txt`. | Handler reads request headers |
| 2 | `/health/scan` passes only `process.env.APP_URL` (`src/server/ai/routes.ts:895`); `isValidProbeOrigin` (`healthSecurityMonitor.ts:81`) rejects any non-matching/non-loopback origin. | Outbound metadata probe blocked |
| 3 | When `APP_URL` is set, `resolvePublicOrigin` (`server.ts:586`) returns `parsedEnv.origin` directly instead of falling back to the spoofed host. | **Handled Safely** |

#### Conclusion
**Fix Verified** - Spoofed forwarded host headers can neither force outbound probes to internal/metadata endpoints nor poison generated SEO discovery files.

---

### Same-Origin Ad Frame Sandbox Isolation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Iframe Sandbox Isolation & Message Validation |
| Impact | High |
| Affected File | `src/components/AdSlotView.tsx:427` & `src/server/adsRouter.ts:433` |
| Test Scenario | Embedded ad script inside `/api/public/ads/frame/:key` attempts `window.parent.document` access or forged cross-window `postMessage`. |

#### How It Was Fixed
Removed `allow-same-origin` from the iframe `sandbox` attribute, added `frame-ancestors 'self'; object-src 'none'; base-uri 'none'` CSP headers to frame HTML, derived `targetOrigin` safely from `document.referrer`, and checked `event.origin` plus `event.source` in the parent window listener.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Public page renders `/api/public/ads/frame/:key` in `AdUnitRenderer`. | Browser applies `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"` |
| 2 | Embedded script gets an opaque (`'null'`) origin and throws a browser `SecurityError` on any `window.parent.document` access. | Parent DOM & memory token remain isolated |
| 3 | Height resize messages must satisfy both `event.source === iframe.contentWindow` and `event.origin` allowlist (`AdSlotView.tsx:359`). | **Handled Safely** |

#### Conclusion
**Fix Verified** - Ad creatives run in an origin-isolated sandbox unable to inspect or script the parent application context.

---

### Client Link Schemes, JSON-LD Escaping & Imported HTML Sanitization
#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted URL & Markup Handling |
| Impact | Medium |
| Affected File | `src/lib/safeUrl.ts`, `src/components/SiteShell.tsx`, `server.ts:8984`, `src/lib/postImport.ts:772` |
| Test Scenario | Supply `javascript:alert(1)` in navigation/CTA/offer/share URLs, `</script><script>alert(1)</script>` inside JSON-LD, or `<svg onload=alert(1)>` in an imported HTML post. |

#### How It Was Fixed
Added shared URL scheme validation rejecting control characters, protocol-relative `//` or `/\`, and non-allowlisted schemes (`javascript:`, `vbscript:`, `data:`), switched JSON-LD output to `serializeSafeInlineJson`, and stripped unsafe containers/attributes in `postImport.ts`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `javascript:alert(1)` is evaluated by `isSafeHref` / `toSafeHref` (`src/lib/safeUrl.ts`) or `isSafeUrl` (`server.ts:707`). | URL fails protocol whitelist and falls back to `'#'` or default SVG |
| 2 | JSON-LD containing `</script>` or `\u2028` passes through `serializeSafeInlineJson` (`server.ts:8984`). | Characters escaped as `\u003c`, `\u003e`, `\u2028`, `\u2029` |
| 3 | Imported HTML containing `<svg onload=...>` is cleaned by `parseHtmlPosts` (`src/lib/postImport.ts:780`). | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unsafe URL schemes, inline script tag breakouts, and dangerous imported HTML elements/attributes are neutralized before rendering or storage.
