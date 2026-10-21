# Exact-head integration review

repository.json binds live main and PR heads. pr6.patch through pr13.patch are
three-dot diffs from that main; pr14.patch is relative to PR14's actual PR8 base.
All eight non-Windows heads were merged locally with ancestry preserved. Automatic
text merges were reviewed; no GitHub merge occurred.

| PR | Integration disposition |
| --- | --- |
| 6 | Internal pure TradeSignal adapter retained. Input evidence tags/target counts are declarations, not verified LANE_MAPPING authority or census. No feed sent. |
| 7 | Display substring matching coordinated with committed view cutoff. Not learned semantic search. Retains paging and separate backend retrieval. |
| 8 | Public terms captures retained with exact byte hashes; failed terms attempts remain failures. No rights automatically granted. |
| 9 | Recorded effective intervals coexist with PR7 graph display filtering. Availability cutoff is not physical effective time; inference remains unestablished. |
| 10 | Current-retained navigation stays on committed cutoff; PR7 matching consumes that committed projection. |
| 11 | Pure investigation function retained; partner/reporter/flow validation now enforces qualified PE scope. Removed unregistered instrument-worker branch: it had no canonical registration and invalidated all three native code-pin profiles. No pin bypass or recovery-policy rewrite. |
| 12 | Combined read now marks actual product-analysis results retained, retains child authorization identities, rechecks every child on delivery, rejects copied/mutated aggregates, and applies BFF cutoff/session/deadline fences. Still not a full unified UI or new analysis operation. |
| 13 | Closed shared-control policy retained; excluded controls remain unmounted. |
| 14 | Excluded. Windows file flushing, lock ownership, parent-death handling and path workarounds have no qualification here. |

The initial integrated Python failure is preserved in initial-python.log and
initial-checks.json: 785 passed, 27 failed, 30 errors. Failures report
native-owner-bootstrap-source-pin after PR11 changed the instrument worker.
Restoring the original closed worker dispatch preserves native policy identity.

The new combined-read regression uses actual isolated Ledger/NCP fixture products,
checks their final authorization and rejects a subsequent occurrence mutation. The
fixture is explicitly synthetic, not the requested genuine-source workflow.

Final integration checks also found PR7 nullable-array type narrowing and PR12's
stale read-surface descriptor count. Both are corrected; focused semantic/time/
read/MCP/investigation tests pass 11/11 and final typecheck passes.
