// Offline tests for publication-writeback.mjs and usage logging (no network). Run: node test-writeback.mjs
import assert from 'node:assert/strict';
process.env.PUBLICATION_WRITEBACK_KEY='k'.repeat(32);process.env.AIRTABLE_TOKEN='x';process.env.AIRTABLE_BASE_ID='appX';
const {writeOne,default:handler}=await import('./netlify/functions/publication-writeback.mjs');
const {usageLog,resetUsage,usageSummary,usageLine}=await import('./netlify/functions/_openai.mjs');
const item=()=>({articleId:'6b17c6692d865735b210c2b9',code:'FC01',assetRecordId:'recuN7aJRFHke63Pb',publishedUrl:'https://peterborough.homesellerinsider.co.uk/a/x-y',publishedAt:'2026-12-08T09:48:13.500Z',editionName:'Peterborough HSI'});
function fake(state){return async(table,{params={},method='GET',body}={})=>{
  state.calls.push([table,method]);
  if(table==='Content Assets'&&method==='GET')return{records:state.asset?[state.asset]:[]};
  if(table==='Content Assets'&&method==='PATCH'){state.asset.fields['Published URL']=body.records[0].fields['Published URL'];return{records:[state.asset]}}
  if(table==='Publication History'&&method==='GET')return{records:state.hist?[state.hist]:[]};
  if(table==='Publication History'&&method==='PATCH'){state.hist.fields['Usage Type']=body.records[0].fields['Usage Type'];return{records:[state.hist]}}
  if(table==='Publication History'&&method==='POST'){if(state.reject&&state.reject.test(Object.keys(body.records[0].fields).join())&&state.rejectCount-->0){const e=new Error('x');e.status=422;e.details={error:'bad'};throw e}state.hist={id:'recHIST000000001',fields:body.records[0].fields};return{records:[state.hist]}}
  throw new Error('unexpected '+table+method)}}
const S=()=>({calls:[],asset:{id:'recuN7aJRFHke63Pb',fields:{'Asset ID':'A1',Publication:['recPUB']}},hist:null});
// create path
let s=S();let r=await writeOne(item(),fake(s));assert.equal(r.status,'ok');assert.equal(r.asset,'updated');assert.equal(r.history,'created');assert.deepEqual(s.hist.fields['Asset ID'],['recuN7aJRFHke63Pb']);assert.deepEqual(s.hist.fields.Publication,['recPUB']);assert.equal(s.hist.fields['Usage Type'],'Standalone Article');
// idempotent second call: nothing duplicated
r=await writeOne(item(),fake(s));assert.equal(r.asset,'unchanged');assert.equal(r.history,'exists');assert.equal(s.calls.filter(c=>c[1]==='POST').length,1);
// conflict: different URL already present is never overwritten
s=S();s.asset.fields['Published URL']='https://other.example/a/z';r=await writeOne(item(),fake(s));assert.equal(r.asset,'conflict');assert.equal(r.status,'attention');assert.equal(s.asset.fields['Published URL'],'https://other.example/a/z');
// 422 on link form falls back to text form
s=S();s.reject=/Asset ID/;s.rejectCount=1;r=await writeOne(item(),fake(s));assert.equal(r.history,'created');assert.equal(typeof s.hist.fields['Asset ID'],'string');
// validation
for(const bad of [{articleId:'nope'},{assetRecordId:'x'},{publishedUrl:'http://x'},{publishedAt:'yesterday'}]){r=await writeOne({...item(),...bad},fake(S()));assert.equal(r.status,'rejected')}
s=S();s.asset=null;r=await writeOne(item(),fake(s));assert.equal(r.status,'rejected');
// handler auth
const req=(h,b)=>new Request('https://x/f',{method:'POST',headers:h,body:JSON.stringify(b)});
assert.equal((await handler(req({},{items:[item()]}))).status,401);
assert.equal((await handler(new Request('https://x/f',{method:'GET'}))).status,405);
assert.equal((await handler(req({'x-ics-writeback-key':'k'.repeat(32)},{items:[]}))).status,400);
const saved=process.env.PUBLICATION_WRITEBACK_KEY;delete process.env.PUBLICATION_WRITEBACK_KEY;assert.equal((await handler(req({'x-ics-writeback-key':'a'},{items:[item()]}))).status,503);process.env.PUBLICATION_WRITEBACK_KEY=saved;
// usage logging
resetUsage();usageLog.calls.push({model:'m1',in:1000,out:500,web:true,ms:2000},{model:'m1',in:2000,out:1000,web:false,ms:3000});
usageLog.calls.push({model:'m1',in:0,out:0,cached:0,reasoning:0,searches:0,web:false,ms:1000,failed:true});usageLog.calls[0].cached=400;usageLog.calls[0].searches=2;
let u=usageSummary();assert.equal(u.input_tokens,3000);assert.equal(u.output_tokens,1500);assert.equal(u.calls,3);assert.equal(u.failed_calls,1);assert.equal(u.cached_input_tokens,400);assert.equal(u.web_searches,2);assert.equal(u.web_calls,1);assert.equal(u.model_seconds,6);assert.equal(u.estimated_cost,undefined);
process.env.ICS_PRICE_TABLE=JSON.stringify({m1:{in_per_m:2,out_per_m:8,currency:'USD'}});u=usageSummary();assert.equal(u.estimated_cost,0.018);
assert.ok(usageLine().startsWith('Usage: {'));assert.ok(!/key|token|secret|authorization/i.test(usageLine().replace(/input_tokens|output_tokens/g,'')));
console.log('all writeback and usage tests passed');
