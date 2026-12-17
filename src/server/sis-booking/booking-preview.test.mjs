import test from "node:test";
import assert from "node:assert/strict";
import { parsePreview, processPreview, matchesSecret, PREVIEW_COMPANY } from "./booking-preview.mjs";
const sample={company:PREVIEW_COMPANY,consent:true,service:"Splatter Paint Party",details:"Twenty children. Internal QA."};
test("only labeled synthetic test is accepted",()=>{
  assert.equal(parsePreview({...sample,company:"Other school"}),null);
  assert.equal(parsePreview({...sample,consent:false}),null);
  assert.equal(parsePreview(sample).email,"party-test@example.invalid");
  assert.match(parsePreview(sample).details,/^\[TEST ONLY\]/);
  assert.equal(matchesSecret("short","short"),false);
});
test("saved lead without mail and confirmed replay are correctly distinguished",async()=>{
 const first=await processPreview(sample,{save:async()=>({lead_id:"sis",created:true}),notify:async()=>({sent:false})});
 assert.equal(first.status,502);
 assert.equal(first.body.saved,true);
 assert.equal(first.body.notified,false);
 const replay=await processPreview(sample,{save:async()=>({lead_id:"sis",notified:true}),notify:async()=>assert.fail("duplicate mail")});
 assert.equal(replay.status,200);
 assert.equal(replay.body.notified,true);
});
