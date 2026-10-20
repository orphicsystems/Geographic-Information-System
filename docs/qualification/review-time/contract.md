# Original pinned reviewer testimony at an explicit time

Both workbenches can inspect the effective intervals of original, owner-pinned
relationship reviews. Enter an explicit RFC3339 time in **Review testimony
effective at**, then use **Apply review time**. **Clear review time** removes the
selection. The availability cutoff and original graph remain unchanged.
There is no default to availability, the current clock, or the newest review.
Unapplied or unsupported input prevents saving.

This is a bounded view of named reviewer testimony. It does not establish
physical relationships, complete adjudication, independent corroboration, or
the effective validity of graph nodes and edges. Unknown physical intervals
and unrecorded inference bases remain unknown. Missing review history is
disclosed; dependency records do not silently become additional review roots.

## Shared presentation contract

`contracts/map-workbench/review-time.ts` and
`apps/bevy-dashboard/src/review_time.rs` validate the complete original
`wls.domain-graph.v1` before deriving `wls.original-review-time.v1`.
The existing limits remain: 32 nodes, 64 relationships, 32 pinned review roots,
512 closure records, and the strict wire limits.

Review effective time supports explicit RFC3339 offsets and zero through three
fractional digits. Original text is preserved, including offsets. Invalid dates,
missing time zones, unsupported precision and leap seconds are refused.

All pinned review roots are grouped by original `scopeKey` before projecting
the result onto relationships. At the selected time, the authored start is
inclusive and the authored end is exclusive. A null review end means that its
author declared no end; it does not imply physical continuity. Only eligible
reviews' explicit `supersedesRefs` remove predecessors. A future-effective
successor does not remove an effective predecessor early.

Multiple remaining heads stay a conflict, even if their verdicts agree.
One remaining head exposes its original accepted or rejected testimony. A
head referring to another relationship is labeled explicitly. This handles
successors that change relationship endpoints within the same review scope;
per-edge supersession would incorrectly retain earlier testimony.

The output includes original pinned, eligible and remaining review IDs, omitted
predecessor IDs, per-scope states and per-relationship states. It declares
`coverage: owner-pinned-review-roots` and `physicalTruthAttested: false`.
IDs and scope groups use UTF-8 byte ordering. The graph, original review
documents, content digests, source clocks, rights and authority are not edited.
The presentation executes no analysis, admission or additional source read.

## Inspection and persistence

Review links use exact original record IDs and the existing authorized graph
record inspector. They preserve original reason, authority, authored time and
effective interval. Selecting a time alone is insufficient for saving: select
an exact original record as well. Pending or unavailable record selection
cannot be silently omitted from the saved investigation.

The additive `wls.saved-graph-selection.v2` contains the original six identity
fields plus a closed `review` object:

```json
{
  "schema": "wls.original-review-time.v1",
  "effectiveAt": "2026-10-19T08:00:00.125-04:00"
}
```

The graph commitment is still the digest of the complete original graph.
The selected record digest and existing `wls-canonical-v1` policy are unchanged.
The selection remains bounded to 2 KiB and carries no source bytes or reusable
permission. Version 1 remains closed and rejects a `review` field, including
explicit null. Version 2 requires a nonnull review of the supported profile.

Browser `wls.map-saved-view.v7` and native `wls.view.v5` require this reviewed
selection. Earlier profiles retain their original meanings and remain closed.
Clearing review time produces the existing graph selection version 1 and
browser version 6 / native version 4. Native files retain the existing 16 KiB cap.

Browser Save sends only the selected original ID and explicit time intent.
The BFF derives the reviewed selection from the successfully delivered full
graph guard. Existing source, generation, deadline and file commit checks remain
in force. Saved investigations and narrative steps reopen the full graph and
original detail under fresh access before exposing private metadata.

Native save/restore uses the existing bounded worker. Both scientific and graph
panes validate before either is replaced. The overall ten-second preflight,
five-second prepared-result expiry, exact content verification and final file
guard remain. A periodic graph reply preserves newer local review input;
changing the retained view or explicitly reloading clears it.

Browser controls also fence obsolete callbacks. A late record response preserves
newer text and keyboard focus. Access loss removes displayed graph/source/review
content and prevents an unresolved review intent from being saved as empty.

## Qualification boundary

The shared suites cover 35 review-resolution cases and 31 saved-profile cases.
Native widget tests exercise actual pointer and text input; BFF tests cover
fresh sessions, narrative restore, profile closure and late revocation before
file replacement. Browser and native walkthroughs use authored graph and rights
fixtures retained through the actual Ledger. Native end-to-end selection is
programmatic and is distinguished from the separate actual widget input tests.

Current checkpoint results, failed development attempts and software-rendered
screenshots belong in `docs/qualification/review-time/`. These observations do
not qualify genuine source rights, production, physical hardware, named assistive
technology users, a complete world-effective graph, or global semantic filters.
