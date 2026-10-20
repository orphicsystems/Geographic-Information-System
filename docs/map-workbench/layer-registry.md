# Retained point-layer presentation

The existing BFF view state owns the two enabled evidence layers: `records` and
`previous`. Their revision, source mode and source-artifact references are derived
from retained query projections by the host. `rightsRef: null` means no reusable
rights grant is supplied; recorded delivery still requires the reader's current
source/purpose/access checks. This is local presentation state, not an entity store,
canonical admission, analytical result or execution journal.

The additive `wls.map-layer-event.v1` profile accepts only `layer-presentation`,
the current projection ID, and exactly two visibility/opacity/order entries. It
uses the existing view capability, session, generation and idempotency checks.
TypeScript, Python and Rust share ten additional acceptance/refusal vectors. The
original map-event profile does not silently gain this action. Client intent cannot
replace layer revisions, source references, rights or source membership.

The pinned layer-control adapter sends intents to that host state. Slider input is
bounded and coalesced; saving or loading a view flushes pending input for the old
projection before proceeding. A changed projection rejects stale pending intent.
Visibility and opacity controls have accessible names; Raise/Lower are keyboard
buttons. The displayed order follows the host's order. Escape closes the panel and
returns focus to its toggle; the toggle exposes expanded state. Source/access
details are inert text. Unavailable evidence layers remain present and disabled.
Show All/Hide All operate only on available evidence layers. The decorative
background has no source data or separate evidence-layer control. Automatic plugin
discovery, context editing, arbitrary source insertion and plugin storage are off.

The lifecycle owner reapplies host presentation after style replacement. Transient
MapLibre property changes cannot become a new authoritative layer state. It keeps
exactly one instance of each selected control and removes its listeners/resources
on disposal. The selected three controls remain the sole enabled runtime plugins.

Saved-view v3 persists presentation and the exact comparison product, cutoff,
projection ID, admission reference and data mode. Reopening queries those retained
snapshots and checks their identities and current access before replacing the view.
It does not substitute whichever projection happened to be open previously. Cross-
product or cross-mode comparison is not retained. Recorded pairs require a stable
current policy epoch covering both projections. Missing policy support refuses the
comparison. Revocation clears both layers and their source metadata.

Versions 1 and 2 remain readable through their existing contracts; v2 bodies and
historical narrative bytes are not rewritten. They have no saved comparison or
presentation and reopen with default presentation and no invented comparison.
Ordered narrative steps can pin v3 saved views without changing old step hashes.
No ranking, source acquisition, model download or analytical replay occurs here.

Current engineering evidence is in `../qualification/layer-continuation/`. The CPU
browser covers visibility, keyboard opacity, order, save-time flush, exact paired
restore, source/access display, Escape/focus and comparison revocation. Separate
actual-plugin checks exercise three maps/nine style replacements, both lifecycle-
owned and host-owned presentation, cancellation and complete teardown. These are
authored fixtures, not genuine dossiers, named assistive-technology acceptance or
physical-hardware qualification. Broader feature/raster/point-cloud/splat layer
descriptors and their rights/frame/temporal qualifications remain M06/M07 work.
