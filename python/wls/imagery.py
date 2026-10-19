"""Comparability and independent mask evaluation. No implicit model downloads or GPU use."""
from .validate import instant
from .codec import digest
import math
import re

def comparability(before, after, model, cutoff):
    reasons=[];at=instant(cutoff)
    for label,item in [('before',before),('after',after),('model',model)]:
        if not item.get('availableAt') or instant(item['availableAt'])>at:reasons.append(label+':unavailable-at-cutoff')
        if not item.get('licenseReviewRef'):reasons.append(label+':license-unqualified')
        if not re.fullmatch(r'sha256:[a-f0-9]{64}',item.get('digest','')):reasons.append(label+':unpinned')
    for field in ('crs','transform','resolution','sensor','bands','processingBaseline','maskPolicy','width','height'):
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

def difference_candidates(payload):
    """Explicit non-learned baseline, not activation of the GeoAI model.

    Prepared raster samples are bound separately from original raster bytes. The
    trusted retention adapter must resolve their preparation provenance; a digest
    supplied here alone never asserts admission or authentic source attribution.
    """
    if type(payload) is not dict or set(payload)!={'before','after','model','cutoff'}:raise ValueError('imagery-payload-fields')
    before,after,model,cutoff=(payload[k] for k in ('before','after','model','cutoff'))
    if type(model) is not dict or set(model)!={'metadata','configuration','configurationDigest'}:raise ValueError('imagery-model-fields')
    config=model['configuration']
    if set(config)!={'schema','operation','threshold','scale','offset'} or config['schema']!='wls.imagery-difference-model.v1' or config['operation']!='wls.imagery.absolute-difference.v1':raise ValueError('imagery-model-profile')
    if digest(config)!=model['configurationDigest'] or model['metadata'].get('digest')!=model['configurationDigest']:raise ValueError('imagery-model-binding')
    threshold,scale,offset=(config[k] for k in ('threshold','scale','offset'))
    numeric=lambda v:type(v) in (int,float) and math.isfinite(v)
    if not numeric(threshold) or not 0<threshold<=1 or not numeric(scale) or scale<=0 or not numeric(offset):raise ValueError('imagery-normalization-policy')
    for image in (before,after):
        if type(image) is not dict or set(image)!={'metadata','samples','valid','cloud','preparationRef','preparedDigest'}:raise ValueError('imagery-prepared-fields')
        if type(image['preparationRef']) is not str or not image['preparationRef']:raise ValueError('imagery-preparation-required')
        body={k:v for k,v in image.items() if k!='preparedDigest'}
        if digest(body)!=image['preparedDigest']:raise ValueError('imagery-prepared-binding')
    comparison=comparability(before['metadata'],after['metadata'],model['metadata'],cutoff)
    if comparison['status']!='eligible-for-candidate-processing':raise ValueError('imagery-comparability-held:'+','.join(comparison['reasons']))
    meta=before['metadata'];count=meta['width']*meta['height']
    if meta.get('crs') not in ('EPSG:4326','OGC:CRS84'):raise ValueError('imagery-unqualified-crs')
    # Reserve the native occurrence's duplicate payload/hex/seal envelope inside
    # the unchanged 1 MiB transport; a raster-only budget is insufficient.
    if count>4096 or meta.get('bands')!=['single-comparable-band']:raise ValueError('imagery-baseline-pixel-or-band-profile')
    transform=meta.get('transform')
    if type(transform) is not list or len(transform)!=6 or not all(numeric(v) for v in transform) or transform[1]*transform[5]-transform[2]*transform[4]==0:raise ValueError('imagery-transform')
    for image in (before,after):
        if any(type(image[k]) is not list or len(image[k])!=count for k in ('samples','valid','cloud')):raise ValueError('imagery-pixel-dimensions')
        if any(type(v) is not bool for k in ('valid','cloud') for v in image[k]):raise ValueError('imagery-binary-quality-mask')
        if any(v is not None and not numeric(v) for v in image['samples']):raise ValueError('imagery-nonfinite-samples')
        if any(v is None and valid and not cloud for v,valid,cloud in zip(image['samples'],image['valid'],image['cloud'])):raise ValueError('imagery-unmasked-missing-sample')
    valid=[bool(before['valid'][i] and after['valid'][i] and not before['cloud'][i] and not after['cloud'][i] and before['samples'][i] is not None and after['samples'][i] is not None) for i in range(count)]
    score=[None]*count;mask=[False]*count
    for i in range(count):
        if not valid[i]:continue
        a=(before['samples'][i]-offset)*scale;b=(after['samples'][i]-offset)*scale
        if not math.isfinite(a) or not math.isfinite(b) or not 0<=a<=1 or not 0<=b<=1:raise ValueError('imagery-normalized-range')
        score[i]=abs(b-a);mask[i]=score[i]>=threshold
    return {'schema':'wls.imagery-change-candidates.v1','operation':config['operation'],'inputDigest':digest(payload),
            'inputRefs':comparison['inputRefs'],'preparedRefs':[before['preparationRef'],after['preparationRef']],
            'preparedDigests':[before['preparedDigest'],after['preparedDigest']],'modelConfigurationDigest':model['configurationDigest'],
            'cutoff':cutoff,'width':meta['width'],'height':meta['height'],'crs':meta['crs'],'transform':transform,
            'validMask':valid,'candidateMask':mask,'score':score,'validPixels':sum(valid),'excludedPixels':count-sum(valid),
            'candidatePixels':sum(mask),'candidateMaskDigest':digest(mask),'coverage':'observed-valid-pixels' if all(valid) else 'partial',
            'scoreSemantics':'absolute normalized single-band change; not probability or physical uncertainty',
            'physicalAcceptance':'not-established','provenanceStatus':'caller-bound prepared inputs; Ledger resolution is separate',
            'claims':comparison['claims']}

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
