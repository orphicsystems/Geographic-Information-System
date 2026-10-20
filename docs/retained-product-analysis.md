# Retained product analysis and linked charts

The workbenches read the original material, corridor or procurement result for
one admitted projection. Inspection does not run an analysis, create an execution,
admit evidence or export a result. The existing `wls.analysis-context.v1` envelope
keeps its original fields and native result identity.

## Scoped read

`GET /v2/analysis-context` and MCP `wls_analysis_context` accept exactly `product`,
`projectionRef` and `cutoff`. The projection must match trusted reader
configuration. Purpose comes from that configuration. The browser's
`GET /api/analysis` accepts no query arguments and uses its committed view.

The backend resolves original admitted projection/source/review records through
the bounded Ledger facade. It checks admission availability, original byte
hashes, purpose and product bindings, input cutoff, review membership, native
execution/result identity, original request records, input digest and retained
worker output. The fixed native action is `inspect-product-occurrence`.

Each reader allows two active reads, with no waiting queue. Each context or
delivery check has an eight-second maximum, 2,048 Ledger calls, 256 distinct
records, a 16 MiB cumulative read budget, 1 MiB per record, 128 KiB record
metadata, 10,000 inventory entries, 2,048 source rows and a 1 MiB response.
The shared wire codec also limits JSON depth and numeric/Unicode representation.
It can impose a tighter bound than an outer aggregate budget.

An original response object carries a private delivery guard. A copied response
does not acquire one. Delivery reloads current source permission, checks every
original evidence identity, requires the policy epoch to remain unchanged, and
preserves the earliest finite permission expiry. Even an unrelated policy change
invalidates a previous guard; a fresh scoped read can establish current access.

HTTP and browser analysis requests share one monotonic eight-second deadline
through read, final authorization and serialization. MCP context and final
authorization have separate bounded backend calls; this does not claim one
eight-second MCP transport deadline. Browser state polling has a shared
four-second delivery deadline and rechecks the original analysis guard in
addition to its projection and other displayed retained content.

## Presentation

Both clients validate the exact product/projection/input-cutoff/view-cutoff
binding. Material charts show the original total, region values, shares, HHI,
units, classification, period, denominator, unresolved inputs and limitations.
These are retained analytical values, not frontend recalculations.

Fraction labels remain exact. A bar is only an approximate display. Numerator
and denominator must each have at most 15 decimal digits for a bar; a larger
bounded exact fraction remains visible with “Bar unavailable.” Missing values
remain unavailable, and a zero observed total does not acquire a share or HHI.
There are at most 256 displayed regions within the bounded response.

Procurement tracks show explicit provider/procedure/lot identity, retained
versions and predecessor references, original specifications, deadlines,
availability clocks, recorded status/actionability, matched capabilities and
original change support. Revision gaps/conflicts remain unresolved. Neither
client invents a chain from similar names, translates source text or recalculates
bid eligibility.

Evidence controls select exact retained input row IDs present in the committed
displayed page. Material controls additionally match the original region,
material, classification, period and unit. A missing row produces an explicit
unavailable link. The analysis can cover more rows than the table page. Local
table text filtering does not change its denominator or coverage.

Browser panels clear on product/cutoff intent, projection replacement, restore,
failed access polling and access loss. Request cancellation and independent
panel generations prevent a late response from repopulating them. The native
panel uses one background worker, one coalesced intent and scope/view/request
generation checks. Five-second access refresh clears values while checking;
each native HTTP read has a ten-second client timeout. This provides periodic
access checking, not instantaneous revocation.

## Qualification boundary

The shared TypeScript/Rust corpus comes from authored structural Comtrade and
TED examples retained through actual normalization, source permission,
procurement review, Ledger and NCP paths. The material example has an observed
total of 90 USD, exact shares 2/3 and 1/3, HHI 5/9, and an unresolved third row.
The explicit procurement review links an original notice to its cancellation.

Positive/adversarial display vectors cover exact identities, scope, dates,
missingness, fractional bounds, conflicting revisions and stronger claims.
Actual reads cover restart, original metadata changes, source revocation,
cancellation, resource limits and delivery expiry. CPU browser/native
walkthroughs observe the production widgets and check no analytical execution or
admission occurs during inspection; the deliberate revocation is a separate
fixture admission.

These authored declarations do not qualify genuine source rights or inputs,
physical hardware, procurement decisions, production operation or named
assistive technology. Full domain graphs, remaining incident/source-age/results
workflows and complete saved scientific state remain separate work-order items.
The whole order remains open.
