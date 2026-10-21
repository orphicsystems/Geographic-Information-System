# Current status index

Latest local continuation: all R01–R12 packages refitted for the commercial mandate; [semantic review](../qualification/continuation-20261021/semantic-review.md) fixed export-byte binding and successor scope. The subsequent [complete pinned run](../qualification/continuation-20261021/semantic-full/checks.json) passed 849 Python, 1033 Node and 109 Rust tests plus all build/typecheck stages. Nine additional governance checks validate the documentation refit. This is local evidence only; package acceptance and release NO-GO remain unchanged.

Current governing direction: [commercial data-vendor refit](../adr/20261021-canonical-data-vendor.md), [full capability inventory/mapping](../vendor-refit.md). The continuation preserves `d8f30c4`; its complete pinned CPU run passed 844 Python, 1030 Node and 109 Rust tests plus all build/typecheck stages ([receipt](../qualification/continuation-20261021/d8f30c4-full/checks.json)). The final integrated cold-recovery and industrial-data-release tree passed all nine stages: 849 Python, 1033 Node and 109 Rust tests ([final receipt](../qualification/continuation-20261021/final-full/checks.json)). No hosted CI, deployment or genuine three-function release is implied. All acceptance ledgers remain unchanged.

Local execution continuation (21 October 2026): [integration evidence](../qualification/integration-20261021/README.md). This later local integration keeps release NO-GO and all task/D1 acceptance ledgers unchanged. The branch and counts below remain historical checkpoint information, not the current local branch.

This is the current status index for World Logistics System. Older qualification reports are checkpoints. Their counts belong to the checkpoint that wrote them.

The older checkpoint machine-readable binding is [current.json](current.json); the current local continuation is bound by [its final receipt](../qualification/continuation-20261021/final-full/checks.json). Release decision: **NO-GO**.

## Branch and commits

