const STOP=new Set(['this','that','these','those','with','from','your','about','which','what','when','where','should','could','would','have','will','into','than','then','there','their','they','them','local','spotlight','article','guide','best','worth','right','really','people','thing','things','peterborough','cambridgeshire','cambridge','norfolk','actually','currently','current','still','soon','week','does','need','routine']);
const WEAK=new Set(['business','feature','health','food','before','after','add','good','help','place','win','today','news','update','check','checks','checking','make','first','plan','avoid','find','save','deal','ending','move','morning','mornings','paying','reading','continue','ticket','tickets','doing','done','month','months','next','year','years','time','times']);
const SALIENT_SINGLE=new Set(['dayout','pet','dental','takeaway','carcheck','fivemincarcheck','mortgage','parking']);
const GENERIC_ENTITY=new Set(['mortgage','property','planning','building','insurance','school','council','market','family','parent','broadband','subscription','restaurant','takeaway','parking','health','dental','money','household','business','car','vehicle','electric','home','house','pet','pets','dog','dogs','cat','cats','dentist','dentists','dental','food','health','planning','rent','renter','rights','rules','day','out','ticket','tickets','keep','miss','missing','slip','slipping','choose','compare','fix','work','working','pay','paying','spend','spending','cost','costs','want','know','make','making','get','getting','take','taking','buy','buying','sell','selling']);
export function norm(v=''){return String(v).toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9£]+/g,' ').replace(/\s+/g,' ').trim()}
function stem(w){
  if(/^rent(?:ing|er|ers|ed)?$/.test(w))return 'rent';
  if(/^own(?:er|ers|ed|ing)?$/.test(w))return 'owner';
  if(/^dent(?:al|ist|ists)$/.test(w))return 'dental';
  if(w==='pets')return 'pet';
  if(w.endsWith('ies')&&w.length>5)return w.slice(0,-3)+'y';
  if(w.endsWith('s')&&w.length>5&&!w.endsWith('ss'))return w.slice(0,-1);
  return w;
}
function phraseTokens(v=''){
  const n=norm(v),out=[];
  if(/\bday out\b/.test(n))out.push('dayout');
  if(/\bcar check\b/.test(n))out.push('carcheck');
  if(/\bpet(?:s)?\b/.test(n))out.push('pet');
  if(/\bown(?:s|ed|ing)?\b|\bowners?\b/.test(n))out.push('owner');
  if(/\b(?:five|5) minute\b/.test(n)&&/\bcheck/.test(n)&&(/\bcar\b/.test(n)||/\bdrive\b/.test(n)))out.push('fivemincarcheck');
  return out;
}
export function tokens(v=''){return [...new Set([...norm(v).split(' ').filter(w=>w.length>3&&!STOP.has(w)).map(stem),...phraseTokens(v)])]}
export function similarity(a,b){const A=tokens(a),B=tokens(b);if(!A.length||!B.length)return 0;const bs=new Set(B);const hit=A.filter(x=>bs.has(x)).length;return hit/Math.max(1,Math.min(A.length,B.length))}
function evidence(a,b){
  const A=tokens(a),B=tokens(b),bs=new Set(B),shared=A.filter(x=>bs.has(x)),strong=shared.filter(x=>!WEAK.has(x));
  return {similarity:A.length&&B.length?shared.length/Math.max(1,Math.min(A.length,B.length)):0,shared:shared.length,strong:strong.length,tokensA:A.length,tokensB:B.length};
}
export function masterSubject(notes=''){return String(notes||'').match(/MASTER SUBJECT:\s*([^\n]+)/i)?.[1]?.trim()||''}
export function candidateText(fields={}){return [fields['Section Title'],fields['Core Reader Question'],fields['Universal Reader Problem'],masterSubject(fields.Notes||'')].filter(Boolean).join(' ')}

