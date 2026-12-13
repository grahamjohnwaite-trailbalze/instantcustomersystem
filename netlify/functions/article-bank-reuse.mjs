import {TABLES,airtableRequest,cleanRecord,json,listAll,publicError} from './_airtable.mjs';

const ASSETS='Content Assets';
function arr(v){return Array.isArray(v)?v.map(String):(v?[String(v)]:[])}
function norm(v=''){return String(v).toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9]+/g,' ').replace(/\b(here s|heres|here is|how to check|guide|explained)\b/g,' ').replace(/\s+/g,' ').trim()}
function words(v=''){return new Set(norm(v).split(' ').filter(w=>w.length>3&&!['your','this','that','with','from','peterborough','cambridgeshire','norfolk','spotlight','could','should','would','what','which','when','where'].includes(w)))}
function score(a,b){const A=words(a),B=words(b);if(!A.size||!B.size)return 0;let hit=0;for(const w of A)if(B.has(w))hit++;return hit/Math.max(1,Math.min(A.size,B.size))}
function isReadyAsset(a){return String(a.fields?.Status||'').trim().toUpperCase()==='READY'&&String(a.fields?.Article||'').trim().length>=300}
function packageFromAsset(a){const f=a.fields||{};return {
  version:'MASTER_ARTICLE_V1',content_type:'FULL ARTICLE',model_used:'ARTICLE BANK REUSE',
  article_subhead:f.Subhead||'',article_description:f['SEO Description']||'',short_content_description:f['SEO Description']||'',
  summary_title:f.Headline||'',summary_subhead:f.Subhead||'',summary_content:f['Newsletter Teaser']||'',
  seo_title:f['SEO Title']||f.Headline||'',seo_description:f['SEO Description']||'',url_path:'',keywords:'',
  featured_image_brief:f['Image Prompt']||'',featured_image_alt:'',newsletter_headline:f.Headline||'',newsletter_teaser:f['Newsletter Teaser']||'',
  cta_text:'',partner_expert_angle:f['Partner Angle']||'',social_facebook:f['Facebook Post']||'',social_linkedin:'',social_x:'',
  letterman_status:'Ready for Letterman',newsletter_queue_status:'Not queued',sync_status:'Manual',
  evidence_summary:f['Research Pack']||'',editorial_readiness:{status:'READY',grade:'BANKED',rationale:'Existing READY Article Bank asset reused; no research or rewriting required.',suggested_edits:[]},
  sources:String(f.Sources||'').split(/\n(?=https?:|[^\n]+:\s*https?:)/).filter(Boolean).map((x,i)=>({title:`Source ${i+1}`,url:(String(x).match(/https?:\/\/\S+/)||[])[0]||'',supports:String(x).replace(/https?:\/\/\S+/,'').trim()})).filter(x=>x.url)
}}
function findMatch(section,assets,publicationIds){
  const linked=arr(section.fields?.['Content Asset']);
  for(const id of linked){
    const a=assets.find(x=>x.id===id&&isReadyAsset(x));
    // Reuse stays inside the publication that owns the asset (network reuse needs its own decision).
    if(a&&(!publicationIds.length||arr(a.fields?.Publication).some(p=>publicationIds.includes(p))))return {asset:a,reason:'explicitly linked READY asset'};
  }
  // Automatic fuzzy headline reuse is disabled. Article Bank reuse must be explicit
  // until bank records carry the same immutable Article Contract fields as Issue Sections.
  return {asset:null,reason:'no explicitly linked READY Article Bank asset'};
}

export default async(request)=>{
  try{
    if(request.method!=='POST')return json(405,{ok:false,error:'POST required.'});
    const {sectionId}=await request.json().catch(()=>({}));if(!sectionId)return json(400,{ok:false,error:'sectionId is required.'});
    const sections=await listAll(TABLES.sections,{filterByFormula:`RECORD_ID()='${sectionId.replace(/'/g,"\'")}'`});
    const section=sections.map(cleanRecord).find(x=>x.id===sectionId);if(!section)return json(404,{ok:false,error:'Issue article was not found.'});
    // Reuse never overwrites copy: the section must be empty.
    if(String(section.fields?.['Section Final Copy']||'').trim())return json(409,{ok:false,error:'This section already has final copy; reuse never overwrites an existing article.'});
    const issueId=arr(section.fields?.Issues)[0];
    const issues=issueId?await listAll(TABLES.issues,{filterByFormula:`RECORD_ID()='${issueId.replace(/'/g,"\'")}'`}):[];
    const issue=issues.map(cleanRecord).find(x=>x.id===issueId);const publicationIds=arr(issue?.fields?.Publication);
    const linkedIds=arr(section.fields?.['Content Asset']);let assets=[];
    if(linkedIds.length){assets=(await Promise.all(linkedIds.map(id=>listAll(ASSETS,{filterByFormula:`RECORD_ID()='${id.replace(/'/g,"\'")}'`})))).flat()}
    if(!assets.map(x=>x.id).some(id=>linkedIds.includes(id)&&isReadyAsset(cleanRecord(assets.find(a=>a.id===id))))){assets=await listAll(ASSETS)}
    const found=findMatch(section,assets.map(cleanRecord),publicationIds);if(!found.asset)return json(200,{ok:true,reused:false,reason:found.reason});
    const a=found.asset,f=a.fields||{};
    const bankedOn=String(f['Created Date']||'').slice(0,10);const ageDays=bankedOn?Math.floor((Date.now()-Date.parse(bankedOn))/86400000):NaN;
    if(!(ageDays>=0&&ageDays<=60))return json(200,{ok:true,reused:false,reason:`asset banked ${bankedOn||'(no date)'}: outside the 60-day source refresh window, so it needs a source refresh before reuse`});
    const p=packageFromAsset(a);const existing=String(section.fields?.Notes||'');
    const marker=`FACTORY ARTICLE BANK REUSE v1\nAsset ID: ${a.id}\nMatch: ${found.reason}\nReused: ${new Date().toISOString()}\nEND FACTORY ARTICLE BANK REUSE`;
    const pack=`MASTER ARTICLE PACKAGE v1\n${JSON.stringify(p,null,2)}\nEND MASTER ARTICLE PACKAGE`;
    const notes=[existing,marker,pack].filter(Boolean).join('\n\n');
    const body={fields:{'Content Asset':[a.id],'Section Final Copy':f.Article||'','Section Status':'Ready','Section QA Result':'Pass','Evidence Status':'Verified','Evidence Checked Date':bankedOn,'Source / Reference Link 1':(String(f.Sources||'').match(/https?:\/\/\S+/)||[])[0]||undefined,'Notes':notes},typecast:true};
    // Remove undefined Airtable fields rather than blanking them.
    Object.keys(body.fields).forEach(k=>body.fields[k]===undefined&&delete body.fields[k]);
    const updated=await airtableRequest(TABLES.sections,{method:'PATCH',body:{records:[{id:sectionId,fields:body.fields}],typecast:true}});
    return json(200,{ok:true,reused:true,reason:found.reason,asset:{id:a.id,assetId:f['Asset ID']||'',headline:f.Headline||''},record:cleanRecord(updated.records?.[0]||{id:sectionId,fields:body.fields})});
  }catch(error){return publicError(error,'article-bank-reuse')}
};
