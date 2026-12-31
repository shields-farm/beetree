# ADR-002: Lorenzo — a platform research agent as the #bee-ai-research front door

- Status: Proposed
- Date: 2026-12-31
- Deciders: Mark Shields
- Repo: `shields-farm/beetree`

## Context

BeeTree today has one agent in the wild: **Buzz**, the product assistant. `/api/chat`
runs an agentic loop over hive-domain tools, and `integrations/slack/` bridges it into
Slack over Socket Mode. Buzz exists to answer a beekeeper's question about a hive,
ideally at 2am, with guarded, product-appropriate output.

The research collaboration around BeeTree — Jamie Ellis (University of Florida,
honey bee research and extension), Brad, and Mark — has no equivalent front door.
What actually happens today:

- Substantive findings from novel research (e.g. bee genome / varroa protein
  pattern-matching work) are shared by hand, person to person.
- Collaborators ask Mark to reproduce results. Brad has asked for the prompts.
- The channel (#bee-ai-research) accumulates discussion but no durable, rerunnable
  artifact of what was actually tried.

The ask that surfaced: "isn't the obvious fix a shared agent?" Partly. The
reproducibility gap Brad surfaced is not a knowledge-access problem, it is a
provenance problem. An agent that answers in Slack fixes access; it does not by
itself produce anything Brad can rerun. This ADR decides the shape that solves both.

Two constraints shape everything below:

1. **Unpublished data.** Anything touching Jamie's lab — varroa genomic work,
   unpublished analyses — cannot flow into an agent whose memory, logs, or
   credentials live on Mark's personal setup without Jamie's explicit sign-off on
   where it lands and who can read it. Default is out until he says in.
2. **Buzz is not that agent.** Buzz is customer-facing product surface. Giving it a
   research persona (or research permissions) conflates two risk profiles and two
   audiences. The split is the decision, not an implementation detail.

## Decision

Stand up a second, distinct agent: **Lorenzo** (named for L. L. Langstroth). Lorenzo
is the BeeTree *platform* agent: the research front door for #bee-ai-research and
the place reproducible research artifacts come from. Buzz remains the *product*
agent. They share a corpus; they share nothing else.

### 1. Two agents, one corpus, one-way flow

| | Buzz (product) | Lorenzo (platform) |
|---|---|---|
| Audience | Beekeepers (customers) | Mark, Jamie, Brad, invited researchers |
| Venue | Product app, glasses, Slack bridge | #bee-ai-research (Slack Connect) |
| Risk of a bad answer | Someone acts on bad hive advice | Embarrassment, wasted cycles |
| Output style | Guarded, conservative, cited | Open, cited, exploratory, logged |
| Memory | Product session scope | Channel scope only |
| Credentials | `server/.env` + product DB | Own Slack app/tokens, no customer/hive DB access |
| Release cadence | Slow, reviewed | Fast, iterative |

Graduation is one-way: an answer shape proven by Lorenzo MAY be promoted into
Buzz's guarded playbooks after review. Nothing flows from Buzz back into the
research log as evidence, and Lorenzo never speaks as the product.

### 2. Lorenzo is the front door, not the filing cabinet

Anyone in #bee-ai-research can ask Lorenzo. Channel membership is the access
control (same model as the existing bridge; there is no per-user allowlist).
Lorenzo answers from the BeeTree ontology and approved corpus with citations,
and "I don't know" is a valid answer.

What Lorenzo does **not** get:

- No access to customer hive data, product DB, or Buzz's tool surface.
- No ability to invite users, change channel settings, or DM outside the channel.
- No ingestion of unpublished lab data until Jamie approves corpus scope in writing.
- No personal memory of Mark, Claire, or anyone in the channel. Channel-scoped only.

### 3. Reproducibility is a hard requirement, not a feature

Every substantive Lorenzo run MUST emit a reproducible artifact into a research log:

- exact prompt(s) and follow-ups
- model id + parameters
- corpus snapshot identifier (ontology version / commit)
- timestamp and requesting user
- full output

Proposed home: `docs/research-log/` in this repo (or a sibling private repo if
volume or sensitivity warrants — open question, see below). Brad reproduces by
checking out the snapshot and rerunning; he does not need Mark's machine.

Non-substantive chatter (channel Q&A, clarifications) is not logged. The test for
"substantive": would a collaborator want to rerun this? If yes, log it.

### 4. Identity and naming

- Slack app: **Lorenzo** (display name and `@Lorenzo`), distinct from the BeeTree
  product app. Own app-level and bot tokens, stored as `INTEGRATIONS/…` secrets
  alongside the existing bridge's `.env`, never committed.
- Persona: research colleague register. Terse, cites sources, states uncertainty,
  never performs product marketing. Buzz stays warm and product-voice; Lorenzo is
  the senior colleague in the lab.
- Implementation: fork of `integrations/slack/` into `integrations/lorenzo/` with
  (a) channel allowlist set to #bee-ai-research, (b) a research persona system
  prompt, (c) the run-logger from §3, (d) no product tools. Shared code stays in
  the bridge; Lorenzo consumes it, it does not fork Buzz's behavior.

### 5. Governance before data, not after

Before Lorenzo touches anything beyond public/ontology material, Jamie must answer
in writing (can be a Slack message from him, captured in the repo):

1. Corpus scope — what Lorenzo may read (ontology, Academy transcripts, public
   literature, and which unpublished artifacts, if any).
2. Artifact location and read access — who can see the research log.
3. Attribution and IP — how shared outputs are credited and owned.
4. Egress — whether outputs may leave the channel/repo at all (e.g. papers,
   preprints, external pre-reads).

Until (1)–(4) are answered, Lorenzo ships with the public/ontology corpus only.

### 6. Deployment: separate Hermes instance, Docker on the Intel mini

Lorenzo runs as his own Hermes instance — not a profile on the Mac Studio — packaged
as a Docker container and hosted on the 2014 Intel Mac mini (Ubuntu 24.04,
Haswell i5-4278U, x86_64).

Why a separate instance and not a profile on the Mac Studio:

- **Blast radius.** Lorenzo holds research-channel credentials and (eventually)
  Jamie-approved corpus slices. A separate instance means separate gateway,
  separate secrets, separate memory DB — a compromise or a bug in the research
  path cannot read Buzz's product context or Mark's personal agent state,
  and vice versa.
- **Lifecycle independence.** Lorenzo can be redeployed, rolled back, or wiped
  without touching Buzz or the Mac Studio's other services.
- **Cost accounting.** His tokens, compute, and logs are attributable — Jamie's
  question about where artifacts live gets a clean answer.

Why the Intel mini is a candidate, and what disqualifies it:

- It is already provisioned (Ubuntu 24.04 bare metal) and otherwise underused.
- It is x86_64, so the image must build for `linux/amd64` — fine, but not the same
  arch as the rest of the fleet; do not assume ARM images pull cleanly.
- **Known issue:** this box previously showed intermittent network drops on this
  LAN (suspect cable/port/NIC), and it currently serves as a dqlite voter in the
  microk8s cluster. Before Lorenzo lands there: (a) the network flakiness needs
  diagnosing or the instance will flap mid-research; (b) taking it out of the
  cluster or keeping it in is a separate cluster decision — colocating Lorenzo
  with the voter role is acceptable only if resource headroom and the network fix
  hold up.
- The M4 mini is off the table (Claire's machine). The Mac Studio stays the
  production home of Buzz and the BeeTree app.

Operational requirements for the container:

- Docker with `restart: unless-stopped`; healthcheck hitting the gateway.
- Secrets via env file on the host (`.env`, gitignored, chmod 600) or Docker
  secrets — never baked into the image, never in this repo.
- State (memory DB, research-log working copy) on a mounted volume with backups;
  the container itself stays stateless.
- Egress restricted to what's needed: Slack (Socket Mode, outbound only), the
  model provider API, and GitHub for research-log pushes if that's the chosen home.
  No inbound ports; Socket Mode means no public URL.
- Tailscale on the host for admin access; no direct SSH exposure.

Fallback if the Intel mini fails the network/reliability check: a small VPS with
the same container profile. That is a different cost and data-residency answer
and needs Mark's explicit sign-off, not a default.

### 7. Three planes, not two: the admin persona lives on the main instance

The split is three roles, not two:

1. **Buzz** — product agent. Customer-facing, guarded, ships in the product.
2. **Lorenzo** — platform/research agent. #bee-ai-research front door. Own
   instance, own creds, no product or personal scope.
3. **Admin persona** — lives on the main Hermes instance (Mac Studio), distinct
   from both. This is the operator: deploys Lorenzo, rotates his tokens, reads his
   logs, triggers research runs, curates the research log, decides what graduates
   toward Buzz. Never speaks in #bee-ai-research as Lorenzo, never acts as Buzz.

Why separate from Lorenzo rather than "just give Lorenzo admin rights":

- Admin capability is the highest-privilege thing in this design. Concentrating it
  inside the most internet-adjacent, channel-facing agent maximizes blast radius.
  Keeping it on the main instance, behind Mark's existing trust boundary, means a
  compromise of Lorenzo's Slack identity yields zero admin capability.
- It keeps an honest audit trail: admin actions (deploys, token rotations, log
  prunes) originate from one known place.

Wiring: the main instance A2A-peers with Lorenzo over the tailnet, the same
pattern already proven with the `tom` peer (claire's Mac mini, bearer auth, A2A
trace via `a2a_call` / persisted contexts). Direction is asymmetric by design:

- **Admin → Lorenzo:** allowed. Task requests (run this analysis, rotate nothing,
  fetch run artifact X, report health) with bearer auth, scoped allowlist of
  actions, every call logged on both sides.
- **Lorenzo → Admin:** never implicit. Lorenzo cannot invoke admin actions on the
  main instance; if he needs something privileged he asks in-channel or via a
  request artifact, and the admin persona (or Mark) decides.

What this is not: it is not a third agent persona exposed to Jamie or customers,
and not a general remote-shell. It is the narrow operations plane for the
BeeTree agent stack. If it grows past "operate Lorenzo and the research log,"
that's a smell to revisit, not a feature to build.

Open sub-question: whether the admin persona is a separate named identity in
Mark's own Slack experience (e.g. an `@beeops`-style ops voice) or simply the
operator mode of the main instance he already talks to. Leaning: same instance,
same voice, distinct capability set and log — naming it for Ops' sake adds a
third thing to keep consistent without buying isolation that the instance
boundary already provides.

## Alternatives considered

- **One shared agent (Buzz everywhere).** Rejected: conflates customer-facing risk
  with research exploration; no clean place to hang the reproducibility requirement;
  a mistake in a research answer becomes a product bug report.
- **Status quo + prompt sharing by hand.** Rejected: this is the failure mode Brad
  already hit. Doesn't version, doesn't scale past two people, rots immediately.
- **Commercial hosted research-agent platform.** Rejected for now: data-governance
  story for unpublished lab work is unsolved, and the cost/benefit is bad at this
  volume. Revisit if Jamie wants external hosting.
- **Archive-only bot (index channel, no Q&A).** Rejected: solves recall, not the
  front-door problem, and doesn't produce rerunnable artifacts.

## Consequences

- Two Slack apps to maintain and two identities to keep straight; the naming split
  (Buzz vs Lorenzo) is load-bearing and must be documented in the channel topic.
- The research log becomes a curated artifact — someone must prune it or it fills
  with noise. Owner: Mark initially.
- Lorenzo's answers are only as good as the corpus; citation coverage becomes a
  quality bar we can actually audit.
- If Jamie declines to approve any corpus expansion, Lorenzo still delivers value
  on the public corpus — the ADR holds either way.

## Open questions

1. Research log home: `docs/research-log/` in this repo vs. sibling private repo
   (`shields-farm/beetree-research-log`). Leaning sibling repo to keep this repo
   product-shaped; decide with Jamie.
2. Compute and model for Lorenzo: default to the same backend as `/api/chat`, or a
   stronger reasoning tier given research stakes? Cost cap per month? (Deployment
   target decided — §6 — so this is now a model choice, not a host choice.)
3. Does Lorenzo get write access to the KG/ontology (propose additions), or
   strictly read?
4. Does Lorenzo ever speak to customers? (Default: no, categorically.)

## Implementation sketch

1. `integrations/lorenzo/` — fork of the Slack bridge: own manifest, own tokens,
   channel allowlist = #bee-ai-research, research persona, run-logger.
2. `docs/research-log/` (or sibling repo) — schema: `{run_id, ts, user, model,
   corpus_rev, prompt, output, citations}` as JSONL + content-addressed artifacts.
3. ADR amendment (or this doc's Status flip to Accepted) after Jamie answers the
   governance questions in §5.
4. One-page channel doc pinned in #bee-ai-research: what Lorenzo is, what he won't
   do, how to reproduce a run.

Nothing in this ADR authorizes touching Jamie's unpublished data. That gate is §5,
and it stays shut until he opens it.
