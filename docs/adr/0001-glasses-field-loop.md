# ADR-001: Glasses-first field loop — audio, video, and the BeeTree assistant at the hive

- Status: Proposed
- Date: 2026-11-29
- Deciders: Mark Shields
- Repo: `shields-farm/beetree`

> **Status amendment, 2026-11-29 (Phase 1 bring-up, this PR):** the pipeline is
> implemented and proven end to end — glasses → miniapp → LAN receiver → whisper.cpp
> → `/api/chat` → phone TTS → glasses speaker — with two deliberate deviations
> from the text below:
>
> 1. **Trigger is the glasses button, not a wake word.** “hey buzz” needs a trained
>    openWakeWord model (Piper-synthesized positives + phoneme-adversarial
>    negatives + site-recorded ambience). KWS is a follow-up; the button is the
>    honest interim. Everything downstream of the trigger is identical.
> 2. **Measured latency is worse than the 2–4 s target.** whisper STT is ~0.3 s;
>    `/api/chat` (including its tool loop) took 15–170 s across the first live
>    round trips. The button flow is usable for record-then-review; it is not yet
>    conversational. Fix directions: stream the reply into TTS, or route routine
>    hive questions to a lower-latency model tier. This is the gating risk for
>    Phase 1 feeling alive.
>
> Code snapshot: `ops/glasses-bridge/` (receiver + miniapp source). The live
> deployment is a launchd service on the Mac Studio; the miniapp is installed
> on the phone from `~/Sites/beetree-glasses`.

## Context

BeeTree today is a dashboard-first system: the beekeeper goes to the hive, then goes
*back* to the UI to log. The cost is the gap between observation and record, and the
slope is steep — memory decays, tempers rise with a hot colony, and the inspection
never gets written.

Two pieces landed recently that change what is affordable:

1. **The glasses are a real sensor, and the path from glasses to this repo is proven.**
   - Mentra Live (MentraOS), build `303000422`, app 3.3.0, 12 MP 119° camera, stereo
     open-ear speakers, mic, no display.
   - `eyewear-receiver/` already accepts a Mentra photo upload and forwards it into
     the `/api/mentra/photo` pipeline (ontology inference, analysis, persistence).
   - On 2026-11-29 the full write path was verified end-to-end: glasses → miniapp
     ("BeeTree Bridge", iOS Mentra app) → LAN receiver on the Mac Studio
     (`192.168.86.76:18791`, bearer-token, launchd-managed) → raw 16 kHz PCM on disk,
     transcribed locally by whisper.cpp. Round trip from speaker to verified
     transcript works.
2. **The assistant backend is done.** `/api/chat` runs an agentic loop (buzz tools:
   `get_inspections`, `get_swarm_risk`, `get_treatment_recs`, `get_weather`,
   `get_hives`, ~20 tools) with seasonal context, SSE streaming, and a Slack bridge in
   `integrations/slack/` that already answers in-thread in `#bee-ai-research`.

What is missing is the loop: hands-free voice and picture capture, at the hive, wired
into `/api/chat`, with the answer spoken back.

This ADR decides the shape of that loop. It does not commit to the productized
("Bee school in your ear") flow — that is Phase 3 below and is named as out of scope
for this decision except as the direction it must not foreclose.

## Decision

Build one field loop with three ordered phases. Each phase is useful alone and ships
or dies on its own merits.

```mermaid
flowchart TD
  subgraph GL["Mentra Live glasses (no display)"]
    MIC["Mic · 16 kHz"]
    CAM["Camera · 12 MP / 1080p"]
    BTN["Buttons · long press = ask (manual fallback)"]
    SPK["Open-ear speakers"]
  end

  subgraph PH["Mentra app (iOS)"]
    MP["BeeTree Bridge miniapp<br/>queue + store-and-forward"]
  end

  subgraph MAC["Mac Studio (LAN)"]
    RX["Receiver :18791<br/>VAD · whisper.cpp · bearer · launchd"]
    STT["whisper.cpp (local STT)"]
    CHAT["/api/chat<br/>buzz tools + seasonal context"]
    TTS["local TTS"]
  end

  subgraph BT["BeeTree server :3001"]
    PHOTO["/api/mentra/photo<br/>vision → ontology"]
    INSP["/api/inspections"]
    MEDIA["/api/media"]
  end

  SLACK["Slack #bee-ai-research<br/>mirror only"]

  MIC -->|BLE| MP
  CAM -->|BLE| MP
  BTN -->|BLE| MP
  MP -->|HTTPS LAN| RX
  RX --> STT --> CHAT
  RX -->|"JPEG multipart"| PHOTO
  RX -->|"finished video"| MEDIA
  CHAT --> TTS -->|text| MP
  MP -->|speaker| SPK
  CHAT -.->|inspection draft| INSP
  CHAT -.->|question + answer log| SLACK
  PHOTO -.->|evidence| INSP
```

