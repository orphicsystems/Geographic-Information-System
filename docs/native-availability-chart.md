# Availability chart over a pinned native view

The native dashboard groups shown records by their full usable UTC date and hour.
Equal hours on different dates remain distinct. Labels retain the complete hour,
shown cutoff, record count and denominator; unshown hours are not filled with
invented zero counts. This is a distribution of shown records, not source coverage,
physical activity, source age or a concentration measure.

Unknown, unsupported/invalid and after-cutoff clocks have separate counts and
record lists. After-cutoff records do not enter dated bins. The accepted display
profile uses validated Gregorian UTC seconds or milliseconds; other representations
remain visibly unsupported rather than having a timezone or precision guessed.
The existing 100-row native projection limit bounds every group and record list.

The chart consumes the displayed projection and cutoff together. Pending or stale
responses do not alter it. Each group offers ordinary keyboard-focusable record
buttons that select the same original row ID used by the map, results and evidence
inspector. Preparing a chart does not mutate rows, rerun analysis, infer a domain
relationship or change retained evidence.

CPU semantic UI tests observe rendered date/cutoff/denominator labels and verify
calendar boundaries, unknown clocks, size limits and stale response generations.
These tests do not establish named assistive-technology or physical GPU acceptance.
Entity/material/facility graphs, concentration/revision charts, genuine product
geometry and approved large-data qualification remain separate work-order items.
