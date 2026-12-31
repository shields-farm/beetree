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

The research collaboration around BeeTree — Jamie Ellis (UGA Bee Program), Brad, and
Mark — has no equivalent front door. Jamie moved from the University of Florida to
the University of Georgia on 2026-06-01, where he is Director of the UGA Bee
Program / Bee Lab and Professor of Entomology, succeeding his former mentor Keith
Delaplane. The Entomology Department Head is Sonia M. Altizer; Jamie's authority
covers the Bee Program, not the department, which matters for who can authorize
what in §5.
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

Scope of the signer matters here. Jamie (Director, UGA Bee Program; Professor of
Entomology) can authorize what concerns the Bee Program — lab data he controls,
students and staff on his projects, and the program's own outputs. Anything that
would bind the Department of Entomology, the college, or UGA's IP/ research
compliance apparatus is not his to grant: that escalates to the Department Head
(Sonia M. Altizer) or the relevant CAES office. The ADR treats Jamie as the
research counterparty, not as the university's signature authority, and any answer
that lands beyond his remit gets escalated rather than assumed.

Until (1)–(4) are answered, Lorenzo ships with the public/ontology corpus only.

### 6. Deployment: separate Hermes instance, Docker on the Mac Studio (v1)

Lorenzo runs as his own Hermes instance — not a second profile on the existing
gateway — packaged as a Docker container and hosted on the Mac Studio
(`marks-mac-studio.tail98610.ts.net`) alongside Buzz and the BeeTree app.

Why a separate *instance* matters even on the same host:

- **Blast radius.** Lorenzo holds research-channel credentials and (eventually)
  Jamie-approved corpus slices. A separate instance means separate gateway,
  separate secrets, separate memory DB — a compromise or a bug in the research
  path cannot read Buzz's product context or Mark's personal agent state,
  and vice versa.
- **Lifecycle independence.** Lorenzo can be redeployed, rolled back, or wiped
  without touching Buzz or the rest of the Studio's services.
- **Cost accounting.** His tokens, compute, and logs are attributable — Jamie's
  question about where artifacts live gets a clean answer.

Why the Mac Studio and not the Intel mini:

- The Intel mini (2014, Haswell i5-4278U) has a documented history of dropping off
  this LAN, and it currently holds a dqlite voter role in the microk8s cluster.
  A collaborator-facing agent on flaky hardware is a worse failure mode than a
  collaborator-facing agent sharing hardware with the rest of the stack.
- The Studio already has the runtime, the backups, the Tailscale path, and the
  uptime. The marginal cost of one more container is close to zero; the marginal
  cost of debugging a 2014 box's NIC is not.
- The Intel mini stays a candidate for later (it is provisioned and cheap), but it
  is a *second* failure domain with a known defect, not a safer one.

What colocation costs, stated plainly:

- **Fault isolation, not host isolation.** If the Studio reboots or its Docker VM
  dies, Lorenzo goes down with Buzz. A separate box would have survived that.
  Accepted for v1: the Studio already carries Buzz and can therefore already take
  the research channel down with it, only now it is honest about it.
- **Data residency is unchanged.** From Jamie's standpoint the Studio and the mini
  are the same answer — both are Mark's house. Moving to the Studio does not weaken
  the governance position, and it does not improve it. If Jamie ever needs the
  corpus somewhere else, that is the VPS/external question, not a mini-vs-Studio
  question.
- **Resource contention.** The Studio's Docker VM must have an explicit CPU/RAM cap
  so a research run cannot starve Buzz or the BeeTree server. Set it in compose;
  do not leave it to the host scheduler.

The separate-instance decision above is unaffected: same host does not mean same
process, same secrets, or same trust boundary.

Operational requirements for the container:

- Docker with `restart: unless-stopped`; healthcheck hitting the gateway.
- Explicit CPU/memory limits in the compose file (see contention above).
- Secrets via env file on the host (`.env`, gitignored, chmod 600) or Docker
  secrets — never baked into the image, never in this repo.
- State (memory DB, research-log working copy) on a mounted volume with backups;
  the container itself stays stateless.
- Egress restricted to what's needed: Slack (Socket Mode, outbound only), the
  model provider API, and GitHub for research-log pushes if that's the chosen home.
  No inbound ports; Socket Mode means no public URL.
- Tailscale on the host for admin access; no direct SSH exposure.

Fallback paths, in order, if the Studio container proves inadequate:
(a) the Intel mini once its network issue is diagnosed and the dqlite question is
settled; (b) a small VPS with the same container profile — a different cost and
data-residency answer that needs Mark's explicit sign-off, not a default.

### 7. Four roles: Buzz, Hoverfly, Lorenzo, Admin

The split is four roles, not two:

1. **Buzz (production)** — the product agent. Customer-facing, guarded, ships in
   the product. Its job is beekeepers, and it should stop being the thing the
   research channel pokes at.
