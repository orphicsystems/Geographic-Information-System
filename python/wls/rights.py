"""Pure policy evaluation. No policy is a source-rights grant by this evaluator."""
from .validate import instant

ACTIONS=frozenset({'access','retention','transformation','internal-display','redistribution','commercial-use'})
def evaluate(profile, action, product, at):
    if action not in ACTIONS: return {'allowed':False,'reason':'unknown-action'}
    try:
        current=instant(at)
        if current.tzinfo is None: raise ValueError()
        if product not in profile['allowedProducts']: return {'allowed':False,'reason':'product-out-of-scope'}
        gate=profile['gates'][action]
        if gate['state']!='allowed': return {'allowed':False,'reason':gate['state']}
        for field in ['reviewedTermsRef','reviewer','rightsVersion','reviewedAt','effectiveFrom','expiresAt']:
            if not gate.get(field): return {'allowed':False,'reason':'incomplete-qualification'}
        start,expiry,review=map(instant,[gate['effectiveFrom'],gate['expiresAt'],gate['reviewedAt']])
        if start.tzinfo is None or expiry.tzinfo is None or review.tzinfo is None: raise ValueError()
        if current<start or current<review: return {'allowed':False,'reason':'not-yet-qualified'}
        if current>=expiry: return {'allowed':False,'reason':'expired'}
        if expiry<=start: return {'allowed':False,'reason':'invalid-validity-interval'}
        return {'allowed':True,'reason':'qualified-scope','rightsVersion':gate['rightsVersion']}
    except (KeyError,TypeError,ValueError): return {'allowed':False,'reason':'malformed-qualification'}
