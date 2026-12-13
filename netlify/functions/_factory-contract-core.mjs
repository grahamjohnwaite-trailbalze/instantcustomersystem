const STOP=new Set([
  'this','that','with','from','your','about','which','what','when','where','should','could','would','have','will','into','than','then','there','their','they','them','local','article','guide','best','worth','right','really','people','thing','things','before','after','first','check','checks','checking','make','help','good','current','today','latest','new','news','update','reader','readers','publication','spotlight','insider','trail'
]);
const GENERIC=new Set([
  'home','homes','house','houses','property','properties','mortgage','mortgages','planning','building','regulations','permission','insurance','school','schools','council','councils','market','markets','family','families','parent','parents','money','household','households','business','businesses','restaurant','restaurants','takeaway','takeaways','pub','pubs','car','cars','electric','vehicle','vehicles','broadband','subscription','subscriptions','autumn','september','summer','winter','spring','cost','costs','price','prices','route','routes','service','services','support','buyer','buyers','owner','owners','rent','renter','renters','landlord','landlords'
]);
export function norm(v=''){return String(v||'').toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9£]+/g,' ').replace(/\s+/g,' ').trim()}
function stem(w){if(w.endsWith('ies')&&w.length>5)return w.slice(0,-3)+'y';if(w.endsWith('s')&&w.length>5&&!w.endsWith('ss'))return w.slice(0,-1);return w}
export function sigTokens(v=''){return [...new Set(norm(v).split(' ').filter(w=>w.length>3&&!STOP.has(w)).map(stem))]}
export function overlap(a='',b=''){const A=sigTokens(a),B=new Set(sigTokens(b));return A.filter(x=>B.has(x))}
function capitalisedTokens(v=''){
  const out=[];
  for(const m of String(v||'').matchAll(/\b[A-Z][A-Za-z0-9'’&-]{3,}\b/g)){
    const w=stem(norm(m[0]));if(!w||STOP.has(w)||GENERIC.has(w))continue;out.push(w);
  }
  return [...new Set(out)];
}
export function distinctiveAnchors(v=''){
  const caps=capitalisedTokens(v);
  // A distinctive-subject gate is for named entities/references, not ordinary long
  // editorial words (for example "actually", "choosing" or "alternative").
  // Core topical relevance is already enforced separately by sigTokens/overlap.
  const refs=(String(v||'').match(/\b(?=[A-Za-z0-9-]{4,}\b)(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]+\b/g)||[]).map(norm);
  return [...new Set([...caps,...refs])];
}
function sourceText(s={}){return [s.title,s.url,s.supports,s.description,s.source_type].filter(Boolean).join(' ')}
function looksLocalProofDemand(v=''){return /\b(named|specific|several|multiple|compare|comparison|examples?|prices?|fares?|charges?|routes?|locations?|businesses?|venues?|roads?|towns?|cities?)\b/i.test(String(v||''))}
function looksMultiExampleDemand(v=''){return /\b(several|multiple|compare|comparison|across|three|four|five|six|seven|eight|nine|ten|\d+)\b/i.test(String(v||''))}

/**
 * Universal research contract. This is deliberately topic-agnostic.
 * It answers only four questions:
 * 1) Is there evidence?
 * 2) Does that evidence address the approved reader question?
 * 3) Does it address a distinctive named subject when one exists?
 * 4) Does it fulfil the local-proof requirement rather than merely sounding relevant?
 */
export function briefEvidenceContract(fields={},research={}){
  const title=String(fields['Section Title']||'').trim();
  const question=String(fields['Core Reader Question']||'').trim();
  const localProof=String(fields['Local Proof Needed']||'').trim();
  const evidenceRequired=String(fields['Evidence Required']||'').trim();
  const sources=(Array.isArray(research?.sources)?research.sources:[]).filter(s=>s&&String(s.url||'').trim());
  const reasons=[];
  if(!sources.length)return {pass:false,reasons:['No usable evidence sources were retained for the approved brief.'],metrics:{sourceCount:0}};

  const allSourceText=sources.map(sourceText).join(' ');
  const coreText=[title,question,evidenceRequired].filter(Boolean).join(' ');
  const core=sigTokens(coreText).filter(x=>!GENERIC.has(x));
  const coreHits=overlap(coreText,allSourceText).filter(x=>!GENERIC.has(x));
  const topicCore=sigTokens(coreText);
  const topicHits=overlap(coreText,allSourceText);
  const neededCore=core.length?Math.min(2,core.length):Math.min(2,topicCore.length);
  const actualCore=core.length?coreHits.length:topicHits.length;
  if(neededCore>0&&actualCore<neededCore)reasons.push(`Evidence does not sufficiently answer the approved reader question (${actualCore}/${neededCore} core anchors evidenced).`);

  const anchors=distinctiveAnchors([title,question].join(' '));
  const matchedAnchors=anchors.filter(a=>norm(allSourceText).includes(a));
  if(anchors.length&&matchedAnchors.length===0)reasons.push(`No retained source evidences the distinctive named subject in the approved brief (${anchors.slice(0,3).join(', ')}).`);

  let localMatches=0,localTokenHits=[];
  if(localProof){
    const localTokens=sigTokens(localProof).filter(x=>!GENERIC.has(x));
    localTokenHits=overlap(localProof,allSourceText).filter(x=>!GENERIC.has(x));
    for(const s of sources){
      const st=norm(sourceText(s));
      if(/local|official|primary/i.test(String(s.source_type||''))||localTokens.some(t=>st.includes(t)))localMatches++;
    }
    if(looksLocalProofDemand(localProof)&&localTokenHits.length===0&&localMatches===0){
      reasons.push('The retained sources do not fulfil the approved Local Proof Needed field.');
    }
    if(looksMultiExampleDemand(localProof)&&sources.length<2){
      reasons.push('The approved brief requires a comparison/multiple examples, but fewer than two sources were retained.');
    }
  }

  const requiredNow=(Array.isArray(research?.required_now_missing)?research.required_now_missing:[]).filter(Boolean);
  if(requiredNow.length)reasons.push(...requiredNow.map(x=>`Required-now evidence is still missing: ${x}`));
  if(String(research?.research_status||'').toLowerCase()!=='sufficient')reasons.push('Research stage has not reached Sufficient status.');

  return {pass:reasons.length===0,reasons:[...new Set(reasons)],metrics:{sourceCount:sources.length,coreHits:actualCore,neededCore,anchors,matchedAnchors,localMatches,localTokenHits}};
}
