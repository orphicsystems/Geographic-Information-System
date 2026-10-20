# Comtrade byte remediation plan

**Status:** reviewed plan. Not executed.

**Bytes:** `fixtures/recorded-source/comtrade-preview.raw` and `fixtures/recorded-source/comtrade-preview.capture.json`.

**What they are:** one UN Comtrade preview response for an annual Canada/world aggregate, HS H6:390210, retained under `polypropylene-historical`. The capture is not the TRADEWIND polyethylene pilot and this plan does not relabel it.

**Rights finding:** redistribution and commercial use are **UNVERIFIED**. The transport registers `https://uncomtrade.org/docs/policy-on-comtrade-data-use/` and `https://uncomtrade.org/docs/re-dissemination-of-data/`. This repository does not retain those pages as capture bytes, and this plan does not fetch them.

**Not done in this change, and not authorized by this plan:**

- Deleting the committed bytes.
- Rewriting git history to drop them.
- Replacing them with a new publisher download.
- Treating the private repository as a redistribution grant.

**Owner choices, any one of which needs a separate decision:**

1. Leave the bytes in the private repository, keep redistribution blocked, and do not publish or package them.
2. After a reviewed reading of the Comtrade re-dissemination policy, replace the distributable fixture with an authored fixture and keep the original bytes only where that policy allows.
3. If the bytes must leave history, approve a separate history-rewrite plan. That rewrite is destructive and is not part of this change.

Until one of those decisions is recorded, the source-rights register entry stays `UNVERIFIED` and the bytes stay where they are.
