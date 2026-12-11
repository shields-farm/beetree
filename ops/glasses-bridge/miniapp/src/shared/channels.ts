/**
 * Typed channel registry — single source of truth for the names + payload
 * shapes that flow between this miniapp's background JSContext and its UI
 * WebView. Both halves import this file at build time; the bundler inlines
 * the declarations so there's no runtime resolution.
 */

/** Everything the UI is allowed to know about the background's state. */
export interface BridgeStatus {
  enabled: boolean
  queued: number
  queuedBytes: number
  forwarded: number
  dropped: number
  lastError: string | null
  receiver: string
  capturing: boolean
  utteranceChunks: number
  utteranceInFlight: boolean
  pausedForCharging: boolean
  lastAnswer: string | null
  at: number
}

export interface Channels {
  // background → WebView
  "status": BridgeStatus

  // WebView → background
  "flush": Record<string, never>
  "clear": Record<string, never>
  "ask": Record<string, never>
}

declare global {
  // Augment the `mentra` global from @mentra/miniapp/ui with this miniapp's
  // typed channel registry so authors get compile-time enforcement on every
  // mentra.send / mentra.on call without re-declaring it.
  // eslint-disable-next-line no-var
  var mentra: import("@mentra/miniapp/ui").MentraTyped<Channels>
}
