import { httpRouter } from 'convex/server';
import { internal } from './_generated/api';
import { httpAction } from './_generated/server';
import { fresh, maxBodyBytes, parseReceipt, signingKey, verify } from './automation/signatures';

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const body = new Uint8Array(maxBodyBytes);
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return body.subarray(0, offset);
    if (offset + value.length > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    body.set(value, offset);
    offset += value.length;
  }
}

const json = (body: object, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });

const claim = httpAction(async (ctx, request) => {
  const key = signingKey(
    process.env.N8N_TO_CONVEX_HMAC_KEY_ID,
    process.env.N8N_TO_CONVEX_HMAC_SECRET,
  );
  const ingressKey = signingKey(
    process.env.CONVEX_TO_N8N_HMAC_KEY_ID,
    process.env.CONVEX_TO_N8N_HMAC_SECRET,
  );
  if (!key || !ingressKey || key.secret === ingressKey.secret)
    return json({ error: 'integration_unavailable' }, 503);

  const body = await readBody(request);
  if (!body) return json({ error: 'body_too_large' }, 413);
  const transportReceipt = await verify(request, body, key);
  if (!transportReceipt) return json({ error: 'invalid_signature' }, 401);

  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  } catch {
    return json({ error: 'invalid_claim' }, 400);
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    return json({ error: 'invalid_claim' }, 400);
  const {
    eventId,
    recipientId,
    template,
    ingressReceipt: candidate,
  } = payload as Record<string, unknown>;
  const ingressReceipt = parseReceipt(candidate);
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    eventId.length > 256 ||
    typeof recipientId !== 'string' ||
    recipientId.length === 0 ||
    recipientId.length > 128 ||
    typeof template !== 'string' ||
    !/^[a-z]{1,32}$/.test(template) ||
    !ingressReceipt ||
    ingressReceipt.keyId !== ingressKey.id
  )
    return json({ error: 'invalid_claim' }, 400);
  if (!fresh(ingressReceipt.timestamp, Date.now())) return json({ error: 'expired_request' }, 401);

  const result = await ctx.runMutation(internal.automation.claims.claimEvent, {
    eventId,
    recipientId,
    template,
    transportReceipt,
    ingressReceipt,
    leaseToken: crypto.randomUUID(),
  });
  if (result.status === 'replayed') return json({ error: 'replayed_request' }, 409);
  if (result.status === 'expired') return json({ error: 'expired_request' }, 401);
  return json(result);
});

const http = httpRouter();
http.route({ path: '/integrations/v1/claim', method: 'POST', handler: claim });
export default http;
