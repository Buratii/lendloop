const encoder = new TextEncoder();
const noncePattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const keyIdPattern = /^[a-zA-Z0-9_-]{1,64}$/;
export const signingWindowMs = 5 * 60 * 1000;
export const maxBodyBytes = 16 * 1024;

export type Receipt = { keyId: string; timestamp: number; nonce: string };
type SigningKey = { id: string; secret: string };

export function signingKey(id: string | undefined, secret: string | undefined) {
  if (!id || !keyIdPattern.test(id) || !secret || encoder.encode(secret).byteLength < 32)
    return null;
  return { id, secret };
}

export function fresh(timestamp: number, now: number) {
  return Number.isSafeInteger(timestamp) && Math.abs(timestamp * 1000 - now) <= signingWindowMs;
}

export function parseReceipt(value: unknown): Receipt | null {
  if (!value || typeof value !== 'object') return null;
  const { keyId, timestamp, nonce } = value as Partial<Receipt>;
  if (
    typeof keyId !== 'string' ||
    !keyIdPattern.test(keyId) ||
    typeof timestamp !== 'number' ||
    !Number.isSafeInteger(timestamp) ||
    typeof nonce !== 'string' ||
    !noncePattern.test(nonce)
  )
    return null;
  return { keyId, timestamp, nonce };
}

function hex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function message(
  receipt: Receipt,
  method: string,
  target: string,
  body: Uint8Array<ArrayBuffer>,
) {
  const bodyHash = hex(await crypto.subtle.digest('SHA-256', body));
  return encoder.encode(
    ['1', receipt.timestamp, receipt.nonce, method.toUpperCase(), target, bodyHash].join('\n'),
  );
}

function importKey(secret: string, usage: 'sign' | 'verify') {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage],
  );
}

export async function sign(
  key: SigningKey,
  method: string,
  target: string,
  body: Uint8Array<ArrayBuffer>,
  now = Date.now(),
) {
  const receipt = { keyId: key.id, timestamp: Math.floor(now / 1000), nonce: crypto.randomUUID() };
  const signature = await crypto.subtle.sign(
    'HMAC',
    await importKey(key.secret, 'sign'),
    await message(receipt, method, target, body),
  );
  return {
    'X-LL-Version': '1',
    'X-LL-Key-Id': receipt.keyId,
    'X-LL-Timestamp': String(receipt.timestamp),
    'X-LL-Nonce': receipt.nonce,
    'X-LL-Signature': hex(signature),
  };
}

export async function verify(
  request: Request,
  body: Uint8Array<ArrayBuffer>,
  key: SigningKey,
  now = Date.now(),
) {
  const timestamp = request.headers.get('x-ll-timestamp');
  const signature = request.headers.get('x-ll-signature');
  if (
    request.headers.get('x-ll-version') !== '1' ||
    !timestamp ||
    !/^[1-9][0-9]{0,11}$/.test(timestamp) ||
    !signature ||
    !/^[0-9a-f]{64}$/.test(signature)
  )
    return null;
  const receipt = parseReceipt({
    keyId: request.headers.get('x-ll-key-id'),
    timestamp: Number(timestamp),
    nonce: request.headers.get('x-ll-nonce'),
  });
  if (!receipt || receipt.keyId !== key.id || !fresh(receipt.timestamp, now)) return null;

  const url = new URL(request.url);
  const mac = Uint8Array.from(signature.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
  const valid = await crypto.subtle.verify(
    'HMAC',
    await importKey(key.secret, 'verify'),
    mac,
    await message(receipt, request.method, url.href.slice(url.origin.length), body),
  );
  return valid ? receipt : null;
}
