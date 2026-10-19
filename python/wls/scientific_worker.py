"""Optional CPU kernels. Fixed imports only; exact request/response bytes are retained by the host."""
from dataclasses import asdict,replace
from datetime import datetime
import json
import sys
import uuid
from .codec import native_loads
from .measurement import keys, finite, instant, budget_from_declarations

OPERATIONS = {
 'tbrt.affine-clock-reconcile.v1': ('org.notationsystems.clocksync','first-order affine time; no trusted time'),
 'mcur.affine-first-order.v1': ('org.notationsystems.calibration','first-order scalar affine measurement'),
 'rci.calibrate.v1': ('instrument_chain','declared shared-profile batch calibration; no traceability claim'),
 'rci.calibrate.v2': ('instrument_chain','declared covariance coverage; completeness is false'),
 'wls.surface-integrate.v1': ('geodesic_testbed','sampled local analytic surface; no freight routing'),
 'wls.surface-inspect.v1': ('geodesic_testbed','sampled first-order postprocessing only'),
 'wls.surface-verify.v1': ('geodesic_testbed','postprocessing replay; does not verify original integration'),
 'wls.uncertainty-budget.v1': ('instrument_chain','declared LPU; Type A Monte Carlo disabled'),
}

def clock(payload):
    from tbrt.cli import reconcile_payload,_frame,_time_point
    from tbrt.clock import TimestampObservation,AffineClockModel,reconcile_time,replay_reconciliation
    output=reconcile_payload(payload)
    raw,m=payload['observation'],payload['model']
    src,ref=_frame(payload['source_frame']),_frame(payload['reference_frame'])
    o=TimestampObservation(raw['device_time'],src,raw['evidence_id'],_time_point(raw.get('received_at')),_time_point(raw.get('known_at')))
    model=AffineClockModel(m['model_id'],src,ref,m['device_origin'],m['reference_origin'],m['skew'],m['offset'],tuple(m['valid_device_interval']),tuple(m.get('synchronization_evidence_ids',[])))
    r=reconcile_time(o,model,payload['joint_covariance'],expected_reference=_frame(payload['expected_reference']),require_synchronization_evidence=True)
    replay_reconciliation(r)
    return {'native':output,'verification':{'verificationId':str(uuid.uuid4()),'scope':'same-environment first-order numerical replay',
            'status':'matched','sourceAuthentication':'not-performed','trustedTime':'not-established'}}

def calibration_objects(payload):
    from mcur.core import Observation,CalibrationProfile,JointCovariance,CrossCovariancePolicy,Interval,EnvironmentReading,EnvironmentRequirement,ServingStatus,ServingState
    keys(payload,('observation','profile','joint','serving'))
    o,p,c=payload['observation'].copy(),payload['profile'].copy(),payload['joint'].copy()
    keys(o,('observation_id','artifact_id','sensor_id','quantity_id','unit','acquired_at','indicated_value','raw_value','environment'))
    keys(p,('profile_id','artifact_id','sensor_id','quantity_id','input_unit','output_unit','gain','offset','coefficient_covariance',
            'valid_from','valid_until','reference_ids','input_range','environment_requirements'))
    keys(c,('values','order','cross_covariance_policy','evidence_ids'))
    o['acquired_at']=instant(o['acquired_at'])
    for e in o['environment']:keys(e,('quantity_id','unit','value'))
    o['environment']=tuple(EnvironmentReading(**e) for e in o['environment'])
    p['valid_from'],p['valid_until']=instant(p['valid_from']),instant(p['valid_until'])
    if p['input_range'] is not None:
        keys(p['input_range'],('minimum','maximum'));p['input_range']=Interval(**p['input_range'])
    env=[]
    for e in p['environment_requirements']:
        keys(e,('quantity_id','unit','interval'));keys(e['interval'],('minimum','maximum'))
        env.append(EnvironmentRequirement(e['quantity_id'],e['unit'],Interval(**e['interval'])))
    p['environment_requirements']=tuple(env)
    c['cross_covariance_policy']=CrossCovariancePolicy(c['cross_covariance_policy'])
    serving=None
    if payload['serving'] is not None:
        s=payload['serving'].copy();keys(s,('record_id','profile_id','reported_at','state'))
        s['reported_at']=instant(s['reported_at']);s['state']=ServingState(s['state']);serving=ServingStatus(**s)
    return Observation(**o),CalibrationProfile(**p),JointCovariance(**c),serving

