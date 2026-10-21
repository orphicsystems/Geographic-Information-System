"""Allowlisted native calls; source roots supplied by trusted launch configuration."""
import json
import sys
from .codec import native_loads

def invoke(request):
    if set(request) != {'operation','payload'}:raise ValueError('worker-envelope-fields')
    op,p=request['operation'],request['payload']
    if op=='wls.maritime.port-call-candidates.v1':
        from .maritime import port_call_candidates
        return port_call_candidates(p)
    if op=='wls.attachment.inspect-pdf.v1':
        from .pdf_attachments import inspect_pdf
        return inspect_pdf(p)
    if op in {'wls.read.aggregate.v1','wls.read.temporal-join.v1','wls.read.chronological-paths.v1'}:
        from .read_analysis import aggregate,temporal_join,chronological_paths
        return {'wls.read.aggregate.v1':aggregate,'wls.read.temporal-join.v1':temporal_join,'wls.read.chronological-paths.v1':chronological_paths}[op](p)
    if op=='wls.attachment.inspect.v1':
        from .attachments import inspect_attachment
        return inspect_attachment(p)
    if op=='wls.imagery.absolute-difference.v1':
        from .imagery import difference_candidates
        return difference_candidates(p)
    if op in {'wls.framemapper.inspect-state.v1','wls.framemapper.inspect-industrial.v1','wls.framemapper.inspect-scenes.v1'}:
        from .framemapper import invoke as frame_invoke
        return frame_invoke(op,p)
    if op=='wls.spectral-reference.v1':
        from .spectral import solve
        return solve(p)
    if op.startswith('wls.geo.'):
        from .spatial import invoke as spatial_invoke
        return spatial_invoke(op,p)
    if op=='cbsr.affine-exact.v1':
        from cbsr.affine import reconcile_affine_exact
        return reconcile_affine_exact(p)
    if op=='bench.evaluate.v1':
        from state_estimation_testbed.evaluation import evaluate_samples
        return evaluate_samples(p['samples'],model_ref=p['model_ref'])
    if op=='bench.verify-replay.v1':
        from state_estimation_testbed.replay import verify_replay_bundle
        return verify_replay_bundle(p['bundle'], replay_results=p.get('replay_results'), verifier_ref=p.get('verifier_ref','set:replay-binding.v1'), created_at=p.get('created_at'))
    if op=='wls.material-exposure.v1':
        from .products import exposure
        return exposure(**p)
    if op=='wls.corridor-evidence.v1':
        from .products import corridor
        return corridor(**p)
    if op=='wls.procurement-revisions.v1':
        from .products import procurement
        return procurement(**p)
    if op=='wls.temporal-features.v1':
        from .products import temporal_features
        return temporal_features(**p)
    raise ValueError('unsupported-operation')

if __name__=='__main__':
    # RLIMITs are set before Python starts. Limit even direct invocations.
    raw=sys.stdin.buffer.read(1048577)
    if len(raw)>1048576:raise ValueError('input-limit')
    value=invoke(native_loads(raw.decode('utf-8')))
    sys.stdout.write(json.dumps(value,ensure_ascii=False,allow_nan=False,separators=(',',':')))
