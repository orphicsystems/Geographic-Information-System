"""Versioned measurement assertions. These never reinterpret retained v1 evidence."""
from copy import deepcopy
from datetime import datetime, timezone
from itertools import combinations
from math import isfinite
from .codec import digest, native_loads

SCHEMA = 'wls.measurement-context.v2'
BASIS_FIELDS = ('quantity','unit','classification','classificationEdition','reporter','partner',
                'period','flow','massBasis','currency','valuation','boundaryVersion')
SUPPLIER_FIELDS = ('method','equipment','installation','material','batch')
UNCERTAINTY_KINDS = {'standard-deviation','standard-error','expanded-uncertainty',
                     'confidence-interval','credible-interval','deterministic-bound','model-score','unknown'}

def keys(value, required, optional=()):
    if type(value) is not dict or set(value)-set(required)-set(optional) or set(required)-set(value):
        raise ValueError('contract-fields:'+','.join(required))

def text(value):
    if type(value) is not str or not value.strip() or len(value)>2048:
        raise ValueError('nonempty-bounded-text-required')
    return value

def finite(value):
    if type(value) not in (int,float) or not isfinite(value):
        raise ValueError('finite-noncoercive-number-required')
    return value

def instant(value):
    text(value)
    try:
        dt=datetime.fromisoformat(value.replace('Z','+00:00'))
        if dt.tzinfo is None or dt.utcoffset() is None:raise ValueError()
    except ValueError as e:raise ValueError('aware-timestamp-required') from e
    return dt.astimezone(timezone.utc)

def temporal(value):
    keys(value, ('schema','sourceFrame','raw','eventAt','publishedAt','receivedAt','availableAt',
                 'effectiveFrom','effectiveUntil','correctionLearnedAt','knownAt','provenance'))
    if value['schema']!='wls.temporal.v2':raise ValueError('temporal-schema')
    keys(value['sourceFrame'],('clockId','timeScale','unit','rebootDomain'))
    for v in value['sourceFrame'].values():text(v)
    keys(value['raw'],('text','ticks','timezone','precision'))
    for k in ('text','ticks','timezone','precision'):
        if value['raw'][k] is not None:text(value['raw'][k]) # ticks retained as text, never rounded
    for k in ('eventAt','publishedAt','receivedAt','availableAt','effectiveFrom','effectiveUntil','correctionLearnedAt','knownAt'):
        if value[k] is not None:instant(value[k])
    if not value['provenance']:raise ValueError('time-provenance-required')
    for ref in value['provenance']:text(ref)
    if value['availableAt'] is not None:
        for k in ('receivedAt','publishedAt','correctionLearnedAt'):
            if value[k] is not None and instant(value['availableAt'])<instant(value[k]):
                raise ValueError('availability-precedes-usable-dependency')
    if value['effectiveFrom'] is not None and value['effectiveUntil'] is not None and instant(value['effectiveFrom'])>=instant(value['effectiveUntil']):
        raise ValueError('effective-half-open-interval')
    return deepcopy(value)

def quantity_basis(value):
    keys(value,('schema','kind','dimensions','transformationEvidence'))
    if value['schema']!='wls.quantity-basis.v2' or value['kind'] not in ('public-statistic','supplier-measurement','model'):
        raise ValueError('quantity-basis-schema')
    fields=BASIS_FIELDS+(SUPPLIER_FIELDS if value['kind']=='supplier-measurement' else ())
    keys(value['dimensions'],fields)
    for v in value['dimensions'].values():
        if v is not None:text(v)
    for ref in value['transformationEvidence']:text(ref)
    return deepcopy(value)

def comparable(left,right):
    quantity_basis(left);quantity_basis(right)
    missing=[k for k in set(left['dimensions'])|set(right['dimensions']) if left['dimensions'].get(k) is None or right['dimensions'].get(k) is None]
    changed=[k for k in left['dimensions'] if left['dimensions'].get(k)!=right['dimensions'].get(k)]
    return {'status':'comparable' if not missing and not changed and left['kind']==right['kind'] else 'non-comparable',
            'missing':sorted(missing),'different':sorted(changed),'leftBasisDigest':digest(left),'rightBasisDigest':digest(right)}

