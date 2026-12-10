# LendLoop event claim

The published **LendLoop Event Claim** workflow authenticates a signed Convex outbox event, asks Convex for a delivery lease, and returns the claim status. Dispatch is manual in this stage.

## Start n8n

From the repository root, set the following variables in your shell or in an ignored file such as `.env.n8n.local`. Use `openssl rand -hex 32` independently for the n8n encryption key and each directional HMAC secret.

| Variable                    | Where to set it | Value                                                                                                             |
| --------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------- |
| `N8N_ENCRYPTION_KEY`        | n8n             | Encryption key for the local n8n instance. Keep it with backups of the n8n volume.                                |
| `CONVEX_SITE_URL`           | n8n             | HTTPS origin for the development deployment's Convex HTTP actions, such as `https://your-deployment.convex.site`. |
| `CONVEX_TO_N8N_HMAC_KEY_ID` | n8n and Convex  | Ingress key ID, such as `convex-dev-1`.                                                                           |
| `CONVEX_TO_N8N_HMAC_SECRET` | n8n and Convex  | Ingress secret.                                                                                                   |
| `N8N_TO_CONVEX_HMAC_KEY_ID` | n8n and Convex  | Claim key ID, such as `n8n-dev-1`.                                                                                |
| `N8N_TO_CONVEX_HMAC_SECRET` | n8n and Convex  | Claim secret.                                                                                                     |
| `N8N_WEBHOOK_URL`           | n8n             | Public HTTPS tunnel origin when using hosted Convex. Defaults to the local webhook proxy origin.                  |
| `N8N_EVENT_WEBHOOK_URL`     | Convex          | Public HTTPS tunnel origin with `/webhook/lendloop-events` appended.                                              |
| `LENDING_TIME_ZONE`         | n8n             | Optional IANA timezone, defaulting to `America/Sao_Paulo`.                                                        |

```sh
docker compose --env-file .env.n8n.local up -d
```

Open [the local n8n editor](http://localhost:5678), create the owner account, import [the workflow JSON](workflows/lendloop-event-claim.json) from the workflow menu, and publish it. Compose keeps the n8n database in a named volume. Both the instance and the workflow disable saving execution payloads. The JavaScript runner is limited to the `crypto` built-in and accesses the HMAC configuration through `$env`. Keep workflow editing restricted to trusted administrators of this instance.

## Connect the webhook

Point a temporary HTTPS tunnel at the Compose webhook proxy on `127.0.0.1:5679`. The proxy exposes only `POST /webhook/lendloop-events` and enforces the 16 KiB limit before forwarding to n8n. The editor on `127.0.0.1:5678` stays private. Configure the tunnel to preserve the path, query, headers, and request bytes. Set `N8N_EVENT_WEBHOOK_URL` and both key pairs on the Convex development deployment. Recreate the Compose services after changing the n8n environment. If the tunnel hostname changes, update the webhook URL in both places.

Convex sends the signed UTF-8 JSON bytes as `application/octet-stream`, which keeps n8n from decoding the body before the workflow authenticates it. The workflow checks the raw bytes before parsing the envelope. It signs a fresh claim, calls the HTTPS Convex HTTP action with redirects disabled, and waits for the outcome before responding. Local ingress checks can use the loopback proxy with HTTP while keeping the service-to-service URLs on HTTPS.

## Verify a dispatch

Create a reservation in the app and copy its `eventId` from the `automationEvents` table of the development deployment. Run the internal action once the workflow is published.

```sh
pnpm exec convex run automation/dispatch:dispatch '{"eventId":"..."}'
```

Convex returns `granted` for the first eligible claim. Repeat the command while the lease is active and the result is `busy`. After the lease expires, a fresh dispatch can claim it again. An unchanged signed webhook request replayed with the same nonce returns HTTP 409. A changed body or signature, or a timestamp outside the five-minute window, returns HTTP 401. An authenticated malformed event returns HTTP 400. A body larger than 16 KiB returns HTTP 413.