def calibration(payload):
    from mcur.core import calibrate
    o,p,c,s=calibration_objects(payload)
    r=calibrate(o,p,c,serving_status=s)
    def mapping(value):
        if isinstance(value,datetime):return value.isoformat()
        if isinstance(value,dict):return {k:mapping(v) for k,v in value.items()}
        if isinstance(value,(list,tuple)):return [mapping(v) for v in value]
        return value
    return mapping(asdict(r))

def surface_integrate(p):
    import numpy as np
    from geodesic_testbed.engine.surfaces import built_in
    from geodesic_testbed.engine.envelope import integrate_path
    from geodesic_testbed.engine.record import Units
    from geodesic_testbed.engine.routing import assess_route,RouteConstraints
    keys(p,('surface','chart','start','length','steps','method','units','frame','refinementTolerance','perturbation','initialCovariance','constraints','boundaryClearance'))
    if p['surface'] not in {'plane','sphere','cylinder','pseudosphere','saddle','torus'}:raise ValueError('unsupported-analytic-surface')
    if p['frame']!='local-model-ambient' or p['units']!={'length':'m','angle':'radian'}:raise ValueError('local-model-frame-and-units-required')
    if p['method']!='rk4' or type(p['steps']) is not int or not 4<=p['steps']<=128:raise ValueError('bounded-rk4-grid-required')
    if finite(p['length'])<=0 or p['length']>4:raise ValueError('local-path-length-limit')
    if finite(p['refinementTolerance'])<=0:raise ValueError('refinement-tolerance-required')
    keys(p['start'],('u0','v0','heading'))
    for v in p['start'].values():finite(v)
    keys(p['perturbation'],('lateral','heading'))
    for v in p['perturbation'].values():
        if finite(v)<0:raise ValueError('nonnegative-input-box-required')
    keys(p['constraints'],(),('max_cross_track_error','max_heading_error','min_boundary_clearance','max_path_length'))
    for v in p['constraints'].values():
        if v is not None:finite(v)
    s=built_in(p['surface'])
    keys(p['chart'],('u','v'))
    for axis in ('u','v'):
        bounds=p['chart'][axis]
        if type(bounds) is not list or len(bounds)!=2 or not finite(bounds[0])<finite(bounds[1]):raise ValueError('finite-local-chart-required')
        if bounds[0]<getattr(s.chart,axis+'_min') or bounds[1]>getattr(s.chart,axis+'_max'):raise ValueError('local-chart-exceeds-native-domain')
    # A declared finite local patch avoids encoding infinity as exchange evidence.
    # No rounding or nonfinite-to-null diagnostic normalizer touches scientific arrays.
    s=replace(s,chart=replace(s.chart,u_min=p['chart']['u'][0],u_max=p['chart']['u'][1],
              v_min=p['chart']['v'][0],v_max=p['chart']['v'][1],u_period=None,v_period=None))
    s.require_valid_chart(p['start']['u0'],p['start']['v0'])
    coarse,fine=[integrate_path(s,**p['start'],length=p['length'],n_steps=p['steps']*factor,method='rk4',on_chart_exit='raise') for factor in (1,2)]
    # Both geometry and the Jacobi operator must meet the declared refinement check.
    geometry_error=float(np.max(np.abs(coarse.points-fine.points[::2])))
    operator_error=float(np.max(np.abs(coarse.transfer_map.matrices()-fine.transfer_map.matrices()[::2])))
    if max(geometry_error,operator_error)>p['refinementTolerance']:raise ValueError('refinement-policy-not-met')
    phi=fine.transfer_map;tol=p['perturbation']
    lateral,heading=phi.propagate(tol['lateral'],tol['heading'])
    covariance=None if p['initialCovariance'] is None else phi.propagate_covariance(p['initialCovariance']).tolist()
    constraints=RouteConstraints(**p['constraints'])
    record=fine.as_transfer_record(units=Units('m','radian'),include_geometry=True,coordinate_frame='local-model-ambient')
    route=assess_route(record,max_lateral=tol['lateral'],max_heading=tol['heading'],constraints=constraints,
                       boundary_clearance=None if p['boundaryClearance'] is None else np.array(p['boundaryClearance']))
    # Native route summary has infinity for no focus; use a labeled unavailable field, not diagnostic rounding.
    assessment=route.to_dict()
    for key,value in list(assessment.items()):
        if isinstance(value,float) and not np.isfinite(value):assessment[key]=None
    return {'record':record.to_dict(),'positions':fine.points.tolist(),'arcLengths':fine.arc_length.tolist(),
            'chart':fine.chart,'surface':s.name,'propagated':{'lateral':lateral.tolist(),'heading':heading.tolist()},
            'inputBoxWorstCaseOffset':phi.worst_case_offset(tol['lateral'],tol['heading']).tolist(),
            'propagatedCovariance':covariance,'wronskianDrift':phi.wronskian_drift.tolist(),'sampledAssessment':assessment,
            'requiredInputs':list(constraints.required_inputs()),
            'refinement':{'coarseSteps':p['steps'],'fineSteps':2*p['steps'],'geometryMaxAbsolute':geometry_error,
                          'operatorMaxAbsolute':operator_error,'tolerance':p['refinementTolerance'],'status':'met'},
            'scope':'sampled local first-order model; no continuous clearance, terrain or freight-route certification'}

