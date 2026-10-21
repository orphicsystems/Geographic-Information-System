# wls-tradesignal-adapter

Module under the existing `contracts/` and `services/` tree. It is not a second repository and it does not admit records to Ledger.

- Every feed record carries one evidence tag: `VERIFIED`, `INFERRED`, `ASSUMED`, or `DERIVED`. `DERIVED` requires a reproduce script id and input digests.
- External layers join by `NS-` id or a normalised CBSA/CBP office code. Numeric office codes are zero-padded to 4 digits. Geometries are refused. The existing spatial cap is 16 points/features; this path does not use it as a store for the border-site layer.
- A person name, contact, phone, email, or personal identifier is rejected before feed admission.
- `export.py` writes one internal monthly feed. Flags are the source booleans `unusualPrice`, `unusualVolume`, and `unusualRouting`. The baseline metric is the observation count. A risk score is refused. `externalDelivery` stays false.

The chairman-stated layer sizes (28 corridors, 23 hubs, 10 552 border sites) are reported as supplied targets. They are not a census, and an earlier 27/29 count is not applied.
