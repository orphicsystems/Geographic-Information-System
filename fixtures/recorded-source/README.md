# Retained source-byte fixtures

These are real publisher responses captured by the fixed-endpoint transport in
October 2026. Each `*.capture.json` binds the exact response SHA-256, endpoint,
receipt time and transport conditions. Receipt is not publication, availability
or Ledger admission. Files are retained technical qualification inputs; they are
not an admitted operational corpus or a commercial redistribution grant.

| Prefix | Publisher | Meaning and limits |
| --- | --- | --- |
| cbsa-waits | Canada Border Services Agency, https://www.cbsa-asfc.gc.ca/bwt-taf/menu-eng.html | Page rows, including explicitly absent commercial-delay reporting; not predicted crossing times. Commercial reuse requires the applicable terms review. |
| eccc-water | Environment and Climate Change Canada, https://api.weather.gc.ca/collections/hydrometric-realtime/items | Three station observations; unknown vertical datum; no inferred truck or navigation restrictions. |
| eccc-terms | Environment and Climate Change Canada | Exact terms response retained separately from observations. A terms capture does not itself authorize admission. |
| comtrade-preview | United Nations Comtrade, https://comtradeapi.un.org/ | One annual Canada/world aggregate for HS H6:390210, retained under the historical polypropylene profile. It is not the TRADEWIND polyethylene pilot and it is not relabeled. No partner concentration, grade, or supplier stock can be inferred. Redistribution of these bytes is UNVERIFIED. |
| gleif-identity | Global Legal Entity Identifier Foundation, https://api.gleif.org/ | Legal-entity identifiers and publisher metadata; no facility or material qualification. |
| ted-search | Publications Office of the European Union, https://api.ted.europa.eu/v3/notices/search | Search response, pagination and language fields; search metadata is not a qualified procurement dossier. |
| ted-notice | Publications Office of the European Union, https://ted.europa.eu/ | Award notice 674256-2026, original Lithuanian description and lot references. It is not an open opportunity or an established revision chain. |

Normalizers preserve exact source-byte spans. Tests use isolated databases and
fixture reviewer identities. Only an explicit digest-bound owner decision and
current source qualification can activate a captured document through the native
Ledger gate. No source rights or business truth are asserted by these tests.

19 October extension: `eccc-weather` retains three genuine surface observations
returned for September 20; its October receipt does not make them current weather.
Station QA flags and the unqualified third coordinate are preserved separately.
`statcan-metadata` and `statcan-series` retain genuine table 12-10-0175 metadata and
two returned Ontario/import/chemical-plastic-rubber aggregate observations. Source
scalar/precision/release representations remain explicit; unit/classification
qualification and partner breakdowns are required before materials exposure use.
CanadaBuys failure receipts retain the actual unavailable requests, without rows.

The Ontario 511 files under `../source-schema/` are an extracted **documentation
sample**, not a live API capture. The exact source documentation page, receipt,
digest and derivation record are retained. Developer-key acquisition and live
rights qualification remain blocked. A planned end does not become an observed
end, and roadway names do not create automatic route mappings.

19 October source-pack continuation adds exact `stb-service` and `stb-metadata`
responses, the English `seaway-notices` index and `seaway-terms`, plus
`echo-facilities` and `echo-documentation`. `seaway-terms` is the privacy policy
`https://greatlakes-seaway.com/en/privacy-policy/`. Reuse terms for that capture
are UNVERIFIED. The file id is unchanged. The rail response contains three CN
weekly records; the Seaway index contains thirty references; the EPA query contains
forty-eight Michigan/name-filter facility hits. Their captures are research/test
inputs, not qualified operational source packs. `echo-terms.capture.json` records
HTTP 503 without invented terms bytes. The individual receipt clocks/digests bind
these exact responses; no automatic source refresh is performed by tests.

See `docs/source-packs.md` for bounded profiles and remaining gates. No rail delay,
navigation restriction, supplier capability, ownership link or usable attachment
content is inferred from these metadata sources.

21 October terms continuation: `cbsa-terms` and `gleif-terms` retain exact public
page bytes from the fixed collector. Reuse and commercial use stay UNVERIFIED.
`statcan-terms` returned HTTP 503. `ted-terms` was a non-document response and
was not followed. Comtrade policy pages were not fetched; that remains the
separate owner choice in `docs/source-rights/comtrade-remediation.md`.
