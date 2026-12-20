// Public pages load their content from /api/public/* in the browser. If robots.txt blocks
// that path, Googlebot renders empty pages. Google uses the most specific rule, so an
// "Allow: /api/public/" line placed beside "Disallow: /api/" keeps /api/ closed but lets
// the public data endpoints through.
const ALLOW_PUBLIC_API = 'Allow: /api/public/';

export function ensurePublicApiAllowed(robots: string): string {
  const body = (robots || '').replace(/\r\n/g, '\n');
  if (/^\s*Allow:\s*\/api\/public\/?\s*$/im.test(body)) return body;
  if (/^\s*Disallow:\s*\/api\/?\s*$/im.test(body) === false && /^\s*Disallow:\s*\/\s*$/im.test(body) === false) return body;
  return body.replace(/^([ \t]*)Disallow:[ \t]*\/api\/?[ \t]*$/gim, `$1${ALLOW_PUBLIC_API}\n$1Disallow: /api/`);
}