def uncertainty(value):
    keys(value,('schema','kind','value','unit','method','evidenceRefs','covariance'),('coverage','samplingDesign'))
    if value['schema']!='wls.uncertainty.v2' or value['kind'] not in UNCERTAINTY_KINDS:raise ValueError('uncertainty-kind')
    text(value['unit']);text(value['method'])
    for ref in value['evidenceRefs']:text(ref)
    kind,v=value['kind'],value['value']
    if kind=='unknown':
        if v is not None or value['covariance'] is not None:raise ValueError('unknown-error-is-not-zero')
    elif kind in {'confidence-interval','credible-interval','deterministic-bound'}:
        if type(v) is not list or len(v)!=2 or finite(v[0])>finite(v[1]):raise ValueError('ordered-interval-required')
        if kind!='deterministic-bound' and not (0<finite(value.get('coverage'))<1):raise ValueError('coverage-required')
    else:
        if finite(v)<0 or (kind=='model-score' and v>1):raise ValueError('uncertainty-domain')
        if kind=='expanded-uncertainty' and 'coverage' not in value:raise ValueError('expanded-method-coverage-required')
    cov=value['covariance']
    if cov is not None:
        keys(cov,('order','units','matrix','knowledge','evidenceRefs','method'))
        if kind=='model-score':raise ValueError('score-is-not-physical-covariance')
        n=len(cov['order'])
        if not n or len(set(cov['order']))!=n or len(cov['units'])!=n or len(cov['matrix'])!=n:raise ValueError('covariance-order')
        if cov['knowledge'] not in ('declared','declared-zero','unknown'):raise ValueError('covariance-knowledge')
        if cov['knowledge']=='unknown':raise ValueError('unknown-covariance-must-stay-unavailable')
        for row in cov['matrix']:
            if len(row)!=n:raise ValueError('covariance-shape')
            for number in row:finite(number)
        if not cov['evidenceRefs']:raise ValueError('covariance-evidence-required')
        # Numerical PSD belongs to the selected native worker, never a replacement tolerance here.
    return deepcopy(value)

def coverage_basis(value):
    keys(value,('components','independenceEvidence','completenessClaimed'))
    if value['completenessClaimed'] is not False:raise ValueError('no-physical-completeness-claim')
    ids={};additive=set()
    for c in value['components']:
        keys(c,('id','kind','status','sources','representedBy','evidenceRefs','reason'))
        text(c['id']);text(c['reason'])
        if c['id'] in ids or c['status'] not in ('included','excluded','represented_by'):raise ValueError('coverage-component')
        if not c['evidenceRefs']:raise ValueError('coverage-evidence')
        ids[c['id']]=c
        if c['status']=='included':
            if additive.intersection(c['sources']):raise ValueError('double-counted-shared-source')
            additive.update(c['sources'])
    for c in ids.values():
        if c['status']=='represented_by':
            target=ids.get(c['representedBy'])
            if not target or target['status']!='included' or not set(c['sources'])<=set(target['sources']):raise ValueError('unbacked-representation')
        elif c['representedBy'] is not None:raise ValueError('representation-status')
        if c['status']=='excluded' and set(c['sources']).intersection(additive):raise ValueError('excluded-source-already-represented-requires-explicit-link')
    if len([c for c in ids.values() if c['status']=='included'])>1 and not value['independenceEvidence']:raise ValueError('identifiers-are-not-independence')
    return deepcopy(value)

def select_dependencies(dependencies,cutoff,*,completed_at=None,boundary_policy='refuse-uncertain',operational=False):
    now=instant(cutoff);missing=[];times=[]
    for d in dependencies:
        text(d['id'])
        t=d.get('availableAt')
        if t is None or instant(t)>now:missing.append(d['id'])
        else:times.append(instant(t))
        if operational and d.get('servingState','active')!='active':missing.append(d['id']+':not-currently-serving')
        if d.get('boundaryUncertain',False) and boundary_policy=='refuse-uncertain':missing.append(d['id']+':uncertain-boundary')
    if boundary_policy!='refuse-uncertain':raise ValueError('unsupported-boundary-policy')
    if completed_at is not None:times.append(instant(completed_at))
    available=max(times).isoformat() if completed_at is not None and not missing and times else None
    return {'status':'eligible' if not missing else 'excluded','missing':missing,'derivedAvailableAt':available,
            'queryVersion':'wls.dependencies-as-of.v2','boundaryPolicy':boundary_policy}

