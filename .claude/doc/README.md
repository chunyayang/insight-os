# Decision records

Long-form reasoning behind decisions that the code cannot explain on its own — why a framework
was chosen, why a convention exists, what alternatives were rejected and on what evidence.

**What belongs here:** a decision that outlives the conversation that produced it, that a future
contributor (or session) would otherwise re-litigate from scratch.

**What does not:** how-to guidance (that is a skill in `../skills/`), API contracts (`mock-api-contract`),
task tracking (`TODO.md`), or notes that stop being true once a PR merges. If a document would be
deleted after the work lands, it is a scratch note, not a decision record.

Each document states its status up front — in flight or settled — and is updated when the work it
describes completes, so a stale plan never reads as current fact.

| Document | Status |
|---|---|
| [nuxt-ui-migration.md](nuxt-ui-migration.md) | Settled — started 2026-07-30; PrimeVue fully removed (#82) |
| [echarts-migration.md](echarts-migration.md) | In flight — decided 2026-07-31; PRs 1–3 landed (#86, #90), PRs 4–7 gated on their consuming modules |
| [axios-retirement.md](axios-retirement.md) | Settled 2026-10-01 — landed in #92 |
| [session-teardown.md](session-teardown.md) | Settled 2026-11-27 — #162 |
| [filter-memory-in-pinia.md](filter-memory-in-pinia.md) | Settled 2026-12-02 — page memory (#69) and the AI conversation are Pinia stores; not yet built |
| [theme-ownership.md](theme-ownership.md) | Settled 2026-12-02 — rationale for `colorMode: false` partly reconstructed; revisit with a *System* theme (#170) |
