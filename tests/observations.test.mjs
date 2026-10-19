import test from 'node:test';
import assert from 'node:assert/strict';
import {withFixtureLedger} from '../tools/followup_ledger_fixture.mjs';
test('canonical Ledger observation retries do not add samples; conflicting bytes have their own retained admission',async()=>{
 await withFixtureLedger(async({adapter,request,capture})=>{
  const req=request('fixture:observation',{raw:10,quality:{acquisition:'received',timing:'device_clock',calibration:'none',inference:'not_run'}});
  const first=await capture.capture(req,{transmissionId:'one',receivedAt:'2026-10-18T09:10:00Z'});
  const repeat=await capture.capture(req,{transmissionId:'two',receivedAt:'2026-10-18T10:00:00Z'});
  const conflict=await capture.capture(request('fixture:observation',{raw:20}),{transmissionId:'three',receivedAt:'2026-10-18T10:00:00Z'});
  assert.equal(first.sampleCountDelta,1);assert.equal(repeat.status,'retransmission');assert.equal(repeat.sampleCountDelta,0);
  assert.equal(conflict.status,'conflict');assert.equal(conflict.sampleCountDelta,0);
  const old=await adapter.read('fixture:observation');assert.equal(JSON.parse(old.bytes).raw,10);
  assert.equal(old.row.data.candidate.assertion.availableAt,'2026-10-18T09:10:00Z');
  const retained=JSON.parse((await adapter.read(conflict.conflictId)).bytes);
  assert.equal(retained.observationId,'fixture:observation');assert.equal(retained.canonicalChoice,null);
  assert.equal(JSON.parse(Buffer.from(retained.incomingBytesHex,'hex')).raw,20);
 });
});
