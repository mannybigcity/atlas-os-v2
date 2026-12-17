import test from "node:test";
import assert from "node:assert/strict";
import {processPreview,matchesSecret} from "./booking-preview.mjs";
import {makePreviewGateway} from "../../../docs/sis-booking-preview-kit/netlify/functions/sis-booking-preview.mjs";

const requestBody = {company:"Pewter's Preschool Academy",service:"Splatter Paint Party",details:"20 children. Test.",consent:true};
const origin="https://sis-preview.example";
const env = {CONTEXT:"deploy-preview",SIS_BOOKING_PREVIEW_ENABLED:"true",SIS_BOOKING_PREVIEW_STAFF_CODE:"s".repeat(36),SIS_BOOKING_PREVIEW_SHARED_SECRET:"c".repeat(36),SIS_BOOKING_PREVIEW_ATLAS_ORIGIN:"https://atlas-preview.example"};
const request = (payload=requestBody, code=env.SIS_BOOKING_PREVIEW_STAFF_CODE, from=origin) => new Request(origin+"/.netlify/functions/sis-booking-preview", {
 method:"POST",headers:{"Origin":from,"Content-Type":"application/json","X-SIS-Preview-Code":code},body:JSON.stringify(payload)
});
function harness({mailSucceeds=true}={}){
 let lead=null, writes=0, sends=0;
 const gateway = makePreviewGateway(env,async (url, options)=>{
   assert.equal(String(url),"https://atlas-preview.example/api/sis/booking-preview");
   assert.equal(options.redirect,"error");
   assert.equal(matchesSecret(options.headers.Authorization,"Bearer "+env.SIS_BOOKING_PREVIEW_SHARED_SECRET),true);
   const result=await processPreview(JSON.parse(options.body),{
     save:async(input)=>{ assert.equal(input.company,requestBody.company); assert.match(input.details,/^\[TEST ONLY\]/);
       if(lead)return {...lead,created:false};writes++;lead={lead_id:"sis-lead-1",created:true,notified:false};return lead; },
     notify:async(input)=>{assert.equal(input.email,"party-test@example.invalid"); sends++; return {sent:mailSucceeds};},
     markNotified:async()=>{lead.notified=true;}
   });
   return Response.json(result.body,{status:result.status});
 });
 return {gateway,counts:()=>({writes,sends})};
}
test("one school preview goes through gateway, SIS write, notification, and no duplicate",async()=>{
 const h=harness(); let r=await h.gateway(request()); assert.equal(r.status,201); assert.equal((await r.json()).notified,true);
 r=await h.gateway(request());assert.equal(r.status,200);assert.deepEqual(h.counts(),{writes:1,sends:1});
});
test("wrong preview code, cross-site posts, and production do not forward", async()=>{
 const blocked=()=>assert.fail("forwarded");
 const g=makePreviewGateway(env,blocked);
 assert.equal((await g(request(requestBody,"wrong"))).status,403);
 assert.equal((await g(request(requestBody,undefined,"https://other.example"))).status,403);
 assert.equal((await makePreviewGateway({...env,CONTEXT:"production"},blocked)(request())).status,404);
 assert.equal((await makePreviewGateway({...env,SIS_BOOKING_PREVIEW_ATLAS_ORIGIN:"https://atlasforentrepreneurs.com"},blocked)(request())).status,503);
});
test("malformed data and tenant names cannot replace the fixed SIS test",async()=>{
 const h=harness();
 assert.equal((await h.gateway(request({...requestBody,company:"Other company"}))).status,400);
 assert.equal((await h.gateway(request({...requestBody,consent:false}))).status,400);
 assert.deepEqual(h.counts(),{writes:0,sends:0});
});
test("mail failure reports a saved lead without falsely claiming delivery",async()=>{
 const h=harness({mailSucceeds:false}); const r=await h.gateway(request()); assert.equal(r.status,502);
 assert.deepEqual(await r.json(),{ok:false,saved:true,notified:false,requestId:"sis-booking-preview-pewters-preschool-v1"});
 await h.gateway(request()); assert.deepEqual(h.counts(),{writes:1,sends:2});
});