**Phase 1 — Ask BeeTree at the hive.** The wake word is **“hey buzz”** (decided; the operator picks one, we do not ship a menu). It opens an ~8 s utterance window; the receiver segments speech with VAD, transcribes it with whisper.cpp on the Mac Studio, posts it to `/api/chat` (`stream: true`), and the text reply is spoken through the glasses via the Mentra app's speaker API. A glasses-button long-press remains as a manual fallback. Hive identity is by spoken tag ("Hive 7") in Phase 1;
QR/NFC scan via camera is Phase 2. The Slack bridge mirrors the Q&A when enabled,
so the interaction is searchable later.

**Phase 2 — Narrated inspection → structured record.** Same loop, but the utterance
is an observation ("frame 3 brood, one charged queen cell, temperament calm"), not a
question. BeeTree maps the transcript onto an inspection draft via the existing
`/api/inspections` schema; photos taken during the session attach automatically
through `/api/mentra/photo`; saved only after explicit spoken confirmation. The
keeper stops being a form-filler and becomes an editor of a draft.

**Phase 3 — Guided inspections for new keepers (directional, not committed here).**
A scripted flow walks a novice through a standardized inspection: what to look at,
what "normal" looks like, when to stop and call a mentor. BeeTree holds the script,
the branch logic, and the escalation rule: anything touching medication dosing or
queen manipulation is handed to a human, always. This phase is the product case for
BeeTree and will get its own ADR revisiting this one.

### Wake-word training plan ("hey buzz")

Not a config value — a small training job, and the plan is the upstream-standard one:

| Step | What | Notes |
|------|------|-------|
| 1 | Synthetic positives via **Piper TTS** | `target_phrase: ["hey buzz"]`; ≥ 20k samples, 100k better; many voices × speaking rates |
| 2 | Adversarial negatives by **phoneme overlap** | auto-generated near-misses ("hey bus", "hey buds", "a buzz"); this is what buys rejection of almost-words |
| 3 | Augmentation | room impulse responses, EQ/pitch, background noise at random SNR, resample to 16 kHz |
| 4 | **Site negatives recorded with the glasses themselves** | 10 min of real apiary ambience per yard (bee hum, smoker, wind through veil, road noise) as background audio — nobody else tuning a bee-yard wake word has this |
| 5 | Train on **Linux** | openWakeWord automated training requires Linux (Piper dependency); run in a container / the k8s cluster, not on the Mac |
| 6 | Validate on **real veil-muffled utterances** | 30–100 held-out recordings of the operator saying it at the hives; target ≤ 0.2 false accepts/hour, tighter than the 0.2 default if achievable |

Known domain gap: TTS positives are clean, the field signal is low-passed by veil fabric at arm's length in wind. Steps 4 and 6 exist to close it; if validation fails, the honest fallback is the button (see J).

### Sub-decisions

