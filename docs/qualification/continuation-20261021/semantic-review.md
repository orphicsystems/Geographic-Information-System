# Semantic review of the local data-release continuation

21 October 2026. Separate source-and-contract review by the implementing agent;
not an independent human audit, hosted CI run or legal opinion. Reviewed commit
`690112b2e9c1fbd9dd87e08979d9d01a0d36ad6f` and its release/rights/reconciliation
paths, rather than treating passing test counts as semantic acceptance.

## Findings addressed locally

1. **Mutable export bytes were not bound to final authorization.** A caller could
   modify the returned Buffer and still obtain a permit for the original release.
   No sender exists, but this would undermine a later delivery boundary. The
   callback now compares the exact export digest before and after awaited policy
   checks. A mutation regression fails with `DATA_RELEASE_EXPORT_BYTES_CHANGED`.
2. **Version succession did not bind purpose and material profile.** A successor
   with empty packet slots could change those fields under the same dataset.
   Successors now retain dataset, purpose and material profile; empty-slot tests
   reject both purpose changes and PE-to-PP changes. New independent datasets may
   still legitimately have other scopes.

## Reviewed properties and limits

- Source assertions retain source IDs, row IDs, native records, digests and time
  fields. Reviewed projections and review testimony are separate. A merge changes
  a projection, not the original source rows; split and reversal issue superseding
  review decisions. Rival effective heads remain conflicting rather than selecting
  the latest provider. Fixture assertions cover this sequence and historical reopen.
- Release recomposition binds the schema, content-addressed ID, native record
  metadata, packet membership, record digests and selection diff. It does not
  reexecute NCP analysis. Revision text is a label; the immutable release ID is the
  identity. Unique human revision labels across arbitrary branches are not enforced.
- Export checks product/purpose and current redistribution/commercial-use gates
  for current and predecessor packet contexts; missing products or omitted bytes
  fail closed. Existing native policy checks retain revocation and expiration
  horizons. A field saying allowed is not a publisher grant or authenticated legal
  judgment. The caller must supply legitimately admitted qualifications.
- Byte-span support checks verify exact retained bytes, not interpretation or
  factual accuracy. Capture age is not publisher freshness. Coverage means selected
  products/assertions, not market completeness. Unknown human metrics remain null.
- The release API is local composition and disabled export preparation. Customer
  authentication, recipient entitlements, delivery receipts, duplicate revision
  governance and production storage are not completed by it. Those remain product
  and engineering requirements; the preserved work orders are not closed.
- The previous full receipt binds 884 code/input files, including tests and build
  configuration, but excludes reports. Its nine stage logs agree with its counts.
  The two fixes received a new source manifest and complete nine-stage run: 849 Python, 1033 Node and 109 Rust tests passed, plus all builds/typecheck (`semantic-full/checks.json`). Nine documentation governance checks also passed. The prior receipt
  remains immutable evidence for its own tree. Report hashes bind report bytes,
  not independent execution or genuine-source acceptance.

## Smallest owner inputs to advance blocked acceptance

1. **Bound the first genuine release and designate its authority.** Recommended:
   Canada annual PE HS3901 inputs, existing corridor scope, and one procurement
   original/amendment pair; retain all absent coverage explicitly. Supply the
   actual permitted bytes/capture references and one named person authorized to
   sign action-specific source profiles and canonical admission decisions. For
   Comtrade/CBSA, supply reviewed commercial permission if commercial delivery is
   intended; otherwise keep commercial export blocked. Historical PP cannot fill
   the PE slot. The retained CBSA terms distinguish noncommercial reuse from
   commercial permission; Comtrade redistribution is unverified. GLEIF Access
   Service CC0 evidence can support bounded identity enrichment after review, but
   does not license the three domain datasets. This agent cannot choose a person's
   legal authority or manufacture their approval.
2. **Select the intended distribution model and confirm code ownership.** Recommend
   deciding the initial private hosted data/API model before packaging customer
   software. Supply Ledger/SCOUT ownership or license evidence and the root WLS
   license decision; obtain applicable GPL/AGPL review for the selected model.
   Hosting is not an exemption from those obligations. No outreach is authorized.
3. **Name an approved qualification environment and recovery policy.** Recommended:
   a separate CPU host using existing pinned caches, with no GPU; identify the
   storage/identity topology, backup destination and custodian, retention, RPO/RTO.
   This enables actual installation/restore and access acceptance. Local private
   cold recovery is implemented; there is no basis to invent production objectives
   or provision access. Workflow publication/execution needs exact approval.
4. **Assign the independent evaluation.** Recommend paired manual-document/search/
   spreadsheet and product runs on identical frozen inputs/cutoffs, with separately
   adjudicated consequential changes, false links and semantic citation support.
   Provide named analysts/adjudicators and their observations. Synthetic arithmetic
   tests and structural citation coverage cannot supply those observations or close
   the existing genuine 120-question evaluation obligation.

Additional package-specific owner inputs are narrowly bounded: **R05** needs the
owner's branch-protection and continuation-lease policy (recommend PR review plus
the eventually qualified required CI check, retaining current lease fields until
the owner approves a change). **R07** needs the original `clients-07` failure recipe,
logs and any uncommitted setup so that the failed scenario can actually be retested;
recommend recovering that exact evidence, not substituting another passing demo.
**R11** needs a supported-host list and a named evaluator using assistive technology
they already operate; recommend qualifying the existing Linux/browser/native scope
first and retaining Windows as a separate, unqualified draft.

No registered source currently supplies a complete, explicitly qualified genuine
three-function release under the existing rights/admission records. Fixture-based
engineering proceeded with the two fixes; rights and admission assumptions were
not broadened. Publication, deployment, external communication and access holds
remain unchanged.
