# Local execution evidence — 21 October 2026

**Release: NO-GO.** Worktree `/workspace/wls-integration`, branch
`codex/local-integration-20261021`. The original worktree stayed clean at
`8b457fb9dcf700043214859398bfb5ab898be3b4` on branch `work`.

Repository ID **1424870323** was checked through the authorized GitHub read API
and resolves to private `orphicsystems/World-Logistics-System`. Live main and all
nine PR heads were read twice and remained unchanged. See repository.json.
PRs 6–13 were integrated locally; PR14 was inspected and excluded. Local merges
preserve exact original ancestry. Nothing was pushed or published.

## Results and scope

- Pinned CPU environment: Python **3.12.14**, Node **24.19.0**, Rust **1.90.0**,
  Linux x86_64. No GPU test or Windows qualification.
- Reviewed source/input manifest:
  `sha256:65903baabcf9e85b81830721b817426c8bfc9331122a53bf7a9c14cd4dbee2e5`
  (875 files). `../source-manifest.json` lists every fingerprint.
- Initial integration: **785 passed, 27 failed, 30 errors** in Python due to PR11's
  unregistered worker dispatch invalidating native source pins. Initial receipts
  are preserved. The final implementation restores the original worker bytes,
  rather than refreshing or bypassing the trusted native policies.
- Corrected Python run: **844 passed**. Combined-read focused tests: **3 passed**.
  Broad Node run: **1,029 passed, 1 failed** (stale tool-count assertion).
  Corrected focused Node run: **11 passed**. Rust: **109 passed**; final typecheck,
  map and native builds passed. No single all-green full-suite run on the final
  manifest is claimed. final-checks.json binds the two changed TS/test files and
  records every result; the broad and final source manifests are both retained.
- Fresh source-only local installation: passed from hashed Python and npm offline
  caches; **219 upstream identities** checked. Fresh-copy typecheck found a PR7 nullable-array error; the local correction
  uses an explicitly typed non-null selection. Focused Python tests passed **15/15**. This is the same host, not independent CI.
- Independent CPU workflow configuration is local and manual-only; it has no
  artifact upload or deployment step. No hosted execution is claimed. The read API
  returned no PR-triggered workflow runs on main or any exact PR head; its query
  is first-page/PR-event limited, so this is not proof about every possible run.

## Execution-order disposition

| Stage | Disposition |
| --- | --- |
| 1. Reconcile and validate | Non-Windows local integration and regression evidence; see reconciliation.md and final receipts. |
| 2. Genuine collection to decision | Blocked by qualified source/admission inputs. workflow-preflight.json preserves each product's missingness. No fictional admission, PE vintage, amendment pair or genuine replay. |
| 3. Independent CI, installation, production | Local CI/install configuration and tests prepared; existing native Ledger access/recovery regression retained. Independent runner and production storage/authentication/restore remain blocked. See production-readiness.json. |
| 4. Rights | Fingerprinted documentary inventory and bounded source-term findings recorded. Owner/legal grants and distribution choices remain unresolved. |
| 5. Evaluation | Executable deterministic harness, explicit paired baseline and arithmetic tests. Actual input is empty; all human outcome metrics remain unavailable. |

The three charters, Canada polyethylene/PP separation, eleven-tag bounded backend,
paging, retained science/packets and browser/native clients remain in scope. PR7
is display matching, PR11 has no newly registered canonical operation, and PR12
is not a completed unified UI. No unverified LANE_MAPPING mandate was adopted.
The owning 104-task ledgers and 32 D1 sections were not changed or closed.

See blockers.md for exact next inputs. Approval of an exact destination and final
content is required before publishing this branch or evidence; no publication
attempt or denial occurred. Nothing was uploaded, deployed, sent to third parties,
or configured with new credentials. Existing GPU and extension holds remain intact.