function distinctiveTitleAnchors(v=''){
  const raw=String(v||''),out=[];
  for(const m of raw.matchAll(/\b[A-Z][A-Za-z0-9'’&-]{3,}\b/g)){
    const t=stem(norm(m[0]));
    if(!t||STOP.has(t)||WEAK.has(t)||GENERIC_ENTITY.has(t))continue;
    out.push(t);
  }
  for(const t of tokens(raw))if(/\d/.test(t)&&!WEAK.has(t)&&!GENERIC_ENTITY.has(t))out.push(t);
  return [...new Set(out)];
}
function scorePair(fields,row){
  const title=String(fields['Section Title']||''),question=String(fields['Core Reader Question']||''),problem=String(fields['Universal Reader Problem']||'');
  const subject=masterSubject(fields.Notes||''),otherTitle=String(row.title||''),otherQuestion=String(row.question||''),otherText=String(row.text||'');
  const titleEv=evidence(title,otherTitle),questionOnlyEv=evidence([question,problem].filter(Boolean).join(' '),otherQuestion),questionToTitleEv=evidence([question,problem].filter(Boolean).join(' '),otherTitle),questionEv=evidence([question,problem].filter(Boolean).join(' '),[otherQuestion,otherText].filter(Boolean).join(' '));
  const combinedEv=evidence([title,question,problem].filter(Boolean).join(' '),[otherTitle,otherQuestion,otherText].filter(Boolean).join(' '));
  const subjectExact=Boolean(subject&&row.subject&&norm(subject)===norm(row.subject));
  const aTitle=tokens(title),bTitle=tokens(otherTitle),sharedTitle=aTitle.filter(x=>bTitle.includes(x));
  const sharedSalient=sharedTitle.filter(x=>SALIENT_SINGLE.has(x));
  const hasFiveMinuteCar=sharedSalient.includes('fivemincarcheck');
  const hasTakeaway=sharedSalient.includes('takeaway');
  const hasTopicAnchor=sharedSalient.length>0;
  const aDistinct=distinctiveTitleAnchors(title),bDistinct=distinctiveTitleAnchors(otherTitle),sharedDistinct=aDistinct.filter(x=>bDistinct.includes(x));
  const namedSubjectMatch=sharedDistinct.length>0;
  const broadListTitle=/\b(best|top|things?\s+to\s+do|ideas?|round[- ]?up|from .+ to .+)\b/i.test(otherTitle);
  const specificDeepDive=/\b(ticket|price|cost|what do you get|how much|warranty|servic|parts?|new[- ]?build|snagging|inspection)\b/i.test(`${title} ${question}`);
  let score=0;
  if(title&&otherTitle&&norm(title)===norm(otherTitle))score=.99;
  // A distinctive repeated phrase such as the five-minute car check is a duplicate even if wording around it changes.
  else if(hasFiveMinuteCar)score=.90;
  else if(hasTakeaway&&titleEv.strong>=2&&titleEv.similarity>=.50)score=.86;
  // Capitalisation alone is not enough to prove a named-subject duplicate. Headline words such as
  // 'Actually' or 'Paying' used to create false duplicate anchors. A named anchor must be backed
  // by real title-level topic overlap; body/question overlap cannot manufacture a duplicate.
  else if(namedSubjectMatch&&questionOnlyEv.strong>=2&&questionOnlyEv.similarity>=.35)score=.86;
  // A broad roundup mentioning the same venue/entity is related context, not automatically the same reader job.
  else if(namedSubjectMatch&&broadListTitle&&specificDeepDive)score=.56;
  // Older archive rows may not store a Core Reader Question. In that case, the old
  // headline itself must express the same reader job strongly enough; entity overlap alone
  // still cannot hard-block.
  else if(namedSubjectMatch&&!otherQuestion&&sharedDistinct.length>=2&&titleEv.strong>=2&&titleEv.similarity>=.45&&questionToTitleEv.strong>=2&&questionToTitleEv.similarity>=.35)score=.82;
  // Two distinctive shared subject/audience anchors plus supporting reader-job evidence can
  // establish the same job even when the questions use different verbs (for example support
  // versus warranty/servicing). One shared venue/topic anchor is never enough.
  else if(namedSubjectMatch&&sharedDistinct.length>=2&&titleEv.strong>=2&&titleEv.similarity>=.50&&questionOnlyEv.strong>=1&&combinedEv.strong>=3)score=.82;
  // Title-level entity overlap without matching question evidence is normally a refresh/re-angle.
  // Reserve duplicate blocking for extremely close title identity.
  else if(namedSubjectMatch&&sharedDistinct.length>=2&&!broadListTitle&&titleEv.strong>=2&&titleEv.similarity>=.45&&questionOnlyEv.strong>=2&&questionOnlyEv.similarity>=.35)score=.84;
  else if(namedSubjectMatch&&titleEv.strong>=2&&titleEv.similarity>=.45)score=.56;
  else if(namedSubjectMatch)score=.45;
  // Other duplicate decisions need strong title-level evidence, not generic question/problem overlap.
  else if(hasTopicAnchor&&titleEv.strong>=3&&titleEv.similarity>=.70)score=.82;
  else if(titleEv.strong>=4&&titleEv.similarity>=.78)score=.80;
  // RELATED requires a real topic anchor in the titles, or at least two strong shared title terms.
  else if(hasTopicAnchor)score=.52;
  else if(titleEv.strong>=2&&titleEv.similarity>=.45)score=.48;
  // Subject metadata can support an already-evidenced topic relationship but cannot create one by itself.
  else if(subjectExact&&titleEv.strong>=2&&titleEv.similarity>=.40)score=.44;
  return {score,titleEv,questionOnlyEv,questionToTitleEv,questionEv,combinedEv,subjectExact,sharedDistinct};
}
export function archiveDecision(fields={},history=[],options={}){
  const complete=options.complete!==false;let best=null;
  for(const row of history){
    if(![row.title,row.question,row.subject,row.text].some(Boolean))continue;
    const ev=scorePair(fields,row),score=ev.score;
    if(!best||score>best.score)best={...row,score,evidence:ev};
  }
  if(best&&best.score>=0.72)return {status:'Too Similar',classification:'PREVIOUSLY PUBLISHED / DUPLICATE',best,note:`Likely repeat of published article: ${best.title||'previous article'} (${best.score.toFixed(2)} similarity). ${best.url?`Published: ${best.url}`:''}`.trim()};
  if(best&&best.score>=0.38)return {status:'Related / Refresh',classification:'RELATED / REFRESH CANDIDATE',best,note:`Related published material found: ${best.title||'previous article'} (${best.score.toFixed(2)} similarity). Treat this as a refresh/re-angle, not a brand-new subject. ${best.url?`Published: ${best.url}`:''}`.trim()};
  if(!complete)return {status:'History Incomplete',classification:'HISTORY INCOMPLETE — CANNOT CLEAR',best,note:`HISTORY INCOMPLETE — CANNOT CLEAR. The publication history source did not load completely enough to prove this article is new.${best?` Closest loaded item: ${best.title||'previous article'} (${best.score.toFixed(2)} similarity).`:''}`};
  return {status:'Clear',classification:'NEW',best,note:best&&best.score>0?`Archive checked. Closest published article: ${best.title||'previous article'} (${best.score.toFixed(2)} similarity) — below related/duplicate thresholds.`:'Archive checked across the authoritative history layers. No meaningful same-publication duplicate or refresh match was found.'};
}
