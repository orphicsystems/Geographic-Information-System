# Exact availability navigation

The additive `wls.map-time-event.v1` profile accepts only `set-cutoff` with
`system-available-as-of`. Its UTC cutoff is either whole seconds or exactly three
fractional digits; years 0001–9999 and valid calendar times are required. Offsets,
leap seconds, finer fractions and injected clock/authority fields refuse. The
literal precision is retained, including `.000Z`. TypeScript, Python and Rust
consume the same nineteen new positive/negative vectors, including schema/origin
array rejection. Original map events keep
their whole-second contract.

Saved-view v4 uses that precision for both current and comparison scopes. Reopen
checks their exact projection identity, cutoff and current access. Versions 1–3
remain readable under their existing rules; historical narrative bytes/hashes are
not rewritten. Neither a time change nor reopen creates canonical admission or
analytical execution.

The displayed cutoff comes from the committed projection. The text input is a
requested cutoff; the old committed view remains labeled during loading or failure.
The selected time-slider 1.8.7 navigates an explicitly anchored, nonlooping window
of at most sixteen hours. Each step preserves its anchor's minutes, seconds and
milliseconds. A manual load or restore reanchors; stepping within that window
does not move its bounds. At the minimum supported year the range is clipped to
whole steps, potentially zero, without inventing earlier time. Playback is bounded
to sixteen changes, at least one second per step, and pauses on scope changes,
failures, end of range, revocation and disposal.

The plugin's ordinal list collapses dates in the same granularity unit. Therefore
exact available record times use a separate bounded selector, derived only from
the at-most-100 currently delivered rows. Same-hour instants and explicit precision
remain distinct. Missing, unsupported or future source timestamps do not become
navigation points; their count is disclosed. This selector is not a complete
revision catalog and makes no assertion about unreceived or future records.

Slider changes coalesce for 150 ms. A superseding load aborts only the projection
GET; acknowledged semantic events remain serialized. The BFF forwards cancellation
to the reader and checks disconnection and generation immediately before commit,
including when a reader ignores cancellation and completes later. Save and step
save flush the latest navigation intent before persistence. Restore cancels queued
navigation. Access revocation removes the selected time list and slider.

An access epoch fences every API response, including previously authorized
restores and semantic events delivered after revocation. New slider intent
invalidates older view work immediately; only issuing its request is debounced.
Cancelled queued loads stop before semantic mutation. Polling skips pending view
transactions and older generations. If a projection committed on the host but its
response was lost, it reopens that scope before adopting its layer metadata, keeping
the map, rows and evidence together. Configured playback speeds within the bounded
range remain selected on Play.

This view explicitly supports historical availability only. Source observed and
effective clocks remain separate in the inspector, with unknowns retained. The BFF
refuses effective/current-retained query parameters in this profile. Role-qualified
world-validity queries exist separately in the D1 backend; raw source null ends are
not promoted to open world-validity intervals here. Independent effective interval
selection, current-retained UI mode, complete revision catalogs, linked native
panel semantics and named accessibility/hardware acceptance remain open M05/M14
work. CPU synthetic checks are not genuine product acceptance.
