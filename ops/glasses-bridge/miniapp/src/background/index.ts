/**
 * BeeTree glasses bridge — background JSContext entry point.
 *
 * Runs on the phone inside the Mentra App, always-on while the miniapp is
 * enabled. Owns the glasses hardware; the UI layer never touches it.
 *
 * Jobs:
 *  1. Forward raw microphone audio to the self-hosted BeeTree receiver
 *     (store-and-forward, Omi-style) — the always-on spool path.
 *  2. "Ask BeeTree" — capture one utterance (button-triggered for now; the
 *     wake-word model replaces the trigger later), ship it to the receiver,
 *     get the assistant's answer, and speak it through the glasses speakers.
 *
 * Trigger status: manual button only. The wake word ("hey buzz") arrives with
 * the trained KWS; do NOT pretend the VAD events below imply wake word.
 */

import { registerMiniapp } from "@mentra/miniapp/background"
import "../shared/channels"
import {RECEIVER_URL, AUTH_TOKEN, FLUSH_MS, MAX_BUFFER_BYTES} from "./config"

const UTTERANCE_URL = RECEIVER_URL.replace(/\/ingest\/?$/, "/v1/utterance")
const UTTERANCE_MAX_MS = 12_000

type QueuedChunk = {
  /** Epoch ms the chunk was captured. */
  at: number
  /** base64-encoded PCM or LC3, as delivered by the SDK. */
  data: string
  sampleRate?: number
  format?: string
}

let queue: QueuedChunk[] = []
let queuedBytes = 0
let flushing = false
let forwarded = 0
let dropped = 0
let lastError: string | null = null

// --- utterance state (glasses -> BeeTree voice loop) -------------------------
let capturing = false
let utterance: QueuedChunk[] = []
let utteranceTimer: ReturnType<typeof setTimeout> | null = null
let lastAnswer: string | null = null
let utteranceInFlight = false

// Stow detection: the charging case has no lid sensor and the vendor exposes no
// "sleep when cased" setting, so the glasses stay awake with Bluetooth audio
// routed into a closed case. Charging state is the closest honest proxy: once
// the glasses have reported charging for CHARGE_PAUSE_MS, stop queueing the
// always-on spool. Explicit asks still work: the button outranks the heuristic.
const CHARGE_PAUSE_MS = 60_000
let chargingSince: number | null = null
let pausedForCharging = false

/** Base64 inflates by 4/3; approximate decoded size for the buffer cap. */
function decodedBytes(b64: string): number {
  return Math.floor((b64.length * 3) / 4)
}

function status(): Record<string, unknown> {
  return {
    enabled: true,
    queued: queue.length,
    queuedBytes,
    forwarded,
    dropped,
    lastError,
    receiver: RECEIVER_URL,
    capturing,
    utteranceChunks: utterance.length,
    utteranceInFlight,
    pausedForCharging,
    lastAnswer,
    at: Date.now(),
  }
}

/**
 * Drain the queue to the receiver. Store-and-forward: on failure the chunks
 * stay queued, so a dead network loses nothing.
 */
async function flush(): Promise<void> {
  if (flushing || queue.length === 0) return
  flushing = true
  try {
    let take = 0
    let takeBytes = 0
    while (take < queue.length && takeBytes + decodedBytes(queue[take].data) <= MAX_BUFFER_BYTES) {
      takeBytes += decodedBytes(queue[take].data)
      take++
    }
    if (take === 0) take = 1

    const batch = queue.slice(0, take)
    const body = JSON.stringify({
      source: "mentra-glasses",
      packageName: "com.mentra.beetree-glasses",
      capturedFrom: batch[0].at,
      capturedTo: batch[batch.length - 1].at,
      chunks: batch,
    })

    const res = await fetch(RECEIVER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(AUTH_TOKEN ? {Authorization: `Bearer ${AUTH_TOKEN}`} : {}),
      },
      body,
    })

    if (!res.ok) {
      lastError = `HTTP ${res.status}`
      return
    }

    queue = queue.slice(take)
    queuedBytes -= takeBytes
    forwarded += take
    lastError = null
  } catch (err) {
    lastError = String(err)
  } finally {
    flushing = false
  }
}