2. **Hoverfly** — a separate instance running the same product behavior (named for
   the hoverfly, the bee mimic: looks like the product, is not the product, and
   must never be mistaken for it) against a seeded/snapshot database (Mark's own
   hives, fixtures — never customer data). It is the "what would the product say
   to this?" oracle and the target for prompt/model iteration before anything
   ships. Explicitly labeled as a sandbox; it never represents itself as
   production and never answers as the system of record.
3. **Lorenzo** — platform/research agent. #bee-ai-research front door. Own
   instance, own creds, no product or personal scope.
4. **Admin** — lives on the main Hermes instance (Mac Studio), distinct
   from all three. This is the operator: deploys Lorenzo and Hoverfly, rotates
   tokens, reads logs, triggers research runs, curates the research log, decides
   what graduates from Hoverfly toward production.

Why Hoverfly rather than poking production:

- Iteration on the product agent currently costs production credibility — a bad
  prompt experiment is visible to whoever is in the channel at the time.
- The research channel needs a *stable* reference for "what does the shipped
  product do with this question" that does not move every time someone edits a
  prompt. An instance pinned to a known revision, then diffed, gives that.
- Production Buzz keeps customer data and customer trust. Research traffic through
  it is a data-hygiene problem waiting to happen.

Rules that keep four agents from becoming noise:

- **Addressed only.** In #bee-ai-research, Hoverfly answers when addressed as
  Hoverfly; Lorenzo answers when addressed as Lorenzo. Neither volunteers
  commentary on the other's answers. Two agents arguing in a channel Jamie reads
  is a failure mode, not a feature.
- **Labels are load-bearing.** Hoverfly's display name and its first line on any
  answer must identify it as a sandbox, non-production. If someone screenshots
  it, the screenshot has to be honest.
- **No customer data in the sandbox.** Seeded from Mark's hives and fixtures; a
  production DB copy is not "a sandbox", it's a leak with a label.
- **One direction of promotion.** Sandbox → production is a reviewed change.
  Production never gets pointed back at research traffic.

Why the admin persona is separate from all of them:

- Admin capability is the highest-privilege thing in this design. Concentrating it
  inside the most internet-adjacent, channel-facing agents maximizes blast radius.
  Keeping it on the main instance, behind Mark's existing trust boundary, means a
  compromise of Lorenzo's or Hoverfly's Slack identity yields zero admin
  capability.
- It keeps an honest audit trail: admin actions (deploys, token rotations, log
  prunes) originate from one known place.

Wiring: the main instance A2A-peers with Lorenzo over the tailnet, the same
pattern already proven with the `tom` peer (claire's Mac mini, bearer auth, A2A
trace via `a2a_call` / persisted contexts). Direction is asymmetric by design:

- **Admin → Lorenzo / Hoverfly:** allowed. Task requests (run this analysis,
  fetch run artifact X, report health) with bearer auth, scoped allowlist of
  actions, every call logged on both sides.
- **Lorenzo / Hoverfly → Admin:** never implicit. They cannot invoke admin
  actions on the main instance; if they need something privileged they ask
  in-channel or via a request artifact, and the admin persona (or Mark) decides.

What this is not: the admin persona is not exposed to Jamie or customers, and not
a general remote-shell. It is the narrow operations plane for the BeeTree agent
stack. If it grows past "operate Lorenzo, Hoverfly, and the research log,"
that's a smell to revisit, not a feature to build.

Naming: the role is called **Admin** and stays that way. It is deliberately the
plainest name in the roster, because unlike the others it names a function rather
than a creature — and because the other three (Buzz the bee, Hoverfly the mimic,
Lorenzo the researcher) already carry the domain flavour. A themed name here would
have to compete with the customer-facing identity, the beekeeper, which is exactly
the collision to avoid.

**Admin has no Slack identity, but it is addressable.** It is not a bot in any
channel, has no @handle, and never speaks in #bee-ai-research or anywhere else. It
is reached two ways, and only two:

- **Mark talks to it** directly, as the operator role inside his own conversation
  with the main instance.
