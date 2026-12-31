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

### 8.0 Deployment placement: agentgateway runs on the microk8s cluster

The gateway is not a compose service on the Studio; it runs as a workload on the
existing microk8s cluster, and Lorenzo/sandbox Buzz reach it over the tailnet /
LAN like any other internal service.

Decision driver: the gateway is shared infrastructure, not part of either agent's
lifecycle. Keeping it off the Studio keeps the Studio a workload host and puts the
policy plane where the rest of the shared services live.

Two ways to run it there, and the choice is not cosmetic:

1. **Standalone binary in a plain Deployment + ConfigMap/Secret.** Preserves
   standalone-mode features — including the per-key **dollar budgets** and
   **`allowedModels`** fields — without the Kubernetes CRD API. Costs: no
   declarative `Agentgateway` CRDs, hand-managed config, no integration with
   cluster-native tooling.
2. **Kubernetes-native deployment (controller/CRDs).** The idiomatic path, but the
   Kubernetes API does **not** carry `budgets` or `allowedModels` (per
   agentgateway docs): you get token-bucket rate limits via local or an external
   rate-limit server, and you lose the dollar-per-key cap and per-key model
   allowlist until/unless upstream adds them.

**Requirement before Lorenzo ships:** verify which mode we get in the cluster and
that the §8 budget mechanics survive it. If mode (1) works, prefer it — it keeps
§8's enforcement semantics intact. If only mode (2) is viable, §8 must be rewritten
around token budgets (approximate dollars, drift on cache handling) and the
OpenRouter cap becomes the only hard dollar wall.

Cluster dependency risks, stated plainly:

- The gateway's availability now inherits the cluster's. The Intel mini's known
  LAN-dropout history and its dqlite-voter role make its rescheduling story worse
  than a normal node: if the cluster loses quorum, the gateway goes with it and
  both agents are blind. Acceptable, with eyes open, because the failure is
  fail-closed and the gateway is stateless (budget counters in memory or in a
  rate-limit store — restarts reset them).
- Deploy with a PodDisruptionBudget-appropriate replica count if the gateway is
  stateless enough to run 2; if the chosen mode keeps state in a single instance,
  one replica and fast restart is the honest answer, not fake HA.
- Secrets (upstream keys) live in a Kubernetes Secret created out-of-band, never
  in the repo, never in a ConfigMap.

### 8. Cost controls: both providers behind one gateway, per-key budgets enforced

Lorenzo gets his own virtual keys — never the upstream provider credentials —
behind an **agentgateway** (agentgateway.dev, the Linux-Foundation AI gateway)
running on the microk8s cluster (see §8.0). Lorenzo and sandbox Buzz both
point their `base_url` at the gateway; the gateway holds the real Ollama and
OpenRouter keys and enforces budgets per key.

Why a gateway rather than per-provider honor systems:

- **Ollama has no per-key spend cap.** Without a gateway, "$100/month" on Ollama
  is a dashboard someone remembers to read. agentgateway's per-key budgets are a
  hard stop: the request is rejected once the window is spent, no human in the
  loop. (Per-key **dollar** budgets are standalone-mode only and need model
  pricing configured to compute realized cost; token budgets work anywhere but
  approximate dollars. Pick one, say which, in the compose config.)
- **Model allowlisting per key.** Lorenzo's virtual key can carry an
  `allowedModels` list that excludes frontier models; the OpenRouter route
  behind the gateway is the only path to them, and it has its own tiny cap.
  Sandbox Buzz has no route to the OpenRouter backend at all.
- **One enforcement point, one audit log.** Token counts, budget rejections, and
  per-key attribution are emitted by the gateway; the admin persona reads that,
  not two provider dashboards with different semantics.
- **Failure behavior is explicit.** Budget exhausted → 429/402 to the agent,
  which degrades to a clear "budget exhausted, ask Mark" answer instead of a
  silent hang or an unbounded bill.

Topology:

```
Studio (containers)                microk8s cluster
┌────────────┐   LAN/tailnet   ┌────────────────┐
│ Lorenzo    │ ───────────────►│  agentgateway  │──► Ollama Cloud (working budget)
│ sandbox    │  virtual keys   │  (virtual keys │──► OpenRouter (frontier, $10/mo cap)
│ Buzz       │                 │   budgets      │    secrets as k8s Secrets
└────────────┘                 │   audit log)   │
                               └────────────────┘
```

Allocation (unchanged in intent, now enforced):

- **Ollama Cloud — $100/month** of the $300 budget, split across Lorenzo and
  sandbox Buzz as separate virtual keys against one upstream key (or the
  upstream key provisioned as a team account if the plan supports it).
- **OpenRouter — $10/month**, frontier models only, escalation-only, its own
  per-key budget at the gateway *and* OpenRouter's own per-key monthly limit as
  a second, independent wall.
- **Instance-side Hermes caps** still set, so a runaway loop stops at the
  container before the gateway even sees the traffic. Gateway is the enforcer,
  Hermes limits are the circuit breaker, provider limits are the backstop.

Known costs of this choice, stated plainly:

- **A new moving part.** agentgateway is one more container that must stay up;
  if it dies, the agents lose provider access entirely. Mitigation: health
  check + `restart: unless-stopped`, and accept it — a dead gateway failing
  closed is preferable to an unmetered one. If it proves flaky in practice, the
  fallback is per-provider budgets on OpenRouter plus soft monitoring on Ollama
  (the previous §8 state), not a shrug.
- **Dollar budgets are estimates.** Token-based caps count what the provider
  reports (cached-token handling differs per provider); dollar caps need correct
  pricing tables for each model route. Expect drift of a few percent; reconcile
  monthly against provider invoices rather than trusting the dashboard to the cent.
- **Streaming is not interruptible mid-flight.** Budgets reject the *next*
  request; they cannot recall tokens already streamed. Enforcement granularity is
  one request.
- **Standalone mode, not Kubernetes.** Per-key budget fields (`budgets`,
  `allowedModels`) do not exist in the Kubernetes API — fine here, but it means
  this config is not portable to a k8s deployment without reworking to rate-limit
  buckets.

Open question carried forward: whether the $100 Ollama carve-out is a hard
reallocation or a soft ceiling. With the gateway in place, a hard ceiling is now
one config line, so the leaning is: set it hard from day one, revisit with a
month of data.

### 8.1 Lorenzo has zero provider credentials; all model traffic goes through the gateway

"Goes through it for everything" is adopted as a hard rule, not a preference:

- **No provider keys in Lorenzo's or sandbox Buzz's environment or config.**
  The only reachable model endpoint is the agentgateway base URL with their
  virtual keys. If a provider key is not held by the gateway, it does not exist
  inside either container.
- **All model traffic means all model traffic**: chat completions, tool/function
  calls, embeddings, reranking, and summarization — for every configured model
  route (Ollama Cloud and OpenRouter). If a future capability needs a model, a
  route is added to the gateway; it does not get introduced as a side-channel.
- **The gateway is the only path that can authenticate upstream.** That is the
  enforcement — not diligence. Budgets and allowlists hold because the agents
  have nothing with which to bypass them.
- **What does not go through the gateway:** A2A traffic (agent-to-agent is not
  LLM traffic), Slack Socket Mode egress, and Tailscale. The gateway governs
  model calls, not the whole network.
- **Degradation behavior is defined, not improvised:** on budget exhaustion
  (429/402) Lorenzo tells the channel the budget is spent and stops; no silent
  retry loops, no fallback to an unbudgeted provider, no borrowing from another
  agent's key.
- **Hardening option, later:** network-level egress rules on the compose network
  so the agent containers cannot reach provider API domains at all, making the
  gateway the only physical path even if a stray key were ever introduced. Not
  required for v1; worth doing once the topology has settled.

### 8.2 Keyless authentication for agents: what it means and what it costs

Requirement: no long-lived provider credentials inside Lorenzo or sandbox Buzz.
Three distinct hops, with different answers per hop:

1. **Agent → gateway (agent authentication).** Solvable properly today via
   `jwtAuth` in strict mode against an issuer's JWKS. Two ways to get there:
   - **A. External IdP (true keyless).** e.g. Keycloak in the cluster (or
     Tailscale workload identity if it is verified to fit — not yet confirmed).
     Agents do a client-credentials grant, get short-lived JWTs, gateway verifies
     via JWKS. Nothing static on the agents. Cost: a new critical-path dependency
     (the IdP) on the auth path of both agents, plus JWKS reachability from the
     gateway.
   - **B. Short-lived virtual keys (recommended v1).** The gateway issues
     short-lived virtual keys to agents via a bootstrap credential or sidecar
     minting process; agents never hold a static provider key — only an
     auto-rotated gateway credential. Keeps per-key dollar budgets and
     `allowedModels` fully intact, no new always-on service. Weaker than A on
     paper (a bootstrap secret exists somewhere) and far stronger in practice
     than static keys sitting in env files.

2. **Gateway → provider (provider authentication).** Not keyless, and not
   fixable in our stack: Ollama Cloud and OpenRouter do not do workload identity
   federation. The provider keys live in a Kubernetes Secret, held only by the
   gateway. Agents cannot use them; that is the point of §8.1.

3. **Enforcement accounting.** Dollar budgets attach to keys/tokens, not to JWT
   subjects. Under option A, per-agent dollar enforcement degrades to: token-bucket
   rate limits keyed on JWT claims, the OpenRouter account-level $10 cap, and
   after-the-fact reconciliation. Under option B, per-key dollar budgets keep
   working unchanged.

Recommendation: **B for v1, A as a follow-up** once the cluster/IdP story is
settled. Either satisfies "agents hold no static provider credentials"; only A is
strictly "no static credentials of any kind," and it buys that with an extra
always-on service on the auth path.

Open verifications before either lands:
- Whether microk8s exposes a usable in-cluster issuer, or whether Keycloak (or
  equivalent) must be deployed.
- Whether claims-keyed token buckets behave as needed in the chosen gateway mode
  (standalone vs k8s — see §8.0; this interacts with the same decision).
- Where the bootstrap credential for option B lives (cluster Secret, mounted at
  pod start, never in the agent image or repo).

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
