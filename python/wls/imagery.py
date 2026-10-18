"""Comparability and independent mask evaluation. No implicit model downloads or GPU use."""
from .validate import instant
from .codec import digest

def comparability(before, after, model, cutoff):
    reasons=[];at=instant(cutoff)
    for label,item in [('before',before),('after',after),('model',model)]:
        if not item.get('availableAt') or instant(item['availableAt'])>at:reasons.append(label+':unavailable-at-cutoff')
        if not item.get('licenseReviewRef'):reasons.append(label+':license-unqualified')
        if not item.get('digest','').startswith('sha256:') or len(item['digest'])!=71:reasons.append(label+':unpinned')
    for field in ('crs','transform','resolution','sensor','bands','processingBaseline','maskPolicy'):
        if before.get(field) is None or before.get(field)!=after.get(field):reasons.append('comparability:'+field)
    if before.get('acquiredAt') is None or after.get('acquiredAt') is None:reasons.append('acquisition-clock-missing')
    elif instant(before['acquiredAt'])>=instant(after['acquiredAt']):reasons.append('acquisition-order')
    for item in (before,after):
        width,height=item.get('width',0),item.get('height',0)
        if type(width) is not int or type(height) is not int or width<1 or height<1 or width*height>262144:reasons.append('pixel-budget')
        if item.get('cloudMaskRef') is None or item.get('validPixelMaskRef') is None:reasons.append('quality-mask-missing')
    if model.get('device')!='cpu':reasons.append('gpu-disabled')
    if not model.get('offlineBundleRef'):reasons.append('offline-model-bundle-missing')
    return {'schema':'wls.imagery-comparability.v1','status':'held' if reasons else 'eligible-for-candidate-processing',
            'reasons':sorted(set(reasons)),'inputRefs':[before.get('id'),after.get('id'),model.get('id')],
            'inputDigest':digest({'before':before,'after':after,'model':model,'cutoff':cutoff}),
            'claims':{'facilityOperatingState':False,'throughput':False,'inventory':False,'verifiedDisruption':False}}

def evaluate_masks(predicted, truth, valid, *, prediction_ref, label_ref, train_groups, evaluation_groups):
    if set(train_groups).intersection(evaluation_groups):raise ValueError('site-time-group-leakage')
    if not label_ref or not prediction_ref or not evaluation_groups:raise ValueError('retained-labels-and-groups-required')
    if not 1<=len(truth)<=262144 or len(predicted)!=len(truth) or len(valid)!=len(truth):raise ValueError('mask-dimensions')
    if any(type(v) is not bool for seq in (predicted,truth,valid) for v in seq):raise ValueError('binary-masks-required')
    tp=fp=fn=tn=0
    for p,t,v in zip(predicted,truth,valid):
        if not v:continue
        if p and t:tp+=1
        elif p:fp+=1
        elif t:fn+=1
        else:tn+=1
    return {'schema':'wls.mask-evaluation.v1','predictionRef':prediction_ref,'labelRef':label_ref,
            'tp':tp,'fp':fp,'fn':fn,'tn':tn,'excludedPixels':len(valid)-sum(valid),
            'iou':tp/(tp+fp+fn) if tp+fp+fn else None,
            'precision':tp/(tp+fp) if tp+fp else None,'recall':tp/(tp+fn) if tp+fn else None,
            'evaluationGroups':list(evaluation_groups),'physicalAcceptance':'not-established'}

def geoai_activation(bundle):
    """Fail before importing code that could download an unpinned checkpoint."""
    if bundle is None:
        return {'status':'blocked','operation':'geoai.change-candidate.v1',
                'reason':'missing-licensed-paired-imagery-pinned-model-and-label-bundle',
                'upstream':'geoai.change_detection.ChangeStarDetection',
                'sourceFinding':'Upstream constructor calls model_fn() before inference; offline constructor/weight loading is not qualified.',
                'executed':False,'device':'disabled'}
    return {'status':'blocked','operation':'geoai.change-candidate.v1',
            'reason':'operator-bundle-requires-offline-constructor-and-cpu-resource-qualification','executed':False,'device':'disabled'}
