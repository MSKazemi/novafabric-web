# NovaFabric

> **Open-source, self-hosted replay and evidence infrastructure for AI agents and agentic systems.** Capture an execution as a portable Run Capsule you own, then replay, compare, trace, and verify it.

**Evidence you can replay.** NovaFabric captures AI-agent executions as schema-valid, secret-scanned **NovaFabric Run Capsules** — portable execution-evidence artifacts you own — for replay, structural diff, lineage, provenance, debugging, and audit. A trace is a view of a run; a Run Capsule is an artifact you keep. The same capture layer can also wrap general commands, model runs, notebook cells, and HPC workloads.

Maturity: NovaFabric is pre-1.0; the current release is {{VERSION}} (`pip install novafabric`). The Run Capsule format is documented but **not frozen** (the v1.0 format freeze is a roadmap gate), and server mode, the dashboard, framework adapters, and `intervention` replay are experimental.

If you are looking for a way to **debug agent runs**, **replay an AI-agent execution**, **compare two runs**, or **produce an audit trail for AI agents**, NovaFabric is built for exactly this.

**When NovaFabric is not the answer:** it is not a real-time monitoring or alerting tool, and it does not provide live dashboards of running agents. The unit of value is a portable Run Capsule you own after the fact (sealable with your own key), not a row in a vendor's database during the run. For live tracing and alerting, an LLM-observability platform is the better fit — the two are complementary.

## What this site covers

