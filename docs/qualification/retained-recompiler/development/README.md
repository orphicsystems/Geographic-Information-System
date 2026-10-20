# Recompiler development evidence

The original 74 upstream tests passed unchanged against the selected kernel and
two exact clean Git provider checkouts. That compatibility run is separate from
the 70 original kernel/CLI tests now included by the offline suite harness.
The initial native read and actual Ledger integration checks passed. Final checks
add actual Bench tolerance versus exact Recompiler PSD policy, malformed >16
coordinates, current owner/source cutoff and permission boundaries, native Unicode
and numeric identities, source-result byte binding, capacity and read-only restart.
Read validation uses pinned native contract/digest helpers without invoking its
solver. Fixtures supply no physical truth, genuine rights or production authority.
Native scientific accepted/held/refused and failed/cancelled NCP outcomes remain
distinct. Prior 85/87/90 owned manifests are preserved for source review.