def invoke(request):
    keys(request,('operation','payload'))
    op,p=request['operation'],request['payload']
    if op=='tbrt.affine-clock-reconcile.v1':return clock(p)
    if op=='mcur.affine-first-order.v1':return calibration(p)
    if op in ('rci.calibrate.v1','rci.calibrate.v2'):
        from instrument_chain.ciw_adapter import handle_request
        if p.get('operation_id')!=op:raise ValueError('operation-binding')
        response=handle_request(p)
        if response['status']!='ok':raise ValueError('native-refusal:'+json.dumps(response['refusal'],allow_nan=False))
        return response
    if op=='wls.surface-integrate.v1':return surface_integrate(p)
    if op=='wls.surface-inspect.v1':
        from geodesic_testbed.inspection import evaluate,decode,canonical
        keys(p,('request','records'));captured=decode(canonical(p))
        return evaluate(captured['request'],captured['records'])
    if op=='wls.surface-verify.v1':
        from geodesic_testbed.inspection import verify
        keys(p,('report','expectedRequest'));return verify(p['report'],p['expectedRequest'])
    if op=='wls.uncertainty-budget.v1':
        keys(p,('record','monteCarloDraws'));return budget_from_declarations(p['record'],monte_carlo_draws=p['monteCarloDraws'])
    raise ValueError('unregistered-scientific-operation')

if __name__=='__main__':
    try:
        raw=sys.stdin.buffer.read(1048577)
        if len(raw)>1048576:raise ValueError('input-limit')
        out=invoke(native_loads(raw))
        serialized=json.dumps(out,ensure_ascii=False,allow_nan=False,separators=(',',':'))
    except (ValueError,KeyError,TypeError,OverflowError) as exc:
        message=str(exc)[:2000]
        category='numerical-validity'
        if any(term in message.lower() for term in ('validity','expired','range','environment','chart','profile','sensor','quantity','unit','unsupported','constraint','boundary_clearance')):category='physical-applicability'
        if any(term in message.lower() for term in ('fields','schema','numeric','duplicate','input-limit','shape','finite','json')):category='transport-contract'
        if 'unqualified' in message or 'unavailable' in message:category='unsupported-inference'
        sys.stderr.write('WLS_SCIENTIFIC_REFUSAL '+json.dumps({'category':category,'message':message},allow_nan=False));raise SystemExit(2)
    sys.stdout.write(serialized)
