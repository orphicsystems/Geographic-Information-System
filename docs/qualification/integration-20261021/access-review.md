# Combined-read delivery correction

PR12 originally called three product readers but did not retain their authorization
identities for the combined object. The native HTTP route calls authorizeDelivery
on its response, so the newly allocated combined object could not pass the reader's
WeakMap binding. The BFF route, in contrast, called send directly, bypassing the
existing per-product final delivery fence. Both behaviors were incorrect.

The local correction stores the original child objects and a digest of the combined
response in a private WeakMap. Native and BFF final delivery now revalidate each
original child's current permissions and retained identities and combine expiry
bounds. A serialized copy cannot obtain that private association. Modified combined
content fails the digest check. The BFF additionally uses its existing projection,
comparison, cutoff, session, abort, output-size and deadline checks. Missing product
pins remain explicit unavailable entries, with no fixture fallback.

The product reader does not return a `status` property. The original aggregation
therefore counted genuine retained analyses as missing. The display envelope now
adds `status: retained` to successfully loaded children; the original objects are
still retained privately for authorization. This is a presentation correction,
not an admission or execution operation.

Regression evidence: combined-read.log uses actual isolated native Ledger/NCP
fixtures, checks native HTTP delivery, rejects copied envelopes and rejects changed
retained occurrence bytes at final delivery. Broader access, expiration, recovery,
paging, retrieval and retained-science checks remain in the full Node suite.
