/**
 * Receiver endpoint config for the BeeTree glasses bridge.
 *
 * Deliberately NOT in .env: this is behavioral config, not a secret, and the
 * background bundle is built for a JS engine with no `process` — there is no
 * runtime env to read from anyway. Values are compiled into the bundle.
 *
 * The receiver binds the Mac Studio's LAN address only (192.168.86.76), not the
 * tailnet: the glasses and the phone carrying the miniapp are both on the same
 * Wi-Fi, and the glasses have no Tailscale client. Plain HTTP is fine here —
 * loop is LAN-local, and the bearer token gates writes.
 */

/** Where to POST audio batches. Update after deploying the receiver. */
export const RECEIVER_URL = "http://192.168.86.76:18791/ingest"

/**
 * Optional bearer token. The receiver should reject unauthenticated posts —
 * see the omi-pendant skill for why token-in-URL is worse than a header when
 * you control the client. Empty string disables the header.
 */
// Token is intentionally empty in the repo. Fill in your value at build time
// (never commit it) or via a local uncommitted edit of this file.
export const AUTH_TOKEN = ""

/** How often to attempt a flush, in ms. */
export const FLUSH_MS = 15_000

/** Max decoded bytes per POST, so a backlog flushes over several requests. */
export const MAX_BUFFER_BYTES = 512 * 1024