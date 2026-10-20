# Private ordered investigations

The optional `WLS_PRIVATE_NARRATIVES=1` owner configuration enables an ordered
investigation in the existing browser BFF. Its storage root must already be bound.
Each of up to eight steps pins an existing saved view, its exact projection and
cutoff, retained read identity, private note and annotation revisions. The browser
cannot supply inline evidence, change authority or submit a job through this path.

Append, replace, move and remove produce immutable content-addressed revisions.
An expected-parent check rejects concurrent/stale edits; the head pointer updates
atomically under an exclusive writer lock. Files use private permissions. Reading
verifies every ancestor, with a maximum of 64 revisions and 128 KiB per revision.
A crash lock requires explicit operator inspection; it is never automatically
stolen. This is local presentation state, not Ledger admission or an NCP journal.

Opening a step restores its exact saved projection, selection, camera and retained
read without ranking or analysis. Current source/purpose/access checks run again.
Unavailable steps disclose neither protected notes nor evidence references, and
policy changes during multi-step delivery refuse the response. Polling rechecks
previously delivered steps. Old revisions remain inspectable when current access
permits; opening one does not move the latest pointer or alter source evidence.

The saved step displays its exact pinned point drafts, including immutable revision
references, authors, reasons, coordinate frame/units and linked evidence. The BFF
verifies revision integrity; the browser accepts only the references requested by
that step. It validates the display before replacing the projection. Updating a
step from the current view is explicit and creates a new narrative revision; older
steps retain their original annotation text and coordinates. The display is inert
text and does not assert surveyed accuracy or canonical geometry.

The CPU Chromium walkthrough covers keyboard save, two product steps, reorder,
prior revision, exact reopening, annotation history, explicit step update, linked
evidence selection and inert note text. Native Ledger/NCP tests cover
restart, unchanged occurrence counts and revocation separately. No genuine source,
named assistive technology, production authorization or Storymaps qualification
follows from these checks.

`MapLifecycle` owns the selected local controls, listeners, two point sources and
layers. Style replacement restores visibility, opacity, order and current data;
disposal aborts its signal, removes controls/listeners/layers/sources, and prevents
resurrection. The application also aborts pending requests and stops polling at
page teardown. The real CPU browser harness additionally exercises three maps, nine style
replacements and the actual layer/time/swipe controls. It checks listener/control
cleanup, aborts three in-flight local requests and releases all workers when the
page session ends. MapLibre retains one explicitly owned shared RTL worker while
the page remains active; it is not accumulated per map. The pinned layer-control
adapter owns its formerly anonymous listeners and delayed update timer. Host style
replacement snapshots state before MapLibre batches its next styledata event.
Full saved layer-registry/provenance, memory budgets and accessibility qualification
remain separate M11/M13 work.

The subsequent [point-layer registry](layer-registry.md) adds host-owned visibility,
opacity/order, source details and exact saved comparison bindings. Saved-view v3
steps retain that state; historical v1/v2 steps remain unchanged. The fixed two-layer
profile does not complete all asset families, memory or accessibility acceptance.