| # | Decision | Why it is load-bearing |
|---|----------|------------------------|
| A | Transport stays LAN HTTP + bearer token from glasses to receiver | Glasses have no Tailscale client and are useless off the LAN today; the receiver already exists, is token-gated, launchd-managed, and proven. No new trust boundary. |
| B1 | Wake detection is a keyword-spotter model, separate from STT | Two different jobs: a KWS is trained to reject noise continuously; whisper is trained to transcribe speech and will hallucinate on bee hum. Collapsing them into “match the wake word in the transcript” is what makes a system fire on a colony. |
| B | STT local (whisper.cpp), never a hosted STT API | Beekeeping audio is ambient and continuous; hive speech is casual and may enumerate proprietary detail. Local removes a processor, keeps apiary offline-capable, and costs $0 marginal. |
| C | LLM access only through `/api/chat`, never a model endpoint directly | The assistant owns safety framing, seasonal context, advice-claim recording, and the tool belt. A side-channel would bypass all of it and fork the safety model. |
| D | Wake-word activation, not push-to-talk — and no unfiltered hot mic | The beekeeper wears a veil and gloves; reaching the temple button mid-inspection is not a real interaction model. The receiver keeps a rolling in-memory buffer and gates it with VAD. Wake detection is a **dedicated keyword spotter** (openWakeWord ONNX or a one-word custom model trained on “hey buzz”), never whisper transcript matching: a general ASR hallucinates plausible words on sustained non-speech audio, and apiary buzz (200–600 Hz) is exactly the input that provokes it. Whisper only ever sees post-wake audio, so pre-wake ambience is never persisted, never transcribed, and cannot manufacture a trigger. The button stays as a manual fallback, not the primary path. |
| E | Photos via existing `/api/mentra/photo` path; "photo" questions fetch Mentra's signed URL inside its ~30 min TTL; video via direct upload (`stopVideoRecording(..., { uploadUrl })`) | Two camera paths, two upload semantics. Mixing them up is the obvious bug. Direct upload is the only path that never touches Mentra cloud for bulk inspection media. |
| F | Slack is a mirror, not a channel | A question asked at the hive is answered by BeeTree at the hive; Slack receives the log after the fact. Routing voice *through* Slack adds tens of seconds of latency and leaks half-finished thoughts. |
| G | iOS + Mentra app is the only supported client | The glasses' SDK ships iOS/Android/RN only; BeeTree Bridge is written against the iOS Mentra host. Android parity is a QA question, not an architecture question. |
| H | TTS is local/on-device, short utterances | The open-ear speaker is for one-sentence answers. Long readbacks are useless with gloves in the apiary; Phase 3 must design for listen-do-confirm, not prose. |
| J | Wake-word false-accepts are a correctness bug, not a UX nuisance | Every false trigger writes an interaction into the Slack mirror and (potentially) a beekeeper's attention. Target ≤ 1 false activation per inspection hour, measured on apiary-ambient recordings; if VAD+wake can't hold that, fall back to button press rather than lower the bar. |
| I | Hive identity = spoken tag now; visual tag in Phase 2; track-level automation rejected | "Hive 7" said aloud is reliable enough for a solo operation. QR adds a context switch that breaks flow mid-smoke. GPS cannot resolve to a colony. |

## Alternatives considered

| Option | Why rejected |
|---|---|
| Audio-only (skip camera) | Leaves the existing, working photo→ontology pipeline unused; the glasses' whole value proposition to BeeTree is frame-level evidence. |
| Voice via Slack app only (BeeTree in `#bee-ai-research` as the "glasses brain") | 10s+ latency; Slack marks every utterance as public noise; requires a phone-side Slack round trip anyway; loses tool streaming. Slack keeps its current, correct role: the log. |
| Streaming continuous audio to `/api/chat` or unfiltered hot mic | No gate between ambient apiary audio and the pipeline: storage cost, privacy, and wasted STT. VAD-segment + wake-phrase discard keeps the same convenience with none of the raw-audio persistence. |
| Hosted STT (OpenAI/Google/Deepgram) for speed | Removes the offline property, adds per-minute cost at 24/7 sideline risk, moves hive audio to a third party for zero gain at 16 kHz mono short clips. |
| Fork the glasses firmware (BSP/`asg_client`) | Loses OTA updates, brick risk, and the Mentra app ecosystem for zero capability Phase 1 needs. |
| Pi-as-BLE-central capture node (the original eyewear plan) | Still valid as a fallback for fixed-position in-yard capture, but wrong as the Phase 1 driver: adds hardware, and the phone is already in the loop by necessity. |
| New miniapp from scratch vs. extending BeeTree Bridge | Rejected — the Bridge already owns auth, queueing, flush semantics, and the receiver contract; camera + button handling are additions, not a rewrite. |

## Consequences

**Buys:**

