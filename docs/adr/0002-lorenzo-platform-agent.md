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

### 7. Four roles: product Buzz, sandbox Buzz, Lorenzo, admin

The split is four roles, not two:

1. **Buzz (production)** — the product agent. Customer-facing, guarded, ships in
   the product. Its job is beekeepers, and it should stop being the thing the
   research channel pokes at.
2. **Buzz (sandbox)** — a separate instance running the same product behavior
   against a seeded/snapshot database (Mark's own hives, fixtures — never customer
   data), used as the "what would the product say to this?" oracle and as the
   target for prompt/model iteration before anything ships. Explicitly labeled
   sandbox; it never represents itself as production and never answers as the
   system of record.
3. **Lorenzo** — platform/research agent. #bee-ai-research front door. Own
   instance, own creds, no product or personal scope.
4. **Admin persona** — lives on the main Hermes instance (Mac Studio), distinct
   from all three. This is the operator: deploys Lorenzo and sandbox Buzz, rotates
   tokens, reads logs, triggers research runs, curates the research log, decides
   what graduates from sandbox toward production.

Why a second Buzz rather than poking production:

- Iteration on the product agent currently costs production credibility — a bad
  prompt experiment is visible to whoever is in the channel at the time.
- The research channel needs a *stable* reference for "what does the shipped
  product do with this question" that does not move every time someone edits a
  prompt. A sandbox that gets pinned to a known revision, then diffed, gives that.
- Production Buzz keeps customer data and customer trust. Research traffic through
  it is a data-hygiene problem waiting to happen.

Rules that keep four agents from becoming noise:

- **Addressed only.** In #bee-ai-research, sandbox Buzz answers when addressed as
  sandbox Buzz; Lorenzo answers when addressed as Lorenzo. Neither volunteers
  commentary on the other's answers. Two agents arguing in a channel Jamie reads
  is a failure mode, not a feature.
- **Labels are load-bearing.** Sandbox Buzz's display name and its first line on
  any answer must identify it as sandbox, non-production. If someone screenshots
  it, the screenshot has to be honest.
- **No customer data in the sandbox.** Seeded from Mark's hives and fixtures; a
  production DB copy is not "a sandbox", it's a leak with a label.
- **One direction of promotion.** Sandbox → production is a reviewed change.
  Production never gets pointed back at research traffic.

Why the admin persona is separate from all of them:

- Admin capability is the highest-privilege thing in this design. Concentrating it
  inside the most internet-adjacent, channel-facing agents maximizes blast radius.
  Keeping it on the main instance, behind Mark's existing trust boundary, means a
  compromise of Lorenzo's or sandbox Buzz's Slack identity yields zero admin
  capability.
- It keeps an honest audit trail: admin actions (deploys, token rotations, log
  prunes) originate from one known place.

Wiring: the main instance A2A-peers with Lorenzo over the tailnet, the same
pattern already proven with the `tom` peer (claire's Mac mini, bearer auth, A2A
trace via `a2a_call` / persisted contexts). Direction is asymmetric by design:

- **Admin → Lorenzo / sandbox Buzz:** allowed. Task requests (run this analysis,
  fetch run artifact X, report health) with bearer auth, scoped allowlist of
  actions, every call logged on both sides.
- **Lorenzo / sandbox Buzz → Admin:** never implicit. They cannot invoke admin
  actions on the main instance; if they need something privileged they ask
  in-channel or via a request artifact, and the admin persona (or Mark) decides.

What this is not: the admin persona is not exposed to Jamie or customers, and not
a general remote-shell. It is the narrow operations plane for the BeeTree agent
stack. If it grows past "operate Lorenzo, sandbox Buzz, and the research log,"
that's a smell to revisit, not a feature to build.

Open sub-question: whether the admin persona is a separate named identity in
Mark's own Slack experience (e.g. an `@beeops`-style ops voice) or simply the
operator mode of the main instance he already talks to. Leaning: same instance,
same voice, distinct capability set and log — naming it for Ops' sake adds a
fourth thing to keep consistent without buying isolation that the instance
boundary already provides.

### 8. Cost controls: two providers, two keys, two different enforcement stories

Lorenzo gets his own credentials per provider — not shared keys — so spend is
attributable to him and a cap on him cannot starve anyone else. The same applies
to sandbox Buzz: his own Ollama key, drawing from the same $100 carve-out, tracked
per key. Sandbox Buzz gets no OpenRouter frontier key of its own — escalation
budget is Lorenzo's, and sandbox experiments that need a frontier model go through
the admin persona so the spend stays visible.

**Ollama Cloud — the working budget.** $100/month carved out of the existing $300
monthly Ollama budget. Preference order for the mechanism:

1. An Ollama Cloud team/account of his own with its own credits, if the plan
   supports it — cleanest separation, provider-enforced by balance.
2. Otherwise a dedicated API key on Mark's account, with monitoring via
   `GET https://ollama.com/api/usage?range=7d&group_by=model` and
   `GET https://ollama.com/api/balance`. Ollama does not offer an OpenRouter-style
   per-key spend cap, so enforcement here is **monitoring, not blocking**: the
   admin persona checks weekly, reports spend against the $25/week checkpoint, and
   flags at 60% of the monthly allowance.

**OpenRouter — escalation only, $10/month.** A dedicated key with a per-key credit
limit and monthly reset. That cap is provider-enforced: when it is exhausted the
key returns 402 and stops. Requirements:

- The key is used **only** for frontier models, and only on escalation — a case
  where an Ollama-hosted model has demonstrably failed (repeated wrong answer,
  citation miss, reasoning breakdown), not as the default route for hard-looking
  prompts. Escalation triggers need to be written down, or the budget silently
  becomes the default.
- On 402, Lorenzo degrades to the local/Ollama model and says he did — he must not
  error out on a collaborator because the frontier budget ran dry.
- Scale honesty: at current frontier list prices, a long-context run (assumption:
  ~100k input tokens, a few thousand out) costs on the order of tens of cents, so
  $10 is a handful of runs per month — roughly 10–30 depending on context size.
  That is an escalation budget, not a working budget. If Lorenzo needs more than
  that regularly, the correct answer is a corpus/model fix, not a bigger cap.

**Instance-side cap as well.** Hermes's own per-session/token limits get set on the
Lorenzo instance so a runaway loop stops at the container before it reaches a
provider cap. Provider caps are the backstop, not the control.

**Attribution and reporting.** Per-key usage on both providers; the admin persona
reconciles both weekly and logs the numbers with the research log. Jamie-facing
reports do not need dollar figures, but Mark should be able to answer "what did
Lorenzo cost this month" from the provider APIs rather than reconstruction.

Open question: whether the $100 Ollama carve-out is a hard reallocation (reducing
what Mark's own agents can spend) or a soft ceiling with a warning. Leaning soft
until there is a month of real usage data — a hard split before measuring would be
an arbitrary number with a policy wrapper.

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
