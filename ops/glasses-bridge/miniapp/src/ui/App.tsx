import {useEffect, useState} from "react"
import type {BridgeStatus} from "../shared/channels"

/**
 * Control panel for the glasses bridge. Shows queue depth and delivery state,
 * offers manual flush/clear, and an Ask button that drives the same utterance
 * flow as the glasses' short-press button.
 */
export function App() {
  const [status, setStatus] = useState<BridgeStatus | null>(null)

  useEffect(() => {
    const unsub = mentra.on("status", (next) => setStatus(next as BridgeStatus))
    return unsub
  }, [])

  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`
  const capturing = Boolean(status?.capturing)

  return (
    <div className="app">
      <h1>BeeTree Bridge</h1>
      <p className="muted">Raw glasses mic → self-hosted receiver · ask BeeTree with a tap</p>

      <button
        type="button"
        className={capturing ? "ask capturing" : "ask"}
        onClick={() => mentra.send("ask", {})}
      >
        {capturing ? "Listening… tap to send" : "Ask BeeTree"}
      </button>

      {status?.pausedForCharging ? (
        <p className="paused">Paused — glasses are charging (likely in the case). Capture resumes when they come off the charger.</p>
      ) : null}

      {status?.lastAnswer ? <p className="answer">{status.lastAnswer}</p> : null}

      {status == null ? (
        <p>Waiting for background…</p>
      ) : (
        <dl className="stats">
          <dt>Queued</dt>
          <dd>
            {status.queued} chunks ({kb(status.queuedBytes)})
          </dd>
          <dt>Forwarded</dt>
          <dd>{status.forwarded}</dd>
          <dt>Dropped</dt>
          <dd>{status.dropped}</dd>
          <dt>Last error</dt>
          <dd>{status.lastError ?? "none"}</dd>
          <dt>Receiver</dt>
          <dd className="url">{status.receiver}</dd>
        </dl>
      )}

      <div className="actions">
        <button type="button" onClick={() => mentra.send("flush", {})}>
          Flush now
        </button>
        <button type="button" onClick={() => mentra.send("clear", {})}>
          Clear queue
        </button>
      </div>
    </div>
  )
}
