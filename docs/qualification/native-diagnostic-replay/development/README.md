# Development observations

These logs precede the final frozen qualification. They are retained as
development observations, not a replacement for `qualified/` and the final
verification receipt.

- `python-development.log`: 22 checks before the additional part interruption,
  timed-out/binary replay and refused-original cases.
- `python-development-2.log`: 39 checks after those additions.
- `node-development.log`: seven checks covering native/Ledger replay, cancelled
  diagnostic lineage and legacy replay plans before the final canonical-record
  substitution and cross-profile guards.
- `canonical-guards.log`: four checks including those final guards.
- `maximum-replay-bounds.json` and its log: development bounds measured against
  frozen source `c171150eaae545125405fc279d2b6dcff4456ff65a3fd6d31b6adecc74d07b17`.
  The final pipeline reruns the bounds separately.

The early development source was not separately archived. Only the final frozen
receipts establish the complete source membership and reproducible test result.
