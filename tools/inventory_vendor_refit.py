"""Retain an auditable module/symbol map for the full commercial data-product refit.
Python symbols use AST; JS/TS/Rust symbols are lexical named declarations, not a
complete semantic call graph. Every selected source file is independently listed.
"""
from pathlib import Path
import ast,hashlib,json,re,sys
ROOT=Path(__file__).resolve().parents[1]
PREFIXES=('python/wls','services','apps','contracts','adapters','tools')
EXTENSIONS={'.py','.mjs','.js','.ts','.rs'}
GROUPS={
 'acquisition':('Data Intake / DAF / SCOUT','Acquire/extract source bytes and retain attempts before Ledger admission','Keep source adapters, bounded transports, cancellation and missingness; bind each capture/version into release lineage','tests/test_source_*.py'),
 'evidence':('Ledger / native admission adapters','Stable retained assertions, artifacts, rulings and ancestry','Keep native canonical ownership; add versioned release documents and verified storage recovery without rewriting history','tests/*ledger*.test.mjs'),
 'execution':('NCP / CIW and bounded workers','Registered analyses and durable execution/result identities','Keep native operation registry, original outcomes, ownership, replay and resource bounds; releases reference occurrences','tests/*native*'),
 'science':('NCP scientific providers; WLS applicability contracts','Declared-reference verification, uncertainty, time and modeling','Retain Bench/Recompiler, ClockSync, Calibration, Metrology, Surface and spectral/model gates; show applicability and unknowns in product verification','tests/*scientific*'),
 'spatial':('RustGIS/GeoAI providers; WLS geometry contracts','Spatial relationships and evidence with explicit precision/datum/lineage','Keep geometry, imagery, masks, preparation, bounded kernels and model holds; tie outputs to versioned release evidence','tests/*spatial*'),
 'retrieval':('WLS query projection / Rust Petgraph kernel / NCP analyses','Bounded discovery and reconciliation over eligible canonical records','Retain all eleven AST tags, lexical/vector/profile gating, paging, manifests, science and packets; retrieve versioned product snapshots','tests/*retrieval*'),
 'review':('Ledger review documents / WLS domain projections','Reversible identity/classification/relationship review and scoped verification','Keep source assertions separate from reviewed projections; preserve alternatives, supersession, effective/recorded time and exact review evidence','tests/*recorded*'),
 'product':('WLS materials / corridor / procurement contracts','Coherent three-function industrial data products','Keep Canada PE TRADEWIND and historical PP distinct; preserve all domain functions; bind results to release schema, changes, quality and lineage','tests/*product*'),
 'delivery':('WLS retained packets / product release projection','Rights-controlled reusable data artifacts and delivery previews','Retain current permission/purpose/revocation fences and original packet contracts; add commercial-use checks; external sending still requires approval','tests/*packet*'),
 'clients':('WLS MapLibre browser / Bevy native read clients','Inspect, explain and verify maintained data products','Retain map, graph, chart, timeline, table, evidence, annotation, narrative, accessibility and saved replay; clients consume the shared product','tests/*map*'),
 'contracts':('WLS cross-language contracts','Internal interoperability, stable schemas and deterministic serialization','Keep versioned schemas, native digest distinctions, Unicode/numeric/time rules and golden vectors; migrate additively','tests/*contract*'),
 'operations':('Local operator / qualification tools','Installation, recovery, evidence, evaluation and release acceptance','Keep pinned CPU qualification and all source/CI/human/production gates; implement independent work instead of treating gaps as a scope reduction','tests/test_*'),
}

