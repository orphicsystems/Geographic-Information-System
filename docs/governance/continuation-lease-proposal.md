# Proposal: move continuation-lease state out of main commits

**Status:** proposal only. This change does not alter repository settings, branch protection, the hourly schedule, or the lease fields in `tasks/continuation-state.json`.

## What is happening

`tasks/continuation-state.json` records an active continuation run, a lease expiry, and the hourly schedule id `6ad613b54bfc8191902fea57dbbc0e19`. Renewing that lease has been a commit on `main`. The October 2026 audit found `main` unprotected and a long run of lease-only commits. PR #1 has since merged as `b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81`. The stale checkpoint labels in the continuation file are corrected in the status index. The lease and schedule values are left as they stand.

## Branch protection is not available on this plan

A read-only re-audit of `main` at `b8276d7` reports that the branch-protection API returns **403** and says a **GitHub Pro** upgrade is required. This proposal does not ask the agent to call that API, and it does not treat an upgrade as already chosen.

Enabling branch protection is an **owner decision**, and only if the owner also decides to upgrade the plan. It is not a step this repository change can complete.

## Alternatives that do not need branch protection

1. **Restrict the continuation agent's write access to `codex/*` branches.** The agent may push a lease branch or a working branch. It does not push `main`. Product commits still arrive through a pull request. This uses credential scope rather than branch protection.
2. **Keep the lease off the product history.** Store `tasks/continuation-state.json` updates only on a branch such as `codex/continuation-lease`, or in a ref that is not merged to `main`. A product commit should not exist only to renew a lease.
3. **Stop or retarget the hourly schedule** when it produces lock commits and no delivery. The schedule id above is the one named in the continuation file. Changing or disabling it is an owner action. This proposal does not do it.
4. **Use a company commit identity** for later commits. This branch uses `Notation Systems <engineering@notationsystems.invalid>` because that mailbox is not a personal or university address. Replacing it with the owner's approved company address is an owner decision. History is not rewritten.

## The draft branch matches main and is still named in the state file

`origin/codex/bounded-attachment-draft` is `dd38f000707e068369de430ddb688f34b951121c` (`Merge pull request #3 from notationsystems/main`). `git diff main origin/codex/bounded-attachment-draft` is empty. The tree matches `main` at `b8276d7cdd01c497cfeaa9ab01ea7dd38d631e81`.

`tasks/continuation-state.json` still names that branch in `last_draft_checkpoint.branch`. On `main`, `last_draft_checkpoint.status` is `unmerged-review-draft`. This branch records `status` `merged` and keeps `historicalStatus` `unmerged-review-draft`. It does not change `active_run`, `lease_until`, `automatic_task_id`, or `automatic_schedule`.

A content match is not a reason to rewrite the lease. This proposal does not delete the branch and does not edit those lease fields.

## Owner actions

- Decide whether to upgrade to GitHub Pro and then turn on branch protection. Until that exists, use the credential limit in alternative 1.
- Limit the continuation agent's write credential to `codex/*`.
- Move lease renewal off `main`, or stop the hourly schedule.
- Choose the approved commit identity. Do not rewrite published history unless that rewrite is its own reviewed decision.
- Do not treat this proposal as a completed governance change.

The handover on `codex/project-work-order-2026-10-20` is referenced only. This proposal does not modify that branch.
