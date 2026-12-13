// Publication write-back (added 8 Dec 2026). Server-side, idempotent, existing tables only (Content Assets, Publication History).
// Auth: header x-ics-writeback-key must equal env PUBLICATION_WRITEBACK_KEY (constant-time compare); the function refuses to run if the env var is unset.
// Airtable credentials are the existing AIRTABLE_TOKEN / AIRTABLE_BASE_ID used by every other function; nothing new is stored.
// Each item: { articleId, code, assetRecordId, publishedUrl, publishedAt, editionName }.
// Content Assets: sets "Published URL" only when it is empty (never overwrites a different value: reports conflict).
// Publication History: one row per Letterman article, keyed by "History ID" = LTR-<articleId>; an existing row is never duplicated.
import {TABLES,airtableRequest,json,readJson,publicError} from './_airtable.mjs';
import {timingSafeEqual} from 'node:crypto';

const REC=/^rec[A-Za-z0-9]{14}$/;
const esc=s=>String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
const same=(a,b)=>{const x=Buffer.from(String(a||''));const y=Buffer.from(String(b||''));return x.length===y.length&&timingSafeEqual(x,y)};
const okUrl=u=>/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/a\/[A-Za-z0-9._~%-]+$/i.test(String(u||''));

export async function writeOne(item,at=airtableRequest){
  const out={articleId:item.articleId,code:item.code};
  if(!/^[a-f0-9]{24}$/.test(String(item.articleId||'')))return{...out,status:'rejected',error:'articleId must be a 24-character Letterman id'};
  if(!REC.test(String(item.assetRecordId||'')))return{...out,status:'rejected',error:'assetRecordId must be an Airtable record id'};
  if(!okUrl(item.publishedUrl))return{...out,status:'rejected',error:'publishedUrl must be an https article URL'};
  const day=String(item.publishedAt||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return{...out,status:'rejected',error:'publishedAt must start with YYYY-MM-DD'};
  const found=await at(TABLES.assets,{params:{filterByFormula:`RECORD_ID()='${esc(item.assetRecordId)}'`,maxRecords:'1'}});
  const asset=found.records?.[0];
  if(!asset)return{...out,status:'rejected',error:'Content Assets record not found'};
  // 1. Content Assets: Published URL
  const current=String(asset.fields?.['Published URL']||'').trim();
  if(!current){await at(TABLES.assets,{method:'PATCH',body:{records:[{id:asset.id,fields:{'Published URL':item.publishedUrl}}]}});out.asset='updated'}
  else if(current===item.publishedUrl)out.asset='unchanged';
  else{out.asset='conflict';out.assetExistingUrl=current}
  // 2. Publication History: one row per article
  const hid=`LTR-${item.articleId}`;
  const existing=await at(TABLES.history,{params:{filterByFormula:`{History ID}='${esc(hid)}'`,maxRecords:'1'}});
  if(existing.records?.[0]){out.history='exists';out.historyId=existing.records[0].id;
    if(!existing.records[0].fields?.['Usage Type']){try{await at(TABLES.history,{method:'PATCH',body:{records:[{id:existing.records[0].id,fields:{'Usage Type':'Standalone Article'}}]}});out.usageType='set'}catch(e){out.usageType='not set'}}}
  else{
    const USAGE='Standalone Article';   // Usage Type is a fixed single-select (Newsletter Article, Standalone Article, Social, Other): an option is never created here
    const base={'History ID':hid,'Published Date':day,'Published URL':item.publishedUrl,'Usage Type':USAGE};
    const pub=asset.fields?.Publication;
    const noUsage=(({'Usage Type':_u,...r})=>r)(base);
    const tries=[{...base,'Asset ID':[asset.id],...(Array.isArray(pub)&&pub.length?{Publication:pub}:{})},{...base,'Asset ID':String(asset.fields?.['Asset ID']||asset.id)},base,{...noUsage,'Asset ID':[asset.id]},noUsage];   // link form, then text form, then minimum
    let created=null,lastError='';
    for(const fields of tries){
      try{created=await at(TABLES.history,{method:'POST',body:{records:[{fields}]}});out.historyFields=Object.keys(fields);break}
      catch(e){lastError=`${e.status||''} ${JSON.stringify(e.details||{}).slice(0,160)}`; if(e.status!==422)throw e}
    }
    if(created){out.history='created';out.historyId=created.records?.[0]?.id}else{out.history='failed';out.error=lastError}
  }
  out.status=(out.history==='failed'||out.asset==='conflict')?'attention':'ok';
  return out;
}

export default async(request)=>{
  try{
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const secret=process.env.PUBLICATION_WRITEBACK_KEY;
    if(!secret)return json(503,{ok:false,error:'Publication write-back is not configured (PUBLICATION_WRITEBACK_KEY is not set).'});
    if(!same(request.headers.get('x-ics-writeback-key'),secret))return json(401,{ok:false,error:'Not authorised'});
    const data=await readJson(request);
    const items=Array.isArray(data.items)?data.items:[];
    if(!items.length||items.length>60)return json(400,{ok:false,error:'items must contain 1 to 60 entries'});
    const results=[];
    for(const item of items){try{results.push(await writeOne(item))}catch(e){results.push({articleId:item?.articleId,code:item?.code,status:'error',error:String(e.message||e).slice(0,200)})}}
    const bad=results.filter(r=>r.status!=='ok');
    return json(bad.length?207:200,{ok:!bad.length,count:results.length,results});
  }catch(error){return publicError(error,'publication-writeback')}
};
