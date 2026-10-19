import test from 'node:test';
import assert from 'node:assert/strict';
import {permitsPurposes} from '../services/pipeline/access.mjs';
test('purpose grants are explicit, typed and exact; legacy profiles assert no scoped grant',()=>{
 assert.equal(permitsPurposes({},[]),true);
 assert.equal(permitsPurposes({},['investigation']),false);
 assert.equal(permitsPurposes({allowedPurposes:['investigation']},[]),false);
 assert.equal(permitsPurposes({allowedPurposes:['investigation']},['investigation']),true);
 for(const allowed of ['investigation',null,[],['investigation','investigation'],[' ']])assert.equal(permitsPurposes({allowedPurposes:allowed},['investigation']),false);
 assert.equal(permitsPurposes({allowedPurposes:['investigation']},['invest']),false);
});
