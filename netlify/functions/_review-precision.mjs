import {createHash} from 'node:crypto';
const hash=text=>createHash('sha256').update(text).digest('hex').slice(0,16);
export function extractSourceURLs(text=''){
 const result=[];
 for(const match of text.matchAll(/https?:\/\/[^\s<>"|]+/g)){
  let url=match[0],previous;
  do{previous=url;url=url.replace(/[.,;`\u201d\u2019]+$/g,'');
   for(const [open,close] of [['(',')'],['[',']'],['{','}']])while(url.endsWith(close)&&url.split(close).length>url.split(open).length)url=url.slice(0,-1);
  }while(url!==previous);
  try{if(!['http:','https:'].includes(new URL(url).protocol))continue;}catch{continue;}
  result.push(url);
 }
 return [...new Set(result)];
}

// All passes remain available. File modification time is not a source date;
// supersession is never inferred merely from a later revision heading.
export function collectQAEvidence(text,{reference,modifiedAt=null,withdrawnSources=[]}={}){
 const chunks=text.replace(/\r\n/g,'\n').split(/(?=^# Revision)/m);
 return chunks.map((chunk,index)=>{
  const id='qa-'+hash((reference||'')+'\0'+index+'\0'+chunk);
  const records=[];
  for(const line of chunk.split('\n')){
   if(!/^\|/.test(line)||/^\|[\s:|-]+\|$/.test(line))continue;
   const cells=line.slice(1,-1).split('|').map(s=>s.trim());
   if(cells.length<3||/^(?:#|Claim|Point|Check|Field|Request|Stage)$/i.test(cells[0]))continue;
   const withdrawn=withdrawnSources.some(name=>cells[1].toLowerCase().includes(name.toLowerCase()));
   records.push({id:id+'-'+records.length,quote:line,claim:cells[0],scope:cells[0],sourceReference:cells[1],sourceURLs:extractSourceURLs(line),evidenceDate:null,recordModifiedAt:modifiedAt,qaRecordedResult:cells.slice(2).join(' | '),status:withdrawn?'Superseded — source explicitly withdrawn for this article':'Retained; no automatic supersession'});
  }
  return {id,revision:index,reference,recordModifiedAt:modifiedAt,evidenceDate:null,heading:chunk.match(/^# .+$/m)?.[0]||'Original pass',text:chunk,records};
 });
}

export function precisionEvidence(context){
 const records=(context.research.qaEvidencePasses||[]).flatMap(pass=>pass.records);
 return [...records,...(context.research.factualObservations||[]).map(o=>({id:o.id,quote:o.source?.evidence||String(o.value??''),scope:o.claimKey,sourceReference:o.source?.reference||o.source?.url||'',sourceURLs:o.source?.url?[o.source.url]:[],evidenceDate:o.observedAt||null,status:o.status||null}))];
}
const EDITORIAL=new Set(['article_title','article_subhead','article_description','article_body','seo_title','seo_description','newsletter_headline','newsletter_teaser','summary_title','summary_subhead','summary_content','social_facebook','social_linkedin','social_x']);

export function assessRecommendations(context,decision){
 if((decision.edits||[]).length)throw new Error('Assessment-only review cannot return replacement wording or edits.');
 const recommendations=structuredClone(decision.recommendations||[]),evidence=precisionEvidence(context),rejected=[];
 for(const item of recommendations){
  if(!EDITORIAL.has(item.claim?.field))throw new Error('Protected identity or non-editorial field cannot be changed: '+item.claim?.field);
  if(!item.claim.text||!String(context.pkg[item.claim.field]||'').includes(item.claim.text))throw new Error('Recommendation must identify an exact claim in the current article.');
  if('replacement' in item||'rewrite' in item||'replacement_wording' in item)throw new Error('Assessment must not rewrite article text.');
  if(typeof item.blocking!=='boolean'||!['factual_correction','verification_question','editorial_issue','optional_editorial'].includes(item.kind))throw new Error('Recommendation kind and publication-blocking status are required.');
  if(item.kind==='optional_editorial'&&item.blocking)throw new Error('Optional wording preferences cannot block publication.');
  if(item.kind==='factual_correction'){
   let failure='';const cited=item.evidence||[];
   if(!cited.length||!item.supported_fact)failure='Exact source support is missing';
   const binding=(context.research.claimScopes||[]).find(b=>b.field===item.claim.field&&b.text===item.claim.text);
   for(const citation of cited){
    const record=evidence.find(r=>r.id===citation.id);
    if(!record||!citation.quote||!record.quote.includes(citation.quote)||citation.source!==record.sourceReference||citation.date!==(record.evidenceDate??null))failure='Source, quotation or evidence date does not match the retained record';
    else if(record.status?.startsWith('Superseded'))failure='The cited source was explicitly superseded or withdrawn';
    else if(!citation.quote.includes(item.supported_fact))failure='The proposed factual assertion is not quoted in its evidence';
    else if(binding&&record.scope!==binding.scope)failure='The evidence concerns a different claim or platform/date scope';
    else if(item.dateApplicable&&(!record.evidenceDate||!item.claimDate))failure='Applicable source/claim dates remain unresolved';
    else if(item.claimDate&&record.appliesToDate&&record.appliesToDate!==item.claimDate)failure='Historical and current claim dates do not match';
   }
   if(failure){rejected.push({id:item.id||null,reason:failure});item.kind='verification_question';item.question='Verify the quoted claim against the applicable source before proposing a factual correction.';delete item.supported_fact;item.evidence=[];item.action='verify';}
  }
  if(item.kind==='verification_question'&&!item.question)throw new Error('Unresolved factual findings require a verification question.');
 }
 const blockers=recommendations.filter(r=>r.blocking);
 const held=context.humanHold===true||context.research.humanEditorialStatus==='HOLD';
 if(decision.decision==='REWORK'&&!blockers.length)throw new Error('REWORK needs a publication-blocking issue, not optional style preferences.');
 if(decision.decision==='READY'&&blockers.length)throw new Error('READY conflicts with publication-blocking findings.');
 return {...decision,recommendations,rejectedFactualRecommendations:rejected,effectiveDecision:held?'HOLD':decision.decision,edits:[],articleUnchanged:true};
}
