# Retrieval audit timeout evidence

`retrieval-audit-initial-timeout-checks.json` is the original blocked qualification
receipt: the Node stage exceeded its 120-second harness cap. It is not a passing
suite result. The timed-out console log was overwritten when the retry started
before it could be preserved; that output is unavailable.

`retrieval-audit-retry-start-node.log` captures the retry's launch header. It is
retained separately and does not document the earlier timeout. The completed retry
and source-only reconstruction have their own current receipts and complete logs.