- **Sam (the main instance's agent) talks to it over A2A**, as a peer endpoint with
  a defined capability set — the same mechanism used for the other peers in this
  stack.

It performs deploys, key rotations, log reads and research-log curation; nothing
else. Every action is logged with the caller (Mark or Sam) and the request, so a
privileged change is always attributable to a named principal even though Admin
itself is not a channel participant. Sam acting through Admin is still Mark-scoped
— Sam acts on Mark's behalf — but the log distinguishes who initiated.

### 8. Cost controls: provider-level limits, no extra infrastructure

Lorenzo and Hoverfly each hold their own provider credentials — a separate
Ollama API key and, for Lorenzo only, a separate OpenRouter key — in the
instance's `.env` (gitignored, chmod 600). No keys in the repo, no keys in images.

- **Ollama Cloud — no separate cap.** Current total spend across everything is
  around $111/month against the $300 budget, so a per-agent carve-out would be
  policy theatre: it would restrict a line item that is not a problem yet, and the
  number in it would be invented. Instead: separate API keys per agent (free, and
  the only thing needed for attribution), one shared budget, and a weekly glance
  at `GET https://ollama.com/api/usage?range=30d&group_by=model` to see the trend
  and which agent is driving it. If Lorenzo's share ever becomes a material
  fraction of the total, that is the moment to revisit — not before.

- **OpenRouter — $10/month**, per-key credit limit with a monthly reset. That one
  is provider-enforced and hard: the key returns 402 when spent. Frontier models
  only, escalation only, and on 402 Lorenzo degrades to the Ollama model and says
  so — never errors at a collaborator because the frontier budget ran dry.
- **Hoverfly** gets the Ollama key only. No OpenRouter credential.
- **Instance-side Hermes caps** (per-session/token limits) so a runaway loop stops
  in the container rather than discovering the ceiling by spending it.

**Explicitly rejected: a model gateway/proxy in front of the providers**
(agentgateway or equivalent). It is the only way to get a hard per-agent cap on
Ollama, and it was scoped far enough to prove the cost: a new critical-path
service, a standalone-vs-Kubernetes deployment decision that changes which budget
features exist, and an auth redesign (virtual keys vs OIDC) where keyless and
per-agent dollar caps pull in opposite directions. At two agents and $110/month
that is more machinery than the spend justifies.

Revisit trigger, so this is not a permanent no: a month where total Ollama spend
climbs toward the $300 ceiling, or Lorenzo's attributed share becomes material,
without a corresponding bump in research output. Then the gateway conversation is
earned; the earlier analysis lives in this PR's history rather than in the current
text.

### 9. Memory: one BeetTree workspace, peers per agent, sessions as the sharing unit

Lorenzo, Hoverfly and Admin use the existing self-hosted Honcho stack
(`https://honcho.tail98610.ts.net`) rather than their own memory databases. The
question is what "shared memory" should mean, because Honcho has two mechanisms
and they are not interchangeable.

**Design:**

- **One new workspace, `beetree-research`**, or the existing `beetree` workspace
  extended — decided at build time based on whether product-side memory should be
  visible to the research agent (default: separate, for the same reason the
  instances are separate).
- **Peers inside it:** `mark`, `lorenzo`, `hoverfly`, `admin` as named peers, plus
  collaborator peers only with consent (see the governance note below).
- **Sharing happens in sessions, not by workspace membership.** A workspace is a
  filing cabinet. Knowledge is shared when peers are in the *same session* — a
  multi-peer session derives observations about every participant, and an agent
  peer present in every session accumulates its model of each human across them.
  Two agents in the same workspace but different sessions do NOT automatically
  know each other's conversations. Design accordingly: one session per channel
  thread or per research run, with the relevant peers in it.
- **Agent peers are observers, not users.** An agent peer's own representation
  stays empty; what it knows shows up as `observer=<agent>, observed=<person>`
  collections plus its dialectic. Do not design around a "collective agent memory"
  that does not exist.
- **Scopes are for pull-on-request, not for sharing.** `scope.<name>` mirrors
  member sessions and never speaks; using it requires a workspace/admin key and it
  is a visibility boundary, not a learner. It is not the mechanism for making two
  agents "share what they know."
- **Contradictions are not adjudicated durably.** Honcho's conflict handling is
  the model's judgment at answer time — good behaviour, no audit trail, no human
  gate. That is exactly what the research log in §3 exists to compensate for; the
  log, not the memory system, is the record of what was claimed and by whom.

**Governance note (extends §5):** storing derived representations of Jamie, Brad
and any other collaborator means keeping profile-shaped memory about third parties
on Mark's infrastructure. That is a distinct question from "may Lorenzo read the
data" and needs its own answer: either collaborators are peers with knowledge of
how their words are retained, or they stay out of the workspace and speak through
Mark's peer (losing per-person attribution). Do not let this default silently to
"peers, because it is easier."

**Disaster recovery dependency:** the stack's DR is now three layers — daily
in-cluster `honcho-backup`, daily off-node pull to the Studio and allanon with
weekly restore-and-serve verification, and (as of 2026-12-31) a daily restic
pipeline into iCloud Drive (`honcho-icloud-backup.sh`, repo
`Backups/honcho-restic`, newest 14 dumps, client-side encryption, key in the
Studio login keychain plus a password-manager copy on Mark). Lorenzo's memory
inherits that posture; the residual risk is iCloud-account compromise of the
ciphertext plus key custody, which is acceptable and noted in the runbook.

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
