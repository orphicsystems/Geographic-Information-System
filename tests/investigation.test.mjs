import test from 'node:test';
import assert from 'node:assert/strict';
import {loadInvestigation} from '../services/query-api/investigation.mjs';

const cutoff = '2026-10-19T01:00:00Z';
const retained = product => ({status:'retained', product, projectionRef:'pin:'+product, executionRef:'occ:'+product, resultRef:'result:'+product, coverage:{state:'partial'}, physicalAcceptance:'not-established'});

test('one investigation presents three products and does not fill a missing pin', async () => {
  const calls = [];
  const view = await loadInvestigation({
    cutoff,
    purpose: 'owner:tradewind',
    projectionRefs: {materials:'pin:materials', corridor:'pin:corridor'},
    load: async product => {calls.push(product); return retained(product);},
  });
  assert.deepEqual(calls, ['materials', 'corridor']);
  assert.equal(view.schema, 'wls.investigation.v1');
  assert.equal(view.release, 'no-go');
  assert.equal(view.physicalAcceptance, 'not-established');
  assert.equal(view.products.procurement.status, 'unavailable');
  assert.equal(view.products.procurement.reason, 'pin-absent');
  assert.equal(view.products.materials.resultRef, 'result:materials');
  assert.equal(view.coverage, 'partial');
  await assert.rejects(loadInvestigation({
    cutoff, purpose:'owner:tradewind', projectionRefs:{materials:'pin:materials', corridor:'pin:corridor', procurement:'pin:procurement'},
    load: async product => {if(product==='corridor'){const error=Error('blocked'); error.code='rights-blocked'; throw error;} return retained(product);},
  }), error => error.code === 'rights-blocked');
});