/** POST the captured utterance and speak the answer. Called on capture end. */
async function sendUtterance(session: any): Promise<void> {
  const chunks = utterance
  utterance = []
  if (chunks.length === 0) {
    lastError = "empty utterance"
    return
  }
  utteranceInFlight = true
  session.ui.send("status", status())
  try {
    const res = await fetch(UTTERANCE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(AUTH_TOKEN ? {Authorization: `Bearer ${AUTH_TOKEN}`} : {}),
      },
      body: JSON.stringify({
        sampleRate: 16000,
        chunks: chunks.map((c) => ({data: c.data, sampleRate: c.sampleRate})),
      }),
    })
    const body: any = await res.json().catch(() => ({}))
    if (!res.ok) {
      lastError = `utterance HTTP ${res.status}`
      lastAnswer = `BeeTree returned an error (${res.status}).`
    } else {
      lastAnswer = typeof body.answer === "string" && body.answer.trim()
        ? body.answer.trim()
        : "(no answer)"
    }
  } catch (err) {
    lastError = String(err)
    lastAnswer = "I couldn't reach BeeTree."
  } finally {
    utteranceInFlight = false
    session.ui.send("status", status())
  }
  // Speak whatever we got back — silence is worse than a short apology.
  const toSpeak = lastAnswer ?? ""
  if (toSpeak) {
    try {
      await session.speaker.speak(toSpeak)
    } catch (err) {
      lastError = `speak: ${String(err)}`
    }
  }
}

function startUtterance(session: any): void {
  if (utteranceInFlight || capturing) return
  capturing = true
  utterance = []
  void session.led.blink("green", 100, 60, 2)
  utteranceTimer = setTimeout(() => {
    if (capturing) stopUtterance(session)
  }, UTTERANCE_MAX_MS)
  session.ui.send("status", status())
}

function stopUtterance(session: any): void {
  if (!capturing) return
  capturing = false
  if (utteranceTimer) {
    clearTimeout(utteranceTimer)
    utteranceTimer = null
  }
  void session.led.blink("green", 60, 60, 1)
  void sendUtterance(session)
}

registerMiniapp(async (session) => {
  const persisted = await session.storage.get("forwarded")
  if (persisted) forwarded = Number(persisted) || 0

  // --- audio in: always-on spool + optional utterance capture ---------------
  session.mic.onAudioChunk((chunk) => {
    const item = {
      at: Date.now(),
      data: chunk.data,
      sampleRate: chunk.sampleRate,
      format: chunk.format,
    }
    if (!pausedForCharging) {
      queue.push(item)
      queuedBytes += decodedBytes(chunk.data)
    }
    // Utterance capture stays live while charging: pressing is an explicit
    // request, so it outranks the stow heuristic.
    if (capturing) utterance.push(item)
  })

  session.mic.onVoiceActivity(({status: speaking}) => {
    // VAD only opportunistically drains the store-and-forward queue; the
    // utterance trigger is the button (wake word arrives with the KWS).
    if (!speaking) void flush()
  })

  // --- stow detection --------------------------------------------------------
  // Charging for a minute ⇒ the glasses are almost certainly cased: stop the
  // always-on spool and dump the backlog they accumulated while awake in there.
  session.glasses.onBattery(({charging}: {level: number; charging: boolean}) => {
    if (!charging) {
      chargingSince = null
      if (pausedForCharging) {
        pausedForCharging = false
        void session.led.blink("green", 80, 80, 1)
        session.ui.send("status", status())
      }
      return
    }
    if (chargingSince == null) {
      chargingSince = Date.now()
      return
    }
    if (!pausedForCharging && Date.now() - chargingSince >= CHARGE_PAUSE_MS) {
      pausedForCharging = true
      dropped += queue.length
      queue = []
      queuedBytes = 0
      session.ui.send("status", status())
    }
  })

  // --- flush loop ------------------------------------------------------------
  setInterval(() => {
    void flush()
  }, FLUSH_MS)

  // --- buttons ---------------------------------------------------------------
  session.input.onButtonPress(async ({pressType}) => {
    if (pressType === "short") {
      // Short press toggles an utterance: first press starts capture,
      // second press (or the 12s cap) ends it and asks BeeTree.
      if (capturing) stopUtterance(session)
      else startUtterance(session)
      session.ui.send("status", status())
    } else {
      // Long press = report queue depth out loud.
      void session.speaker.speak(`queued ${queue.length}`)
    }
  })

  // --- UI bus ----------------------------------------------------------------
  session.ui.onOpen(() => {
    session.ui.send("status", status())
  })
  session.ui.on("flush", async () => {
    await flush()
    session.ui.send("status", status())
  })
  session.ui.on("clear", () => {
    dropped += queue.length
    queue = []
    queuedBytes = 0
    session.ui.send("status", status())
  })
  session.ui.on("ask", () => {
    if (capturing) stopUtterance(session)
    else startUtterance(session)
  })

  // Persist the counter so it survives a host restart.
  setInterval(() => {
    void session.storage.set("forwarded", String(forwarded))
  }, 30_000)

  void session.led.blink("green", 100, 100, 1)
})