def category(path):
    if path.startswith('tools/'):return 'operations'
    if path.startswith('apps/'):return 'clients'
    if any(x in path for x in ('data-release','packets','packet','control-policy','tradesignal')):return 'delivery'
    if any(x in path for x in ('ledger','snapshot')):return 'evidence'
    if any(x in path for x in ('retrieval','read-analysis','read_analysis','read-recipe')):return 'retrieval'
    if any(x in path for x in ('scientific','science','bench','affine','spectral','measurement','numeric','surface','recompiler')):return 'science'
    if any(x in path for x in ('spatial','geospatial','imagery','geometry','raster','geoai')):return 'spatial'
    if any(x in path for x in ('source','intake','capture','fetch','attachment','ted_documents','rail_','seaway_','statcan_')):return 'acquisition'
    if any(x in path for x in ('native','ncp','worker','process_ownership','retained_execution')):return 'execution'
    if any(x in path for x in ('decisions','lineage','framemapper','history','review','verification')):return 'review'
    if any(x in path for x in ('products','material','procurement','corridor','premise')):return 'product'
    if path.startswith('contracts/'):return 'contracts'
    if path.startswith('services/map-browser-bff/'):return 'clients'
    if path.startswith('services/query-api/'):return 'retrieval'
    return 'contracts'

def selected_files(root=ROOT):
    return sorted(p for prefix in PREFIXES for p in (root/prefix).rglob('*')
                  if p.is_file() and p.suffix in EXTENSIONS and 'vendor' not in p.parts and 'upstream' not in p.parts
                  and '__pycache__' not in p.parts)

def symbols(path):
    raw=path.read_text()
    if path.suffix=='.py':
        tree=ast.parse(raw)
        return [{'name':n.name,'line':n.lineno,'kind':type(n).__name__} for n in ast.walk(tree)
                if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef,ast.ClassDef))]
    result=[]
    pattern=re.compile(r'\b(?:(?:async\s+)?function|class|fn|struct|enum|trait)\s+([A-Za-z_][A-Za-z_0-9]*)')
    for number,line in enumerate(raw.splitlines(),1):
        for m in pattern.finditer(line):result.append({'name':m.group(1),'line':number,'kind':'lexical-named-declaration'})
    return result

def inventory(root=ROOT):
    files=[]
    for path in selected_files(root):
        relative=path.relative_to(root).as_posix();group=category(relative);owner,purpose,migration,tests=GROUPS[group]
        files.append({'path':relative,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'group':group,
                      'authorityOwner':owner,'dataProductPurpose':purpose,'interfaces':symbols(path),
                      'retainedBehavior':'All existing implementation and contract behavior remains in scope; no omission is authorized.',
                      'migrationRequirement':migration,'regressionTests':tests})
    shared=[]
    for manifest in ('docs/reference-inventory/vendored-runtime.json','docs/followup/reference-inventory/vendored-runtime.json'):
        for entry in json.loads((root/manifest).read_text()):
            shared.append({'component':entry.get('component',entry.get('reference')),'path':entry['destination'],
                           'sha256':entry['sha256'],'authorityManifest':manifest,'migration':'Preserve selected bytes, namespace, ownership and license; integrate through the existing adapters.'})
    return {'schema':'wls.vendor-refit-inventory.v1','decision':'docs/adr/20261021-canonical-data-vendor.md',
            'symbolCoverage':'Python AST; lexical named JS/TS/Rust declarations. File membership and hashes are complete for the stated prefixes; this is not a semantic call graph.',
            'prefixes':PREFIXES,'excludedFromOwnedFiles':['adapters/vendor (listed in sharedComponents)','upstream (governed by pinned manifests)','tests (referenced as regression suites)'],
            'taskInventory':{'T':48,'F':24,'M':32,'D1Sections':32},'groups':{k:dict(zip(('owner','purpose','migration','tests'),v)) for k,v in GROUPS.items()},
            'files':files,'sharedComponents':shared,
            'additionalSharedInventories':['adapters/vendor/rustgis-cog/PIN.json','docs/map-workbench/github-review-pins.json','docs/map-workbench/runtime-selection.json','docs/map-workbench/work-order.md'],
            'wholeProjectAccepted':False}

if __name__=='__main__':
    report=inventory();destination=ROOT/'docs/vendor-refit-inventory.json'
    destination.write_text(json.dumps(report,indent=2)+'\n')
    print(f"Inventoried {len(report['files'])} owned modules and {len(report['sharedComponents'])} selected shared files; no scope removed")