- Branch: `cursor/tradewind-profile-status-c7b8`
- Base: `main` at `b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81` (merge of PR #1)
- Qualified implementation checkpoint named by the handover: `13207eb4a8481f0f1e8c991a51725c252c7f15bd`
- Frozen source manifest for that checkpoint: `sha256:05f0db41f1d8e907f2c4029fcbf508cb99729b2d53a95ef468950d6761ec4fc7` (839 files; 818 Python, 1022 Node, 108 Rust in [the review-time verification](../qualification/review-time/verification.json))
- Handover branch `codex/project-work-order-2026-10-20` is referenced and is not modified by this work
- Nothing in this index is a CI result

## Pilot

The Chairman of Notation Systems decided on 20 October 2026 that the TRADEWIND pilot is polyethylene, HS 3901, for imports into Canada. That decision is not an audit inference. The versioned profiles are `contracts/materials/product-profiles.v1.json`. The active profile is `tradewind-polyethylene`. Retained HS H6:390210 captures and outputs stay on `polypropylene-historical`.

An HS heading or subheading is not proof of a resin grade or of supplier stock.

## Ledgers

Owning ledgers at this reading: 48 base tasks (3 pass, 42 partial, 3 not-run), 24 follow-up passes, 32 MapLibre tasks (27 partial, 5 not-enabled). **27 of 104** recorded passes. All **32** D1 sections remain open.

T02 and T03 keep historical status `pass` and are marked for re-review in `docs/task-ledger.json`. The T02 pass is not current licensing clearance. The T03 pass is not acceptance of the polyethylene pilot.

The release-gate checkpoint `docs/qualification/current/release-gate.json` has **83 open** and **33 pass** gates (116 rows) for source `sha256:05f0db41…`. That file is a checkpoint.

## Continuation file

`tasks/continuation-state.json` no longer calls `b0b4f81` the implementation checkpoint, and it no longer calls the merged PR #1 work an unmerged draft. The previous draft label is kept as `historicalStatus`. Lease expiry, `active_run`, `automatic_task_id`, and `automatic_schedule` were not changed. The verification counts inside that file (408 Python, 286 Node, 70 Rust) are an older checkpoint.

## Checkpoints

[docs/qualification/report.md](../qualification/report.md) is a checkpoint. The README points at this index. The report's 464/284/246 and 437/251/228 figures stay in that file as historical checkpoint figures.

Other checkpoint paths are listed in `current.json`.

## Local runs

`localRuns` in `current.json` records local commands. They are not CI.

On commit `a0361af5b413e00e9a5def61672f244f0722a9c6`, system Python 3.12.3, without the hashed requirements installed:

- Focused profile, governance, normalizer, order-audit, source-review, source-retry, and rights tests: 62 passed, 0 failed.
- `tests/test_*.py`: 628 passed, 93 failed, 111 errors in 17.51s.

The same wide command was then run on Python 3.12.14 after `uv pip install --require-hashes -r requirements.hashed.lock` (scipy 1.16.3, pypdf 6.21.1, numpy 2.4.3, pytest 8.4.2), with Node v24.19.0 whose digest matches the FrameMapper receipt, and with `cargo build --locked -p wls-geospatial-worker`. Locks and pins were not changed. The rebuilt FrameMapper bundle matched the committed digest.

- Main `b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81`: **818 passed, 0 failed, 0 errors** in 87.35s.
- PR head `07c27659a509ca63c88aa61c00db2044a24504dc`: **833 passed, 0 failed, 0 errors** in 87.05s.

The set of failing test ids is empty on both. No test that passed on main failed on the PR head. Fifteen tests are new on the PR head and passed. The earlier 93 failures and 111 errors do not reproduce once those pinned tools are present.

## Records re-checked against the files

- `adapters/framemapper/LICENSE` heading is GNU GPL version 3, dated 29 June 2007. A later note called that text AGPL. The Affero words are GPL section 13. The classification stays GPL-3.0.
- `docs/reference-inventory/planned-manifest.json` names FrameMapper, NCP and Recompiler under `github.com/notationsystems` repositories. That is the documented origin. Ownership confirmation is an owner decision.
- `adapters/vendor/ledger` and `adapters/vendor/data-intake/vendor/scout-retrieval-agent` have no LICENSE, COPYING, or NOTICE file.
- `python/wls/ncp.py` `OPERATIONS` has 23 entries. The integration-gates count of 14 and the qualification report's count of 17 are earlier subsets that are still inside those 23. Eight optional scientific operations remain in `python/wls/scientific_worker.py`.
- `docs/architecture.md` no longer presents `602b3ea912b298a6e2216b7c1592d4c1ff5755ea` as current main. That commit is an ancestor. The base is `b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81`.
- The Seaway privacy-policy link in `docs/source-packs.md` is labeled privacy policy. Reuse terms stay UNVERIFIED.
- `tasks/continuation.md` keeps the draft's statement that its text/ZIP operation left PDF disabled. `pypdf==6.21.1` is pinned in both lock files.
- `docs/operations.md` installs Python from `requirements.hashed.lock` with `--require-hashes`, matching the private qualification workflow. `requirements.lock` is the unhashed list.
- `origin/codex/bounded-attachment-draft` (`dd38f000707e068369de430ddb688f34b951121c`) has the same tree as main. The continuation state file still names that branch. Lease and schedule fields were not edited. The note is in the lease proposal.

## Current commercial execution packages

The [R01–R12 package ledger](../commercial-execution-packages.md) and [machine-readable counterpart](../commercial-execution-packages.json) define current scope, dependencies, deliverables, acceptance tests, existing evidence, new work and remaining acceptance for every package. No package is complete. R07’s reported failed two-client check remains unresolved; earlier checkpoint passes do not retest that scenario.

## Historical package summary (retained checkpoint)

| Package | Status | Still open |
|---|---|---|
| R01 | partial | Genuine polyethylene dossier, drilldown, and replay |
| R02 | partial | Root licence, AGPL and unlicensed ownership |
| R03 | partial | Seaway reuse terms and Comtrade redistribution, both UNVERIFIED |
| R04 | open | Independent CI |
| R05 | partial | Owner actions in the lease proposal; settings were not changed |
| R06 | partial | Node tests, Rust tests, and tools/qualify.py were not run |
| R07 | open | Shared review-time draft, which is not in this tree |
| R08 | open | Three genuine investigations |
| R09 | open | 32 D1 sections |
| R10 | open | Production storage, security, and recovery |
| R11 | open | Named assistive technology and supported hosts |
| R12 | open | Release decision remains NO-GO |

`clients-07`, the handover's uncommitted walkthrough failure, is not in this tree and is not recorded as a pass.
