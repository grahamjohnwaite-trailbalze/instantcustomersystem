import {assertSavedEditorialApproval} from './_independent-editorial-core.mjs';
export const FACTORY_STATE_AUTHORITY_VERSION='1.17.23';
import {localIdentityDecision} from './_qa-contract-core.mjs';
const text=v=>String(v??'').trim();
const upper=v=>text(v).toUpperCase();

export function latestArticlePackage(notes=''){
  const matches=[...String(notes||'').matchAll(/MASTER ARTICLE PACKAGE v1\n([\s\S]*?)\nEND MASTER ARTICLE PACKAGE/g)];
  if(!matches.length)return null;
  try{return JSON.parse(matches[matches.length-1][1])}catch{return null}
}

export function allResearchCheckpoints(notes=''){
  const out=[];
  for(const m of String(notes||'').matchAll(/MASTER ARTICLE RESEARCH CHECKPOINT v2\n([\s\S]*?)\nEND MASTER ARTICLE RESEARCH CHECKPOINT/g)){
    try{out.push(JSON.parse(m[1]))}catch{}
  }
  return out;
}

export function latestResearchCheckpoint(notes=''){
  const all=allResearchCheckpoints(notes);
  return all.length?all[all.length-1]:null;
}

function contractIdentity(fields={}){
  return {
    title:text(fields['Section Title']).toLowerCase(),
    question:text(fields['Core Reader Question']).toLowerCase()
  };
}

export function checkpointMatchesCurrentContract(cp,fields={},recordId=''){
  if(!cp)return false;
  if(cp.section_record_id&&recordId&&String(cp.section_record_id)!==String(recordId))return false;
  const parts=String(cp.brief_key||'').split(' | ');
  if(parts.length<3)return !cp.section_record_id||!recordId||String(cp.section_record_id)===String(recordId);
  const {title,question}=contractIdentity(fields);
  return text(parts[1]).toLowerCase()===title&&text(parts.slice(2).join(' | ')).toLowerCase()===question;
}

export function approvedResearchCheckpoint(record={}){
  const fields=record.fields||{};
  const all=allResearchCheckpoints(fields.Notes||'');
  for(let i=all.length-1;i>=0;i--){
    const cp=all[i];
    if(!checkpointMatchesCurrentContract(cp,fields,record.id))continue;
    if(text(cp?.research?.research_status).toLowerCase()==='sufficient'&&cp?.research?.contract_validation?.sufficient===true)return cp;
  }
  return null;
}

export function latestCompatibleResearchCheckpoint(record={}){
  const fields=record.fields||{};
  const all=allResearchCheckpoints(fields.Notes||'');
  for(let i=all.length-1;i>=0;i--)if(checkpointMatchesCurrentContract(all[i],fields,record.id))return all[i];
  return null;
}

