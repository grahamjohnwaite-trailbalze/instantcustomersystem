import {TABLES,airtableRequest,cleanRecord,json,listAll,publicError,readJson} from './_airtable.mjs';

const ALLOWED_MODES=new Set(['CREATE NEW','REUSE','LOCALISE','REFRESH']);
const text=(v)=>String(v??'').trim();
const normalMode=(x)=>{const v=text(x||'CREATE NEW').toUpperCase();return ALLOWED_MODES.has(v)?v:'CREATE NEW'};
const markerOrder=(notes='')=>{
  const t=String(notes||'');
  let m=t.match(/PUBLISH NOW — Final Running Order (\d{1,3})\./i);if(m)return Number(m[1]);
  m=t.match(/ICS CANDIDATE QUEUE(?:\s+V[0-9.]+)?\s+—\s+Article\s+(\d{1,3})\./i);if(m)return Number(m[1]);
  m=t.match(/SMART PLAN\s+(?:CREATE NEW|REUSE|LOCALISE|REFRESH)\s+—\s+Article\s+(\d{1,3})\./i);return m?Number(m[1]):NaN;
};
const isSuperseded=(r)=>/SUPERSEDED BY LOCKED SMART PLAN/.test(String(r?.fields?.Notes||''));
const isActiveApproved=(r,max)=>{const n=Number(r?.fields?.['Section Order']);return Number.isInteger(n)&&n>=1&&n<=max&&markerOrder(r?.fields?.Notes)===n&&!isSuperseded(r)};
const issueRows=async(issueId)=>(await listAll(TABLES.sections)).map(cleanRecord).filter(r=>(r.fields.Issues||[]).includes(issueId));
function fieldsFor(issueId,a,order){
  const mode=normalMode(a.mode),title=text(a.title)||`Article ${order}`,question=text(a.question)||title;
  const marker=`SMART PLAN ${mode} — Article ${String(order).padStart(2,'0')}.`;
  const length=String(a.article_length||a.length||'FULL').toUpperCase()==='SHORT'?'SHORT':'FULL';
  return {Issues:[issueId],'Section Title':title,'Section Order':order,'Section Type':'Anchor','Section Status':'Planned','Reader Hook':text(a.hook)||title,'Core Reader Question':question,'Universal Reader Problem':text(a.problem),'Reader Type':text(a.reader),'Emotional Outcome':'Curious','Reader Value':text(a.value),'Local Proof Needed':text(a.local_proof),'Evidence Required':text(a.evidence),'Evidence Status':'Needs Update','Commercial Lane':text(a.lane)||'Open','Commercial Pathway':text(a.partner_path),'Primary Next Action':text(a.cta_text),'CTA Type':text(a.cta_type)||'None','CTA Text':text(a.cta_text),'Archive Similarity Status':'Review','Reuse / Localisation Potential':'Review after publication',Notes:`${marker}\nARTICLE LENGTH CLASS: ${length}\nCORE SUBJECT: ${text(a.core_subject)||question}\nLOCALISATION MODEL: CORE SUBJECT + LOCAL PROOF\nWhy now: ${text(a.why_now)}\nReader question: ${question}\nSTEP 3 HANDOFF v3.40.21: materialised from the authoritative locked plan and fresh-read verified.`,'Section QA Result':'Not Checked','Section Final Copy':'','Primary Hot Button':'','Evidence Checked Date':'','Source / Reference Link 1':'','Action Destination URL':'','Archive Similarity Note':''};
}
const chunks=(arr,n)=>{const out=[];for(let i=0;i<arr.length;i+=n)out.push(arr.slice(i,i+n));return out};
export default async(request)=>{try{
  if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
  const data=await readJson(request),issueId=text(data.issueId),expected=Number(data.expected||30);
  if(!issueId)return json(400,{ok:false,error:'issueId is required.'});
  if(!Number.isInteger(expected)||expected<1||expected>60)return json(400,{ok:false,error:'expected must be between 1 and 60.'});
  const supplied=Array.isArray(data.articles)?data.articles:[];
  const articleMap=new Map();
  for(const a of supplied){const n=Number(a?.order);if(Number.isInteger(n)&&n>=1&&n<=expected&&!articleMap.has(n))articleMap.set(n,{...a,order:n});}
  const suppliedMissing=Array.from({length:expected},(_,i)=>i+1).filter(n=>!articleMap.has(n));
  if(suppliedMissing.length)return json(422,{ok:false,error:`Locked plan payload is incomplete; missing candidate ${suppliedMissing.join(', ')}.`,details:{missing:suppliedMissing,writes:[]}});
  let rows=await issueRows(issueId);
  const activeBefore=rows.filter(r=>isActiveApproved(r,expected));
  const ordersBefore=activeBefore.map(r=>Number(r.fields['Section Order']));
  const duplicatesBefore=[...new Set(ordersBefore.filter((n,i)=>ordersBefore.indexOf(n)!==i))];
  if(duplicatesBefore.length)return json(409,{ok:false,error:`Research queue has duplicate active slots: ${duplicatesBefore.join(', ')}.`,details:{missing:[],duplicates:duplicatesBefore,writes:[]}});
  const missing=Array.from({length:expected},(_,i)=>i+1).filter(n=>!ordersBefore.includes(n));
  const writes=[];
  const createPayload=missing.map(order=>({order,fields:fieldsFor(issueId,articleMap.get(order),order)}));
  for(const batch of chunks(createPayload,10)){
    const created=await airtableRequest(TABLES.sections,{method:'POST',body:{records:batch.map(x=>({fields:x.fields})),typecast:true},timeoutMs:20000});
    const recs=created?.records||[];
    batch.forEach((x,i)=>writes.push({order:x.order,status:recs[i]?.id?'created':'create-unconfirmed',recordId:recs[i]?.id||null}));
  }
  rows=await issueRows(issueId);
  const active=rows.filter(r=>isActiveApproved(r,expected));
  const orders=active.map(r=>Number(r.fields['Section Order']));
  const duplicates=[...new Set(orders.filter((n,i)=>orders.indexOf(n)!==i))];
  const missingAfter=Array.from({length:expected},(_,i)=>i+1).filter(n=>!orders.includes(n));
  const clean=active.length===expected&&!duplicates.length&&!missingAfter.length;
  return json(clean?200:409,{ok:clean,clean,expected,active:active.length,orders,missing:missingAfter,duplicates,writes,activeRecordIds:active.map(r=>({order:Number(r.fields['Section Order']),id:r.id,title:r.fields['Section Title']||''})),details:{expected,active:active.length,orders,missing:missingAfter,duplicates,writes},error:clean?undefined:`Research queue verification failed: ${active.length}/${expected} briefs saved; missing ${missingAfter.join(', ')||'none'}; duplicates ${duplicates.join(', ')||'none'}.`});
}catch(error){return publicError(error,'ensure-research-briefs')}};