def enrich_legacy(original,assertion):
    """New assertion with a distinct ID; original bytes/digest remain the historical view."""
    return {'schema':SCHEMA,'legacyDigest':digest(original),'original':deepcopy(original),
            'assertion':deepcopy(assertion),'assertionId':digest({'legacyDigest':digest(original),'assertion':assertion}),
            'migrationPolicy':'additive-only; missing covariance/availability stays unknown'}

def no_double_correction(lineage,correction_id):
    if correction_id in [t['correctionId'] for t in lineage]:raise ValueError('correction-already-applied')

def rci_to_mcur(scale,zero,parameter_covariance,*,raw_cross,has_residual=False,batch_size=1):
    """First-order representation change, never a second calibration."""
    if has_residual or batch_size!=1:raise ValueError('lossless-scalar-conversion-unavailable')
    from mcur.core import _covariance
    C=_covariance(parameter_covariance,2,'RCI [scale,zero_raw]')
    if type(raw_cross) is not list or len(raw_cross)!=2:raise ValueError('raw-parameter-cross-terms-required')
    s,z=finite(scale),finite(zero)
    H=((1,0),(-z,-s))
    out=[[sum(H[i][k]*C[k][l]*H[j][l] for k in range(2) for l in range(2)) for j in range(2)] for i in range(2)]
    return {'gain':s,'offset':-s*z,'coefficient_covariance':out,
            'raw_cross':[finite(raw_cross[0]),-z*raw_cross[0]-s*finite(raw_cross[1])],
            'policy':'first-order-representation-alternative','jacobian':[list(r) for r in H]}

def budget_from_declarations(record,*,monte_carlo_draws=None):
    from instrument_chain.uncertainty_budget import from_record,TypeA
    b=from_record(record)
    names=[c.source for c in b.components]
    for a,c in combinations(names,2):
        if (a,c) not in b.correlations and (c,a) not in b.correlations:raise ValueError('undeclared-off-diagonal-correlation')
    result=b.to_record() # reconstructs totals, does not trust serialized u_c/U
    result['contributionMeaning']='diagonal ratios; excludes signed cross terms, not guaranteed additive'
    if monte_carlo_draws is not None:
        if any(isinstance(c,TypeA) for c in b.components):raise ValueError('type-a-monte-carlo-unqualified')
        if type(monte_carlo_draws) is not int or not 100<=monte_carlo_draws<=4096:raise ValueError('monte-carlo-draw-limit')
        result['monteCarlo']=b.monte_carlo(n_draws=monte_carlo_draws,seed=0)
    return result

def aggregate_mean(values,full_covariance,*,same_profile,profile,operation='stfe.window-mean.v1',denominators=None,is_rate=False):
    from mcur.core import assess_feature_compatibility
    if is_rate and (denominators is None or len(denominators)!=len(values)):raise ValueError('rate-denominators-required')
    if is_rate:raise ValueError('rate-composition-requires-separate-operation')
    decision=assess_feature_compatibility(profile,operation,same_profile_for_all_samples=same_profile,
                                         joint_temporal_covariance_declared=full_covariance is not None)
    if decision.status.value=='refused':raise ValueError('feature-composition-refused')
    n=len(values)
    if not n:raise ValueError('empty-mean')
    if n>128:raise ValueError('mean-covariance-dimension-limit')
    variance=None
    if full_covariance is not None:
        import numpy as np
        from instrument_chain.uncertainty_budget import _number
        from geodesic_testbed.engine.transfer import _validated_covariance
        C=_validated_covariance(full_covariance,size=n)
        variance=float(np.sum(C)/n**2)
    return {'mean':sum(finite(x) for x in values)/n,'variance':variance,'compatibility':decision.status.value,
            'approximation':'first-order; full temporal covariance required for uncertainty'}
