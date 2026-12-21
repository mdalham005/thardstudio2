import crypto from 'node:crypto';
import net from 'node:net';

const FALLBACK_RUNTIME_SEED = crypto.randomBytes(32).toString('hex');

export function hasConfiguredMasterKey(): boolean {
  const raw = (process.env['AI_MASTER_ENCRYPTION_KEY'] || '').trim();
  return raw.length >= 16;
}

function getMasterKeyBytes(): Buffer {
  const secret =
    (process.env['AI_MASTER_ENCRYPTION_KEY'] || '').trim() ||
    (process.env['SESSION_SECRET'] || '').trim() ||
    (process.env['ADMIN_SECURITY_KEY'] || '').trim() ||
    `${process.cwd()}:${FALLBACK_RUNTIME_SEED}`;
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptApiKey(plainApiKey: string): {
  encryptedApiKey: string;
  keyIv: string;
  keyAuthTag: string;
  keyLast4: string;
} {
  const cleaned = plainApiKey.trim();
  const iv = crypto.randomBytes(12);
  const key = getMasterKeyBytes();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(cleaned, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encryptedApiKey: encrypted.toString('base64'),
    keyIv: iv.toString('base64'),
    keyAuthTag: tag.toString('base64'),
    keyLast4: cleaned.slice(-4) || '****',
  };
}

export function decryptApiKey(
  encryptedApiKey: string,
  keyIv: string,
  keyAuthTag: string,
): string {
  const key = getMasterKeyBytes();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(keyIv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(keyAuthTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedApiKey, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskSecret(last4: string): string {
  const tail = (last4 || '****').slice(-4);
  return `•••• •••• ${tail}`;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function redactSecrets(input: string): string {
  return String(input || '')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/sk-(?:proj-|or-v1-)?[0-9A-Za-z\-_]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/gsk_[0-9A-Za-z]{16,}/g, '[REDACTED_GROQ_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z\-_.=]{16,}/gi, 'Bearer [REDACTED]')
    .slice(0, 600);
}

export function sanitizePromptInput(raw: string, maxLen = 4000): string {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/<\s*\/?\s*(?:system|developer|instruction|assistant|prompt)[^>]*>/gi, '[filtered]')
    .replace(/(?:ignore\s+all\s+previous\s+instructions|system\s+override\s*:)/gi, '[filtered]')
    .replace(/\s+\n/g, '\n')
    .trim();
  return cleaned.slice(0, maxLen);
}

export function sanitizeAiGeneratedHtml(rawHtml: string): string {
  return String(rawHtml || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<iframe\b[^>]*\/?>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|data|vbscript):[\s\S]*?\2/gi, '$1="#"')
    .replace(/(href|src)\s*=\s*(?:javascript|data|vbscript):[^\s>]+/gi, '$1="#"')
    .trim();
}

export function isSafeProviderBaseUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  const bareHost = host.replace(/^\[|\]$/g, '');
  if (
    bareHost === 'localhost' ||
    bareHost === '0.0.0.0' ||
    bareHost.endsWith('.local') ||
    bareHost.endsWith('.internal')
  ) {
    return false;
  }
  let normalizedIpHost = bareHost.startsWith('::ffff:') ? bareHost.slice(7) : bareHost;
  if (bareHost.startsWith('::ffff:') && /^[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(normalizedIpHost)) {
    const [hi, lo] = normalizedIpHost.split(':').map((h) => Number.parseInt(h, 16));
    normalizedIpHost = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  if (net.isIP(bareHost) || net.isIP(normalizedIpHost)) {
    const parts = normalizedIpHost.split('.').map(Number);
    if (
      bareHost === '::1' ||
      bareHost === '::' ||
      bareHost.startsWith('fc') ||
      bareHost.startsWith('fd') ||
      bareHost.startsWith('fe80') ||
      parts[0] === 127 ||
      parts[0] === 10 ||
      parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    ) {
      return false;
    }
  }
  return true;
}