function recommendationLike(fields={}){
  const blob=`${text(fields['Section Title'])} ${text(fields['Core Reader Question'])}`;
  return /best|where(?:'|’)?s best|where is best|where .* go|night out|cocktail|bar\b|nightlife|restaurant|pub|takeaway|attraction|recommend/i.test(blob);
}

function multiExampleQuestion(fields={}){
  const blob=`${text(fields['Section Title'])} ${text(fields['Core Reader Question'])}`;
  return /\b(?:which|best|top|five|six|seven|eight|nine|ten|\d+)\b.*\b(?:places|restaurants|pubs|cafes|cafés|bars|takeaways|venues|options|spots|attractions)\b|\b(?:restaurants|pubs|cafes|cafés|bars|takeaways|venues|options|spots|attractions)\b.*\b(?:which|best|top|worth|recommend)/i.test(blob);
}

export function packageQualityDecision(fields={},pkg=null,research=null){
  if(!pkg)return {pass:false,reason:'No finished article package is present.'};
  if(pkg.editorial_review_required){try{assertSavedEditorialApproval(fields,pkg,research)}catch(error){return {pass:false,reason:error.message}}}
  const readiness=text(pkg?.editorial_readiness?.status).toUpperCase();
  if(pkg?.editorial_readiness?.publication_check_needed)return {pass:false,reason:'Publication check is required before this article can be READY.',publicationCheck:true};
  if(readiness==='MINOR EDIT')return {pass:false,reason:'The writer marked the article MINOR EDIT.'};
  if(readiness==='REWORK'||readiness==='BLOCKED')return {pass:false,reason:`The writer marked the article ${readiness}.`};
  if(readiness!=='READY')return {pass:false,reason:'The finished package has not been marked READY.'};

  const localDecision=localIdentityDecision(fields,pkg);
  if(!localDecision.pass)return {pass:false,reason:localDecision.reason};

  if(recommendationLike(fields)&&multiExampleQuestion(fields)){
    const checks=Array.isArray(research?.entity_location_checks)?research.entity_location_checks.filter(x=>x&&x.inside_publication_geography!==false):[];
    if(checks.length<2)return {pass:false,reason:'A multi-example recommendation article needs at least two verified in-area examples.'};
  }
  return {pass:true,reason:'Finished package passes the canonical READY gate.'};
}

export function generatedPackageState({fields={},pkg=null,research=null,writerQaPass=true,publishGatePass=true,lockDecisionCode=''}){
  if(!writerQaPass)return {qaResult:'Fix Required',sectionStatus:'Planned',reason:'Writer QA did not pass.'};
  if(!publishGatePass)return {qaResult:'Fix Required',sectionStatus:'Planned',reason:'Publishability gate did not pass.'};
  if(String(lockDecisionCode||'').toUpperCase()==='BLOCKED')return {qaResult:'Fix Required',sectionStatus:'Planned',reason:'Research is blocked.'};
  try{assertSavedEditorialApproval(fields,pkg,research)}catch(error){return {qaResult:'Fix Required',sectionStatus:'Planned',reason:error.message}}
  const quality=packageQualityDecision(fields,pkg,research);
  if(!quality.pass)return {qaResult:'Fix Required',sectionStatus:'Planned',reason:quality.reason,publicationCheck:!!quality.publicationCheck};
  return {qaResult:'Pass',sectionStatus:'Ready',reason:'Canonical final package state is READY.'};
}

function bankReuseApproved(record,pkg){
  const fields=record?.fields||{};
  return Boolean(pkg&&upper(pkg?.editorial_readiness?.grade)==='BANKED'&&Array.isArray(fields['Content Asset'])&&fields['Content Asset'].length&&/FACTORY ARTICLE BANK REUSE v1/.test(String(fields.Notes||'')));
}


function latestGeneratedBlockPositions(notes=''){
  const n=String(notes||'');
  return {
    research:n.lastIndexOf('MASTER ARTICLE RESEARCH CHECKPOINT v2\n'),
    article:n.lastIndexOf('MASTER ARTICLE PACKAGE v1\n')
  };
}

function freshApprovedResearchSupersedesPackage(record={},approved=null){
  if(!approved)return false;
  const pos=latestGeneratedBlockPositions(record?.fields?.Notes||'');
  return pos.research>=0&&pos.research>pos.article;
}

export function factoryStateDecision(record={}){
  const fields=record.fields||{};
  const archive=upper(fields['Archive Similarity Status']||'Clear');
  const status=upper(fields['Section Status']);
  const pkg=latestArticlePackage(fields.Notes||'');
  const approved=approvedResearchCheckpoint(record);
  const latest=latestCompatibleResearchCheckpoint(record);

  if(status==='PUBLISHED')return {state:'READY',reason:'Published article is protected.',approvedResearch:approved};
  if(archive==='TOO SIMILAR')return {state:'DUPLICATE',reason:'Published-history check classified this article as too similar.',approvedResearch:approved};
  if(archive==='HISTORY INCOMPLETE')return {state:'HISTORY INCOMPLETE',reason:'Published history is incomplete.',approvedResearch:approved};
  if(archive==='REVIEW'||!archive)return {state:'ARCHIVE CHECK',reason:'Published-history decision is required before production.',approvedResearch:approved};

  if(pkg){
    if(!pkg.editorial_review_required&&bankReuseApproved(record,pkg))return {state:'READY',reason:'Explicitly linked READY Article Bank asset was reused.',approvedResearch:approved};
    if(freshApprovedResearchSupersedesPackage(record,approved))return {state:'TO BUILD',reason:'A newer centrally approved research checkpoint supersedes the older finished package; rebuild from the fresh locked research pack.',approvedResearch:approved};
    if(!approved)return {state:'NEEDS RESEARCH',reason:'Finished copy exists without a centrally approved research checkpoint for the current Article Contract.',approvedResearch:null};
    const q=packageQualityDecision({...fields,__sectionId:record.id},pkg,approved.research);
    if(q.publicationCheck)return {state:'PUBLICATION CHECK',reason:q.reason,approvedResearch:approved};
    return q.pass?{state:'READY',reason:q.reason,approvedResearch:approved}:{state:'NEEDS FIX',reason:q.reason,approvedResearch:approved};
  }

  if(approved)return {state:'TO BUILD',reason:'Research is centrally approved and no finished article package exists.',approvedResearch:approved};
  if(latest)return {state:'NEEDS RESEARCH',reason:text(latest?.research?.contract_validation?.reason)||'The latest compatible research does not satisfy the Article Contract.',approvedResearch:null};
  return {state:'NEEDS RESEARCH',reason:'No centrally approved research exists for the current Article Contract.',approvedResearch:null};
}

export function reconcileSectionForFactory(record){
  if(!record?.fields)return record;
  const decision=factoryStateDecision(record);
  // Important: GET reconciliation is read-only. Do not rewrite Airtable fields in memory.
  return {...record,factoryState:decision.state,factoryStateReason:decision.reason};
}