- [Home](https://novafabric.ai/) — Overview of NovaFabric: replay, evidence, Run Capsules, and the core workflow
- [Documentation](https://novafabric.ai/docs/) — The full documentation tree, generated from the repository's `docs/` directory so it cannot drift: getting started, concepts, CLI reference, Python API, architecture, operations runbooks, tutorials, and governance
- [NovaFabric CLI](https://novafabric.ai/novafabric/) — The `nova` CLI: capture, replay, diff, and verify AI-agent runs; who it is for and what it is not
- [Install](https://novafabric.ai/install/) — `pip install novafabric` (Python 3.12+), then capture, validate, replay and diff a first run
- [Demo](https://novafabric.ai/demo/) — guided tour plus in-browser demos of each primitive: [Run Capsule](https://novafabric.ai/demo/capsule/) (schema check), [replay & diff](https://novafabric.ai/demo/replay/), [lineage](https://novafabric.ai/demo/lineage/), [asset registry](https://novafabric.ai/demo/registry/), [Evidence Bundle](https://novafabric.ai/demo/evidence/) (real Ed25519 verification)
- [Spec](https://novafabric.ai/spec/) — the JSON Schemas (2020-12) an installed CLI validates against; pre-1.0, not frozen
- [Primitives](https://novafabric.ai/primitives/) — The five core building blocks: Asset Registry, Run Capsule, Replay Engine, Lineage Graph, Evidence Bundle (cryptographic sealing / NovaSeal is part of the Evidence Bundle, not a sixth primitive), the two replay modes and three capsule checks, and why NovaFabric is self-hosted and CLI-first
- [Architecture](https://novafabric.ai/architecture/) — How NovaFabric works: capture, seal, replay, diff and audit across six subsystem domains; the Run Capsule format scales to clusters
- [Research](https://novafabric.ai/research/) — Publications and open problems in AI-agent replay, reproducibility, provenance, and evidence infrastructure
- [Paper: NovaFabric: Tamper-Evident, Replayable Evidence for Autonomous AI Agent Runs](https://arxiv.org/abs/2609.12582) — arXiv:2609.12582 (2026): design, threat model and evaluation
- [Technical report: NovaFabric: A Black-Box Recorder for AI Agents with Sealed, Replayable, Diffable and Auditable Runs](https://arxiv.org/abs/2610.34594) — arXiv:2610.34594 (2026): companion technical report on NovaFabric v0.107.0; no new experiments
- [Capsules](https://novafabric.ai/capsules/) — Example Run Capsules read from real capture files: the repository's examples and the demo fixture
- [Changelog](https://novafabric.ai/changelog/) — Version history from v0.1 to current
- [Blog](https://novafabric.ai/blog/) — Technical notes, deep-dives, and release announcements
- [Contact](https://novafabric.ai/contact/) — Get in touch: questions, feedback, collaboration, or contributions

## What problem NovaFabric solves

AI agents are non-deterministic: model weights change, API behavior drifts, and tool calls vary between runs. The run happened, the world changed, and now you need the run again. When an agent fails or is questioned later, there is usually no portable record of what it did — which model call, which tool invocation, which prompt. NovaFabric captures the model calls and tool invocations it can see into a Run Capsule, so the execution can be inspected, replayed against its recorded model responses, compared with another run, and verified after the fact.

## Key documentation pages

- [Getting started](https://novafabric.ai/docs/getting-started/) — install and capture a first run
- [Concepts](https://novafabric.ai/docs/concepts/) — the model behind capsules, replay, and lineage
- [CLI reference](https://novafabric.ai/docs/cli-reference/) — every `nova` command and flag
- [What is a Run Capsule?](https://novafabric.ai/docs/architecture/run-capsule/) — the portable execution-evidence artifact: files, manifest, digests
- [Replay modes](https://novafabric.ai/docs/architecture/replay-modes/) — the two replay modes that re-run the workload, the three capsule checks that execute nothing, and what each reuses
- [Traces vs execution evidence](https://novafabric.ai/blog/traces-vs-execution-evidence/) — what traces leave behind, and what sealing does and does not establish
- [Find where two AI agent runs diverged](https://novafabric.ai/blog/find-where-two-agent-runs-diverged/) — capture two runs, pair their model calls with `nova diff`, and fail CI on any structural change
- [How capture works](https://novafabric.ai/docs/tutorials/how-capture-works/) — zero-code-change hooks and transparent proxies
- [Verify a run for an auditor](https://novafabric.ai/docs/tutorials/prove-a-run-to-an-auditor/) — seal a capsule and verify it offline
- [NovaFabric vs Langfuse](https://novafabric.ai/docs/tutorials/novafabric-vs-langfuse/) — how this differs from LLM-observability platforms
- [Benchmarks](https://novafabric.ai/docs/benchmarks/) — capture overhead, each number with its command and hardware
- [Architecture](https://novafabric.ai/docs/architecture/) — subsystem map and data flow
- [Operations](https://novafabric.ai/docs/ops/server-deployment/) — server deployment, backup/restore, air-gapped install

## How to capture an AI agent run with NovaFabric

NovaFabric wraps any command without code changes. Model calls are captured automatically for Python workloads; for other clients, `nova api-proxy` records them. Capsules are written to `~/.novafabric/capsules/<run-id>/`, and `replay`, `diff` and `validate` accept the run id that `nova capture` prints:

- `nova capture python my_agent.py` — capture a run as a portable Run Capsule (the environment, plus the model calls and tool invocations capture can see)
- `nova replay <run-id> --mode forensic` — a capsule check: read-only inspection that executes nothing; `--mode mocked` re-runs a Python workload and serves the capsule's recorded model responses to supported calls (OpenAI Chat Completions and Responses API, Anthropic messages; sync or async, streamed or not, since v0.105.0) and recorded MCP tool results; other tools run live, and a replay that diverges from the recording fails
- `nova validate <run-id>` — validate a capsule against the Run Capsule JSON schemas
- `nova diff <run-a> <run-b>` — structural comparison of two capsules; `--assert-no-regressions` exits 1 on any structural change
- `nova verify ~/.novafabric/capsules/<run-id>/` — verify a sealed capsule's signature, timestamp and Merkle-log inclusion; needs only the capsule, works offline
- `nova lineage provenance <run-id>` — query causal relationships between runs, assets, and artifacts (also `blast-radius`, `replay-chain`)

Two journeys branch from the Run Capsule: **Capture → Replay → Diff** (what happened, and what changed?) and **Capture → Seal → Verify → Audit** (can I preserve and verify this later?). Sealing is opt-in: a default capture is not signed. `nova seal init` (experimental, since v0.105.0) creates a local, self-asserted signing identity and turns sealing on for that machine; earlier versions configure `novaseal.yaml` by hand.

Capture works via CLI wrapping, an SDK decorator, an API/MCP proxy, and OpenTelemetry GenAI semantic conventions — so agents built on frameworks like LangChain and LlamaIndex, and providers like OpenAI and Anthropic, can be captured without rewriting them. The 11 framework adapters are experimental.

## What a capsule captures

- **Model-call evidence** — model name, prompt, completion, token counts, latency
- **Tool invocations** — MCP exchanges, function calls, shell commands
- **Environment snapshot** — Python version, installed packages, environment variables, secret-scanned
- **Execution spans** — OpenTelemetry-compatible spans for the execution tree
- **Secret-scan record** — built-in, rule-based secret scanning of captured evidence (18 key and token rules in rule pack `gitleaks-core-v0` 0.7.0, since v0.105.0). The record shows what the scan checked and redacted, not that no secret remains: PEM private keys, JWTs and bearer tokens, passwords and connection strings, and Slack, Stripe, Google and Azure keys are among the formats it does not detect ([the full list](https://novafabric.ai/docs/architecture/run-capsule/))
- **Optional seal** — with a key you configure: DSSE signature, optional RFC 3161 timestamp, verifiable offline. A seal shows a record is unchanged since it was signed; it does not show the record is complete or true

## Key concepts

- **Run Capsule** — NovaFabric Run Capsule: a portable execution-evidence artifact you own. A self-contained record of a single AI-agent execution: the model calls and tool invocations captured, environment snapshot, inputs, and outputs
- **Replay Engine** — Two replay modes re-run the workload: `mocked` (re-run a Python workload against recorded model responses on supported API paths and recorded MCP tool results; other tools run live) and experimental `intervention`. Three capsule checks execute nothing: `forensic` (read-only inspection), `exact` (reports whether a byte-exact re-run is possible) and `semantic` (scores how similar the recorded responses are). All are selected with `nova replay --mode`. Remote model calls are not replayed bit-for-bit. Replay fidelity has not been independently evaluated.
- **Lineage Graph** — Track causal relationships between agent runs, assets, and decisions (SQLite today; KuzuDB backend benchmarked to 10M edges)
- **Evidence Bundle** — A signed, self-contained export of a run's evidence (in-toto DSSE attestations, optional RFC 3161 timestamps), verifiable offline with an ed25519 verifier. Built with `nova export-evidence`; signed with your local Ed25519 key. Opt-in capsule sealing (NovaSeal) belongs to this primitive rather than being a sixth one.
- **Asset Registry** — Versioned registry for models, datasets, prompts, and agent configs

## Frequently asked questions

**Q: How do I record what an AI agent or agentic application did?**
A: Wrap it with `nova capture`. NovaFabric records the model calls and tool invocations it can see as a portable Run Capsule — no code changes for Python workloads, `nova api-proxy` for other clients — then lets you inspect, replay, diff, and audit it locally. This is an after-the-fact record, not a live monitoring feed.

**Q: Can I replay an AI-agent run to debug it?**
A: Yes, within limits. The forensic capsule check is read-only inspection and executes nothing. Mocked mode re-runs a Python workload and serves recorded model responses from the capsule. Since v0.105.0 that covers OpenAI Chat Completions and Responses API calls and Anthropic messages, sync or async, streamed or not, plus recorded MCP tool results; a replay that diverges from the recording fails instead of continuing. Other tool calls still run live and may have side effects (in v0.104.0 and earlier only synchronous, non-streaming OpenAI chat completions and Anthropic messages were served, and every tool ran live). NovaFabric does not claim bit-for-bit replay of remote models.

**Q: Is it local-first and open source?**
A: Yes. Capsules live on your machine in an open, human-readable format with no vendor lock-in. NovaFabric is open source (Apache-2.0). It is pre-1.0 — `pip install novafabric`, then capture, replay and diff work today; the format is not yet frozen.

**Q: Does it support compliance and audit use cases?**
A: NovaFabric produces tamper-evident evidence (capsules you seal, signed Evidence Bundles) and supports audit profiles (EU AI Act, NIST, GDPR, SOC 2, NIS2) as experimental workflows. These are evidence workflows, not legal guarantees — regulatory fit requires independent review.

## About

Open source. Local-first by default.

- Repository: https://github.com/MSKazemi/novafabric
- PyPI: https://pypi.org/project/novafabric/
- Maintainer: https://github.com/MSKazemi
- Site: https://novafabric.ai
- Docs: https://novafabric.ai/docs/
- Full documentation as one Markdown file: https://novafabric.ai/llms-full.txt
- Sitemap: https://novafabric.ai/sitemap.xml