- First BeeTree feature that removes work instead of adding a screen. The inspection record is authored at the moment of observation, not reconstructed at dusk.
- A real-world evaluation harness for the assistant: every spoken question is a logged, answerable, scoreable event. `adviceClaims` gets ground truth at scale.
- Phase 3 becomes testable: guided inspection quality is measurable against a checklist, not vibes.
- Dogfood artifact for the GBA/mentor story: a demonstrable, safety-gated AI-in-the-field workflow, which is worth more than another slide.

**Costs / limits (stated plainly):**

- **The assistant is not a veterinarian.** Queens, varroa chemistry, and winter prep errors are colony-fatal. `/api/chat` must keep medication dosing behind explicit human confirmation, and Phase 3 must hard-stop on medication steps.
- **Latency floor is real.** 2–4 s from button-up to voice-out under good BLE/LAN conditions. If the apiary Wi-Fi is marginal, the loop degrades to "record now, answer later" — which is still useful, but the demo fails gracefully and quietly.
- **Whisper on the Mac Studio is a shared resource.** If `mlx-whisper`/whisper.cpp saturates the box, inspection answers stall with everything else. Rate-limit miniapp STT; do not let it queue unbounded.
- **Mentra app is a hard dependency and a moving target.** iOS 27.x certification is unverified; a Mentra app update can break the bridge silently. Pin the tested pair (build 303000422 / app 3.3.0) in docs until re-verified.
- **Photo path still touches Mentra cloud** (signed URLs, ~30 min TTL). Video can avoid it; photos cannot, within today's SDK. If that is unacceptable for a given frame, use video frame extraction offline instead.
- **One glasses, one beekeeper.** This is not multi-user and does not try to be.
- **Battery.** Video at 1080p is the fastest way to find 45 minutes of glasses endurance. Phase 2 defaults to photo + voice, video only on demand.

**Non-goals:**

- Not a general glasses app platform; not controlling other miniapps.
- Not continuous narration/transcription of the whole inspection without operator action.
- Not replacing the BeeTree web UI — it remains the system of record and the dense-information surface.
- Not a medication authority. Not in Phase 1, 2, or 3.
- No productization of the hardware angle (the $449 device cost, distribution) beyond what Phase 3 needs to justify itself.

## How we will know it worked

Numbered, falsifiable, time-boxed to four weeks of real inspections after Phase 1 lands:

1. **Wake-phrase to first spoken word under 4 s ≥ 95% of the time** on LAN, measured from VAD release to TTS onset on captured field audio, not synthesized tests. Fail ⇒ loop is unusable; stop and fix before Phase 2.
1b. **≤ 1 false wake activation per inspection hour** across ≥ 3 hives' worth of ambient recordings, or wake mode ships behind the button.
2. **≥ 90% word accuracy** on whisper transcripts of hive-specific utterances (queens, cells, varroa counts, supplier names) against hand transcription. Fail ⇒ bias the STT vocabulary (custom vocab / prompt) or switch model size.
3. **≥ 80% of saved inspections in Phase 2 require zero edits** to the spoken fields, measured across ≥ 10 inspections. Fail ⇒ the dictation schema is wrong, not the audio.
4. **Zero medication recommendations issued without explicit confirmation.** Audit the Slack mirror; one violation fails this ADR's Phase 3 gate permanently until the prompt/tool layer is fixed and re-audited.
5. **Beekeeper-reported effort:** subjective workload for a full inspection, before vs. after, by the operator (n=1). If it goes up, the loop is wrong no matter what the logs say.

## Open questions for Mark

1. Does the Slack mirror ship with Phase 1 (transcript posted to `#bee-ai-research` on save), or is it opt-in per inspection?
2. What is the confirmation grammar for "save this inspection?" — spoken yes/save, or button press?
3. Phase 3 guided mode: is Claire the pilot user, or a friendly novice? Their failure modes are different.

## References

- `eyewear-receiver/` — photo path, already in repo.
- `~/.hermes/state/glasses-eval-sept2026.md` — hardware selection record.
- BeeTree `server/index.ts` — `/api/chat`, `/api/mentra/*`, `/api/inspections`.
- Mentra Miniapp SDK 0.3.0 / CameraModule (`takePhoto`, `stopVideoRecording` with `uploadUrl`) — verified against installed package, 2026-11-29.