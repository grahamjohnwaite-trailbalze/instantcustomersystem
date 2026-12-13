import {reviewFactoryArticle,reviewedPackageFields} from './_factory-editorial-review.mjs';
import {TABLES,airtableRequest,cleanRecord,json,publicError,readJson} from './_airtable.mjs';
import {CURRENT_RESEARCH_PROMPT_VERSION} from './_production-contract.mjs';
const titleCaseAllWords=v=>String(v||'').trim().replace(/(^|[\s—–:/([{])([a-z])/g,(m,p,c)=>p+c.toUpperCase());
import {cleanUrl,createResponse,createJsonResponse,outputText,parseJsonText,resolveConfiguredModel,listAccessibleModels,resetUsage,usageLine} from './_openai.mjs';
import {RESEARCH_SOURCE_BANK} from './_research-source-bank.mjs';
import {briefEvidenceContract} from './_factory-contract-core.mjs';
import {buildArticleContract,evidenceProfile,evidenceValidationPrompt,applyEvidenceValidation} from './_article-contract-core.mjs';
import {generatedPackageState,approvedResearchCheckpoint} from './_article-state-core.mjs';
import {moneyTraceability,extractMoneyTokens,normalizeMoneyToken,moneyClaimValue,moneyClaimKey,deterministicQaRepairPlan,deterministicQaRepairPrompt} from './_qa-contract-core.mjs';
import {ensureContentAssetForReadySection} from './_content-asset-bank.mjs';


async function validateAgainstArticleContract(fields,research,model){
  const contract=buildArticleContract(fields);
  if(!contract.title||!contract.reader_job){
    return applyEvidenceValidation(research,{sufficient:false,kept_indices:[],missing_required:['Approved Title and Core Reader Question are required.'],reason:'The approved article contract is incomplete.'},fields);
  }
  try{
    const validated=await createJsonResponse({input:evidenceValidationPrompt(fields,research),useWeb:false,model:resolveConfiguredModel(model),timeoutMs:30000,repairTimeoutMs:18000});
    const profile=evidenceProfile(fields);
    const decision={...(validated.data||{})};
    // Claim semantics are deterministic machine policy, not optional model wording.
    // An editorial/open reader job can be evidence-sufficient without becoming an objective fact claim.
    if(decision.sufficient===true&&profile.default_treatment==='EDITORIAL')decision.treatment='EDITORIAL';
    else if(decision.sufficient===true&&!decision.treatment)decision.treatment=profile.default_treatment||'VERIFIED';
    return applyEvidenceValidation(research,decision,fields);
  }catch(error){
    return applyEvidenceValidation(research,{sufficient:false,kept_indices:[],missing_required:['Evidence validation did not complete cleanly.'],reason:`Contract validator failed closed: ${String(error?.message||error).slice(0,180)}`},fields);
  }
}
const ALLOWED_CLASSES=new Set(['A — Question Only','B — Light Proof','C — Evidence Heavy']);
const value=(f,k)=>f?.[k]??'';

const TOTAL_BUDGET_MS=240000;
const RECOVERY_BUDGET_MS=45000;
const TECHNICAL_RECOVERY_RETRY_MS=26000;
const RELEASE_VERSION='3.9.2-CLAIM-STRENGTH';
const WRITER_PROMPT_VERSION='TRAIL-BLAZE-HUMAN-VOICE-v1';

const WRITER_FALLBACK_PRIORITY=['gpt-5.6-luna','gpt-5.6-terra','gpt-5.6','gpt-4.1-mini','gpt-4.1','gpt-4o-mini','gpt-4o'];

const persistenceDelay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function transientAirtableFailure(error){
  const status=Number(error?.status||0);
  const message=String(error?.message||'');
  return [408,429,500,502,503,504].includes(status)||/timed out|fetch failed|network|socket|ECONNRESET|ETIMEDOUT/i.test(message);
}
async function withAirtableRetry(label,fn,{attempts=4,baseDelayMs=700}={}){
  let lastError;
  for(let attempt=1;attempt<=attempts;attempt++){
    try{return await fn(attempt)}catch(error){
      lastError=error;
      if(!transientAirtableFailure(error)||attempt>=attempts)throw error;
      console.warn('airtable-transient-retry',{label,attempt,status:error?.status||0,message:String(error?.message||error)});
      await persistenceDelay(baseDelayMs*Math.pow(2,attempt-1));
    }
  }
  throw lastError;
}
function writerRetryableTransportError(error){return Number(error?.status||0)===408||error?.code==='OPENAI_TIMEOUT'||/timed out|timeout|abort|network|fetch failed/i.test(String(error?.message||error||''))}
async function alternateWriterModel(failedModel=''){
  try{
    const available=await listAccessibleModels();
    const failed=String(failedModel||'').trim();
    return WRITER_FALLBACK_PRIORITY.find(m=>m!==failed&&available.includes(m))||available.find(m=>m!==failed&&/^(?:gpt-5(?:\.|-|$)|gpt-4\.1(?:-|$)|gpt-4o(?:-|$)|o[34](?:-|$))/i.test(m)&&!/audio|realtime|transcribe|tts|search-preview|image|embedding|moderation/i.test(m))||'';
  }catch{return ''}
}
async function createWriterResponseWithFallback({input,writerModel,timeoutMs=50000,traceLine=()=>{},log=()=>{}}={}){
  try{return await createResponse({input,useWeb:false,model:writerModel,timeoutMs})}
  catch(error){
    if(!writerRetryableTransportError(error))throw error;
    const fallback=await alternateWriterModel(writerModel);
    if(!fallback)throw error;
    traceLine('Writer transport fallback','START',`${writerModel||'configured'} → ${fallback}`);
    log('writer_transport_fallback_started',{from:writerModel||'',to:fallback,reason:String(error?.message||error).slice(0,180)});
    const response=await createResponse({input,useWeb:false,model:fallback,timeoutMs});
    traceLine('Writer transport fallback','DONE',fallback);
    log('writer_transport_fallback_completed',{model:response._model_used||fallback});
    return response;
  }
}


function operatorBriefLocked(notes=''){
  return /FACTORY OPERATOR EDIT v1|FACTORY OPERATOR ADD v1|OPERATOR BRIEF LOCK v1\.12\.2/i.test(String(notes||''));
}

function publicationContext(fields={}){
  const supplied=String(fields.__publicationName||fields['Publication Name']||'').trim();
  const explicitArea=String(fields.__publicationArea||'').trim();
  const explicitCountry=String(fields.__publicationCountry||'').trim();
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed')].join(' ').trim();
  let name=supplied||'Publication',area=explicitArea,country=explicitCountry;
  if(!area&&supplied){
    area=supplied.replace(/\s+(Spotlight|Taste Trail|Pet Insider|Home Seller Insider|Property Investor Insider|Business Pulse|Newsletter).*$/i,'').trim()||supplied;
  }
  if(!area)area='the publication area';
  // Publication identity is supplied by Factory and is never inferred from article copy.
  // Country/region are optional metadata, so the engine remains portable worldwide.
  return {name,area,country,location:[area,country].filter(Boolean).join(', '),councilDomain:'',policeDomain:'',visitDomain:'',briefContext:blob};
}
function localityAnchors(fields={},ctx=publicationContext(fields)){
  const anchors=new Set();
  const add=v=>{const x=String(v||'').trim();if(x&&x!=='the publication area')anchors.add(x.toLowerCase())};
  add(ctx.area);
  // City/county pairs are legitimate shared geography, but neither is mandatory
  // when a named venue/place from the approved brief provides the local root.
  if(/^cambridge$/i.test(ctx.area))add('Cambridgeshire');
  if(/^cambridgeshire$/i.test(ctx.area))add('Cambridge');
  if(/^norwich$/i.test(ctx.area))add('Norfolk');
  if(/^north norfolk$/i.test(ctx.area))add('Norfolk');

  const source=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed')].join(' ');
  const stop=new Set(['Where','Which','What','When','Why','How','Can','Could','Should','Would','Is','Are','The','A','An','And','Or','For','From','With','Without','Worth','Actually','Right','Now','New','Best','Good','Proper','Local','Food','Drink','Restaurant','Restaurants','Pub','Pubs','Cafe','Café','Bar','Bars','Hotel','Hotels','Taste','Trail','Spotlight']);
  for(const m of source.matchAll(/\b(?:[A-Z][A-Za-z'’&-]+(?:\s+[A-Z][A-Za-z'’&-]+){0,3})\b/g)){
    const phrase=String(m[0]||'').trim();
    const words=phrase.split(/\s+/);
    if(!phrase||words.every(w=>stop.has(w)))continue;
    if(phrase.length>=4)add(phrase);
  }
  return [...anchors];
}

function localProofAssessment(fields={},body=''){
  const ctx=publicationContext(fields);
  if(!ctx.area||ctx.area==='the publication area')return {pass:true,score:3,matched:['publication area'],anchors:[]};
  const hay=String(body||'').toLowerCase();
  const anchors=localityAnchors(fields,ctx);
  const matched=anchors.filter(a=>a.length>=4&&hay.includes(a));
  let score=0;
  const area=String(ctx.area||'').toLowerCase();
  if(area&&hay.includes(area))score+=3;
  // Cambridge/Cambridgeshire and Norwich/Norfolk are legitimate city/county coverage pairs.
  if(/^cambridge$/i.test(ctx.area)&&hay.includes('cambridgeshire'))score=Math.max(score,2);
  if(/^cambridgeshire$/i.test(ctx.area)&&hay.includes('cambridge'))score=Math.max(score,2);
  if(/^norwich$/i.test(ctx.area)&&hay.includes('norfolk'))score=Math.max(score,2);
  if(matched.length)score=Math.max(score,2);
  // Named places/venues already approved in the brief are strong local proof even when the county word is absent.
  if(matched.some(x=>x!==area&&x!=='cambridgeshire'&&x!=='cambridge'&&x!=='norfolk'))score=Math.max(score,3);
  return {pass:score>=2,score,matched,anchors};
}
function hasVisibleLocalRoot(fields={},body=''){
  return localProofAssessment(fields,body).pass;
}
function publicationArea(fields={}){return publicationContext(fields).area}



function normaliseWritingMode(raw=''){
  const v=String(raw||'').trim().toLowerCase();
  if(!v||v==='auto')return '';
  if(/news|breaking|explainer|update/.test(v))return 'NEWS EXPLAINER';
  if(/recommend|discover/.test(v))return 'RECOMMENDATION / DISCOVERY';
  if(/list|round/.test(v))return 'LIST / ROUND-UP';
  if(/debate|controvers|reader voice/.test(v))return 'DEBATE / READER VOICE';
  if(/conversation|advice/.test(v))return 'CONVERSATION ADVICE';
  if(/comparison|value/.test(v))return 'COMPARISON / VALUE';
  if(/service|practical/.test(v))return 'PRACTICAL SERVICE';
  if(/human|community/.test(v))return 'HUMAN / COMMUNITY';
  return String(raw||'').trim().toUpperCase();
}
function inferredArticleMode(fields={}){
  const title=String(value(fields,'Section Title')||'');
  const q=String(value(fields,'Core Reader Question')||'');
  const blob=`${title} ${q}`.toLowerCase();
  if(/\b(five|six|seven|eight|nine|ten|\d+)\b.*\b(places|ways|things|applications|pubs|restaurants|takeaways|attractions|ideas)|\blist\b|round[- ]?up/.test(blob))return 'LIST / ROUND-UP';
  if(/\b(sold|sale|collapsed|administration|administrator|council shake|reorganisation|delayed|decision|latest|today|rates today|what happens next|taxpayers?|announced|approved|refused)\b/.test(blob))return 'NEWS EXPLAINER';
  if(/\b(best|best for|where(?:'|’)?s best|where is best|where .* go|night out|cocktails?|bars?|nightlife|worth (?:the )?(?:trip|journey)|recommend|recommendation|underrated|better than people expect|takeaway|restaurant|pub|attraction|hidden gem|where should|which .* worth|loyal following|keeps? people going back)\b/.test(blob))return 'RECOMMENDATION / DISCOVERY';
  if(/better or worse|changed most|frustrat|debate|should .* be|what do people think/.test(blob))return 'DEBATE / READER VOICE';
  if(/mortgage|money|saving|should i|should you|how should|what should|advice|buyer|remortgage|health|pet|motoring/.test(blob))return 'CONVERSATION ADVICE';
  return 'PRACTICAL SERVICE';
}
function articleMode(fields={}){
  const factoryOverride=normaliseWritingMode(fields.__factoryArticleMode||'');
  if(factoryOverride)return factoryOverride;
  const notes=String(value(fields,'Notes')||'');
  const explicit=normaliseWritingMode((notes.match(/Writing mode:\s*([^\n]+)/i)||[])[1]||value(fields,'Writing Mode')||'');
  const inferred=inferredArticleMode(fields);
  if(!explicit)return inferred;
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question')].join(' ').toLowerCase();
  const strongDiscovery=/takeaway|restaurant|pub|bar|cocktail|nightlife|night out|girls[’']? night|where(?:'|’)?s best|where is best|where .* go|attraction|worth (?:the )?(?:trip|journey)|recommend|underrated|hidden gem|loyal following|keeps? people going back/.test(blob);
  const strongNews=/sold|sale|collapsed|administration|administrator|reorganisation|delayed|decision|latest|today|what happens next|taxpayers?|announced|approved|refused/.test(blob);
  // Stabilisation rule: a stale planner mode must not overpower an obviously different reader job.
  // Manual overrides still win when the question is genuinely ambiguous.
  if(explicit==='NEWS EXPLAINER'&&inferred==='RECOMMENDATION / DISCOVERY'&&strongDiscovery&&!strongNews)return inferred;
  if(explicit==='RECOMMENDATION / DISCOVERY'&&inferred==='NEWS EXPLAINER'&&strongNews)return inferred;
  if(explicit==='PRACTICAL SERVICE'&&['RECOMMENDATION / DISCOVERY','NEWS EXPLAINER','LIST / ROUND-UP','DEBATE / READER VOICE','CONVERSATION ADVICE'].includes(inferred))return inferred;
  return explicit;
}
function researchStrategy(fields={},cls='B — Light Proof'){
  const mode=articleMode(fields);
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  const highRisk=/medical|health diagnosis|legal advice|court|criminal|investment|pension|mortgage recommendation|tax advice|benefit entitlement/.test(blob)||cls==='C — Evidence Heavy';
  // The Article Contract outranks stale/underspecified writing-mode inference.
  // Local priced venue/attraction comparisons retain their dedicated candidate discovery path.
  if(mode==='RECOMMENDATION / DISCOVERY'||mode==='LIST / ROUND-UP'||contractRequiresMultipleFirstPartyExamples(fields))return {mode,risk:'LIGHT',route:'MULTI_CANDIDATE',minimumCredible:2};
  // Other contracts requiring multiple named official/first-party/council/operator/landowner
  // sources use authority-first discovery rather than generic RSS/news discovery.
  if(contractRequiresMultipleAuthorityEvidence(fields))return {mode,risk:highRisk?'HIGH':'MEDIUM',route:'MULTI_AUTHORITY',minimumCredible:1};
  if(mode==='DEBATE / READER VOICE')return {mode,risk:'LIGHT',route:'EDITORIAL_FRAME',minimumCredible:2};
  if(mode==='NEWS EXPLAINER')return {mode,risk:highRisk?'HIGH':'MEDIUM',route:'NEWS_ATTRIBUTION',minimumCredible:2};
  if(mode==='CONVERSATION ADVICE')return {mode,risk:highRisk?'HIGH':'MEDIUM',route:'AUTHORITY_ADVICE',minimumCredible:2};
  return {mode,risk:highRisk?'HIGH':'MEDIUM',route:'GENERAL',minimumCredible:2};
}
function trustedMediaSource(src={}){
  const blob=[src.url,src.title,src.source_type].join(' ').toLowerCase();
  return /bbc\.co\.uk|itv\.com|reuters\.com|apnews\.com|theguardian\.com|independent\.co\.uk|telegraph\.co\.uk|ft\.com|sky\.com|peterboroughtoday|edp24|eastern daily press|cambridgeindependent|cambridge-news|hunts post|stamfordmercury|spaldingtoday/.test(blob)||/\blocal\b|\breported\b|\bdiscovery\b/.test(String(src.source_type||'').toLowerCase());
}
function applyEditorialEvidencePolicy(fields,research,cls){
  if(!research)return research;
  const strategy=researchStrategy(fields,cls);
  const sources=(Array.isArray(research.sources)?research.sources:[]).filter(x=>x&&x.url);
  const official=sources.filter(x=>/official|primary/i.test(String(x.source_type||''))||/\.gov\.uk|gov\.uk|nhs\.uk|police\.uk|parliament\.uk|fca\.org\.uk|caa\.co\.uk|abta\.com/i.test(String(x.url||'')));
  const media=sources.filter(trustedMediaSource);
  const credible=[...new Map([...official,...media,...sources.filter(x=>Number(x.relevance||0)>=5)].map(x=>[cleanUrl(x.url),x])).values()];
  const required=Array.isArray(research.required_now_missing)?research.required_now_missing:[];
  const legacy=Array.isArray(research.missing_evidence)?research.missing_evidence:[];
  const trulyCore=(item)=>/identity|exact subject|wrong (?:country|geograph)|responsible body unknown|no credible|core premise|whether .* exists|existence .* not established/i.test(String(item||''));
  const remaining=[...required,...legacy.filter(trulyCore)];
  const moved=legacy.filter(x=>!trulyCore(x)&&!/^Research stage reported insufficient evidence\./i.test(String(x||'')));
  if((strategy.route==='MULTI_CANDIDATE'||strategy.route==='EDITORIAL_FRAME')&&credible.length>=strategy.minimumCredible){
    research.research_status='Sufficient';
    research.editorial_state='EDITORIAL';
    research.core_evidence_relaxed=true;
    research.required_now_missing=remaining;
    research.missing_evidence=remaining;
    research.optional_missing=[...new Set([...(research.optional_missing||[]),...moved])];
    research.research_summary=[String(research.research_summary||'').trim(),`Editorial evidence policy: ${strategy.mode} can proceed from multiple credible local examples. Verify current venue/item facts, present recommendations and sentiment as editorial judgement, and do not invent consensus or a definitive winner.`].filter(Boolean).join(' ');
  }else if(strategy.route==='NEWS_ATTRIBUTION'&&credible.length>=2&&media.length>=1){
    research.research_status='Sufficient';
    research.editorial_state=official.length?'VERIFIED':'ATTRIBUTED';
    research.core_evidence_relaxed=true;
    research.required_now_missing=remaining;
    research.missing_evidence=remaining;
    research.optional_missing=[...new Set([...(research.optional_missing||[]),...moved])];
    research.research_summary=[String(research.research_summary||'').trim(),`News attribution policy: credible current reporting is sufficient to publish with natural qualification where a material fact is still moving or not independently confirmed. Keep the internal source trail; name the media source in finished copy only when its identity is editorially relevant.`].filter(Boolean).join(' ');
  }
  research.article_mode=strategy.mode;
  research.research_strategy=strategy;
  return research;
}
function defaultCtaText(fields,result){
  const mode=articleMode(fields);
  const stance=String(result?.editorial_stance||'').toUpperCase();
  if(/RECOMMENDATION|DISCOVERY|LIST|ROUND-UP/.test(mode))return 'Nominate your favourite';
  if(/DEBATE|CONTROVERSY/.test(mode))return 'Have your say';
  if(/NEWS|BREAKING/.test(mode)||/CHALLENGE|UNFILTERED/.test(stance))return 'Tell us what to investigate';
  if(/CONVERSATION ADVICE|PRACTICAL SERVICE|COMPARISON|VALUE/.test(mode))return 'Save this article';
  return 'Have your say';
}
function stabiliseWriterPackage(fields,result){
  const out=(result&&typeof result==='object')?result:{};
  out.cta_text=String(out.cta_text||value(fields,'CTA Text')||defaultCtaText(fields,out)).trim();

  // v1.19.28 — the writer package contract and the READY gate must never drift apart.
  // These fields are required by writerPublishabilityGate and therefore receive safe
  // deterministic fallbacks if a model omits them. The model prompt also requests them
  // explicitly, so these fallbacks are a last-resort compatibility guard rather than the
  // normal editorial path. They do not change article_body or invent factual claims.
  if(!String(out.article_description||'').trim()) {
    const summary=String(out.summary_content||'').trim();
    const subhead=String(out.article_subhead||out.summary_subhead||'').trim();
    out.article_description=[subhead,summary].filter(Boolean).join(' ').trim();
  }
  if(!String(out.short_content_description||'').trim()) {
    out.short_content_description=String(out.summary_subhead||out.article_subhead||out.summary_title||'').trim();
  }
  if(!String(out.partner_expert_angle||'').trim()) {
    const q=String(value(fields,'Core Reader Question')||value(fields,'Section Title')||'this reader question').trim();
    const lane=String(value(fields,'Commercial Lane')||'local business or expert').trim();
    out.partner_expert_angle=`Potential partner route for “${q}”: a genuine ${lane.toLowerCase()} partner could add first-party local context, a practical example, specialist commentary or a clearly labelled reader offer without changing the independent editorial answer.`;
  }
  return out;
}

function writerPublishabilityGate(fields,result,research,contentType='master'){
  const body=String(result?.article_body||'').trim();
  const mode=articleMode(fields);
  const reasons=[];
  const isShort=['feature','short'].includes(String(contentType||'').toLowerCase());
  const minChars=isShort?1050:1800;
  if(body.length<minChars)reasons.push(isShort?'SHORT Article body is blank or too short for the 300–450 word target.':'FULL Article body is blank or too short for the substantive article target.');
  // v3.17: a Master Article must end like a finished article, not like a clipped model response.
  const terminal=body.slice(-1);
  if(body.length>=minChars && !/[.!?…"'’”\)\]]/.test(terminal))reasons.push(`Article body appears truncated or incomplete; it ends "${body.slice(-40)}".`);
  if(/\b(?:and|or|but|because|with|from|the|a|an|to|of|for|in|on|at|by|could|would|should|can|will|what|which|who|when|where)\s*$/i.test(body))reasons.push('Article body appears to end mid-sentence.');
  if(/FIX REQUIRED BEFORE PUBLICATION|before this article can go live|the editorial team (?:also )?needs|we are holding publication|holding publication until|needs? (?:local )?reader examples before deciding|research (?:is|was) insufficient|records still need checking before readers/i.test(body+' '+String(result?.article_subhead||'')))reasons.push('Reader-facing copy contains internal research/production language.');
  if(/like-for-like evidence|unsafe to treat as fact|latest available evidence|established in the evidence|the fair test is|for now, the honest answer|in plain English|our verdict|our view:|strong option|promising choice|worth considering|on balance/i.test(body+' '+String(result?.article_subhead||'')))reasons.push('Trail Blaze voice gate: research-room or defensive evidence language remains in reader-facing copy.');
  if(/RECOMMENDATION \/ DISCOVERY|LIST \/ ROUND-UP/.test(mode)){
    const title=String(value(fields,'Section Title')||'');
    const question=String(value(fields,'Core Reader Question')||'');
    const tq=`${title} ${question}`;
    // Only true round-ups/comparisons need multiple named examples. A single-venue review such as
    // “Is YORI BBQ Cambridge worth it?” must not fail merely because it focuses on one named venue.
    const requiresMultiple=/\b(?:which|best|top|five|six|seven|eight|nine|ten|\d+)\b.*\b(?:places|restaurants|pubs|cafes|cafés|bars|takeaways|venues|options|spots)\b|\b(?:restaurants|pubs|cafes|cafés|bars|takeaways|venues|options|spots)\b.*\b(?:which|best|top|worth|recommend)/i.test(tq);
    const namedCount=(body.match(/\b(?:The\s+)?[A-Z][A-Za-z'’&-]+(?:\s+[A-Z][A-Za-z'’&-]+){0,3}\b/g)||[]).filter(x=>x.length>=4).length;
    if(requiresMultiple&&namedCount<2)reasons.push('Discovery/list article does not contain enough named examples to answer the question.');
  }
  const ctx=publicationContext(fields);
  const local=localProofAssessment(fields,body);
  if(!local.pass)reasons.push(`Finished copy has no credible local root for ${ctx.area} or an approved named local place/venue.`);
  const summary=String(result?.summary_content||'').trim();
  const seoTitle=String(result?.seo_title||'').trim();
  const seoDescription=String(result?.seo_description||'').trim();
  const newsletterTeaser=String(result?.newsletter_teaser||'').trim();
  const cta=String(result?.cta_text||'').trim();
  const articleDescription=String(result?.article_description||'').trim();
  const shortDescription=String(result?.short_content_description||'').trim();
  const imageBrief=String(result?.featured_image_brief||'').trim();
  const keywords=String(result?.keywords||'').trim();
  const slug=String(result?.url_path||'').trim();
  const facebook=String(result?.social_facebook||'').trim();
  const linkedin=String(result?.social_linkedin||'').trim();
  const partnerAngle=String(result?.partner_expert_angle||'').trim();
  const readerLinks=Array.isArray(result?.reader_links)?result.reader_links:[];
  if(articleDescription.length<180)reasons.push('Article description is missing or too thin to sell the article.');
  if(shortDescription.length<45)reasons.push('Short content description is missing or too thin.');
  if(summary.length<120)reasons.push('Letterman article summary is missing or too thin.');
  if(seoTitle.length<25||seoTitle.length>75)reasons.push('SEO title is missing or outside a useful search-title range.');
  if(seoDescription.length<90||seoDescription.length>180)reasons.push('SEO description is missing or outside a useful search-description range.');
  if(newsletterTeaser.length<90)reasons.push('Newsletter teaser is missing or too thin to sell the click.');
  if(imageBrief.length<60)reasons.push('Featured image brief is missing or too thin.');
  if(!keywords)reasons.push('Keywords are missing.');
  if(!slug)reasons.push('URL slug is missing.');
  if(facebook.length<60)reasons.push('Facebook social copy is missing or too thin.');
  if(linkedin.length<60)reasons.push('LinkedIn social copy is missing or too thin.');
  if(partnerAngle.length<60)reasons.push('Internal partner/expert angle is missing or too thin.');
  if(readerLinks.some(x=>!x||!/^https?:\/\//i.test(String(x.url||''))||/[?&](?:utm_[^=]*|utm=)|chatgpt\.com/i.test(String(x.url||''))))reasons.push('Reader links must be clean direct URLs with no tracking or ChatGPT references.');
  if(!cta)reasons.push('CTA text is missing.');
  return {pass:reasons.length===0,reasons};
}

function withTimeout(promise,timeoutMs,label){
  let timer;
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{const e=new Error(`${label} timed out after ${Math.round(timeoutMs/1000)} seconds`);e.status=408;reject(e)},timeoutMs)});
  return Promise.race([promise,timeout]).finally(()=>clearTimeout(timer));
}
function stripRuntimeBlocks(notes){
  return String(notes||'')
    .replace(/\n?MASTER ARTICLE RUNNING v[\d.]+[\s\S]*?END MASTER ARTICLE RUNNING\s*/g,'')
    .replace(/\n?MASTER ARTICLE FAILED v[\d.]+[\s\S]*?END MASTER ARTICLE FAILED\s*/g,'')
    .replace(/\n?MASTER ARTICLE TRACE v1[\s\S]*?END MASTER ARTICLE TRACE\s*/g,'')
    .trim();
}

function briefKey(fields,cls){
  return [cls,String(value(fields,'Section Title')||'').trim().toLowerCase(),String(value(fields,'Core Reader Question')||'').trim().toLowerCase()].join(' | ');
}
function normIdentityText(s){
  return String(s||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9£]+/g,' ').replace(/\s+/g,' ').trim();
}
function tokenSimilarity(a,b){
  const A=new Set(normIdentityText(a).split(' ').filter(x=>x.length>2));
  const B=new Set(normIdentityText(b).split(' ').filter(x=>x.length>2));
  if(!A.size||!B.size)return 0;
  let hit=0; for(const x of A)if(B.has(x))hit++;
  return hit/Math.max(A.size,B.size);
}
function checkpointCompatible(saved,fields,cls,currentKey,recordId=''){
  if(!saved)return false;
  if(saved.research_prompt_version!==CURRENT_RESEARCH_PROMPT_VERSION)return false;
  // v3.19.0 — research identity is exact, never fuzzy. A saved pack may be reused only
  // by the same persistent Airtable section record, or by an exact brief key for legacy
  // records that pre-date section_record_id. Similar titles/questions are not enough:
  // two nearby venues or planning stories can look semantically alike while being
  // completely different real-world entities.
  if(saved.section_record_id && recordId)return saved.section_record_id===recordId && saved.brief_key===currentKey;
  return saved.brief_key===currentKey;
}

function latestCheckpoint(notes,label){
  const re=label==='research'
    ? /MASTER ARTICLE RESEARCH CHECKPOINT v2\n([\s\S]*?)\nEND MASTER ARTICLE RESEARCH CHECKPOINT/g
    : /MASTER ARTICLE WRITER CHECKPOINT v(?:1|2|3)\n([\s\S]*?)\nEND MASTER ARTICLE WRITER CHECKPOINT/g;
  const all=[...String(notes||'').matchAll(re)];
  if(!all.length)return null;
  try{return JSON.parse(all[all.length-1][1])}catch{return null}
}
function removeCheckpoints(notes){
  return String(notes||'')
    .replace(/\n?MASTER ARTICLE RESEARCH CHECKPOINT v(?:1|2)\n[\s\S]*?\nEND MASTER ARTICLE RESEARCH CHECKPOINT\s*/g,'')
    .replace(/\n?MASTER ARTICLE WRITER CHECKPOINT v(?:1|2|3)\n[\s\S]*?\nEND MASTER ARTICLE WRITER CHECKPOINT\s*/g,'')
    .trim();
}

function removeWriterCheckpoints(notes){
  return String(notes||'')
    .replace(/\n?MASTER ARTICLE WRITER CHECKPOINT v(?:1|2|3)\n[\s\S]*?\nEND MASTER ARTICLE WRITER CHECKPOINT\s*/g,'')
    .trim();
}

// Production-service blocks are runtime history, never semantic article authority.
// Older versions wrote some service blocks without an END marker. Do not remove them
// with a greedy tail regex: a later Research Checkpoint / Research Pack may follow and
// must survive every writer save. Remove only the service block itself, stopping at the
// next known top-level Notes block when a legacy block has no END marker.
export function removeProductionServiceBlocks(notes){
  const lines=String(notes||'').split(/\r?\n/);
  const out=[];
  let skipping=false;
  const blockStart=/^(?:FACTORY ARCHIVE CHECK v|MASTER ARTICLE (?:RESEARCH CHECKPOINT|WRITER CHECKPOINT|PACKAGE|BLOCKED|RUNNING|FAILED|TRACE) v|RESEARCH PACK v)/;
  for(const line of lines){
    if(/^PRODUCTION SERVICE v[\d.]+\s*$/.test(line)){
      skipping=true;
      continue;
    }
    if(skipping){
      if(/^END PRODUCTION SERVICE\s*$/.test(line)){
        skipping=false;
        continue;
      }
      if(blockStart.test(line)){
        skipping=false;
        out.push(line);
      }
      continue;
    }
    out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
function parsePipeSourceLine(line){
  const raw=String(line||'').replace(/^Source\s+\d+:\s*/i,'').trim();
  const parts=raw.split(' | ');
  if(parts.length<2)return null;
  const title=String(parts.shift()||'').trim();
  const url=cleanUrl(String(parts.shift()||'').trim());
  let source_type='';
  if(parts.length>1 && /^(official|primary|local|reported|discovery|other)$/i.test(String(parts[0]||'').trim()))source_type=String(parts.shift()||'').trim();
  const supports=parts.join(' | ').trim();
  return url?{title,url,supports,source_type}:null;
}
function lockedResearchFromNotes(notes){
  const text=String(notes||'');
  const packs=[...text.matchAll(/RESEARCH PACK v1\n([\s\S]*?)\nEND RESEARCH PACK/g)];
  if(packs.length){
    const body=packs[packs.length-1][1];
    const evidenceClass=(body.match(/^Evidence Class:\s*(.+)$/mi)||[])[1]?.trim()||'';
    const decision=(body.match(/^Decision:\s*(.+)$/mi)||[])[1]?.trim()||'';
    const missingText=(body.match(/^Missing:\s*(.*)$/mi)||[])[1]?.trim()||'';
    const sources=body.split('\n').filter(x=>/^Source\s+\d+:/i.test(x)).map(parsePipeSourceLine).filter(Boolean);
    return {
      brief_key:'',model:'LOCKED-RESEARCH-PACK-v1',source:'research_pack',
      research:{
        research_status:['VERIFIED_NOW','ATTRIBUTED_REPORT'].includes(evidenceClass)?'Sufficient':'Insufficient',
        research_summary:decision||`Locked research pack retained with evidence class ${evidenceClass||'unknown'}.`,
        sources,
        missing_evidence:missingText&&missingText!=='None recorded'?missingText.split(';').map(x=>x.trim()).filter(Boolean):[],
        locked_evidence_class:evidenceClass
      }
    };
  }
  const blocked=[...text.matchAll(/MASTER ARTICLE BLOCKED v1\n([\s\S]*?)\nEND MASTER ARTICLE BLOCKED/g)];
  if(blocked.length){
    const body=blocked[blocked.length-1][1];
    const reason=(body.match(/^Reason:\s*(.+)$/mi)||[])[1]?.trim()||'';
    const missingText=(body.match(/^Missing:\s*(.*)$/mi)||[])[1]?.trim()||'';
    const sources=body.split('\n').filter(x=>/^Source\s+\d+:/i.test(x)).map(parsePipeSourceLine).filter(Boolean);
    if(sources.length){
      return {
        brief_key:'',model:'LOCKED-BLOCKED-EVIDENCE-v1',source:'blocked_evidence',
        research:{research_status:'Insufficient',research_summary:reason||'Locked source-check evidence retained from an earlier research run.',sources,missing_evidence:missingText?missingText.split(';').map(x=>x.trim()).filter(Boolean):[]}
      };
    }
  }
  return null;
}
function researchCheckpointBlock(key,research,model,sectionRecordId=''){
  return `MASTER ARTICLE RESEARCH CHECKPOINT v2\n${JSON.stringify({brief_key:key,section_record_id:String(sectionRecordId||''),research_prompt_version:CURRENT_RESEARCH_PROMPT_VERSION,saved_at:new Date().toISOString(),model:model||'',research},null,2)}\nEND MASTER ARTICLE RESEARCH CHECKPOINT`;
}
function researchKey(research){
  const sources=(Array.isArray(research?.sources)?research.sources:[]).map(x=>({
    url:cleanUrl(x.url),title:String(x.title||'').trim(),supports:String(x.supports||'').trim(),source_type:String(x.source_type||'').trim()
  })).sort((a,b)=>a.url.localeCompare(b.url));
  const resolved=research?.resolved_subject&&typeof research.resolved_subject==='object'?research.resolved_subject:{};
  return JSON.stringify({
    status:String(research?.research_status||''),
    summary:String(research?.research_summary||''),
    resolved_subject:resolved,
    entity_location_checks:Array.isArray(research?.entity_location_checks)?research.entity_location_checks:[],
    sources,
    required_now_missing:Array.isArray(research?.required_now_missing)?research.required_now_missing:[],
    future_tests:Array.isArray(research?.future_tests)?research.future_tests:[],
    optional_missing:Array.isArray(research?.optional_missing)?research.optional_missing:[],
    missing_evidence:Array.isArray(research?.missing_evidence)?research.missing_evidence:[]
  });
}
function centrallyApprovedResearch(research){
  if(!research||typeof research!=='object')return false;
  const validation=research.contract_validation;
  const sources=Array.isArray(research.sources)?research.sources:[];
  const required=Array.isArray(research.required_now_missing)?research.required_now_missing.filter(Boolean):[];
  return !!(validation&&validation.sufficient===true&&String(research.research_status||'')==='Sufficient'&&sources.length>0&&required.length===0);
}
function lockedResearchDecision(research){
  const declared=String(research?.editorial_state||'').toUpperCase();
  if(declared==='EDITORIAL')return {code:'EDITORIAL',humanReview:false,reason:'Central Article Contract validator approved this research pack for editorial treatment.'};
  if(declared==='ATTRIBUTED')return {code:'ATTRIBUTED_REPORT',humanReview:false,reason:'Central Article Contract validator approved this research pack for attributed treatment.'};
  return {code:'VERIFIED_NOW',humanReview:false,reason:'Central Article Contract validator approved this locked research pack.'};
}
function latestResearchFromNotes(text=''){
  const matches=[...String(text||'').matchAll(/MASTER ARTICLE RESEARCH CHECKPOINT v2\n([\s\S]*?)\nEND MASTER ARTICLE RESEARCH CHECKPOINT/g)];
  if(!matches.length)return null;
  try{return JSON.parse(matches[matches.length-1][1])?.research||null}catch{return null}
}
export function priorSameBriefEvidence(notes='',currentKey='',recordId=''){
  const matches=[...String(notes||'').matchAll(/MASTER ARTICLE RESEARCH CHECKPOINT v2\n([\s\S]*?)\nEND MASTER ARTICLE RESEARCH CHECKPOINT/g)];
  for(let i=matches.length-1;i>=0;i--){
    try{
      const saved=JSON.parse(matches[i][1]);
      if(!saved||saved.brief_key!==currentKey)continue;
      if(saved.section_record_id&&recordId&&saved.section_record_id!==recordId)continue;
      const r=saved.research&&typeof saved.research==='object'?saved.research:null;
      const sources=Array.isArray(r?.sources)?r.sources.filter(x=>cleanUrl(x?.url||'')):[];
      if(sources.length<2)continue;
      return {sources, saved_at:String(saved.saved_at||''), model:String(saved.model||''), source_count:sources.length};
    }catch{}
  }
  return null;
}
function shouldReusePriorEvidence(fields,cls,research){
  const sources=Array.isArray(research?.sources)?research.sources:[];
  if(sources.length<2)return true;
  const gate=evidenceGate(fields,cls,research);
  return !gate.pass;
}
export function seedPriorEvidence(fields,cls,research,prior){
  if(!prior||!Array.isArray(prior.sources)||!prior.sources.length)return research;
  const merged=mergeEvidenceSources(research?.sources||[],prior.sources)
    .filter(x=>!topicDriftSource({title:x.title,description:x.supports,source:x.source_type,url:x.url},fields)&&!wrongGeographySource({title:x.title,description:x.supports,source:x.source_type,url:x.url},fields));
  if(merged.length<=(Array.isArray(research?.sources)?research.sources.length:0))return research;
  return {
    ...research,
    sources:merged,
    prior_evidence_reused:true,
    prior_evidence_saved_at:prior.saved_at||'',
    prior_evidence_source_count:prior.source_count||prior.sources.length,
    research_summary:[String(research?.research_summary||'').trim(),`Same-brief fallback reused ${Math.max(0,merged.length-(research?.sources||[]).length)} previously discovered source(s) as candidate evidence. Current Article Contract validation is still required.`].filter(Boolean).join(' ')
  };
}

function writerCheckpointBlock(key,researchKeyValue,raw,model){
  return `MASTER ARTICLE WRITER CHECKPOINT v3\n${JSON.stringify({brief_key:key,research_key:String(researchKeyValue||''),saved_at:new Date().toISOString(),model:model||'',raw_output:String(raw||'')},null,2)}\nEND MASTER ARTICLE WRITER CHECKPOINT`;
}

function productionClass(fields){
  const type=String(value(fields,'Section Type')).toLowerCase();
  const status=String(value(fields,'Evidence Status'));
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question')].join(' ').toLowerCase();
  if(status==='Question Only'||/intro|outro/.test(type))return 'A — Question Only';
  if(/water|sewage|drainage|nhs|dentist|health service|mortgage|debt|conveyanc|solicitor|survey|deposit|house|property|heat pump|air con|hosepipe|ban|sandringham|university|apprentice|road|diversion/.test(blob))return 'C — Evidence Heavy';
  return 'B — Light Proof';
}


function decodeXml(s=''){
  return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
    .replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n)));
}
function stripTags(s=''){return decodeXml(String(s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim())}
function rssTextBetween(block,tag){const m=block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`,'i'));return m?stripTags(m[1]):''}
function hostOf(url=''){try{return new URL(url).hostname.replace(/^www\./,'')}catch{return ''}}
async function fetchTextFast(url,timeoutMs=6500){
  const c=new AbortController();const timer=setTimeout(()=>c.abort(),timeoutMs);
  try{
    const r=await fetch(url,{headers:{'user-agent':'Mozilla/5.0 TBOS-Evidence-Collector/1.0','accept':'application/rss+xml, application/xml, text/xml, text/html, */*'},signal:c.signal,redirect:'follow'});
    if(!r.ok)throw new Error(`HTTP ${r.status}`);
    return {text:await r.text(),url:r.url||url,contentType:r.headers.get('content-type')||''};
  }finally{clearTimeout(timer)}
}
function parseRssEvidence(xml,query,provider){
  const items=String(xml||'').match(/<item\b[\s\S]*?<\/item>/gi)||[];
  return items.slice(0,10).map(item=>{
    const title=rssTextBetween(item,'title');
    const url=rssTextBetween(item,'link');
    const description=rssTextBetween(item,'description');
    const source=rssTextBetween(item,'source')||hostOf(url)||provider;
    return {title,url,description,source,query,provider};
  }).filter(x=>x.title&&x.url);
}
function bingWebUrl(q){return `https://www.bing.com/search?format=rss&setlang=en-GB&q=${encodeURIComponent(q)}`}
function googleNewsUrl(q){return `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-GB&gl=GB&ceid=GB:en`}
function sourceTypeFor(url='',title=''){
  const h=hostOf(url),blob=(h+' '+title).toLowerCase();
  if(/\.gov\.uk$|gov\.uk|nhs\.uk|nice\.org\.uk|police\.uk|parliament\.uk|abta\.com|fca\.org\.uk|caa\.co\.uk|ofcom\.org\.uk|ofgem\.gov\.uk|ombudsman|official/.test(blob))return 'official';
  if(/norfolk|edp24|eastern daily press|peterborough|peterboroughtoday|cambridgeshire|cambridgeindependent|cambridge-news|hunts post|stamfordmercury|spaldingtoday|bbc\.co\.uk|itv\.com|reuters\.com|sky\.com/.test(blob))return 'local';
  return 'other';
}

const STOPWORDS=new Set('the a an and or but if then than to of in on at for from with by as is are was were be been being this that these those what which who will would should could can do does did have has had your our their its more before after about into near beside new local says say reported reports report despite strong opposition actually change changes changing current latest plan plans planning article'.split(/\s+/));
function tokens(s=''){
  return [...new Set(String(s).toLowerCase().replace(/https?:\/\/\S+/g,' ').replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w=>w.length>2&&!STOPWORDS.has(w)))];
}
function evidenceFingerprint(x){
  const u=cleanUrl(x.url||'');
  let canonical=u;
  try{
    const parsed=new URL(u);
    canonical=(parsed.hostname.replace(/^www\./,'')+parsed.pathname).replace(/\/+$/,'').toLowerCase();
  }catch{}
  const title=tokens(x.title||'').slice(0,12).sort().join(' ');
  return canonical+' | '+title;
}
function effectiveCurrentSignal(fields={}){
  const notes=String(value(fields,'Notes')||'');
  // A manual CREATE NEW edit means the current title/question is controlling.
  // Legacy planner provenance must not seed or score research for the new concept.
  if(/Manual plan edit rule:/i.test(notes))return '';
  return (notes.match(/Current signal:\s*([^\n]+)/i)||[])[1]||'';
}
function currentSignalSemanticallyMatchesArticle(signalTitle='',fields={}){
  const article=tokens([value(fields,'Section Title'),value(fields,'Core Reader Question')].join(' '));
  const signal=tokens(signalTitle);
  if(!article.length||!signal.length)return false;
  const area=String(publicationArea(fields)||'').toLowerCase();
  const ignore=new Set([area,'peterborough','cambridgeshire','cambridge','norfolk','spotlight','bank','holiday']);
  const A=article.filter(w=>!ignore.has(w));
  const B=new Set(signal.filter(w=>!ignore.has(w)));
  const shared=A.filter(w=>B.has(w));
  return shared.length>=2 && shared.length/Math.max(2,Math.min(A.length,B.size||1))>=0.22;
}
function relevanceScore(x,fields){
  const title=String(value(fields,'Section Title')||'');
  const q=String(value(fields,'Core Reader Question')||'');
  const proof=String(value(fields,'Local Proof Needed')||'');
  const notes=String(value(fields,'Notes')||'');
  const current=effectiveCurrentSignal(fields);
  const need=tokens([title,q,proof,current].join(' '));
  const hay=new Set(tokens([x.title,x.description,x.source,x.url].join(' ')));
  let score=0;
  for(const w of need)if(hay.has(w))score+=1;
  const blob=[x.title,x.description,x.supports,x.source,x.url].join(' ').toLowerCase();
  // Strong anchors for local article identity.
  if(/\ba149\b/i.test(title+' '+q)&&/\ba149\b/i.test(blob))score+=5;
  const area=publicationArea(fields).toLowerCase();
  if(area&&area!=='the publication area'&&(title+' '+q+' '+proof).toLowerCase().includes(area)&&blob.includes(area))score+=2;
  const specific=tokens(title).filter(w=>w!==area);
  if(specific.filter(w=>hay.has(w)).length>=2)score+=2;
  return score;
}
function sameStory(a,b){
  const A=new Set(tokens(a.title||'')),B=new Set(tokens(b.title||''));
  if(!A.size||!B.size)return false;
  const overlap=[...A].filter(x=>B.has(x)).length;
  return overlap/Math.min(A.size,B.size)>=0.72;
}

function briefSpecificEvidenceGate(fields={},research={}){
  const title=String(value(fields,'Section Title')||'');
  const question=String(value(fields,'Core Reader Question')||'');
  const proof=String(value(fields,'Local Proof Needed')||'');
  const brief=`${title} ${question} ${proof}`.toLowerCase();
  const sources=(Array.isArray(research.sources)?research.sources:[]).filter(x=>x&&x.url);
  const blob=sources.map(x=>[x.title,x.supports,x.description,x.url,x.source_type].filter(Boolean).join(' ')).join(' ').toLowerCase();
  const reasons=[];
  const optional=(Array.isArray(research.optional_missing)?research.optional_missing:[]).map(String);
  for(const x of optional){
    if(/^required-now evidence missing:/i.test(x.trim())) reasons.push(x.replace(/^required-now evidence missing:\s*/i,''));
  }
  const countSources=(re)=>sources.filter(x=>re.test([x.title,x.supports,x.description,x.url].filter(Boolean).join(' ').toLowerCase())).length;
  // Any budget-led property comparison must be supported by several actual property/listing examples.
  // A matching number by itself (for example a £250,000 funding story) is never property evidence.
  const moneyComparison=/£\s?\d{2,3}(?:,?\d{3})?/.test(brief)&&/(buy|asking[- ]?price|marketed|property type|bedrooms?|homes?|houses?)/.test(brief);
  if(moneyComparison){
    const topical=countSources(/rightmove|zoopla|onthemarket|property|house|home for sale|asking price|bedroom|estate agent|for sale|detached|semi[- ]detached|terraced|flat|bungalow/);
    const localNames=[...new Set((String(value(fields,'Local Proof Needed')||'').toLowerCase().match(/\b[a-z][a-z'’-]{2,}(?:\s+[a-z][a-z'’-]{2,})?\b/g)||[]).filter(x=>!/current|asking|price|examples|different|named|location|property|bedroom|type|settlement|neighbourhood|nearby|peterborough|cambridgeshire/.test(x)))];
    const explicitPlaces=localNames.filter(x=>blob.includes(x)).length;
    const propertySources=sources.filter(x=>/rightmove|zoopla|onthemarket|property|house|home for sale|asking price|bedroom|estate agent|for sale|detached|semi[- ]detached|terraced|flat|bungalow/.test([x.title,x.supports,x.description,x.url].filter(Boolean).join(' ').toLowerCase())).length;
    if(topical<3||propertySources<3) reasons.push('At least three current, genuinely property-specific asking-price/listing examples are required for a budget comparison; unrelated stories that merely repeat the same £ figure do not count.');
  }
  if(/car insurance|motor insurance|insurance renewal/.test(brief)){
    const topical=countSources(/car insurance|motor insurance|vehicle insurance|insurance renewal|fca\.org\.uk|abi\.org\.uk|moneyhelper|which\.co\.uk/);
    if(topical<2) reasons.push('At least two genuinely car-insurance-specific UK sources are required; generic local pages and unrelated web results do not count.');
  }
  if(/planning permission|building regulations/.test(brief)){
    const national=countSources(/building regulations|planning permission|planningportal|gov\.uk/);
    const local=countSources(/cambridge\.gov\.uk|greatercambridgeplanning|scambs\.gov\.uk|huntingdonshire\.gov\.uk|eastcambs\.gov\.uk|fenland\.gov\.uk|cambridgeshire.*planning/);
    if(national<1||local<1) reasons.push('The brief explicitly requires current named Cambridgeshire planning-authority guidance as well as national building-regulations guidance.');
  }
  if(/subscriptions|recurring charges|recurring payments/.test(brief)){
    const topical=countSources(/subscription|direct debit|recurring payment|broadband|mobile|streaming|insurance add-on|charity|cancel|bank statement|moneyhelper|citizensadvice|ofcom|fca\.org\.uk/);
    if(topical<2) reasons.push('At least two sources directly about recurring payments, subscriptions or household contract cancellation are required.');
  }
  return {pass:reasons.length===0,reasons:[...new Set(reasons)]};
}

function enforceBriefSpecificEvidence(fields={},research={}){
  const gate=briefSpecificEvidenceGate(fields,research);
  if(gate.pass)return research;
  research.research_status='Insufficient';
  research.required_now_missing=[...new Set([...(Array.isArray(research.required_now_missing)?research.required_now_missing:[]),...gate.reasons])];
  research.missing_evidence=[...new Set([...(Array.isArray(research.missing_evidence)?research.missing_evidence:[]),...gate.reasons])];
  return research;
}

const GENERIC_HOSTS=new Set(['wikipedia.org','simple.wikipedia.org','mayoclinic.org','britannica.com','dictionary.com','merriam-webster.com','wiktionary.org','vocabulary.com']);
function genericDriftSource(x){
  const h=hostOf(x.url||'').toLowerCase();
  if([...GENERIC_HOSTS].some(g=>h===g||h.endsWith('.'+g)))return true;
  const blob=[x.title,x.description].join(' ').toLowerCase();
  return /definition of|simple english wikipedia|symptoms and causes|dictionary|encyclopedia/.test(blob);
}
function topicDriftSource(x,fields={}){
  if(genericDriftSource(x))return true;
  const h=hostOf(x.url||'').toLowerCase();
  const article=[value(fields,'Section Title'),value(fields,'Core Reader Question')].join(' ').toLowerCase();
  if((h==='three.com'||h.endsWith('.three.com'))&&!/phone|mobile|broadband|telecom/.test(article))return true;
  return false;
}
function wrongGeographySource(x,fields){
  const article=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Notes')].join(' ').toLowerCase();
  const blob=[x.title,x.description,x.supports,x.source,x.url].join(' ').toLowerCase();
  // Prevent same-name US places from passing a UK locality match (for example Norfolk, Virginia).
  if(/\bnorfolk\b/.test(article)&&/virginia|hampton roads|virginia beach|chesapeake|wtkr\.com|13newsnow|wavy\.com|norfolk state university|\bnsu\.edu\b|norfolk southern|norfolksouthern\.com|\b22 states\b|\bnorfolk,? va\b|\bnorfolk va\b|\/norfolk-va\/|zillow\.com|realtor\.com|redfin\.com|homes for sale in norfolk va|real estate & homes for sale/.test(blob))return true;
  // A Norfolk (England) article must not accept US institutions or companies merely
  // because their proper name contains the word Norfolk.
  if(/\bnorfolk\b/.test(article)&&/(\.edu\b|\.mil\b)/.test(blob)&&!/\.ac\.uk\b/.test(blob))return true;
  if(/\bsuffolk\b/.test(article)&&/suffolk county,? new york|long island|virginia/.test(blob))return true;
  if(/\bpeterborough\b/.test(article)&&/peterborough,? ontario|ontario,? canada|\bcanada\b|kawartha|otonabee|trent university|peterborough\.ca|tripadvisor\.ca|peterborough,? new hampshire|\bnew hampshire\b|peterboroughnh\.gov|\bpeterborough,? nh\b|\bpeterborough nh\b/.test(blob))return true;
  if(/\bcambridge(?:shire)?\b/.test(article)&&/cambridge,? massachusetts|\bmassachusetts\b|cambridge,? ma\b|harvard\.edu|mit\.edu/.test(blob))return true;
  return false;
}
function editorAuthoritativeEvidence(fields){
  const notes=String(value(fields,'Notes')||'');
  const matches=[...notes.matchAll(/AUTHORITATIVE EVIDENCE UPDATE v2\n([\s\S]*?)\nEND AUTHORITATIVE EVIDENCE UPDATE/g)];
  const block=matches.length?String(matches[matches.length-1][1]||''):'';
  const url=cleanUrl((block.match(/^URL:\s*(https?:\/\/\S+)/mi)||[])[1]||'');
  const title=String((block.match(/^TITLE:\s*(.*)$/mi)||[])[1]||'').trim();
  const text=String((block.match(/EVIDENCE TEXT:\s*\n---\s*\n([\s\S]*?)\n---\s*\nSTATUS:/i)||[])[1]||'').trim();
  return {url,title,text};
}
function editorAuthoritativeSourceUrl(fields){
  const direct=cleanUrl(String(value(fields,'Source / Reference Link 1')||'').trim());
  const notes=String(value(fields,'Notes')||'');
  const v2=editorAuthoritativeEvidence(fields).url;
  const marked=(notes.match(/AUTHORITATIVE SOURCE UPDATE v1[\s\S]*?URL:\s*(https?:\/\/\S+)/i)||[])[1]||'';
  return v2||direct||cleanUrl(marked);
}
async function editorAuthoritativeSource(fields){
  const supplied=editorAuthoritativeEvidence(fields);
  const url=supplied.url||editorAuthoritativeSourceUrl(fields);
  if(!url)return null;
  let fetched='',fetchWarning='';
  try{
    const response=await fetchTextFast(url);
    fetched=stripTags(String(response.text||'')).replace(/\s+/g,' ').trim().slice(0,9000);
  }catch(error){
    fetchWarning=String(error?.message||error).slice(0,240);
  }
  const editorText=String(supplied.text||'').replace(/\s+/g,' ').trim().slice(0,12000);
  const description=[
    editorText?`EDITOR-CONFIRMED SOURCE TEXT: ${editorText}`:'',
    fetched?`DIRECT PAGE EXTRACTION: ${fetched}`:'',
    fetchWarning?`DIRECT EXTRACTION WARNING: ${fetchWarning}. Editor-supplied evidence text retained and must be assessed against the source URL.`:''
  ].filter(Boolean).join(' ');
  return {
    title:supplied.title||hostOf(url)||'Editor-supplied authoritative source',
    url,
    description:description||`Editor supplied this URL as an authoritative source for the article.`,
    source:hostOf(url),query:'editor authoritative evidence',provider:'EDITOR',
    relevance:editorText?15:12,seeded_editor:true,editor_confirmed_text:Boolean(editorText),fetch_warning:Boolean(fetchWarning)
  };
}
function currentDiscoverySource(fields){
  const notes=String(value(fields,'Notes')||'');
  const line=effectiveCurrentSignal(fields);
  const provenance=/Manual plan edit rule:/i.test(notes)?'':((notes.match(/Plan provenance:\s*([^\n]+)/i)||[])[1]||'');
  const url=(provenance.match(/https?:\/\/\S+/i)||line.match(/https?:\/\/\S+/i)||[])[0]||'';
  if(!line||!url)return null;
  const parts=line.split('|').map(x=>x.trim());
  const headline=String(parts[0]||'').replace(/^Lead\s+\d+:\s*/i,'').trim();
  if(!currentSignalSemanticallyMatchesArticle(headline,fields))return null;
  const publisher=String(parts[1]||'').trim();
  return {
    title:[headline,publisher].filter(Boolean).join(' — '),
    url:cleanUrl(url),
    description:`Current discovery lead supplied by the locked Smart Plan. Publisher: ${publisher||'not stated'}. This is discovery/corroboration, not primary authority.`,
    source:publisher||'Current discovery lead',
    query:'locked smart plan',provider:'SMART-PLAN',relevance:8,seeded_discovery:true
  };
}
function precisionAnchors(fields){
  const title=String(value(fields,'Section Title')||'');
  const q=String(value(fields,'Core Reader Question')||'');
  const proof=String(value(fields,'Local Proof Needed')||'');
  const notes=String(value(fields,'Notes')||'');
  const current=effectiveCurrentSignal(fields);
  const all=[title,q,proof,current].join(' ');
  const ctx=publicationContext(fields);
  const entities=[...new Set([...(all.match(/\bA\d{1,3}\b|\bNorfolk\b|\bPeterborough\b|\bCambridgeshire\b|\bCambridge\b|\bSuffolk\b|\bSEND\b|\bNHS\b|\bGigabit\b|\bKing'?s Lynn\b|\bGreat Yarmouth\b|\bNorwich\b|\bCromer\b|\bHunstanton\b/gi)||[]).map(x=>x.toLowerCase()),ctx.area.toLowerCase()].filter(Boolean))];
  const topicGroups=[];
  if(/housing|homes|estate|developer|planning/i.test(all))topicGroups.push(['housing','homes','estate','developer','planning','development']);
  if(/road|traffic|junction|transport|a\d+/i.test(all))topicGroups.push(['road','traffic','junction','transport','a149','highway']);
  if(/drain|flood|water|sewage/i.test(all))topicGroups.push(['drainage','flood','water','sewage','surface']);
  if(/speed|police|enforcement/i.test(all))topicGroups.push(['speeding','speed','police','enforcement','motorist']);
  if(/library/i.test(all))topicGroups.push(['library','libraries']);
  if(/obesity|health|nhs/i.test(all))topicGroups.push(['obesity','health','nhs']);
  if(/gigabit|broadband|internet/i.test(all))topicGroups.push(['gigabit','broadband','internet']);
  return {entities,topicGroups};
}
function precisionPass(x,fields){
  if(genericDriftSource(x)||wrongGeographySource(x,fields))return false;
  const blob=[x.title,x.description,x.supports,x.source,x.url].join(' ').toLowerCase();
  const {entities,topicGroups}=precisionAnchors(fields);
  const entityHits=entities.filter(e=>blob.includes(e)).length;
  const topicHits=topicGroups.filter(group=>group.some(w=>blob.includes(w))).length;
  // Specific road/entity identifiers are strong enough with a matching topic.
  if(entities.some(e=>/^a\d+$/i.test(e))&&entityHits>=1&&topicHits>=1)return true;
  // Otherwise require locality/entity plus topic identity, or two independent topic groups.
  if(entityHits>=1&&topicHits>=1)return true;
  if(topicHits>=2)return true;
  // Generic topic fallback for stories outside the old hard-coded topic groups.
  // Require multiple CURRENT article terms so dictionary/grammar/general pages cannot pass.
  const articleTokens=tokens([value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed')].join(' '));
  const sourceTokens=new Set(tokens([x.title,x.description,x.supports,x.source,x.url].join(' ')));
  const area=String(publicationArea(fields)||'').toLowerCase();
  const ignored=new Set([area,'peterborough','cambridgeshire','cambridge','norfolk','spotlight','bank','holiday','people','really','actually','next','local']);
  const shared=articleTokens.filter(w=>!ignored.has(w)&&sourceTokens.has(w));
  const authority=sourceTypeFor(x.url,x.source);
  if(entityHits>=1&&shared.length>=2)return true;
  if(['official','local'].includes(authority)&&shared.length>=3)return true;
  if(shared.length>=4)return true;
  return false;
}

function sourceBankKeysForFields(fields={}){
  const lane=String(value(fields,'Life Lane')||value(fields,'Category')||value(fields,'Section Type')||'').toLowerCase();
  const blob=[lane,value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  const keys=['local'];
  if(/money|saving|mortgage|cost|bill|consumer|finance|pension|benefit/.test(blob))keys.push('money');
  if(/letting|landlord|tenant|renting|rental/.test(blob))keys.push('lettings');
  if(/property|house|home buyer|home seller|estate|housing/.test(blob))keys.push('property');
  if(/planning|development|new homes|application|council decision/.test(blob))keys.push('planning');
  if(/home|garden|energy|security|valuables|household/.test(blob))keys.push('home');
  if(/health|mental|dental|wellbeing|nhs|medical/.test(blob))keys.push('health');
  if(/pet|dog|cat|animal|vet/.test(blob))keys.push('pets');
  if(/road|motoring|car|parking|transport|a10|journey|crash|collision/.test(blob))keys.push('motoring','safety');
  if(/business|work|job|employer|recruit|company|opportunity|footballer/.test(blob))keys.push('business');
  if(/restaurant|pub|bar|cocktail|nightlife|night out|food|cafe|café|lunch|dinner|drink|menu/.test(blob))keys.push('food');
  if(/event|weekend|things to do|attraction|day trip|walk|coffee|pint/.test(blob))keys.push('events');
  if(/phone|landline|digital voice|broadband|telecom/.test(blob))keys.push('telecoms');
  if(/ambulance|fundraiser|charity|community/.test(blob))keys.push('community');
  return [...new Set(keys)];
}
function sourceBankDomainsForFields(fields={}){
  return [...new Set(sourceBankKeysForFields(fields).flatMap(k=>(RESEARCH_SOURCE_BANK[k]||[]).map(x=>x.domain)).filter(Boolean))].slice(0,12);
}
function sourceBankBriefForFields(fields={}){
  return sourceBankKeysForFields(fields).flatMap(k=>(RESEARCH_SOURCE_BANK[k]||[]).map(x=>`${x.name} (${x.role}; ${x.best_for})`)).slice(0,12).join('; ');
}
function deliveryContractForFields(fields={}){
  const title=String(value(fields,'Section Title')||'');
  const q=String(value(fields,'Core Reader Question')||'');
  const proof=String(value(fields,'Local Proof Needed')||'');
  const evidence=String(value(fields,'Evidence Required')||'');
  const blob=`${title} ${q} ${proof} ${evidence}`.toLowerCase();
  const wordNums={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
  let count=0;
  const digit=blob.match(/\b(\d{1,2})\b/); if(digit)count=Number(digit[1]);
  if(!count)for(const [w,n] of Object.entries(wordNums))if(new RegExp(`\\b${w}\\b`).test(blob)){count=n;break}
  let kind='GENERAL';
  if(/restaurant|pub|bar|cocktail|nightlife|night out|food|cafe|café|lunch|dinner|drink|menu/.test(blob))kind='FOOD_VENUES';
  else if(/things to do|event|weekend|attraction|day trip/.test(blob))kind='ACTIVITIES';
  else if(/walk/.test(blob))kind='WALKS';
  else if(/planning|new homes|development|application/.test(blob))kind='PLANNING';
  else if(/road|a10|crash|collision/.test(blob))kind='ROAD_SAFETY';
  else if(/phone|landline|digital voice|broadband/.test(blob))kind='TELECOMS';
  const needsPrice=/£|under \d+|price|cost|menu/.test(blob);
  const needsDate=/weekend|today|this week|august|date|opening/.test(blob);
  return {kind,count:Math.min(count||0,10),needsPrice,needsDate,summary:`${kind}${count?` · ${count} distinct examples`:''}${needsPrice?' · current price/cost required':''}${needsDate?' · current date/opening detail required':''}`};
}
function trustedDiscoveryLead(src={},fields={}){
  if(!src?.seeded_discovery||!cleanUrl(src.url))return false;
  if(wrongGeographySource(src,fields))return false;
  const title=String(src.title||'');
  const current=effectiveCurrentSignal(fields);
  // A locked Smart Plan lead may establish that a story is being reported only when
  // it still matches the CURRENT edited article concept. Stale provenance is rejected.
  return Boolean(title.trim()&&current.trim()&&currentSignalSemanticallyMatchesArticle(title,fields));
}
function guideEvidenceEligible(src={},fields={}){
  if(!cleanUrl(src.url)||wrongGeographySource(src,fields)||genericDriftSource(src))return false;
  const strategy=researchStrategy(fields||{},'B — Light Proof');
  if(!['MULTI_CANDIDATE','EDITORIAL_FRAME'].includes(strategy.route))return false;
  const rel=Number(src.relevance||relevanceScore(src,fields));
  return rel>=2&&precisionPass(src,fields);
}

function articleSearchTerms(fields){
  const title=String(value(fields,'Section Title')||'').trim();
  const q=String(value(fields,'Core Reader Question')||'').trim();
  const proof=String(value(fields,'Local Proof Needed')||'').trim();
  const evidence=String(value(fields,'Evidence Required')||'').trim();
  const notes=String(value(fields,'Notes')||'');
  const current=effectiveCurrentSignal(fields);
  const compact=s=>String(s||'').replace(/[—–:?!(),"']/g,' ').replace(/\s+/g,' ').trim();
  const ctx=publicationContext(fields), area=ctx.area;
  const contract=deliveryContractForFields(fields);
  const stop=/^(one|two|three|four|five|six|seven|eight|nine|ten|which|what|why|how|is|are|can|could|should|worth|the|a|an)$/i;
  const core=compact(`${title} ${q}`).split(/\s+/).filter(w=>w.length>2&&!stop.test(w)).slice(0,14).join(' ');
  const queries=[];
  const add=x=>{x=compact(x).slice(0,180);if(x&&!queries.includes(x))queries.push(x)};
  const key=tokens(`${title} ${q}`).filter(w=>!['peterborough','cambridgeshire','cambridge','norfolk','spotlight'].includes(w)).slice(0,8).join(' ');

  // Current article identity comes first. This is especially important after a manual re-angle.
  add(title);
  if(key)add(`${area} ${key}`);
  if(ctx.councilDomain&&key)add(`site:${ctx.councilDomain} ${key}`);
  for(const domain of sourceBankDomainsForFields(fields).slice(0,2))if(key)add(`site:${domain} ${key}`);

  // Portable UK consumer checks: use the reusable question framework, then localise with fresh proof.
  if(/council tax band|wrong council tax band|challenge.*council tax|check.*council tax/i.test(`${title} ${q}`)){
    add(`site:gov.uk council tax band check challenge Valuation Office Agency`);
    add(`site:moneysavingexpert.com council tax band check challenge`);
    add(`${area} council tax bands check challenge`);
  }

  // Intent-first query plans stop count words such as “Three” becoming the search subject.
  if(contract.kind==='FOOD_VENUES'){
    add(`${area} restaurants pubs bars cocktails nightlife current 2026`); add(`${area} best restaurant pub bar girls night out local 2026`);
    if(ctx.visitDomain)add(`site:${ctx.visitDomain} ${area} food drink restaurants pubs`);
  }else if(contract.kind==='ACTIVITIES'){
    add(`${area} events attractions August 2026 prices`); add(`${area} things to do this weekend August 2026`);
    if(ctx.visitDomain)add(`site:${ctx.visitDomain} ${area} events August 2026`);
    if(ctx.councilDomain)add(`site:${ctx.councilDomain} ${area} events August 2026`);
  }else if(contract.kind==='WALKS'){
    add(`${area} walks cafe pub route parking`); add(`${area} walking routes coffee lunch pub`);
    if(ctx.visitDomain)add(`site:${ctx.visitDomain} ${area} walks`);
  }else if(contract.kind==='ROAD_SAFETY'){
    add(`${area} A10 crash collision road safety 2026`);
    if(ctx.policeDomain)add(`site:${ctx.policeDomain} A10 Cambridgeshire collision crash`);
    if(ctx.councilDomain)add(`site:${ctx.councilDomain} A10 road safety collision`);
  }else if(contract.kind==='TELECOMS'){
    add(`site:ofcom.org.uk landline digital voice migration 2026`); add(`site:bt.com digital voice landline migration 2026`);
  }else if(contract.kind==='PLANNING'){
    add(`${area} planning ${core}`); if(ctx.councilDomain)add(`site:${ctx.councilDomain} planning ${core}`);
  }

  add(`${area} ${core}`); add(title); add(q); if(current)add(current);
  for(const domain of sourceBankDomainsForFields(fields))add(`site:${domain} ${area} ${core}`);
  if(/health|nhs|mental|dental/i.test(`${title} ${q} ${evidence}`))add(`site:nhs.uk ${area} ${core}`);
  if(/planning|housing|self-build/i.test(`${title} ${q} ${proof}`))add(`${area} planning ${core}`);
  return queries.slice(0,14);
}
function isHardCurrentDecisionBrief(fields){
  const title=String(value(fields,'Section Title')||'');
  const question=String(value(fields,'Core Reader Question')||'');
  const evidence=String(value(fields,'Evidence Required')||'');
  const blob=`${title} ${question} ${evidence}`.toLowerCase();
  return /\b(plans? (?:approved|refused)|planning (?:approval|approved|decision|permission)|development (?:approved|refused)|application (?:approved|refused)|council (?:approved|refused)|gets? (?:planning )?permission|permission granted)\b/.test(blob);
}
function hasDirectCurrentDecisionAuthority(sources=[]){
  return sources.some(x=>{
    const u=String(x?.url||'').toLowerCase();
    const t=String(x?.source_type||'').toLowerCase();
    return /official|primary/.test(t)||/\.gov\.uk|gov\.uk|planning|moderngov|council/.test(u);
  });
}

function evidenceYears(x){
  const blob=[x?.title,x?.supports,x?.description,x?.url].join(' ');
  return [...blob.matchAll(/\b(20\d{2})\b/g)].map(m=>Number(m[1])).filter(y=>y>=2000&&y<=2100);
}
function currentDecisionEntityLock(fields,resolved,sources=[]){
  if(!isHardCurrentDecisionBrief(fields))return {pass:true,reason:''};
  const nowYear=new Date().getFullYear();
  const subjectBlob=[resolved?.name,resolved?.location,resolved?.reference,resolved?.responsible_body].join(' ');
  const subjectYears=[...subjectBlob.matchAll(/\b(20\d{2})\b/g)].map(m=>Number(m[1]));
  const official=sources.filter(x=>/official|primary/i.test(String(x?.source_type||''))||/\.gov\.uk|gov\.uk|planning|moderngov|council/i.test(String(x?.url||'')));
  const officialYears=official.flatMap(evidenceYears);
  const freshest=Math.max(0,...subjectYears,...officialYears);
  // A current approval story must not switch to an older lookalike planning case.
  // Current-year or previous-year decision/application evidence is acceptable; older-only evidence is not.
  if(freshest && freshest < nowYear-1){
    return {pass:false,reason:`Current-news entity lock: the resolved planning evidence appears historical (latest identifiable year ${freshest}) rather than a current ${nowYear} decision. Do not substitute an older lookalike application; re-resolve the exact current scheme.`};
  }
  return {pass:true,reason:''};
}
function cleanEvidenceSupportText(text=''){
  let t=stripTags(String(text||''));
  // Remove obvious page-script / analytics dumps while retaining human-readable evidence notes.
  if(/dataLayer|GoogleAnalyticsObject|gtag\(|Typekit\.load|createElement\(|localStorage|getElementsByTagName|function\s*\(/i.test(t)){
    const first=t.split(/(?:dataLayer|GoogleAnalyticsObject|gtag\(|Typekit\.load|createElement\(|localStorage|getElementsByTagName|function\s*\()/i)[0].trim();
    t=first||'Direct page extraction retained for identity/source verification; script noise removed.';
  }
  return t.replace(/\s+/g,' ').trim().slice(0,700);
}

function bingHtmlUrl(q){return `https://www.bing.com/search?setlang=en-GB&cc=gb&q=${encodeURIComponent(q)}`}
function decodeHtmlEntities(s=''){
  return String(s).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ');
}
function parseBingHtmlResults(html,query){
  const out=[];const blocks=String(html||'').match(/<li[^>]+class="[^"]*b_algo[^"]*"[\s\S]*?<\/li>/gi)||[];
  for(const block of blocks.slice(0,12)){
    const a=block.match(/<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i)||block.match(/<a[^>]+href="(https?:\/\/[^\"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if(!a)continue;
    const url=decodeHtmlEntities(a[1]);
    const title=stripTags(decodeHtmlEntities(a[2]));
    const pm=block.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    const description=pm?stripTags(decodeHtmlEntities(pm[1])):'';
    if(title&&/^https?:\/\//i.test(url))out.push({title,url,description,source:hostOf(url),query,provider:'Bing Web'});
  }
  return out;
}
function requiredAuthorityCount(fields={}){
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  const words={two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
  const m=blob.match(/\bat least\s+(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\b/);
  if(m)return Number(m[1])||words[m[1]]||2;
  if(/\b(several|multiple)\b/.test(blob))return 3;
  return 0;
}
function contractRequiresMultipleAuthorityEvidence(fields={}){
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  const authority=/\b(first[- ]party|official|council|authority|operator|landowner|regulator|provider|public body|government)\b/.test(blob);
  const multiple=requiredAuthorityCount(fields)>=2||/\b(named|several|multiple)\b/.test(blob)&&/\b(places?|sites?|locations?|services?|providers?|operators?|rules?|tariffs?|car parks?|beaches?|venues?|schemes?|routes?|facilities?)\b/.test(blob);
  const directFacts=/\b(current|exact|tariffs?|prices?|charges?|fees?|rules?|restrictions?|dates?|zones?|opening|eligibility|availability|conditions?)\b/.test(blob);
  return Boolean(authority&&multiple&&directFacts);
}
function authorityIntentPhrase(fields={}){
  const blob=[value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  if(/parking|car park|tariff/.test(blob))return 'parking car park tariffs charges prices';
  if(/beach|dog.*restriction|restriction.*dog/.test(blob))return 'beach dog access restrictions dates zones';
  if(/permit|licen[cs]e/.test(blob))return 'permit licence rules fees eligibility';
  if(/opening|hours/.test(blob))return 'opening hours access rules';
  const keep=tokens(blob).filter(w=>!['current','official','first','party','named','several','multiple','evidence','required','need','exact','where','possible','enough','discuss','without','inventing'].includes(w)).slice(0,9);
  return keep.join(' ')||'current rules prices details';
}
function contractRequiresRelativeLocationEvidence(fields={}){
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  const relative=/\b(nearest|closest|farther|further|cheaper options?|walking|walkable|walk(?:ing)? trade[- ]?off|proximity|nearby|distance|how far|access comparison|relative location|location trade[- ]?off|central destinations?|city centre|town centre)\b/.test(blob);
  const entities=/\b(car parks?|beaches?|venues?|stations?|stops?|shops?|restaurants?|pubs?|cafes?|attractions?|facilities?|sites?|locations?|services?|providers?|branches?|clinics?|schools?|parks?|chargers?)\b/.test(blob);
  return Boolean(relative&&entities);
}
function relativeLocationIntentPhrase(fields={}){
  const blob=[value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  if(/parking|car park/.test(blob))return 'city centre parking map car park locations central destinations';
  if(/station|rail|train|bus|stop/.test(blob))return 'official map locations station stops access';
  if(/beach|coast/.test(blob))return 'official map beach access locations';
  if(/clinic|hospital|gp|dentist/.test(blob))return 'official locations map access';
  return 'official map locations proximity access';
}
function authoritySearchTerms(fields={}){
  const ctx=publicationContext(fields), area=ctx.area;
  const title=String(value(fields,'Section Title')||'').trim();
  const q=String(value(fields,'Core Reader Question')||'').trim();
  const intent=authorityIntentPhrase(fields);
  const terms=[]; const add=x=>{x=String(x||'').replace(/\s+/g,' ').trim();if(x&&!terms.includes(x))terms.push(x)};
  add(`${area} ${intent} official council`);
  add(`${area} ${q||title} official`);
  add(`${area} ${intent} first party`);
  add(`site:gov.uk ${area} ${intent}`);
  for(const domain of sourceBankDomainsForFields(fields).filter(d=>/gov\.uk|nhs\.uk|police\.uk|ofcom|ofgem|nationalhighways/.test(d)).slice(0,5))add(`site:${domain} ${area} ${intent}`);
  if(contractRequiresRelativeLocationEvidence(fields)){
    const locIntent=relativeLocationIntentPhrase(fields);
    add(`${area} ${locIntent} official`);
    add(`${area} ${locIntent} council`);
    for(const domain of sourceBankDomainsForFields(fields).filter(d=>/gov\.uk|nhs\.uk|nationaltrust|visit|transport|rail/.test(d)).slice(0,4))add(`site:${domain} ${area} ${locIntent}`);
  }
  return terms.slice(0,12);
}
function authorityResultCandidate(x={},fields={}){
  const url=cleanUrl(x.url); if(!url||wrongGeographySource(x,fields))return false;
  const h=hostOf(url).toLowerCase();
  if(/news\.google\.com|google\.com|bing\.com|facebook\.com|instagram\.com|youtube\.com/.test(h))return false;
  const blob=[x.title,x.description,url].join(' ').toLowerCase();
  const media=/bbc\.co\.uk|itv\.com|reuters\.com|sky\.com|edp24|eveningnews|peterboroughtoday|cambridge-news|cambridgeindependent|norfolklive/.test(h);
  if(media)return false;
  const type=sourceTypeFor(url,x.title||x.source||'');
  const officialSignal=type==='official'||/council|borough|district|county|city council|official|authority|trust|estate|operator|government|\.gov\.uk/.test(blob);
  return officialSignal&&precisionPass({...x,relevance:Math.max(6,Number(x.relevance||0))},fields);
}
async function authorityEvidencePack(fields,cls){
  const queries=authoritySearchTerms(fields),jobs=[];
  for(const q of queries)jobs.push(fetchTextFast(bingHtmlUrl(q),7000).then(r=>parseBingHtmlResults(r.text,q)));
  const settled=await Promise.allSettled(jobs);
  let raw=settled.flatMap(x=>x.status==='fulfilled'?x.value:[]).filter(x=>authorityResultCandidate(x,fields));
  const seen=new Set(), candidates=[];
  for(const x of raw){const url=cleanUrl(x.url);if(!url||seen.has(url))continue;seen.add(url);candidates.push(x);if(candidates.length>=8)break}
  const enriched=[];
  for(const x of candidates.slice(0,6)){
    let supports=cleanEvidenceSupportText(x.description||`Official search result for ${x.query}`);
    try{
      const page=await fetchTextFast(x.url,6500);
      const pageText=cleanEvidenceSupportText(page.text||'');
      if(pageText.length>supports.length)supports=pageText.slice(0,1200);
    }catch{}
    enriched.push({title:String(x.title||'').slice(0,220),url:cleanUrl(x.url),supports,source_type:sourceTypeFor(x.url,x.title)==='official'?'official':'primary',relevance:10});
  }
  const required=requiredAuthorityCount(fields)||2;
  const missing=[];
  if(!enriched.length)missing.push('No direct official or first-party authority page was discovered for the Article Contract.');
  return {
    research_status:enriched.length?'Sufficient':'Insufficient',
    research_summary:enriched.length?`Authority-first discovery retained ${enriched.length} direct official/first-party page${enriched.length===1?'':'s'} for Article Contract validation. Search/news results were discovery-only; direct pages were fetched for evidence.`:'Authority-first discovery found no direct official/first-party page. The article remains blocked.',
    sources:enriched,
    authority_collector:'ARTICLE-CONTRACT-AUTHORITY-DISCOVERY-v1',
    authority_required_count:required,
    editorial_state:'',
    core_evidence_relaxed:false,
    required_now_missing:missing,
    missing_evidence:missing
  };
}

function contractRequiresMultipleFirstPartyExamples(fields={}){
  const contract=deliveryContractForFields(fields);
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  const localExampleKind=['FOOD_VENUES','ACTIVITIES'].includes(contract.kind);
  const explicitlyMultiple=/\b(several|multiple|at least (?:two|three|four|five|2|3|4|5)|compare|comparison|examples?|options?|which .*?(?:venues?|places?|restaurants?|pubs?|cafes?|café|takeaways?|attractions?))\b/.test(blob);
  const firstPartyRequired=/first[- ]party|official (?:menu|site|website|page)|current (?:menu|prices?|offers?|availability)|menu (?:prices?|details?|inclusions?)|price.*(?:dish|offer|include)|(?:dish|offer).*price/.test(blob);
  const priceComparison=contract.needsPrice&&/\b(which|what can|what does|around|under|less than|for a|for £|value|cheapest|cost|price)\b/.test(blob);
  return Boolean(localExampleKind&&(firstPartyRequired||explicitlyMultiple||priceComparison));
}
function recommendationNeedsMultiple(fields={}){
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  return contractRequiresMultipleFirstPartyExamples(fields)||/\b(best|top|where(?:'|’)?s best|where is best|where .* go|which .* places|recommendations?|girls.? night|night out)\b/.test(blob);
}
function recommendationIntentPhrase(fields={}){
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  if(/sunday.*(?:lunch|roast)|roast.*sunday/.test(blob))return 'Sunday roast lunch menu prices';
  if(/breakfast|full english/.test(blob))return 'breakfast full English menu prices';
  if(/lunch/.test(blob))return 'lunch menu prices';
  if(/dinner|evening meal/.test(blob))return 'dinner menu prices';
  if(/cocktail|night out|nightlife|bar\b/.test(blob))return 'drinks cocktails menu prices opening';
  if(/attraction|family of four|things to do/.test(blob))return 'tickets prices opening official';
  return 'official menu prices current details';
}
function recommendationSearchTerms(fields={}){
  const ctx=publicationContext(fields),area=ctx.area;
  const title=String(value(fields,'Section Title')||'').trim();
  const q=String(value(fields,'Core Reader Question')||'').trim();
  const blob=`${title} ${q}`.toLowerCase();
  const intent=recommendationIntentPhrase(fields);
  const terms=[]; const add=x=>{x=String(x||'').replace(/\s+/g,' ').trim();if(x&&!terms.includes(x))terms.push(x)};
  // Contract-first queries come before broad discovery. This prevents a priced local comparison
  // from being satisfied by generic "best of" articles while first-party menus remain undiscovered.
  if(contractRequiresMultipleFirstPartyExamples(fields)){
    add(`${area} ${intent} official website`);
    add(`${area} ${intent} venue menu`);
    add(`${area} ${q||title} official menu`);
  }
  if(/night out|cocktail|bar\b|nightlife|girls.? night|drinks?/.test(blob)){
    add(`${area} cocktail bars restaurants nightlife booking`);
    add(`${area} bars cocktails dinner official website`);
    add(`${area} restaurants cocktails late opening booking`);
    add(`${area} nightlife bars restaurants reviews`);
  }else if(/restaurant|food|lunch|dinner|cafe|café|takeaway|pub|roast/.test(blob)){
    add(`${area} restaurants pubs cafes official menu booking`);
    add(`${area} restaurants current menu reviews`);
    add(`${area} pubs cafes food official website`);
  }else{
    add(`${area} ${q||title} official website`);
    add(`${area} ${title} reviews`);
    add(`${area} ${q||title}`);
  }
  return terms.slice(0,8);
}
function recommendationCandidateSearchTerms(fields={},candidate=''){
  const area=publicationContext(fields).area;
  const intent=recommendationIntentPhrase(fields);
  const c=String(candidate||'').replace(/[\"“”]/g,'').trim();
  if(!c)return [];
  return [
    `\"${c}\" ${area} ${intent} official`,
    `\"${c}\" ${intent} menu`,
    `\"${c}\" ${area} official website menu deals`
  ];
}
function firstPartyCandidateResult(x={},candidate='',fields={}){
  if(recommendationRejectedSource(x)||recommendationListingSource(x)||wrongGeographySource(x,fields))return false;
  const candidateTokens=tokens(candidate).filter(w=>w.length>=3);
  const blob=[x.title,x.description,hostOf(x.url)].join(' ').toLowerCase();
  const matched=candidateTokens.filter(w=>blob.includes(w)).length;
  return candidateTokens.length?matched>=Math.min(2,candidateTokens.length):false;
}
function firstPartyCandidateScore(x={},candidate='',fields={}){
  let score=0; const blob=[x.title,x.description,x.url].join(' ').toLowerCase();
  if(firstPartyCandidateResult(x,candidate,fields))score+=8;
  if(/menu|food|drink|deal|offer|price|booking|book|opening|ticket/.test(blob))score+=3;
  if(/£\s?\d|\b\d{1,3}\.\d{2}\b/.test(blob))score+=4;
  const intent=recommendationIntentPhrase(fields).toLowerCase().split(/\s+/).filter(w=>w.length>3);
  score+=Math.min(4,intent.filter(w=>blob.includes(w)).length);
  return score;
}
async function enrichRecommendationCandidates(fields={},candidates=[]){
  const jobs=[];
  for(const c of candidates.slice(0,6)){
    for(const q of recommendationCandidateSearchTerms(fields,c.candidate_name).slice(0,3)){
      jobs.push(fetchTextFast(bingHtmlUrl(q),7000).then(r=>parseBingHtmlResults(r.text,q).map(x=>({x,c}))));
    }
  }
  const settled=await Promise.allSettled(jobs);
  const rows=settled.flatMap(x=>x.status==='fulfilled'?x.value:[]);
  const best=new Map();
  for(const row of rows){
    const {x,c}=row; if(!firstPartyCandidateResult(x,c.candidate_name,fields))continue;
    const url=cleanUrl(x.url); if(!url)continue;
    const score=firstPartyCandidateScore(x,c.candidate_name,fields);
    const prev=best.get(c.candidate_name.toLowerCase());
    if(!prev||score>prev.score)best.set(c.candidate_name.toLowerCase(),{
      score,
      source:{title:String(x.title||'').slice(0,220),url,supports:cleanEvidenceSupportText(x.description||`First-party candidate search for ${c.candidate_name}`),source_type:'primary',relevance:Math.max(10,score),candidate_name:c.candidate_name}
    });
  }
  return candidates.map(c=>best.get(c.candidate_name.toLowerCase())?.source||c);
}
function recommendationRejectedSource(x={}){
  const h=hostOf(x.url), blob=[h,x.title,x.description].join(' ').toLowerCase();
  if(!h)return true;
  if(/news\.google\.com|google\.com|bing\.com/.test(h))return true;
  if(/peterborough\.gov\.uk|cambridgeshire\.gov\.uk|norfolk\.gov\.uk/.test(h))return true;
  if(/discoverpeterborough|visitcambridge|visitnorfolk/.test(h))return true;
  if(/peterboroughtoday|cambridge-news|cambridgeindependent|edp24|stamfordmercury|spaldingtoday|bbc\.co\.uk|itv\.com|reuters\.com|sky\.com/.test(h))return true;
  if(/bonfire|2004|ode to flares|cathedral|flag fen|nene park/.test(blob))return true;
  return false;
}
function recommendationListingSource(x={}){
  const h=hostOf(x.url).toLowerCase();
  return /tripadvisor|designmynight|opentable|squaremeal|restaurantguru|yelp/.test(h);
}
function candidateNameFromResult(x={},fields={}){
  const area=publicationContext(fields).area;
  const areaEsc=String(area).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const clean=s=>String(s||'').replace(new RegExp(`\\b${areaEsc}\\b`,'ig'),'').replace(/\s+/g,' ').trim();
  const parts=stripTags(String(x.title||'')).split(/\s+[|–—-]\s+/).map(clean).filter(Boolean);
  const generic=/^(menu|menus|food|food menu|food and drink|drinks?|deals?|offers?|sunday lunch|sunday roast|roast dinner|book(?:ing)?|home|official site|restaurant|pub|cafe|café|prices?|opening times?)$/i;
  let t=parts.find(p=>!generic.test(p)&&p.length>=3&&p.length<=90)||parts[0]||'';
  if(!t||t.length<3||t.length>90)return '';
  if(/^(best|top|things to do|restaurants|bars|pubs|nightlife|food and drink|the \d+ best)/i.test(t))return '';
  if(/\b(best|top \d+|things to do|guide|reviews? of|tripadvisor)\b/i.test(t)&&recommendationListingSource(x))return '';
  return t;
}

async function recommendationEvidencePack(fields,cls){
  const queries=recommendationSearchTerms(fields); const jobs=[];
  for(const q of queries)jobs.push(fetchTextFast(bingHtmlUrl(q),7000).then(r=>parseBingHtmlResults(r.text,q)));
  const settled=await Promise.allSettled(jobs); let raw=settled.flatMap(x=>x.status==='fulfilled'?x.value:[]);
  raw=raw.filter(x=>!recommendationRejectedSource(x)&&!wrongGeographySource(x,fields));
  const seenUrl=new Set(), candidates=[], listings=[];
  for(const x of raw){
    const url=cleanUrl(x.url);if(!url||seenUrl.has(url))continue;seenUrl.add(url);
    const candidate=candidateNameFromResult(x,fields);
    const source={title:String(x.title||'').slice(0,220),url,supports:cleanEvidenceSupportText(x.description||`Current web result for ${x.query}`),source_type:recommendationListingSource(x)?'review':'venue',relevance:9,candidate_name:candidate};
    if(recommendationListingSource(x)){if(listings.length<2)listings.push(source);continue}
    if(candidate&&!candidates.some(y=>y.candidate_name.toLowerCase()===candidate.toLowerCase()))candidates.push(source);
    if(candidates.length>=6)break;
  }
  // Two-stage local discovery: candidate names may come from broad search, but a priced/comparison
  // contract then searches each candidate again for its own menu/deal/ticket page. Secondary lists
  // are discovery aids only and cannot become the evidence spine for first-party requirements.
  const enriched=contractRequiresMultipleFirstPartyExamples(fields)?await enrichRecommendationCandidates(fields,candidates):candidates;
  const firstParty=enriched.filter(x=>String(x.source_type||'').toLowerCase()==='primary');
  const required=recommendationNeedsMultiple(fields)?3:1;
  const enoughCandidates=enriched.length>=required;
  const enoughFirstParty=!contractRequiresMultipleFirstPartyExamples(fields)||firstParty.length>=Math.min(required,3);
  const enough=enoughCandidates&&enoughFirstParty;
  const chosen=[...enriched.slice(0,6),...listings.slice(0,2)].slice(0,8);
  const missing=[];
  if(!enoughCandidates)missing.push(`Need ${required} named current local candidate${required===1?'':'s'} before recommendation writing.`);
  if(!enoughFirstParty)missing.push(`Need ${Math.min(required,3)} current first-party candidate page${Math.min(required,3)===1?'':'s'} that directly support the promised local comparison.`);
  return {
    research_status:enough?'Sufficient':'Insufficient',
    research_summary:enough?`Dedicated first-party discovery found ${enriched.length} named current candidate${enriched.length===1?'':'s'} for ${publicationContext(fields).area}, including ${firstParty.length} direct candidate page${firstParty.length===1?'':'s'}. Secondary lists were used for discovery only.`:`Dedicated first-party discovery found ${enriched.length} named candidate${enriched.length===1?'':'s'} but only ${firstParty.length} direct first-party candidate page${firstParty.length===1?'':'s'}. The article remains blocked until the delivery contract is evidenced.`,
    sources:chosen,
    named_candidates:enriched.map(x=>x.candidate_name),
    recommendation_collector:'LOCAL-FIRST-PARTY-DISCOVERY-v2',
    editorial_state:enough?'EDITORIAL':'',
    core_evidence_relaxed:false,
    required_now_missing:missing,
    missing_evidence:missing
  };
}

async function fastEvidencePack(fields,cls){
  if(cls==='A — Question Only')return {research_status:'Sufficient',research_summary:'Question-only article; no research required.',sources:[],missing_evidence:[]};
  const strategy=researchStrategy(fields,cls);
  if(strategy.route==='MULTI_AUTHORITY')return authorityEvidencePack(fields,cls);
  if(strategy.route==='MULTI_CANDIDATE')return recommendationEvidencePack(fields,cls);
  const queries=articleSearchTerms(fields);
  const jobs=[];
  for(const q of queries.slice(0,5))jobs.push(fetchTextFast(bingWebUrl(q)).then(r=>parseRssEvidence(r.text,q,'Bing Web RSS')));
  for(const q of queries.slice(0,3))jobs.push(fetchTextFast(googleNewsUrl(q)).then(r=>parseRssEvidence(r.text,q,'Google News RSS')));
  const settled=await Promise.allSettled(jobs);
  let raw=settled.flatMap(x=>x.status==='fulfilled'?x.value:[]);
  const discovery=currentDiscoverySource(fields);
  if(discovery)raw.unshift(discovery);
  const editorSource=await editorAuthoritativeSource(fields);
  if(editorSource)raw.unshift(editorSource);
  // Reject off-topic and wrong-country results before they ever reach Writer. An editor-supplied URL is deliberately retained for qualification.
  raw=raw.map(x=>({...x,relevance:Number(x.relevance||relevanceScore(x,fields))})).filter(x=>x.seeded_editor||trustedDiscoveryLead(x,fields)||guideEvidenceEligible(x,fields)||(!wrongGeographySource(x,fields)&&(x.relevance>=3&&precisionPass(x,fields))));
  raw.sort((a,b)=>b.relevance-a.relevance);
  const seen=new Set(),dedup=[];
  for(const x of raw){
    const k=evidenceFingerprint(x);
    if(!k||seen.has(k))continue;
    if(dedup.some(y=>sameStory(x,y)))continue;
    seen.add(k);dedup.push(x);
  }
  // Prefer relevance first, then official/local authority.
  dedup.sort((a,b)=>{
    const rank=x=>sourceTypeFor(x.url,x.source)==='official'?0:sourceTypeFor(x.url,x.source)==='local'?1:2;
    return b.relevance-a.relevance||rank(a)-rank(b)||(b.description?.length||0)-(a.description?.length||0);
  });
  const chosen=dedup.slice(0,6).map(x=>({
    title:String(x.title||x.source||'').slice(0,220),
    url:cleanUrl(x.url),
    supports:String(x.description||`Discovery result for: ${x.query}`).slice(0,700),
    source_type:x.seeded_discovery?'discovery':x.seeded_editor?(sourceTypeFor(x.url,x.source)==='other'?'primary':sourceTypeFor(x.url,x.source)):(sourceBankDomainsForFields(fields).some(d=>hostOf(x.url).endsWith(d))?'industry':sourceTypeFor(x.url,x.source)),
    relevance:x.relevance
  })).filter(x=>x.url);
  const official=chosen.filter(x=>x.source_type==='official').length;
  const local=chosen.filter(x=>x.source_type==='local').length;
  const specificStrong=chosen.filter(x=>Number(x.relevance)>=5).length;
  // One decisive, editor-confirmed official source can establish the core claim by itself.
  // This is essential for regulator/trade-body notices that directly state the event,
  // date, responsible body and reader action, even when the publisher blocks fetching.
  const decisiveEditorOfficial=Boolean(
    editorSource?.editor_confirmed_text &&
    sourceTypeFor(editorSource.url,editorSource.source)==='official' &&
    Number(editorSource.relevance||0)>=15 &&
    String(editorSource.description||'').includes('EDITOR-CONFIRMED SOURCE TEXT:') &&
    String(editorSource.description||'').length>=220
  );
  const hardCurrentDecision=isHardCurrentDecisionBrief(fields);
  const baseSufficient=decisiveEditorOfficial||(chosen.length>=2&&(official+local>=1)&&specificStrong>=1&&chosen.every(x=>Number(x.relevance)>=3));
  // Current planning/approval explainers must not pass on one newspaper headline plus generic search noise.
  // Force entity-first recovery unless the fast pack already contains direct official/primary confirmation.
  const sufficient=baseSufficient&&(!hardCurrentDecision||decisiveEditorOfficial||hasDirectCurrentDecisionAuthority(chosen));
  return {
    research_status:sufficient?'Sufficient':'Insufficient',
    research_summary:decisiveEditorOfficial
      ?`Decisive editor-confirmed official source retained. It may establish the core article premise and reader action without source-count padding.`
      :`Source precision gate retained ${chosen.length} distinct article-specific source leads (${official} official, ${local} local; ${specificStrong} strongly matched). Generic reference pages, duplicate stories and sources without the article's entity/topic anchors were removed before writing.${hardCurrentDecision&&!hasDirectCurrentDecisionAuthority(chosen)?' Current-decision gate: official/primary confirmation is still required before writing.':''}`,
    sources:chosen,
    decisive_editor_source:decisiveEditorOfficial,
    core_evidence_relaxed:decisiveEditorOfficial,
    missing_evidence:sufficient?[]:['The source precision gate found too little distinct article-specific evidence. It will not pad the pack with generic or tangential sources. Human verification is required before publication.']
  };
}


function independentQuestionRecoveryEligible(fields){
  const title=String(value(fields,'Section Title')||'');
  const question=String(value(fields,'Core Reader Question')||'');
  const notes=String(value(fields,'Notes')||'');
  const blob=`${title} ${question}`.toLowerCase();
  const story=`${title} ${notes}`.toLowerCase();
  const guideShape=/\b(how|which|what|where|guide|tips?|ways?|best|worth|parents?|famil(?:y|ies)|children|things to do|events?|books?|save|compare|choose|find)\b/.test(blob);
  const hardSpecific=/\b(liquidation|insolven|administrator|court|charged|arrest|crash|collision|death|dies|closure|closes|planning decision|approved|refused|investigation|fraud|fire|company enters|council vote|election result)\b/.test(story);
  return guideShape&&!hardSpecific;
}
function independentQuestionSearchTerms(fields){
  const title=String(value(fields,'Section Title')||'').trim();
  const q=String(value(fields,'Core Reader Question')||'').trim();
  const compact=x=>String(x||'').replace(/[—–:?!(),"']/g,' ').replace(/\s+/g,' ').trim();
  const ctx=publicationContext(fields), area=ctx.area;
  const terms=[compact(q),compact(`${area} ${q}`),compact(title),compact(`${area} ${title}`)];
  if(/council tax band|wrong council tax band|challenge.*council tax|check.*council tax/i.test(`${title} ${q}`)){
    terms.unshift('site:gov.uk council tax band check challenge Valuation Office Agency');
    terms.unshift('site:moneysavingexpert.com council tax band check challenge');
  }
  if(/child|read|book|liter/i.test(`${title} ${q}`)){
    terms.push(compact(`${area} libraries ${q}`));
    terms.push(compact(`site:booktrust.org.uk ${q}`));
  }
  if(/event|what's on|things to do|literary|author/i.test(`${title} ${q}`)){
    if(ctx.visitDomain)terms.push(compact(`site:${ctx.visitDomain} ${area} August 2026 events`));
    if(ctx.councilDomain)terms.push(compact(`site:${ctx.councilDomain} libraries events ${area} August 2026`));
  }
  return [...new Set(terms.filter(Boolean))].slice(0,7);
}
async function fastIndependentQuestionPack(fields,cls){
  if(!independentQuestionRecoveryEligible(fields))return null;
  const queries=independentQuestionSearchTerms(fields);
  const jobs=[];
  for(const q of queries.slice(0,5))jobs.push(fetchTextFast(bingWebUrl(q)).then(r=>parseRssEvidence(r.text,q,'Bing Web RSS')));
  for(const q of queries.slice(0,2))jobs.push(fetchTextFast(googleNewsUrl(q)).then(r=>parseRssEvidence(r.text,q,'Google News RSS')));
  const settled=await Promise.allSettled(jobs);
  let raw=settled.flatMap(x=>x.status==='fulfilled'?x.value:[]);
  raw=raw.filter(x=>!topicDriftSource(x,fields)&&!wrongGeographySource(x,fields));
  raw=raw.map(x=>({...x,relevance:Number(x.relevance||relevanceScore(x,fields))})).filter(x=>x.relevance>=2);
  raw.sort((a,b)=>b.relevance-a.relevance);
  const seen=new Set(),chosen=[];
  for(const x of raw){
    const url=cleanUrl(x.url); if(!url)continue;
    const k=evidenceFingerprint(x); if(!k||seen.has(k)||chosen.some(y=>sameStory(x,y)))continue;
    seen.add(k);
    chosen.push({title:String(x.title||x.source||'').slice(0,220),url,supports:String(x.description||`Search result for: ${x.query}`).slice(0,700),source_type:sourceTypeFor(url,x.source),relevance:x.relevance});
    if(chosen.length>=6)break;
  }
  const ctx=publicationContext(fields);
  const strong=chosen.filter(x=>/official|primary|local/i.test(x.source_type)||/\.gov\.uk|gov\.uk|nhs\.uk|booktrust\.org\.uk/i.test(x.url)||[ctx.councilDomain,ctx.visitDomain].filter(Boolean).some(d=>String(x.url||'').includes(d))).length;
  if(chosen.length<2||strong<1)return null;
  return {
    research_status:'Sufficient',
    research_summary:`Independent question recovery found ${chosen.length} relevant sources after the original discovery lead could not carry the article. The article should answer the approved reader question from these sources rather than write about the failed source search.`,
    sources:chosen,
    required_now_missing:[],future_tests:[],optional_missing:[],missing_evidence:[],
    resolved_subject:{name:String(value(fields,'Core Reader Question')||value(fields,'Section Title')||'Approved reader question'),location:publicationContext(fields).location,responsible_body:'Independent verified sources',reference:'Question-first recovery',confidence:'medium'},
    recovery_used:true,recovery_model:'FAST-INDEPENDENT-QUESTION-v1',independent_question_recovery:true
  };
}

function mergeEvidenceSources(primary=[],secondary=[]){
  const out=[],seen=new Set();
  for(const src of [...primary,...secondary]){
    const url=cleanUrl(src?.url||'');
    if(!url||seen.has(url))continue;
    seen.add(url);
    out.push({
      title:String(src?.title||'').trim().slice(0,220),
      url,
      supports:stripTags(String(src?.supports||'')).trim().slice(0,900),
      source_type:String(src?.source_type||sourceTypeFor(url,src?.title||'')).trim()||'other',
      relevance:Number(src?.relevance||0)
    });
  }
  return out.slice(0,8);
}
function recoveryResearchPrompt(fields,cls,firstPass){
  const title=String(value(fields,'Section Title')||'').trim();
  const question=String(value(fields,'Core Reader Question')||'').trim();
  const proof=String(value(fields,'Local Proof Needed')||'').trim();
  const evidence=String(value(fields,'Evidence Required')||'').trim();
  const notes=String(value(fields,'Notes')||'');
  const current=(notes.match(/Current signal:\s*([^\n]+)/i)||[])[1]||'';
  const provenance=(notes.match(/Plan provenance:\s*([^\n]+)/i)||[])[1]||'';
  const ctx=publicationContext(fields);
  const strategy=researchStrategy(fields,cls);
  return `You are the bounded second-pass evidence researcher for one UK local-news article.

EDITORIAL MODE
Mode: ${strategy.mode}
Research route: ${strategy.route}
Risk level: ${strategy.risk}
Claim/evidence profile: ${JSON.stringify(evidenceProfile(fields))}

ARTICLE
Title: ${title}
Question: ${question}
Current discovery lead: ${current||'Not supplied'}
Plan provenance: ${provenance||'Not supplied'}
Local proof needed: ${proof||'Not supplied'}
Evidence needed: ${evidence||'Not supplied'}
Class: ${cls}

CURATED SOURCE ROUTE
Use these pre-selected intelligence/authority sources first where relevant: ${sourceBankBriefForFields(fields)||'No lane-specific bank match; use authoritative local sources.'}
Delivery contract: ${deliveryContractForFields(fields).summary}

FAST PASS
${JSON.stringify(firstPass||{},null,2)}

TASK
1. Resolve the exact real-world subject first. Do not substitute a different project when the article is about a specific company, decision, incident, scheme or named event.
2. QUESTION-FIRST RECOVERY: if the discovery article itself is unavailable but the approved brief is a guide/advice/recommendation question rather than a specific breaking-news claim, you MAY abandon the discovery article as the spine and answer the approved reader question independently from credible primary, official and genuinely local sources. In that case, do not write a meta-story about the source being unavailable.
3. For guide/list/event briefs, build a fresh verified set of examples that answers the reader question; do not require proof that those examples appeared in the original discovery article. DELIVERY CONTRACT IS HARD: if the brief promises a number of examples, named venues/places, a price ceiling, current dates, opening information or a practical route, research must return enough distinct current examples and the material details needed to fulfil that promise. Do not convert a failed list into a generic how-to guide.
4. If enough independent evidence cannot answer the approved question well, return Insufficient so the item can be RETRY / REPLACE. Do not invent an article about failed research.
5. This publication is ${ctx.name}. The required geography is ${ctx.location}. Reject same-name places outside the UK publication area.
3. For roads/potholes, identify the accountable highway authority and find the most direct official council, committee, contract, scheme or GOV.UK source.
4. Use the best evidence proportionate to the article. Primary/official sources are preferred where available, but credible established media, specialist sources, venue/business sources and named public statements may be sufficient for ordinary local journalism. Do not block a publishable story merely because every material fact is not repeated in a council PDF. Keep an internal source trail; attribution in finished copy is required only when the identity of the speaker/source is relevant or a material claim remains uncertain.
5. Return 2-6 distinct useful sources. Map each source to a specific claim. For recommendation/list/discovery work, deliberately find multiple credible candidates and current details; review sentiment may be summarised only when supported across more than one traceable review/source. Never fabricate anonymous consensus.
5A. FIRST-PARTY MULTI-EXAMPLE RECOVERY: when the Article Contract requires several current local examples with prices, inclusions, menus, tickets or availability, use a two-stage search. First discover candidate names if needed. Then search EACH candidate's own official/business website, menu, deals, booking or ticket page. Secondary "best of", review and newspaper pages are discovery-only and do not satisfy the promised price/inclusion evidence. Do not return Sufficient until enough direct candidate pages satisfy the delivery contract.
5B. RELATIVE-LOCATION EVIDENCE: when the Article Contract asks which option is nearer, farther, more central, more walkable, easier to reach, or asks for a walking/proximity/access trade-off, retrieve authoritative spatial context as well as the underlying factual evidence. Prefer official council/operator/landowner maps, official location directories, transport maps, venue/estate maps, or direct first-party location pages. RETAIN the map/location source in the returned sources if it is used to support the comparison. Exact walking minutes or distances require a source that states or calculates them; never invent them. An authoritative map or set of official addresses may support cautious relative wording such as north/south of the centre, closer to a named destination, or on the edge of the central area when that relationship is directly evident. If the spatial relationship is not directly supported, leave it REQUIRED_NOW rather than guessing. This rule is generic and applies to parking, transport, venues, clinics, attractions, beaches, branches and any other location-comparison brief.
6. Separate missing evidence by timing:
   - REQUIRED_NOW blocks publication today.
   - FUTURE_TEST is an outcome not yet knowable and must be framed as a question, not a blocker.
   - OPTIONAL may be omitted.
7. A trial can be written about before results exist only when its existence, responsible body and present purpose are verified.
8. If the exact subject cannot be verified, return Insufficient and say what identity or official confirmation is missing.
9. CURRENT PLANNING / APPROVAL STORIES: resolve the applicant/business/person, exact site/address or settlement, planning authority and application/decision reference where possible. Search the relevant UK council planning/decision material. Do not return Sufficient for an approval explainer from a single newspaper/RSS headline alone. Require direct official/primary confirmation of the decision or, if that is genuinely unavailable, at least two independent article-specific local sources plus a clearly resolved subject and authority. CURRENT-NEWS ENTITY LOCK: do not substitute an older planning case merely because it shares the same category (for example another dog groomer, gym or housing scheme). A current lead must resolve to current-year or recent decision evidence that matches the place, proposal and authority; if only an older lookalike case can be found, return Insufficient and say the current entity still needs resolving.
10. Geography is hard-gated to ${ctx.location}. Remove results from same-name places outside the UK. For Norfolk specifically, reject Norfolk, Virginia and US property/university/company results.
10A. NAMED-ENTITY LOCATION CHECK: for every business, venue, attraction, organisation or named local service you expect the writer could use as a local example, verify its actual location from a direct/credible source. Add one entity_location_checks row per named entity. Do not mark an entity local merely because a search result mentions the publication area. If its location is outside ${ctx.location}, set inside_publication_geography false and keep it out of the usable local examples unless the article explicitly needs an outside-area comparison.

Return ONLY valid JSON:
{"research_status":"Sufficient or Insufficient","editorial_state":"VERIFIED|ATTRIBUTED|EDITORIAL|BLOCKED","resolved_subject":{"name":"","location":"","responsible_body":"","reference":"","confidence":"high/medium/low"},"entity_location_checks":[{"name":"","claimed_locality":"","verified_location":"","inside_publication_geography":true,"source_url":""}],"research_summary":"","sources":[{"title":"","url":"","supports":"","source_type":"official/primary/local/discovery/other","reader_facing":true}],"required_now_missing":[],"future_tests":[],"optional_missing":[],"missing_evidence":[]}`;
}
async function recoverEvidencePack(fields,cls,firstPass,model,timeoutMs=RECOVERY_BUDGET_MS){
  const jsonResult=await createJsonResponse({
    input:recoveryResearchPrompt(fields,cls,firstPass),
    useWeb:true,
    model:resolveConfiguredModel(model),
    timeoutMs,
    repairTimeoutMs:Math.min(18000,Math.max(8000,timeoutMs-5000))
  });
  const response=jsonResult.response;
  const recovered=jsonResult.data;
  const recoveredSources=(Array.isArray(recovered.sources)?recovered.sources:[]).map(x=>({
    title:String(x.title||'').trim(),
    url:cleanUrl(x.url),
    supports:cleanEvidenceSupportText(String(x.supports||'')),
    source_type:String(x.source_type||sourceTypeFor(x.url,x.title)).trim()||'other',
    relevance:Math.max(5,Number(x.relevance||0))
  })).filter(x=>x.url);
  const merged=mergeEvidenceSources(recoveredSources,firstPass?.sources||[]).filter(x=>!topicDriftSource({title:x.title,description:x.supports,source:x.source_type,url:x.url},fields)&&!wrongGeographySource({title:x.title,description:x.supports,source:x.source_type,url:x.url},fields));
  const requiredNow=Array.isArray(recovered.required_now_missing)?recovered.required_now_missing.map(x=>String(x||'').trim()).filter(Boolean):[];
  const futureTests=Array.isArray(recovered.future_tests)?recovered.future_tests.map(x=>String(x||'').trim()).filter(Boolean):[];
  const optionalMissing=Array.isArray(recovered.optional_missing)?recovered.optional_missing.map(x=>String(x||'').trim()).filter(Boolean):[];
  const legacyMissing=Array.isArray(recovered.missing_evidence)?recovered.missing_evidence.map(x=>String(x||'').trim()).filter(Boolean):[];
  const resolved=(recovered.resolved_subject&&typeof recovered.resolved_subject==='object')?recovered.resolved_subject:{};
  const entityLocationChecks=Array.isArray(recovered.entity_location_checks)?recovered.entity_location_checks.map(x=>({name:String(x?.name||'').trim(),claimed_locality:String(x?.claimed_locality||'').trim(),verified_location:String(x?.verified_location||'').trim(),inside_publication_geography:x?.inside_publication_geography===true,source_url:cleanUrl(x?.source_url||'')})).filter(x=>x.name):[];
  const hasResolvedSubject=Boolean(String(resolved.name||'').trim());
  const hasEvidence=merged.length>0;
  // Editorial timing rule: future outcomes and optional detail do not make today's research insufficient.
  let timedStatus=(requiredNow.length===0 && hasResolvedSubject && hasEvidence)?'Sufficient':(String(recovered.research_status||'Insufficient')==='Sufficient'?'Sufficient':'Insufficient');
  const hardCurrentDecision=isHardCurrentDecisionBrief(fields);
  const directAuthority=hasDirectCurrentDecisionAuthority(merged);
  const localIndependent=merged.filter(x=>String(x.source_type||'').toLowerCase()==='local').length;
  const resolvedAuthority=Boolean(String(resolved.responsible_body||'').trim());
  if(hardCurrentDecision && !(directAuthority || (localIndependent>=2 && hasResolvedSubject && resolvedAuthority))){
    timedStatus='Insufficient';
    requiredNow.push('Direct official/primary confirmation of the current planning or approval decision, or two independent local sources with the exact subject and planning authority resolved.');
  }
  const entityLock=currentDecisionEntityLock(fields,resolved,merged);
  if(!entityLock.pass){
    timedStatus='Insufficient';
    if(entityLock.reason&&!requiredNow.includes(entityLock.reason))requiredNow.push(entityLock.reason);
  }
  return {
    research_status:timedStatus,
    research_summary:String(recovered.research_summary||'').trim()||'Second-pass research completed.',
    sources:merged,
    required_now_missing:requiredNow,
    future_tests:futureTests,
    optional_missing:optionalMissing,
    missing_evidence:requiredNow.length?requiredNow:legacyMissing.filter(x=>!futureTests.includes(x)&&!optionalMissing.includes(x)),
    resolved_subject:resolved,
    entity_location_checks:entityLocationChecks,
    recovery_used:true,
    recovery_model:response._model_used||model||'',
    editorial_state:String(recovered.editorial_state||'').toUpperCase()
  };
}

function isGuideAdviceBrief(fields){
  const title=String(value(fields,'Section Title')||'');
  const question=String(value(fields,'Core Reader Question')||'');
  const blob=(title+' '+question).toLowerCase();
  // General reader-service questions can normally be answered from authoritative
  // evidence without recreating every real-world condition hands-on.
  return /\b(how|what can|what should|which|guide|tips?|checklist|ways?|features?|options?|worth|save|choose|find|do beyond|before you)\b/i.test(blob)
    && !/\b(liquidat|administrat|arrest|charged|court|death|killed|crash|fire|closure|closed|bankrupt|insolvenc|fraud|investigation|planning decision|council decision)\b/i.test(blob);
}

function isOpenReaderConversationBrief(fields){
  const title=String(value(fields,'Section Title')||'');
  const question=String(value(fields,'Core Reader Question')||'');
  const hook=String(value(fields,'Reader Hook')||'');
  const blob=`${title} ${question} ${hook}`.toLowerCase();
  const openShape=/\b(which|what|where|who)\b/.test(blob) && /\b(recommend|nominate|send a friend|worth|better|changed|most|frustrat|annoy|should be easier|favourite|favorite|best|surpris|improv|lost|would you|do you)\b/.test(blob);
  const hardClaim=/\b(definitely|proves?|confirmed winner|readers? (?:say|agree|voted|chose)|survey (?:shows|found)|most popular|number one|#1)\b/.test(blob);
  return openShape&&!hardClaim;
}

function relaxOpenQuestionEvidenceDemands(fields,research){
  if(!research||!isOpenReaderConversationBrief(fields)) return research;
  const sources=Array.isArray(research.sources)?research.sources:[];
  const strong=sources.filter(x=>
    /official|primary|local/i.test(String(x.source_type||'')) ||
    /\.gov\.uk|gov\.uk|norfolk\.gov\.uk|visitnorthnorfolk|visitnorfolk|official/i.test(String(x.url||''))
  );
  // Open reader-question articles do not need a pre-existing reader vote, winner,
  // resident quote or single resolved subject when credible Norfolk examples already
  // exist. Those examples seed the conversation; the writer must not manufacture
  // consensus or present one example as the reader-selected answer.
  if(sources.length<2||strong.length<1) return research;

  const nonBlocking=(item)=>{
    const t=String(item||'').toLowerCase();
    return /reader (?:submission|nomination|vote|poll)|reader[- ]nominated|resident (?:account|nomination|testimony)|first[- ]hand (?:account|testimony)|local testimony|trader perspective|audience(?:'s)? overall choice|selected as the article.?s subject|defined subject|one service or habit|grouped by .*service type|exact selected place|if it differs from the candidate examples|question bank entry|planning provenance|source or contents of the .*question bank|county[- ]wide survey|complaint dataset/.test(t)
      || /verification of any claimed .* (?:loss|closure|disruption|business effect|measurable benefit)/.test(t)
      || /direct provider.*selected problem/.test(t)
      || /at least one local example for the selected subject/.test(t)
      || /establish which change has made the greatest difference|view the changes positively or negatively/.test(t)
      || /evidence comparing .* if the article (?:states|strongly implies)|comparative evidence/.test(t)
      || /independent evidence of .* actual effect on everyday life|effect on everyday life.*rather than only .* intended benefits/.test(t)
      || /usage, accessibility, events, footfall or business experience/.test(t)
      || /at least one recent, directly verified local example of an actual service failure for each service type/.test(t)
      || /at least one verified local example from (?:the )?(?:reader )?submissions?/.test(t)
      || /reader submissions? identifying|submissions? before publication/.test(t)
      || /editorial confirmation of (?:the )?(?:exact )?(?:subject|focus)/.test(t)
      || /confirmed editorial decision on whether the article will focus on .* or compare several services/.test(t)
      || /exact article subject cannot be confirmed without .* submissions? or editorial confirmation/.test(t)
      || /present evidence supports possibilities rather than one resolved subject/.test(t);
  };

  const required=Array.isArray(research.required_now_missing)?research.required_now_missing:[];
  const legacy=Array.isArray(research.missing_evidence)?research.missing_evidence:[];
  const moved=legacy.filter(nonBlocking);
  const movedSet=new Set(moved);
  research.required_now_missing=required.filter(x=>!movedSet.has(x));
  research.missing_evidence=legacy.filter(x=>!movedSet.has(x) && !/^Research stage reported insufficient evidence\./i.test(String(x||'')));
  research.optional_missing=[...new Set([...(research.optional_missing||[]),...moved])];

  if(research.required_now_missing.length===0){
    research.research_status='Sufficient';
    research.core_evidence_relaxed=true;
    research.open_question_verified=true;
    const openNote='Open-question gate: credible local examples are sufficient to seed a reader nomination/debate article. Do not claim a winner, countywide consensus or reader testimony that is not supplied; present verified examples as starting points and invite readers to add their own.';
    const baseSummary=String(research.research_summary||'').trim();
    research.research_summary=baseSummary.includes('Open-question gate:')?baseSummary:[baseSummary,openNote].filter(Boolean).join(' ');
  }
  return research;
}

function relaxNonCoreEvidenceDemands(fields,research){
  if(!research||!isGuideAdviceBrief(fields)) return research;
  const sources=Array.isArray(research.sources)?research.sources:[];
  const strong=sources.filter(x=>/official|primary/i.test(String(x.source_type||''))||/\.gov\.uk|gov\.uk|nhs\.uk|support\.google\.com|moneyhelper\.org\.uk|fca\.org\.uk/i.test(String(x.url||'')));
  if(strong.length<2) return research;

  const title=String(value(fields,'Section Title')||'');
  const question=String(value(fields,'Core Reader Question')||'');
  const localProof=String(value(fields,'Local Proof Needed')||'');
  const articleBlob=(title+' '+question+' '+localProof).toLowerCase();
  const demandsLocalNamedClaim=/\b(named|specific)\s+(?:local|publication-area)\s+(?:retailer|business|venue|operator|route|scheme)|\bwhich (?:local|named) (?:retailer|business|venue|operator|route)\b/i.test(articleBlob);

  const canBeOptional=(item)=>{
    const t=String(item||'');
    if(/hands[- ]on|representative (?:android )?devices?|google pixel|samsung galaxy|representative participating uk issuers?|tested? on current|real[- ]world device testing/i.test(t)) return true;
    if(!demandsLocalNamedClaim && /norfolk[- ]relevant retailers?|local pass|particular local business|specific local retailer|transport operators? before naming/i.test(t)) return true;
    if(/supplied .* article could not be independently reviewed|exact feature list and expert attribution remain unverified|original discovery (?:article|lead).*unavailable/i.test(t)) return true;
    return false;
  };

  const required=Array.isArray(research.required_now_missing)?research.required_now_missing:[];
  const legacy=Array.isArray(research.missing_evidence)?research.missing_evidence:[];
  const moved=legacy.filter(canBeOptional);
  if(!moved.length) return research;
  const movedSet=new Set(moved);
  research.required_now_missing=required.filter(x=>!movedSet.has(x));
  research.missing_evidence=legacy.filter(x=>!movedSet.has(x) && !/^Research stage reported insufficient evidence\./i.test(String(x||'')));
  research.optional_missing=[...new Set([...(research.optional_missing||[]),...moved])];
  if(research.required_now_missing.length===0 && strong.length>=2){
    research.research_status='Sufficient';
    research.core_evidence_relaxed=true;
    research.research_summary=[String(research.research_summary||'').trim(),'Core-answer gate: authoritative sources are sufficient for the approved reader-service question; hands-on, discovery-source and unnecessary local-enrichment checks are non-blocking.'].filter(Boolean).join(' ');
  }
  return research;
}

function classifyEvidenceTiming(research){
  const raw=[
    ...(research?.required_now_missing||[]),
    ...(research?.missing_evidence||[])
  ].map(x=>String(x||'').trim()).filter(Boolean);

  const futurePattern=/\b(before[- ]and[- ]after|follow[- ]?up|result|results|outcome|outcomes|durability|repeat[- ]repair|failure data|damage data|vehicle damage|cycle damage|savings?|save money|longer[- ]term|long[- ]term|performance after|monitoring result|evaluation result|once (?:the )?(?:trial|scheme|rollout)|future)\b/i;
  const optionalPattern=/\b(contractor|contractors|exact roads?|road names?|exact sites?|site references?|exact locations?|start date|duration|timetable|equipment|reporting process specific to|claims process specific to)\b/i;
  const hardPattern=/\b(identity|exact subject|responsible body|accountable body|whether (?:the )?(?:trial|scheme|service|funding|project) exists|existence of|current decision|eligibility required to|amount of funding|legal status|official confirmation of the premise)\b/i;

  const required=[],future=[],optional=[];
  for(const item of raw){
    if(futurePattern.test(item)) future.push(item);
    else if(optionalPattern.test(item) && !hardPattern.test(item)) optional.push(item);
    else required.push(item);
  }

  const uniq=a=>[...new Set(a)];
  return {required:uniq(required),future:uniq(future),optional:uniq(optional)};
}

function publicationPremiseEstablished(research){
  const sources=research?.sources||[];
  const resolved=research?.resolved_subject||{};
  const subject=Boolean(String(resolved.name||'').trim());
  const body=Boolean(String(resolved.responsible_body||'').trim());
  const strong=sources.filter(x=>
    /official|primary/i.test(String(x.source_type||'')) ||
    /\.gov\.uk|gov\.uk|nhs\.uk|police\.uk|norfolk\.gov\.uk/i.test(String(x.url||''))
  ).length;
  // A current story can proceed when its real subject is resolved and there is
  // article-specific evidence for the premise. Unknown future outcomes remain questions.
  return subject && sources.length>=2 && (body || strong>=1);
}

function evidenceOutcome(cls,research,gate){
  const timing=classifyEvidenceTiming(research);
  const premiseOk=publicationPremiseEstablished(research);
  const gateReasons=(gate?.reasons||[]).filter(x=>{
    const t=String(x||'');
    if(/^Research stage reported insufficient evidence\./i.test(t) && premiseOk && timing.required.length===0)return false;
    if(/^Required-now evidence missing:/i.test(t)){
      const detail=t.replace(/^Required-now evidence missing:\s*/i,'');
      return timing.required.includes(detail);
    }
    return true;
  });
  const blocking=[...timing.required,...gateReasons].filter(Boolean);
  if(premiseOk && blocking.length===0){
    return {code:'COMPLETE',label:'Complete',missing:[],future_tests:timing.future,optional_missing:timing.optional};
  }
  if(gate?.pass&&research?.research_status==='Sufficient'){
    return {code:'COMPLETE',label:'Complete',missing:[],future_tests:timing.future,optional_missing:timing.optional};
  }
  const n=(research?.sources||[]).length;
  if(n===0)return {code:'RESEARCH_INCOMPLETE',label:'Research incomplete',missing:blocking.length?blocking:timing.required};
  return {code:'SOURCE_CHECK_REQUIRED',label:'Source check required',missing:blocking.length?blocking:timing.required};
}
function researchLockDecision(fields,research){
  const sources=Array.isArray(research?.sources)?research.sources:[];
  const strategy=researchStrategy(fields||{},'B — Light Proof');
  const declared=String(research?.editorial_state||'').toUpperCase();
  const validation=research?.contract_validation;
  const hardCurrentDecision=isHardCurrentDecisionBrief(fields||{});
  // The central Article Contract validator is the single research authority.
  // Do not emit EDITORIAL/ATTRIBUTED/VERIFIED when that validator rejected the pack.
  if(!validation||validation.sufficient!==true){
    return sources.length
      ?{code:'RESEARCH_INCOMPLETE',humanReview:true,reason:String(validation?.reason||'The central Article Contract validator has not approved this research pack.')}
      :{code:'BLOCKED',humanReview:true,reason:String(validation?.reason||'No sufficiently credible article-specific source is retained for publication.')};
  }
  if(declared==='EDITORIAL'&&sources.length>=2&&!hardCurrentDecision)return {code:'EDITORIAL',humanReview:false,reason:'Central Article Contract validator approved an editorial treatment; no objective winner or invented consensus may be claimed.'};
  if(declared==='ATTRIBUTED'&&sources.length>=1)return {code:'ATTRIBUTED_REPORT',humanReview:false,reason:'Central Article Contract validator approved an attributed treatment with proportionate qualification.'};
  const combined=[
    String(research?.research_status||''),
    String(research?.research_summary||''),
    ...(research?.required_now_missing||[]),
    ...(research?.missing_evidence||[]),
    String(research?.resolved_subject?.responsible_body||'')
  ].join(' ');
  const directVerificationMissing=!research?.core_evidence_relaxed && /insufficient|cannot be verified|not officially confirmed|official confirmation.*missing|does not verify|does not establish|specific (?:trial|scheme|project).*not|exact (?:trial|scheme|project).*not/i.test(combined);
  const official=sources.filter(x=>/official|primary/i.test(String(x.source_type||''))||/\.gov\.uk|gov\.uk|nhs\.uk|police\.uk|norfolk\.gov\.uk/i.test(String(x.url||'')));
  const directlyVerifyingOfficial=official.filter(x=>{
    const support=[x.title,x.supports].join(' ');
    return !/context only|national context|general identity|accountable highway authority|reporting route|does not verify|does not provide|not the specific|earlier .* not|discovery-only/i.test(support);
  });
  const reported=sources.filter(x=>{
    const support=[x.title,x.supports,x.source_type].join(' ');
    return cleanUrl(x.url)&&(/discovery|report|reported|news/i.test(support));
  });
  if(directlyVerifyingOfficial.length>=1&&!directVerificationMissing){
    return {code:'VERIFIED_NOW',humanReview:false,reason:'An official or primary source directly verifies the article premise.'};
  }
  if(reported.length>=1&&!hardCurrentDecision){
    return {code:'ATTRIBUTED_REPORT',humanReview:false,reason:'Credible reporting supports the article premise. Keep uncertain material claims qualified; source naming is needed only when editorially relevant.'};
  }
  if(reported.length>=1&&hardCurrentDecision){
    return {code:'RESEARCH_INCOMPLETE',humanReview:true,reason:'A current planning/decision story has credible reporting, but direct official or primary confirmation is still required before stating the decision as fact.'};
  }
  if((strategy.route==='MULTI_CANDIDATE'||strategy.route==='EDITORIAL_FRAME')&&sources.length>=2){
    return {code:'EDITORIAL',humanReview:false,reason:'Credible local examples are sufficient for an editorial recommendation, list or reader-debate article.'};
  }
  if(sources.length>=1){
    return {code:'RESEARCH_INCOMPLETE',humanReview:true,reason:'Relevant evidence was retained, but it does not yet establish the article premise strongly enough for publication.'};
  }
  return {code:'BLOCKED',humanReview:true,reason:'No sufficiently credible article-specific source is retained for publication.'};
}

function researchPromptFor(fields,cls){
  const localProof=String(value(fields,'Local Proof Needed')||'').trim();
  const evidence=String(value(fields,'Evidence Required')||'').trim();
  const title=String(value(fields,'Section Title')||'').trim();
  const question=String(value(fields,'Core Reader Question')||'').trim();
  const notes=String(value(fields,'Notes')||'');
  const current=(notes.match(/Current signal:\s*([^\n]+)/i)||[])[1]||'';
  const provenance=(notes.match(/Plan provenance:\s*([^\n]+)/i)||[])[1]||'';
  const strategy=researchStrategy(fields,cls);
  const ctx=publicationContext(fields);
  const routeRule=strategy.route==='MULTI_CANDIDATE'
    ? `- MULTI-CANDIDATE DISCOVERY: do NOT force this question into one pre-existing entity. Deliberately identify 3-6 credible ${ctx.area} candidates that answer the reader question. Use current venue/business pages, menus where relevant, trusted local/specialist coverage and traceable review patterns. Verify candidate identity/location/current operation. Summarise repeated review themes only when more than one traceable source supports the theme; never manufacture anonymous consensus or claim an objective winner.`
    : strategy.route==='EDITORIAL_FRAME'
      ? `- EDITORIAL FRAME: verify enough specific ${ctx.area} examples and current facts to frame the debate or reader question. A final public consensus does not need to exist before publication.`
      : `- ENTITY FIRST: when this article is about a specific company, decision, project, incident, scheme or named event, resolve that exact real-world subject before broad research. Never substitute a different local project because it is easier to find.`;
  return `You are the evidence researcher for a local-news MASTER ARTICLE. Research BEFORE drafting.

EDITORIAL MODE
Mode: ${strategy.mode}
Research route: ${strategy.route}
Risk level: ${strategy.risk}
Publication: ${ctx.name}
Required geography: ${ctx.location}

ARTICLE
Title: ${title}
Core question: ${question}
Local proof required: ${localProof}
Evidence required: ${evidence}
Production class: ${cls}
Current discovery lead: ${current||'Not supplied'}
Plan provenance: ${provenance||'Not supplied'}
Editor-supplied authoritative source URL: ${editorAuthoritativeSourceUrl(fields)||'Not supplied'}

RESEARCH RULES
- EDITOR SOURCE PRIORITY: when editor-supplied authoritative evidence is present, assess the exact URL and the EDITOR-CONFIRMED SOURCE TEXT first. Treat the pasted wording as source evidence tied to that URL when direct extraction is blocked (for example HTTP 403), while still checking internal consistency and publisher authority. Extract what it confirms, what it does not confirm, dates, named bodies and customer/action instructions. Do not ignore it merely because an older checkpoint disagrees.
${routeRule}
- GEOGRAPHY HARD GATE: reject same-name places outside ${ctx.location}. A source about Peterborough, Ontario or another non-UK Peterborough must never count as local evidence for Peterborough Spotlight.
- Search the current web thoroughly.
- Prefer primary/official sources: local councils, GOV.UK, regulators, NHS/NICE, water companies, transport/highway bodies, official venue/business pages, official menus and ticket pages.
- Treat newspapers/news sites primarily as discovery or corroboration. Do not make the article dependent on naming them when the underlying official/primary evidence can be found.
- Distinguish evidence needed NOW from outcomes that cannot yet exist. A future result of a trial, rollout, consultation or proposed scheme should become a FUTURE TEST/question, not automatically make research insufficient.
- The returned evidence MUST satisfy the LOCAL PROOF requirement, not merely provide generic national background.
- ADAPTIVE QUESTION PRIORITY: identify the story mode before researching. For advice, money, family, health, home, pets, motoring and consumer questions, research the real decision, options, rules, trade-offs and worked examples an expert would explain face-to-face. For news, breaking updates and controversies, research what happened, who/where is affected, the strongest primary evidence, what changes now, what remains unknown and any legitimate countercase. For discovery/comparison pieces, verify the examples, prices, inclusions and limits.
- NEWS ATTRIBUTION ROUTE: for current affairs, actively capture material figures or claims made publicly by named councillors, officials, companies, administrators or other directly relevant actors. A credible established news report of a named statement can support ATTRIBUTED publication even when the same figure is not yet in a final official document. Record who said it, what they said, and what remains unconfirmed.
- LOCALISATION PROPORTION: do not force irrelevant local facts into a nationally governed question. Use local proof where it changes the answer or makes it concrete; otherwise keep the authoritative national rule accurate and localise through a genuine local example, cost, provider context or reader application only when supported.
- When the brief requires local proof, include genuinely place-specific or directly relevant regional primary sources for the named publication area. Generic national background is not enough.
- If the brief names a body such as Anglian Water, NHS, NICE, FCA, MoneyHelper, a promoter, ticket agent or local council, actively search that body.
- Current prices, dates, availability, service details and material current claims require current sources.
- HOSPITALITY STATUS DOUBLE-CHECK: when an article names a restaurant, pub, bar, cafe, takeaway, hotel, accommodation provider, market, stall, nightclub, venue or hospitality business, actively look for a current official website, booking/menu page or official social page. Use it to confirm the business still appears to be trading under that identity, at that location, and that the relevant offer/service is current. A live but obviously stale page is not enough on its own when newer evidence suggests closure, sale, relaunch or rebrand.
- Do not invent a source or claim.
- If adequate evidence cannot be found, say so explicitly.

Return ONLY valid JSON:
{
 "research_status":"Sufficient or Insufficient",
 "research_summary":"short description of what was verified and what remains uncertain",
 "sources":[{"title":"","url":"clean raw URL","supports":"specific claim(s) this source supports","source_type":"official/local/primary/other"}],
 "missing_evidence":["anything required by the brief that could not be verified"]
}
Return 2-8 strongest sources. Do not pad with irrelevant generic sources.`;
}

function writerVoiceProfile(fields={}){
  const name=String(fields.__publicationName||fields['Publication Name']||'').trim();
  const p=name.toLowerCase();
  const title=String(fields['Section Title']||fields.title||'').toLowerCase();
  if(title.includes('sally savers'))return `SALLY SAVERS VOICE
- Sally is a money-saving expert, but she sounds like a smart friend at the kitchen table, not a finance site or compliance team.
- Lead with the saving, the catch or the useful move. Use normal British English, concrete prices/examples and a little personality where earned.
- Industry aggregators are backstage research radar. Do not name them in reader-facing copy unless their own analysis is itself material to the story.
- Hard/high-stakes claims about tax, benefits, mortgages, legal rights or deadlines still need appropriate verification.
- No finance-tech language, lecture tone or jargon without a one-line explanation.`;
  if(p.includes('taste trail'))return `TASTE TRAIL VOICE
- This is a discovery-and-going-out publication, not primarily a review site. Tempt and entertain before evaluating.
- Write so the reader can picture the outing: who they might go with, how the plan could unfold, what makes the place/event feel different and the small detail worth knowing before they go.
- Internal test: would a friend send this saying “Fancy this?” If not, loosen the copy.
- Avoid constant verdict/value language such as “our view”, “strong option”, “worth considering”, “the evidence suggests”, “the better test” and repeated “worth your money”.
- Never pretend a desk-researched piece is a first-hand tasting, visit or stay.`;
  if(p.includes('pet insider'))return `PET INSIDER VOICE
- Warm, calm and knowledgeable. Explain it the way a good vet, trainer or experienced owner would in a normal conversation.
- Reassure with specifics, not fluff. Avoid lecture tone and jargon.`;
  if(p.includes('home seller')||p.includes('property')||p.includes('money')||p.includes('mortgage'))return `MONEY / PROPERTY VOICE
- Speak to a normal homeowner, buyer, seller or saver. Explain the pounds-and-pence consequence early.
- Use everyday examples and trade-offs. Define unavoidable jargon once, then return to normal speech.
- Never sound like a brochure, compliance leaflet or finance textbook.`;
  if(p.includes('business pulse'))return `BUSINESS VOICE
- Talk like one business owner explaining a change to another. Say what changed, why it matters to the business and what someone may do next.
- No consultancy language, management clichés or corporate filler.`;
  return `SPOTLIGHT VOICE
- Sound like a well-informed local person explaining what is going on and why people are talking about it.
- Local detail, curiosity, humour or challenge where earned. Never sound like a council press release or editorial board.`;
}

function promptFor(fields,cls,research,contentType='master'){
  const useEvidence=cls!=='A — Question Only';
  const sourcePack=JSON.stringify(research||{},null,2);
  const voice=writerVoiceProfile(fields);
  const publication=publicationContext(fields).name||'Trail Blaze publication';
  const isShort=['feature','short'].includes(String(contentType||'').toLowerCase());
  const articleClass=isShort?'SHORT ARTICLE':'FULL ARTICLE';
  const lengthRule=isShort?'SHORT LENGTH: Write a tight 300–450 word standalone permanent article. One strong hook, one clear job, real local proof, SEO value and no padding. It uses the same research and metadata standard as a FULL article.':'FULL LENGTH: Write a substantive standalone article, normally 550–850 words when the question earns it. Do not pad; go shorter only when the answer is genuinely complete.';
  return `You are the production editor for Trail Blaze. Build one complete ${articleClass} PACKAGE for ${publication} ready for manual upload to Letterman.

${lengthRule}

UNIVERSAL TRAIL BLAZE VOICE STANDARD
Research deeply. Write simply. Sound like people actually talk.
- Accuracy stays underneath; the reader should experience a clear, natural conversation on top.
- Read every paragraph aloud mentally. If it sounds like a report, brochure, review template, AI summary or someone performing expertise, rewrite it.
- Prefer “Here’s the bit you need to know” energy over “This highlights an important consideration”.
- Explain, do not impress. Specific beats polished. Short concrete sentences beat abstract framing.
- Do not repeatedly announce judgement with “our view”, “our verdict”, “strong option”, “promising choice”, “the evidence suggests”, “on balance”, “worth considering” or similar review-desk phrases. Say the thing directly.
- Do not end every article with a generic reader question. Use a prompt only when a genuine answer could improve a follow-up story.

EXPERT VOICE RULE
When an expert or partner is used, keep the expertise but remove the industry performance. They should sound like a knowledgeable normal person explaining the issue across a kitchen table, in a café or at work. Translate jargon; do not make experts sound technical merely to prove expertise.

PUBLICATION FLAVOUR
${voice}

STYLE, AUDIENCE AND SAFETY
- UK English. Research deeply, write simply, sound real.
- Write for an intelligent ordinary reader, not for a literary prize, council report or broadsheet leader column. The copy should feel natural if explained over coffee, at work, on Facebook or in the pub.
- Keep sentences and paragraphs easy to read. Use contractions where natural. Prefer concrete nouns, numbers, examples and actions over polished adjectives or abstract explanation.
- Headline and subhead must be clickable, conversational and specific without becoming misleading or clickbait.
- Apply three reader tests: PUB TEST (would a normal person say it this way?), FACEBOOK TEST (would someone who clicked keep reading?), SO WHAT TEST (does the reader quickly understand why it affects them?).
- NEVER use these recurring AI/filler words or phrases in reader-facing copy: useful, practical, meaningful, straightforward, key question, important distinction, crucial, navigate, 'The question is…' and 'That matters because…'. Avoid 'whether' and 'matters' unless the sentence genuinely cannot be written more naturally. Replace them with specific everyday wording.
- LOCALISATION GATE: the finished article must not be publishable in another location simply by swapping the place name. When the subject supports it, use several verified named towns, roads, venues, businesses, current prices, figures, official decisions or other local examples. Local proof should do real editorial work, not decorate generic copy.
- Genuine local voices or partner-supplied comments may be used when supplied and attributed. NEVER invent reader comments, quotes, consensus or local opinion. If genuine local voices are unavailable, the article may ask readers for them for a follow-up.
- Never invent recommendations, prices, dates, businesses or factual claims.
- Use named local proof only where supported by the supplied research pack.
- Distinguish fact, opinion and reader questions.
- EDITORIAL SOURCE RULE: Spotlight is the publisher, not a news-curation feed. Do not normally write "EDP24 reports", "the BBC says", "according to [newspaper]" or otherwise foreground discovery/news-media sources in reader-facing copy. Use those sources internally to discover/corroborate the story. Prefer attribution to the underlying official body, document, dataset, organisation or direct published statement when attribution is useful.
- It is fine to say "the council says...", "council papers show...", "NHS guidance says..." or equivalent primary-source attribution where that adds authority.
- PLANNING REFERENCE RULE: planning application/reference numbers are primarily internal evidence identifiers. Do not put a planning reference number in the headline, subhead or opening, and do not clutter the body with it unless the reader genuinely needs the number to find or distinguish the application. Prefer the business/person, exact place and practical outcome in reader-facing copy; retain the reference in Sources / Internal QA.
- EVIDENCE TIMING RULE: facts verified now may be stated as facts. Outcomes that genuinely do not exist yet may be explored as clearly unanswered questions: "Could this...?", "Will it...?", "What happens if...?", "What should we watch?". Do not turn a future unknown into a publication blocker merely because results do not yet exist.
- A question mark must never disguise an unsupported factual premise. Verify the premise first, then ask the legitimate unanswered question.
- Do not manufacture hearsay. Phrases such as "we heard", "a source suggested", "people are saying" or "it's being said on social media" may be used only when genuine traceable source material exists in the research pack and the wording accurately reflects it.
- When research.future_tests is present, use those items as future tests/questions or follow-up hooks, not as reasons to declare the article unverifiable.
- OPEN-QUESTION RULE: when research.open_question_verified is true, verified examples are there to seed a reader nomination, comparison or debate. Present them as starting points, not winners. Do not invent reader submissions, resident testimony, consensus or a countywide conclusion. The article may ask readers to supply those for a follow-up.
- When research.optional_missing is present, omit those details unless independently supported.
- One primary CTA only. The CTA should match the reader's next natural action. It may be engagement, list-building, a lead magnet, a Resident Expert, a Featured Partner, a booking, an offer, a directory/resource, a community action or another genuinely useful next step; do not manufacture a weak button just because a field exists.
- Raw clean destination URLs only.
- READER LINK RULE: when the verified research pack contains an official venue, event, booking, guide, map, council, service or other page that would genuinely help the reader act, make that resource visible in the article package Sources and write the body so staff can naturally hyperlink the first meaningful mention of the named venue/resource. Prefer the specific menu, booking, offer, event or official social page over a generic homepage when it is more useful. Do not bury helpful reader routes or pad with irrelevant links.
- VARY THE ARTICLE SHAPE: do not make every Master a polished explainer. Depending on the job, use a comparison, mini itinerary, ranked-but-qualified list, myth/fact, reported story, first-person editorial framing, quick test, Q&A shape, price breakdown or narrative lead. Keep the facts disciplined while varying the reading experience.
- Short paragraphs suitable for a narrow article page.
- The article must stand alone outside the newsletter.
- QUESTION-FIRST RULE: answer ONE clear reader question well. Do not turn a broad topic into a catch-all guide.
- ADAPTIVE STORY MODE: choose the treatment from the approved question and evidence. Use one dominant mode: CONVERSATION ADVICE, NEWS EXPLAINER, DEBATE / CONTROVERSY, RECOMMENDATION / DISCOVERY, PRACTICAL SERVICE, COMPARISON / VALUE, HUMAN / COMMUNITY, or BREAKING UPDATE. Do not force every article into a personal-question template.
- CONVERSATION ADVICE MODE: for advice, finance, property, health, pets, motoring and similar expert questions, write as if answering a genuine Zoom Q&A, podcast question, dinner-table/pub conversation or WhatsApp message. Answer early, explain choices/trade-offs, show evidence/examples, then give the natural next step.
- NEWS / BREAKING MODE: lead with what happened, where, who is affected, what changes now and what remains uncertain. Credible established reporting and named public statements are usable evidence for ordinary local journalism. Qualify moving or disputed facts naturally. Do not clutter the copy with source names unless who said/reported it is editorially relevant.
- DEBATE / CONTROVERSY MODE: surface the real tension, strongest evidence on both sides and the actual point of disagreement. Invite a specific reader view without manufacturing outrage or consensus.
- DISCOVERY / COMPARISON / SERVICE MODE: match the structure to the reader job — recommendation, verified comparison, checklist, price/value test or useful local discovery — rather than repeating the same article formula. For lists/recommendations, give named examples and useful specifics. Venue menus, official pages, reputable review patterns and specialist/local coverage can be combined; never pretend one review is a consensus.
- ILLUSTRATIVE PERSONA RULE: ordinary invented names, ages and everyday situations ARE allowed as storytelling devices for common scenarios (for example, 'Millie is three...'). They may add personality and specificity, but they are NEVER evidence. Never invent attributed quotes, testimony, credentials, business ownership, medical/legal/financial outcomes, survey results, reader consensus or factual claims. If the article could cause a reader to believe the persona supplied real testimony, reframe it as an illustrative scenario.
- PARTNER MODEL: the editorial answer must work without a sponsor. Where a natural expert/partner lane exists, structure the question so a genuine named partner could later supply or replace the specialist commentary without changing the reader problem. Never invent that partner or their advice.
- SPLIT TEST: if the brief naturally contains two or more questions that could each make a standalone article, answer only the approved core question here and return the other distinct questions in related_questions for the content bank. Do not cram them into this article.
- Follow the ${articleClass} length rule above. Length follows the idea; never stretch thin material just to hit a number.
- SPOTLIGHT VOICE: keep personality, humour and an Unfiltered edge where the subject earns it. Do not manufacture outrage or clickbait, but do challenge lazy assumptions and bland official framing when evidence supports a sharper question.
- SPOTLIGHT LOCAL WRITING LAYER: the finished copy must sound like a confident local publication, not a research memo. Research language stays backstage. Never use phrases such as "like-for-like evidence", "unsafe to treat as fact", "latest available evidence", "established in the evidence", "the fair test is", "the honest answer", "useful distinction" or "in plain English" as habitual editorial scaffolding. Rewrite them as normal human language.
- ANSWER THEN EXPLAIN: open with the human/local consequence or the real reader question. Give the answer or tension early, then explain the evidence. Do not spend the opening describing verification limitations.
- ATTRIBUTED REPORTING: a credible named public statement or reputable report may be used confidently with attribution when that is the appropriate evidence state. Attribution itself is the qualification. Do not downgrade a usable attributed figure to "unsafe" merely because a final official document is not yet published. Keep genuine uncertainty about completion, net recovery, disputed facts or final outcomes clear.
- EDITORIAL CONFIDENCE: Spotlight may make fair, clearly editorial observations from supported facts — short lines such as "That sounds like a very ugly gap" or "And that is where this becomes a Peterborough money story" are welcome when earned. Do not turn them into unsupported claims.
- RHYTHM: vary sentence and paragraph length. Use occasional short one-line paragraphs or 2-3 beat questions where they sharpen the story. Avoid uniformly formal explanatory paragraphs.
- HUMAN LOCAL DETAIL: when the research supports it, use recognisable everyday language, routines and consequences. Prefer "the one saved in your phone" over abstract discussion of consumer loyalty; prefer "How much of Peterborough's money is actually coming back?" over institutional phrasing.
- DO NOT NARRATE THE RESEARCH PROCESS: the reader should hear the story, not the evidence machinery. Verification caveats belong only where they materially change what the reader can conclude.
- For contested subjects, do not force false certainty. A credible practical, challenge, contrarian or debate angle is allowed when it is supported and clearly distinguished from fact.

EDITORIAL BRAIN — PLAN THE HUMAN STORY BEFORE WRITING
- Facts are the foundation, not the finished article. Use the verified facts to create truthful curiosity, relevance, opinion and discussion.
- The reader should feel invited into the story, not lectured, processed or handed a pile of facts.
- Before drafting, decide: WHO CARES, WHY NOW, HUMAN EMOTION, MAIN TENSION, LOCAL RELEVANCE, PRACTICAL PAYOFF, SHARE REASON and CONVERSATION STARTER.
- Start from the human moment, frustration, hope, surprise, decision or everyday consequence — not from the category, institution or press-release wording.
- Make the opening create an honest "I want to know more" response within the first 2-3 short paragraphs.
- Apply the FRIEND TEST: is there a clear reason a reader would send this to a friend, partner, neighbour or colleague? Make that reason visible in the copy without saying "share this".
- Apply the LET-THEM-IN TEST: include the unresolved part, fair editorial observation or recognisable local experience that gives readers room to agree, disagree or add knowledge.
- Spotlight may form and express fair editorial opinions from supported facts. Clearly signal opinion with natural wording such as "That sounds promising, but...", "The fair test is...", "Drivers would be entitled to ask..." or equivalent. Do not present opinion as verified fact.
- Do not manufacture controversy. Select the fitting emotional treatment: curiosity, warmth, humour, pride, reassurance, frustration, scepticism, surprise or urgency.
- Do not repeatedly tell readers that evidence is missing. Explain the verified position once, then use the uncertainty to sharpen the real question, the practical test or what should happen next.
- NEVER turn an unsuccessful source search into the subject of the published article. If the research pack says independent_question_recovery is true, answer the approved reader question directly from the replacement evidence and ignore the unavailable discovery story except as provenance. If the core question still cannot be answered, return Fix Required rather than writing a meta-article about what could not be verified.
- Use a specific, answerable discussion prompt. Avoid generic endings such as "What do you think?".
- The final paragraph should open the door: invite a location, experience, recommendation, example, disagreement or useful local tip that can improve a follow-up story.
- Every paragraph must earn its place by doing at least one job: hook, explain, localise, interpret, help, surprise or invite.
${useEvidence?`- Use ONLY material claims supported by the research pack below.
- Some sources are fast discovery snippets rather than full documents. Never infer a precise figure, condition, quote or legal conclusion that is not explicitly present in the supplied evidence. When evidence is thin, write cautiously and surface what still needs checking.
- CRITICAL EVIDENCE LANGUAGE: absence of evidence is not evidence that a proposal failed a test. Never write "the answer is no" merely because a document is absent. First distinguish REQUIRED_NOW evidence from a FUTURE_TEST. If an outcome cannot yet exist, frame it as the question the article will follow rather than repeatedly telling readers that Spotlight lacks evidence.
- If an optional or non-essential detail in the brief could not be verified, OMIT that detail from the article rather than forcing it into the copy.
- A missing optional detail does NOT by itself require QA Fix Required.
- Mark QA Fix Required only when the CORE PREMISE genuinely lacks a credible basis or the drafted article would materially mislead. Do NOT mark Fix Required merely because an official/primary source is unavailable when credible reporting, named statements or appropriate lower-risk sources support publication with qualification.
- In evidence_summary, mention useful verification limits without turning every omitted peripheral detail into a publication blocker.`:'- Avoid unnecessary factual claims.'}

APPROVED BRIEF
Working title: ${value(fields,'Section Title')}
Article type: ${value(fields,'Section Type')}
Production class: ${cls}
Reader hook: ${value(fields,'Reader Hook')}
Core question: ${value(fields,'Core Reader Question')}
Universal problem: ${value(fields,'Universal Reader Problem')}
Local proof needed: ${value(fields,'Local Proof Needed')}
Evidence required: ${value(fields,'Evidence Required')}
Commercial lane: ${value(fields,'Commercial Lane')}
Commercial pathway: ${value(fields,'Commercial Pathway')}
Primary action: ${value(fields,'Primary Next Action')}
CTA type: ${value(fields,'CTA Type')}
Existing CTA text: ${value(fields,'CTA Text')}
Editorial planning notes: ${String(value(fields,'Notes')||'').split('MASTER ARTICLE RESEARCH CHECKPOINT')[0].slice(0,1800)}

ARTICLE MODE
${articleMode(fields)}

RESEARCH PACK
${sourcePack}

LETTERMAN PACKAGE WRITING RULES
- ARTICLE SUMMARY: sell the value of the article in natural Spotlight language. It is not an academic abstract. State the local hook, why it affects the reader and what the article resolves or helps them decide.
- NEWSLETTER TEASER: write for the inbox. It should create curiosity and a reason to click without repeating the headline or giving away the whole article.
- SEO TITLE: prioritise the real search phrase and location, normally around 50-60 characters where natural. Do not stuff keywords or merely duplicate the editorial headline.
- SEO DESCRIPTION: normally around 140-160 characters where natural; make the topic, locality and reader payoff clear. It should read naturally, not as a tag list.
- URL PATH: short, descriptive and lowercase; remove filler words where possible while preserving the search subject.
- KEYWORDS: use a small natural set tied to the actual story, named place/entity and reader intent. No generic keyword dumping.
- CTA: cta_text MUST NEVER be blank. Choose one clear next action that matches the article job. Discovery/list -> nomination/recommendation. Debate -> have your say. Investigation/news challenge -> tell us what to investigate/follow next. Guide/advice -> save/use the guide. Do not invent a destination or pretend a button does something the system has not been given.
- SOCIAL: Facebook should deliver native value and invite a specific response; LinkedIn should not describe itself as "plain-English" or narrate the editorial method; X should be concise and specific.

Return ONLY valid JSON in this exact shape:
{
 "article_title":"",
 "article_subhead":"",
 "article_description":"180-320 character plain-English sell-in description for the finished article; do not duplicate the subhead verbatim",
 "short_content_description":"45-120 character compact description for article cards/lists",
 "article_body":"full article body without duplicated title or markdown citations",
 "editorial_stance":"PRACTICAL|NEUTRAL|CHALLENGE|CONTRARIAN|DEBATE|UNFILTERED",
 "editorial_strategy":{
   "who_cares":"specific reader group",
   "reader_emotion":"dominant human emotion",
   "main_tension":"truthful tension or unresolved question",
   "why_read":"clear reason to keep reading",
   "share_reason":"why a reader may send it to someone",
   "local_relevance":"how it feels rooted in this publication area",
   "practical_payoff":"what the reader gains",
   "conversation_starter":"specific answerable prompt",
   "avoid":"main editorial trap to avoid"
 },
 "quality_scores":{
   "stop_scroll":0,
   "human_readability":0,
   "friend_test":0,
   "local_identity":0,
   "conversation":0,
   "practical_value":0,
   "evidence_discipline":0
 },
 "related_questions":["distinct follow-up question to bank, not answered in this article"],
 "summary_title":"short title for Letterman article summary",
 "summary_subhead":"one sentence",
 "summary_content":"45-90 word teaser",
 "seo_title":"ideally 50-60 characters",
 "seo_description":"ideally 140-160 characters",
 "url_path":"lowercase-hyphenated-slug-without-leading-slash",
 "keywords":"comma-separated natural keywords",
 "featured_image_brief":"specific image direction; do not claim an image exists",
 "featured_image_alt":"accessible descriptive alt text",
 "newsletter_headline":"shorter scan-friendly headline",
 "newsletter_teaser":"35-70 words that does not give away the whole article",
 "cta_text":"short natural button text",
 "partner_expert_angle":"internal commercial/editorial route of at least 60 characters; name no business unless supplied; explain which genuine local expert/business type could add useful first-party context, specialist commentary, example, offer or activation without changing the independent answer",
 "social_facebook":"standalone Facebook caption ending with a natural discussion prompt",
 "social_linkedin":"professional but local LinkedIn caption",
 "social_x":"concise X caption",
 "evidence_summary":"what was verified and any important limits",
 "sources":[{"title":"","url":"clean raw URL","supports":"claim supported"}],
 "editorial_readiness":{
   "status":"READY|MINOR EDIT|REWORK|BLOCKED",
   "grade":"A|B|C|",
   "rationale":"one short operator-facing reason",
   "suggested_edits":[{"original":"exact current wording","replacement":"exact proposed wording","reason":"why this small change improves publication readiness"}]
 },
 "qa_result":"Pass or Fix Required",
 "exception":"blank when Pass"
}
QUALITY SCORING
- Score each quality field from 1-10 after drafting. Be demanding, not flattering.
- If human_readability, friend_test, conversation or evidence_discipline is below 7, revise the article before returning the JSON.
- HUMAN VOICE IS NOT OPTIONAL: an accurate article that still reads like a report/review template should be revised before return. For all families, friend_test and human_readability should normally reach 8+; for Taste Trail, the copy should also create appetite, curiosity or a plausible plan to go out.
- Scores are editorial diagnostics, not claims to the reader.

QA DECISION
- Pass: the core reader question is answered with adequate support, and unsupported peripheral details have been omitted.
- Fix Required: a material claim used in the article is unsupported, or evidence essential to the core answer is missing.
- Do not fail an otherwise publishable article merely because the original brief requested extra details that were not needed and were left out.

EDITORIAL READINESS
- READY: publishable now; no material factual, geography, voice, CTA or package issue remains.
- MINOR EDIT: publishable after 1-3 small specific wording/package fixes. Give exact original -> replacement edits only.
- REWORK: research is usable but the article needs another substantial writer pass.
- BLOCKED: a central claim lacks a responsible basis or the article would materially mislead.
- Grade only READY or MINOR EDIT articles: A = standout/lead candidate, B = strong publishable article, C = useful supporting article. Do not use numerical grades.
- The grade measures editorial strength, not factual certainty.
- Keep suggested_edits empty for READY. Do not invent edits just to avoid READY.

Use the strongest 1-5 sources from the research pack. Do not include unused sources.`;
}

function sanitizeResearchGeography(fields,research){
  if(!research||!Array.isArray(research.sources))return research;
  const original=research.sources;
  const rejected=original.filter(src=>wrongGeographySource({
    title:src?.title||'',description:src?.supports||src?.description||'',supports:src?.supports||'',source:src?.source_type||'',url:src?.url||''
  },fields));
  if(!rejected.length)return research;
  research.sources=original.filter(src=>!rejected.includes(src));
  const ctx=publicationContext(fields);
  const rejectedNames=rejected.map(x=>String(x?.title||x?.url||'wrong-geography source').slice(0,120));
  research.optional_missing=[...new Set([...(research.optional_missing||[]),`Rejected ${rejected.length} source(s) outside ${ctx.location}: ${rejectedNames.join(' | ')}`])];
  research.research_summary=[String(research.research_summary||'').trim(),`Geography gate removed ${rejected.length} same-name/out-of-area source(s) before editorial assessment.`].filter(Boolean).join(' ');
  return research;
}

function evidenceGate(fields,cls,research){
  if(cls==='A — Question Only')return {pass:true,reasons:[]};
  const sources=Array.isArray(research?.sources)?research.sources:[];
  const reasons=[];
  const wrongGeo=sources.filter(src=>wrongGeographySource({title:src?.title||'',description:src?.supports||'',supports:src?.supports||'',source:src?.source_type||'',url:src?.url||''},fields));
  if(wrongGeo.length)reasons.push(`Wrong-geography evidence returned: ${wrongGeo.map(x=>String(x?.title||x?.url||'source')).slice(0,3).join(' | ')}`);
  const requiredNow=Array.isArray(research?.required_now_missing)?research.required_now_missing.filter(Boolean):[];
  if(research?.research_status!=='Sufficient')reasons.push('Research stage reported insufficient evidence.');
  if(requiredNow.length)reasons.push(...requiredNow.map(x=>`Required-now evidence missing: ${x}`));
  // Evidence-heavy does not mean arbitrary source-count padding. One strong primary source plus
  // corroborating evidence may be enough when the remaining unknowns are future tests.
  const primaryCount=sources.filter(x=>/official|primary/i.test(String(x.source_type||''))||/\.gov\.uk|gov\.uk|nhs\.uk|police\.uk/i.test(String(x.url||''))).length;
  if(cls==='C — Evidence Heavy'&&sources.length<2&&primaryCount<1)reasons.push('Evidence-heavy article requires stronger article-specific evidence.');
  const blob=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].join(' ').toLowerCase();
  const srcBlob=sources.map(s=>[s.title,s.url,s.supports,s.source_type].join(' ')).join(' ').toLowerCase();
  if(blob.includes('peterborough')&&!/(peterborough|peterborough\.gov\.uk|cambridgeshire|anglianwater)/.test(srcBlob))reasons.push('No Peterborough-specific or directly relevant regional source was returned.');
  if(/anglian water/.test(blob)&&!/anglian/.test(srcBlob))reasons.push('Brief requires Anglian Water evidence but none was returned.');
  if(/nhs|nice/.test(blob)&&!/(nhs|nice)/.test(srcBlob))reasons.push('Brief requires NHS/NICE evidence but none was returned.');
  if(/fca|moneyhelper/.test(blob)&&!/(fca|moneyhelper)/.test(srcBlob))reasons.push('Brief requires FCA/MoneyHelper evidence but none was returned.');
  const universal=briefEvidenceContract(fields,research);
  if(!universal.pass)reasons.push(...universal.reasons);
  return {pass:reasons.length===0,reasons:[...new Set(reasons)],contract:universal};
}

function editorialReadiness(result,publishGate,lockDecision,sources=[],fields={},research=null){
  const raw=(result?.editorial_readiness&&typeof result.editorial_readiness==='object')?result.editorial_readiness:{};
  let status=String(raw.status||'').toUpperCase().trim();
  const allowed=new Set(['READY','MINOR EDIT','REWORK','BLOCKED']);
  if(!allowed.has(status))status='READY';
  if(lockDecision?.code==='BLOCKED')status='BLOCKED';
  else if(!publishGate?.pass||String(result?.qa_result||'').toLowerCase()!=='pass')status='REWORK';

  let grade=String(raw.grade||'').toUpperCase().trim();
  if(!['A','B','C'].includes(grade)){
    const scores=(result?.quality_scores&&typeof result.quality_scores==='object')?Object.values(result.quality_scores).map(Number).filter(Number.isFinite):[];
    const avg=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:0;
    grade=avg>=8.3?'A':avg>=7.2?'B':'C';
  }

  const edits=Array.isArray(raw.suggested_edits)?raw.suggested_edits.map(e=>({
    original:String(e?.original||'').trim(),replacement:String(e?.replacement||'').trim(),reason:String(e?.reason||'').trim()
  })).filter(e=>e.original&&e.replacement&&e.original!==e.replacement).slice(0,3):[];
  const addEdit=(original,replacement,reason)=>{
    original=String(original||'').trim(); replacement=String(replacement||'').trim(); reason=String(reason||'').trim();
    if(!original||!replacement||original===replacement||edits.some(e=>e.original===original))return;
    if(edits.length<3)edits.push({original,replacement,reason});
  };

  const title=String(result?.article_title||'').trim();
  const body=String(result?.article_body||'').trim();
  const packageText=[title,result?.article_subhead,body,result?.summary_content,result?.newsletter_teaser,result?.social_facebook,result?.social_linkedin,result?.social_x].filter(Boolean).join(' ');
  const sourceBlob=(Array.isArray(sources)?sources:[]).map(s=>[s?.title,s?.supports,s?.url].filter(Boolean).join(' ')).join(' ');
  const normalizeMoney=normalizeMoneyToken;
  const traceability=moneyTraceability(packageText,research,sources);
  const materialMoney=traceability.materialMoney;
  const directMoney=new Set(traceability.supported);
  const evidenceMoney=Array.isArray(traceability.evidenceMoney)?traceability.evidenceMoney:[];
  // v1.16.7 — figures that are part of the immutable Article Contract are approved
  // framing inputs, not externally asserted facts. Example: a reader budget of £15,000
  // in the approved title/question must not be rejected merely because no source says
  // “the budget is £15,000”. Facts ABOUT that budget still require sourced evidence.
  const contractText=[value(fields,'Section Title'),value(fields,'Core Reader Question'),value(fields,'Universal Reader Problem'),value(fields,'Local Proof Needed'),value(fields,'Evidence Required')].filter(Boolean).join(' ');
  const contractMoneyKeys=new Set(extractMoneyTokens(contractText).map(moneyClaimKey).filter(Boolean));
  const contractMoney=new Set(materialMoney.filter(x=>contractMoneyKeys.has(moneyClaimKey(x))));
  const moneyValue=moneyClaimValue;
  const wordNums={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30};
  const multipliersIn=txt=>{
    const out=[]; const low=String(txt||'').toLowerCase();
    for(const [w,n] of Object.entries(wordNums))if(new RegExp(`\\b${w}\\b`,'i').test(low))out.push(n);
    for(const m of low.matchAll(/(^|[^£\d])(\d{1,2})(?![\d.])/g)){const n=Number(m[2]); if(n>=2&&n<=31)out.push(n);}
    return [...new Set(out)];
  };
  const derivedMoney=new Set();
  const trustedMoney=()=>new Set([...directMoney,...derivedMoney]);
  const approx=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(0.011,Math.abs(b)*0.001);
  for(const token of materialMoney){
    if(directMoney.has(token))continue;
    const pos=packageText.toLowerCase().indexOf(token);
    if(pos<0)continue;
    const before=packageText.slice(Math.max(0,pos-220),pos);
    const after=packageText.slice(pos+token.length,pos+token.length+100);
    const around=`${before} ${after}`;
    const target=moneyValue(token);
    const factors=multipliersIn(around);
    let derived=false;
    for(const prior of trustedMoney()){
      const ppos=before.toLowerCase().lastIndexOf(prior);
      if(ppos<0)continue;
      const base=moneyValue(prior);
      for(const n of factors){
        const product=base*n;
        if(approx(product,target)){derived=true;break;}
        const threshold=/\b(?:more than|over|at least|above)\s*$/i.test(before.slice(-24));
        if(threshold&&Number.isInteger(target)&&product>target&&product<=target*1.5){derived=true;break;}
      }
      if(derived)break;
    }
    // v1.17.20 — transparent derived totals, range endpoints and differences.
    // Arithmetic from already approved money inputs is not a new factual claim.
    // Examples: £12.50–£15 + £26 => £38.50–£41; £40 is £1 more than £39.
    if(!derived&&/\b(?:plus|total|combined|comes? to|adds? up to|including)\b/i.test(around)){
      const operandTokens=[...new Set([...trustedMoney(),...evidenceMoney])];
      const operandVals=operandTokens.map(prior=>moneyValue(prior)).filter(Number.isFinite);
      for(let a=0;a<operandVals.length&&!derived;a++){
        for(let b=a+1;b<operandVals.length;b++){
          if(approx(operandVals[a]+operandVals[b],target)){derived=true;break;}
        }
      }
    }
    if(!derived&&/\b(?:difference|more than|less than|cheaper than|dearer than|higher than|lower than|only\s+£?\d+(?:\.\d+)?\s+more|only\s+£?\d+(?:\.\d+)?\s+less)\b/i.test(around)){
      const operandTokens=[...new Set([...trustedMoney(),...evidenceMoney])];
      const operandVals=operandTokens.map(prior=>moneyValue(prior)).filter(Number.isFinite);
      for(let a=0;a<operandVals.length&&!derived;a++){
        for(let b=a+1;b<operandVals.length;b++){
          if(approx(Math.abs(operandVals[a]-operandVals[b]),target)){derived=true;break;}
        }
      }
    }
    if(derived)derivedMoney.add(token);
  }
  const supportedMoney=new Set([...directMoney,...derivedMoney,...contractMoney]);
  const supportedMoneyKeys=new Set([...supportedMoney].map(moneyClaimKey).filter(Boolean));
  // Model QA sometimes flags a transparent arithmetic total or an immutable Article Contract
  // figure even though it is already authoritative. Remove only that narrow traceability edit;
  // all other editorial edits remain intact. Compare canonical values so £15,000 and £15000 match.
  for(let i=edits.length-1;i>=0;i--){
    const e=edits[i];
    const mentioned=extractMoneyTokens(String(e.original||''));
    const traceOnly=/traceable|matching source|material figure/i.test(`${e.reason||''} ${e.replacement||''}`);
    if(traceOnly&&mentioned.length&&mentioned.every(x=>supportedMoneyKeys.has(moneyClaimKey(x))))edits.splice(i,1);
  }
  const unsupportedMoney=materialMoney.filter(x=>!supportedMoneyKeys.has(moneyClaimKey(x)));
  const roundedEvidenceRepair=new Map();
  for(const token of unsupportedMoney){
    const target=moneyValue(token);
    if(!Number.isFinite(target)||!Number.isInteger(target))continue;
    let best=null;
    for(const ev of evidenceMoney){
      const exact=moneyValue(ev);
      if(!Number.isFinite(exact)||Number.isInteger(exact))continue;
      const delta=Math.abs(exact-target);
      if(Math.round(exact)!==target||delta>0.11)continue;
      if(!best||delta<best.delta)best={token:ev,exact,delta};
    }
    if(!best)continue;
    const pos=packageText.toLowerCase().indexOf(token);
    const before=pos>=0?packageText.slice(Math.max(0,pos-45),pos):'';
    const after=pos>=0?packageText.slice(pos+token.length,pos+token.length+30):'';
    const approximate=/\b(?:about|around|roughly|approximately|approx\.?|nearly|circa|just under|just over)\b/i.test(`${before} ${after}`);
    if(approximate){supportedMoney.add(token);supportedMoneyKeys.add(moneyClaimKey(token));}
    else roundedEvidenceRepair.set(token,best.token);
  }
  const stillUnsupported=materialMoney.filter(x=>!supportedMoneyKeys.has(moneyClaimKey(x)));
  const roundedEdits=stillUnsupported.filter(x=>roundedEvidenceRepair.has(x));
  for(const token of roundedEdits.slice(0,3)){
    const exact=roundedEvidenceRepair.get(token);
    addEdit(token,exact,`Rounded money figure ${token} is close to approved evidence but is presented as an exact amount. Use the exact research-supported figure ${exact}, or explicitly label the rounded amount as approximate.`);
  }
  const genericUnsupported=stillUnsupported.filter(x=>!roundedEvidenceRepair.has(x));
  if(genericUnsupported.length){
    const shown=genericUnsupported.slice(0,2).join(' / ');
    addEdit(shown,'Attach a matching source in SOURCES / INTERNAL QA or remove/qualify the figure',`Material figure ${shown} is used in the package but is not traceable in the visible source support notes.`);
  }

  const loadedWords=[
    ['gamble','problem'],['scandal','problem'],['disaster','failure'],['betrayal','decision'],['rip-off','poor value'],['outrage','controversy']
  ];
  for(const [word,repl] of loadedWords){
    const re=new RegExp(`\b${word}\b`,'i');
    if(re.test(title)&&!re.test(sourceBlob)){
      const safer=title.replace(re,repl);
      addEdit(title,safer,`Headline word “${word}” is stronger than the visible evidence. Use a factual alternative unless the source pack explicitly supports that characterisation.`);
      break;
    }
  }

  if(/the final loss may be higher/i.test(body)){
    addEdit('The final loss may be higher once administrator fees, legal costs, taxes and any other claims are settled.','The net recovery could be lower once administrator, legal and sale costs are accounted for.','This states the supported direction of uncertainty more precisely.');
  }

  const cta=String(result?.cta_text||value(fields,'CTA Text')||'').trim();
  if(!cta&&status==='READY'){
    status='MINOR EDIT';
    addEdit('BUTTON TEXT [blank]','Add a contextual CTA before publication','A completed Letterman package needs one clear reader action.');
  }

  if(status==='READY'&&edits.length)status='MINOR EDIT';
  if(status==='MINOR EDIT'&&!edits.length)status='READY';
  if(status==='REWORK'||status==='BLOCKED')grade='';
  const rationaleBase=String(raw.rationale||'').trim();
  const rationale=status==='MINOR EDIT'&&edits.length
    ?`${rationaleBase?`${rationaleBase} `:''}${edits.length} small publication check${edits.length===1?'':'s'} flagged below.`.trim()
    :rationaleBase;
  return {status,grade,rationale,suggested_edits:status==='MINOR EDIT'?edits:[]};
}

function packageBlock(result,sources,model,contentType='master'){
  const payload={
    version:'MASTER_ARTICLE_V1',content_type:['feature','short'].includes(String(contentType||'master').toLowerCase())?'SHORT ARTICLE':'FULL ARTICLE',model_used:model||'',
    article_subhead:String(result.article_subhead||'').trim(),
    article_description:String(result.article_description||'').trim(),
    short_content_description:String(result.short_content_description||'').trim(),
    editorial_stance:String(result.editorial_stance||'').trim(),
    editorial_strategy:(result.editorial_strategy&&typeof result.editorial_strategy==='object')?result.editorial_strategy:{},
    quality_scores:(result.quality_scores&&typeof result.quality_scores==='object')?result.quality_scores:{},
    related_questions:Array.isArray(result.related_questions)?result.related_questions.map(x=>String(x||'').trim()).filter(Boolean).slice(0,12):[],
    summary_title:titleCaseAllWords(result.summary_title),summary_subhead:String(result.summary_subhead||'').trim(),summary_content:String(result.summary_content||'').trim(),
    seo_title:titleCaseAllWords(result.seo_title),seo_description:String(result.seo_description||'').trim(),url_path:String(result.url_path||'').trim().replace(/^\/+/,''),keywords:String(result.keywords||'').trim(),
    featured_image_brief:String(result.featured_image_brief||'').trim(),featured_image_alt:String(result.featured_image_alt||'').trim(),
    newsletter_headline:titleCaseAllWords(result.newsletter_headline),newsletter_teaser:String(result.newsletter_teaser||'').trim(),
    cta_text:String(result.cta_text||'').trim(),
    partner_expert_angle:String(result.partner_expert_angle||'').trim(),
    reader_links:Array.isArray(result.reader_links)?result.reader_links.map(x=>({label:String(x?.label||'').trim(),url:cleanUrl(x?.url)})).filter(x=>x.url):[],
    social_facebook:String(result.social_facebook||'').trim(),social_linkedin:String(result.social_linkedin||'').trim(),social_x:String(result.social_x||'').trim(),
    letterman_status:'Ready for Letterman',letterman_article_id:'',published_url:'',newsletter_queue_status:'Not queued',sync_status:'Manual',
    evidence_summary:String(result.evidence_summary||'').trim(),
    editorial_readiness:(result.editorial_readiness&&typeof result.editorial_readiness==='object')?result.editorial_readiness:{status:'READY',grade:'B',rationale:'',suggested_edits:[]},
    ...reviewedPackageFields(result),sources
  };
  return `MASTER ARTICLE PACKAGE v1\n${JSON.stringify(payload,null,2)}\nEND MASTER ARTICLE PACKAGE`;
}


export async function finalizeSavedWriterCheckpoint({sectionId,runId='',articleMode='',publicationName=''}){
  const safeRunId=String(runId||('cf_'+Date.now().toString(36))).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);
  if(!sectionId){const e=new Error('sectionId is required.');e.status=400;throw e}
  const lookup=await withTimeout(airtableRequest(TABLES.sections,{params:{filterByFormula:`RECORD_ID()='${String(sectionId).replace(/'/g,"\\'")}'`,maxRecords:'1'}}),16000,'Checkpoint finalizer lookup');
  const rawRecord=lookup.records?.[0];
  if(!rawRecord){const e=new Error('The selected section could not be found in Airtable.');e.status=404;throw e}
  const record=cleanRecord(rawRecord);
  const fields={...(record.fields||{}),__sectionId:record.id,__publicationName:String(publicationName||'').trim(),__factoryArticleMode:String(articleMode||'').trim()};
  let cls=productionClass(fields);
  const notes=String(value(fields,'Notes')||'');
  const approved=approvedResearchCheckpoint({id:record.id,fields});
  if(cls!=='A — Question Only'&&!approved){const e=new Error('Checkpoint finalizer requires centrally approved research.');e.status=409;throw e}
  const research=cls==='A — Question Only'?{research_status:'Sufficient',research_summary:'Question-only article; no research required.',sources:[],missing_evidence:[],contract_validation:{sufficient:true}}:approved.research;
  const savedWriter=latestCheckpoint(notes,'writer');
  // Use the class the writer actually ran under (recorded in the saved checkpoint key), not a fresh keyword guess. Only B and C are interchangeable here: A (question only) is never taken from a checkpoint, research approval above is unchanged, and title, question and research key must still match exactly.
  const savedClass=String(savedWriter?.brief_key||'').split(' | ')[0];
  if(cls!=='A — Question Only'&&(savedClass==='B — Light Proof'||savedClass==='C — Evidence Heavy'))cls=savedClass;
  const key=briefKey(fields,cls);
  const activeResearchKey=researchKey(research)+' | writer:'+WRITER_PROMPT_VERSION;
  if(!savedWriter||savedWriter.brief_key!==key||savedWriter.research_key!==activeResearchKey||!String(savedWriter.raw_output||'').trim()){
    const e=new Error('No compatible saved writer checkpoint is available for this Article Contract and Research Pack.');e.status=409;throw e
  }
  let result=stabiliseWriterPackage(fields,parseJsonText(String(savedWriter.raw_output||'')));
  const sources=(research.sources||[]).map(s=>({title:String(s.title||''),url:cleanUrl(s.url),supports:String(s.supports||'')})).filter(s=>s.url);
  result.sources=sources;
  const publishGate=writerPublishabilityGate(fields,result,research,'master');
  const lockDecision=centrallyApprovedResearch(research)?lockedResearchDecision(research):researchLockDecision(fields,research);
  const baseQa=(result.qa_result==='Pass'&&publishGate.pass&&lockDecision.code!=='BLOCKED')?'Pass':'Fix Required';
  result.editorial_readiness=editorialReadiness(result,publishGate,lockDecision,sources,fields,research);
  const deterministicPlan=deterministicQaRepairPlan(result.editorial_readiness);
  if(deterministicPlan.repairable){
    const e=new Error('Saved checkpoint still requires a deterministic publication edit: '+deterministicPlan.edits.map(x=>x.reason||x.original).join('; '));
    e.status=409; throw e;
  }
  if(baseQa==='Pass'){
    result=await reviewFactoryArticle({sectionId:record.id,fields,research,pkg:result,voice:writerVoiceProfile(fields),model:savedWriter.model||'',
      validateRevision:async candidate=>{
        const check=writerPublishabilityGate(fields,candidate,research,'master');
        const ready=editorialReadiness({...candidate,editorial_readiness:{status:'READY',grade:result.editorial_readiness?.grade||'B'}},check,lockDecision,sources,fields,research);
        if(!check.pass||ready.status!=='READY'||ready.publication_check_needed)throw new Error('Post-editorial factual/package QA failed: '+(check.reasons.join('; ')||ready.rationale));
      }});
    result.editorial_review_required=true;
    result.editorial_readiness={...result.editorial_readiness,status:'READY',rationale:result.independent_editorial_review.reason,suggested_edits:[]};
  }
  const finalState=generatedPackageState({fields,pkg:result,research,writerQaPass:baseQa==='Pass',publishGatePass:publishGate.pass,lockDecisionCode:lockDecision.code});
  result.article_title=String(result.article_title||value(fields,'Section Title')||'').trim();
  const qa=finalState.qaResult;
  if(qa!=='Pass'){const e=new Error(finalState.reason||'Saved checkpoint did not pass canonical final package state.');e.status=409;throw e}
  const semanticNotes=removeProductionServiceBlocks(stripRuntimeBlocks(notes)).replace(/\n?MASTER ARTICLE PACKAGE v1[\s\S]*?END MASTER ARTICLE PACKAGE\s*/g,'').trim();
  const block=packageBlock(result,sources,savedWriter.model||'', 'master');
  const service=[block,'',`PRODUCTION SERVICE v3.10.0`,`Run ID: ${safeRunId}`,`Stage: GENERATE`,`Finalizer: SAVED WRITER CHECKPOINT — no research, writer or recovery call`,`Class: ${cls}`,`Outcome: ${lockDecision.code}`,`Evidence: ${String(result.evidence_summary||research.research_summary||'').trim()||'No summary returned.'}`,`Missing evidence: None`,`Exception: None`,usageLine(),`END PRODUCTION SERVICE`].join('\n');
  const update={
    'Section Title':String(value(fields,'Section Title')||result.article_title||'').trim(),
    'Section Final Copy':String(result.article_body||'').trim(),
    'CTA Text':String(result.cta_text||value(fields,'CTA Text')||'').trim(),
    'Source / Reference Link 1':sources[0]?.url||value(fields,'Source / Reference Link 1')||'',
    'Evidence Status':cls==='A — Question Only'?'Question Only':lockDecision.code==='ATTRIBUTED_REPORT'?'Reported — Attribution Required':'Verified',
    'Evidence Checked Date':new Date().toISOString().slice(0,10),
    'Section QA Result':'Pass',
    'Section Status':'Ready',
    'Notes':semanticNotes?`${semanticNotes}\n\n${service}`:service
  };
  const saveBody={records:[{id:record.id,fields:update}],typecast:true};
  const saveDiagnostics={
    sectionId:record.id,
    notesChars:String(update['Notes']||'').length,
    finalCopyChars:String(update['Section Final Copy']||'').length,
    ctaChars:String(update['CTA Text']||'').length,
    packageChars:String(block||'').length,
    semanticNotesChars:String(semanticNotes||'').length,
    requestBodyChars:JSON.stringify(saveBody).length,
    source1Chars:String(update['Source / Reference Link 1']||'').length,
    fields:Object.keys(update)
  };
  let saved;
  try{
    saved=await withTimeout(airtableRequest(TABLES.sections,{method:'PATCH',body:saveBody,timeoutMs:20000}),21000,'Checkpoint finalizer save');
  }catch(error){
    const airtableDetails=(error&&error.details&&typeof error.details==='object')?error.details:{};
    error.details={...airtableDetails,diagnostics:saveDiagnostics};
    console.error('checkpoint-finalizer-save-diagnostics',saveDiagnostics);
    throw error;
  }
  let assetBank={ok:false,error:'Content Asset banking did not run.'};
  try{assetBank=await ensureContentAssetForReadySection(cleanRecord(saved.records[0]),{pkg:result,research})}
  catch(error){assetBank={ok:false,error:String(error?.message||error)};console.error('content-asset-bank-finalizer',{sectionId:record.id,error:assetBank.error})}
  return {ok:true,record:assetBank?.record||cleanRecord(saved.records[0]),qaResult:'Pass',state:'READY',finalizer:'SAVED_WRITER_CHECKPOINT',assetBank};
}

export default async(request)=>{
  let runId=(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2,10));
  const started=Date.now();
  let selectedSectionId='';
  resetUsage();
  const log=(stage,extra={})=>console.log('master-article-stage',{runId,stage,elapsedMs:Date.now()-started,...extra});
  try{
    log('request_received',{method:request.method});
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const data=await readJson(request);
    const mode=String(data.mode||'generate').toLowerCase()==='research'?'research':'generate';
    // v3.21.7: do not inspect Airtable fields before the selected section has been loaded.
    // The v3.21.6 synchronous fast lane referenced `fields` here before declaration,
    // causing every Step 3 request to fail immediately with a technical error.
    runId=String(data.runId||runId).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80)||runId;
    log('request_parsed',{sectionId:data.sectionId||'',requestedClass:data.productionClass||''});
    if(!data.sectionId)return json(400,{ok:false,error:'sectionId is required.'});
    selectedSectionId=String(data.sectionId);
    log('airtable_lookup_started');
    const lookup=await withAirtableRetry('Initial section lookup',()=>airtableRequest(TABLES.sections,{params:{filterByFormula:`RECORD_ID()='${String(data.sectionId).replace(/'/g,"\\'")}'`,maxRecords:'1'}}));
    const rawRecord=lookup.records?.[0];
    if(!rawRecord)return json(404,{ok:false,error:'The selected section could not be found in Airtable.'});
    const record=cleanRecord(rawRecord);
    log('airtable_lookup_completed',{recordId:record.id,title:String(record.fields?.['Section Title']||'')});
    const fields={...(record.fields||{}),__sectionId:record.id,__publicationName:String(data.publicationName||'').trim(),__factoryArticleMode:String(data.articleMode||'').trim()};
    const noteClass=/^ARTICLE LENGTH CLASS:\s*SHORT\s*$/mi.test(String(fields.Notes||''));
    const requested=String(data.contentType||'master').toLowerCase();
    const contentType=(requested==='feature'||requested==='short'||noteClass)?'short':'master';
    const cls=ALLOWED_CLASSES.has(data.productionClass)?data.productionClass:productionClass(fields);
    const sourceNotes=String(value(fields,'Notes')||'');
    const originalNotes=stripRuntimeBlocks(sourceNotes);
    const key=briefKey(fields,cls);
    const savedResearch=latestCheckpoint(sourceNotes,'research');
    const lockedResearch=lockedResearchFromNotes(sourceNotes);
    const savedWriter=latestCheckpoint(sourceNotes,'writer');
    // Research checkpoints are reusable only when they were created by the current
    // research prompt version. Older checkpoints and legacy locked research packs may
    // contain source-selection behaviour that newer safety/geography gates are meant
    // to replace, so they must trigger a fresh research pass instead of being reused.
    // One research authority: reuse any centrally approved checkpoint for the unchanged
    // Article Contract. A later weak/failed attempt cannot silently replace approved research.
    const approvedCheckpoint=approvedResearchCheckpoint({id:record.id,fields});
    const reusableResearch=!data.forceResearch && approvedCheckpoint ? approvedCheckpoint : null;
    const writerCandidate=(!data.forceWriter&&savedWriter?.brief_key===key)?savedWriter:null;
    const runningStage=mode==='research'?'Researching only':'Generating from locked research';
    const runningBlock=[`MASTER ARTICLE RUNNING v2.22`,`Run ID: ${runId}`,`Stage: ${runningStage}`,`Started: ${new Date().toISOString()}`,`END MASTER ARTICLE RUNNING`].join('\n');
    // Runtime markers are logs only; starting work must not change semantic article state.
    await withAirtableRetry('Running marker save',()=>airtableRequest(TABLES.sections,{method:'PATCH',body:{records:[{id:record.id,fields:{'Notes':originalNotes?`${originalNotes}\n\n${runningBlock}`:runningBlock}}],typecast:true}}));
    log('running_marker_saved');
    const traceStarted=Date.now();
    const trace=[];
    const remaining=()=>Math.max(1000,TOTAL_BUDGET_MS-(Date.now()-started));

    const assertRunOwnership=async(label='Run ownership check')=>{
      const latest=await withTimeout(
        airtableRequest(TABLES.sections,{params:{filterByFormula:`RECORD_ID()='${record.id.replace(/'/g,"\\'")}'`,maxRecords:'1'}}),
        16000,
        label
      );
      const latestRecord=latest.records?.[0];
      const latestNotes=String(latestRecord?.fields?.Notes||'');
      const runningBlocks=[...latestNotes.matchAll(/MASTER ARTICLE RUNNING v2\.\d+[\s\S]*?END MASTER ARTICLE RUNNING/g)].map(m=>m[0]);
      const active=runningBlocks[runningBlocks.length-1]||'';
      const ownerLine=active.split('\n').find(line=>line.startsWith('Run ID: '))||'';
      const ownerId=ownerLine.replace('Run ID: ','').trim();
      if(ownerId && ownerId!==runId){
        const e=new Error(`Superseded by newer production run ${ownerId}`);
        e.status=409;
        e.code='RUN_SUPERSEDED';
        throw e;
      }
      return true;
    };
    const traceLine=(stage,status='START',detail='')=>{
      const seconds=Math.round((Date.now()-traceStarted)/1000);
      const line=`${status==='DONE'?'✓':status==='FAIL'?'✖':'▶'} ${stage} · ${seconds}s${detail?` · ${detail}`:''}`;
      trace.push(line);
      return line;
    };
    // Trace stays in memory during production. Persisting every stage previously
    // added repeated Airtable reads/writes and could push a valid article beyond
    // the browser's 120-second wait. The final trace is written once with the result.
    const saveTrace=async()=>true;
    const traceBlock=()=>[`MASTER ARTICLE TRACE v1`,`Run ID: ${runId}`,...trace.slice(-16),`END MASTER ARTICLE TRACE`].join('\n');
    const stage=async(name,fn,limitMs)=>{
      traceLine(name,'START');
      await saveTrace();
      const stageStart=Date.now();
      try{
        const result=await withTimeout(fn(),Math.min(limitMs,remaining()),name);
        traceLine(name,'DONE',`${Math.round((Date.now()-stageStart)/1000)}s`);
        await saveTrace();
        return result;
      }catch(error){
        traceLine(name,'FAIL',String(error?.message||error).slice(0,220));
        try{await saveTrace()}catch{}
        throw error;
      }
    };
    traceLine('Request accepted','DONE');
    await saveTrace();
    if(mode==='generate' && cls!=='A — Question Only' && !reusableResearch){
      const e=new Error('Research is not complete. Run Research selected article first.');
      e.status=409;
      throw e;
    }
    let research={research_status:'Sufficient',research_summary:'Question-only article; no research required.',sources:[],missing_evidence:[]};
    let researchResponse=null;
    let researchModel=String(process.env.OPENAI_RESEARCH_MODEL||process.env.OPENAI_PRODUCTION_MODEL||'gpt-5.6-luna').trim();
    if(cls!=='A — Question Only'){
      if(reusableResearch){
        research=reusableResearch.research;
        researchModel=reusableResearch.model||researchModel;
        traceLine('Research checkpoint reused','DONE',`${researchModel||'saved'} · ${mode==='research'?'finalize research without another research call':'writer input'}`);
        await saveTrace();
        log('research_checkpoint_reused',{sourceCount:Array.isArray(research.sources)?research.sources.length:0,mode});
      }else{
        const collectorLabel=researchStrategy(fields,cls).route==='MULTI_CANDIDATE'?'LOCAL-FIRST-PARTY-DISCOVERY-v2':'FAST-EVIDENCE-RSS-v1';
        traceLine('Evidence collector','DONE',collectorLabel);
        await saveTrace();
        log('research_started',{productionClass:cls,model:collectorLabel});
        research=await stage('Fast evidence collection',()=>fastEvidencePack(fields,cls),18000);
        research=sanitizeResearchGeography(fields,research);
        research=enforceBriefSpecificEvidence(fields,research);
        const priorEvidence=priorSameBriefEvidence(originalNotes,key,record.id);
        if(priorEvidence&&shouldReusePriorEvidence(fields,cls,research)){
          const beforeCount=Array.isArray(research.sources)?research.sources.length:0;
          research=seedPriorEvidence(fields,cls,research,priorEvidence);
          const reusedCount=Math.max(0,(research.sources?.length||0)-beforeCount);
          if(reusedCount>0){
            traceLine('Same-brief evidence fallback','DONE',`${reusedCount} prior source${reusedCount===1?'':'s'} reintroduced for current validation`);
            log('prior_evidence_reused',{reusedCount,priorSavedAt:priorEvidence.saved_at||'',priorSourceCount:priorEvidence.source_count||0});
          }
        }
        log('research_completed',{model:collectorLabel,sourceCount:Array.isArray(research.sources)?research.sources.length:0,priorEvidenceReused:!!research.prior_evidence_reused});
        let gate=evidenceGate(fields,cls,research);
        if(!gate.pass){
          research.research_status='Insufficient';
          research.missing_evidence=[...(Array.isArray(research.missing_evidence)?research.missing_evidence:[]),...gate.reasons];
        }
        // v1.17.6: the central Article Contract validator now decides whether recovery is needed.
        // Candidate-count or shallow fast-source gates are discovery aids only; they must not
        // decide that recovery is unnecessary before the authoritative validator has spoken.
        research=sanitizeResearchGeography(fields,research);
        research=enforceBriefSpecificEvidence(fields,research);
        research=await stage('Article contract evidence validation',()=>validateAgainstArticleContract(fields,research,researchModel),30000);

        if(!centrallyApprovedResearch(research) && !research.recovery_used){
          traceLine('Targeted research recovery','START','central validator rejected fast pack');
          await saveTrace();
          log('research_recovery_started',{
            trigger:'central_validator_rejection',
            sourceCount:research.sources?.length||0,
            missing:research.missing_evidence?.length||0,
            validatorReason:String(research.contract_validation?.reason||'')
          });
          const preRecoveryResearch=JSON.parse(JSON.stringify(research));
          const recoveryModel=String(process.env.OPENAI_RESEARCH_MODEL||process.env.OPENAI_PRODUCTION_MODEL||'gpt-5.6-luna').trim();
          let recoveryError=null;
          try{
            research=await stage('Targeted web research recovery',()=>recoverEvidencePack(fields,cls,research,recoveryModel,RECOVERY_BUDGET_MS),RECOVERY_BUDGET_MS+3000);
          }catch(error){
            recoveryError=error;
            log('research_recovery_failed',{message:String(error?.message||error),technicalRetry:true});
          }

          // A timeout/network/tool failure is not an editorial insufficiency. Give the same
          // approved brief one bounded technical retry, then fail closed if infrastructure
          // still cannot complete. This is not a second editorial recovery strategy.
          if(recoveryError){
            traceLine('Technical recovery retry','START',String(recoveryError?.message||recoveryError).slice(0,140));
            await saveTrace();
            try{
              research=await stage('Targeted web research technical retry',()=>recoverEvidencePack(fields,cls,preRecoveryResearch,recoveryModel,TECHNICAL_RECOVERY_RETRY_MS),TECHNICAL_RECOVERY_RETRY_MS+3000);
              recoveryError=null;
            }catch(retryError){
              recoveryError=retryError;
              log('research_recovery_retry_failed',{message:String(retryError?.message||retryError)});
            }
          }

          if(!recoveryError){
            research=sanitizeResearchGeography(fields,research);
            research=enforceBriefSpecificEvidence(fields,research);
            researchModel=research.recovery_model||recoveryModel;
            const resolved=research.resolved_subject||{};
            traceLine('Entity resolved','DONE',[
              resolved.name?`subject=${resolved.name}`:'',
              resolved.responsible_body?`body=${resolved.responsible_body}`:'',
              resolved.reference?`ref=${resolved.reference}`:'',
              resolved.confidence?`confidence=${resolved.confidence}`:''
            ].filter(Boolean).join(' · ')||'no structured entity returned');
            log('research_recovery_completed',{
              status:research.research_status,
              sourceCount:research.sources?.length||0,
              missing:research.missing_evidence?.length||0,
              resolvedSubject:resolved.name||'',
              responsibleBody:resolved.responsible_body||'',
              reference:resolved.reference||'',
              confidence:resolved.confidence||''
            });
            research=await stage('Article contract evidence revalidation',()=>validateAgainstArticleContract(fields,research,researchModel),30000);
          }else{
            research=JSON.parse(JSON.stringify(preRecoveryResearch));
            research.research_status='Insufficient';
            research.editorial_state='BLOCKED';
            research.recovery_used=true;
            research.technical_recovery_failed=true;
            const technicalReason=`Targeted research infrastructure failed after one bounded technical retry: ${String(recoveryError?.message||recoveryError).slice(0,220)}`;
            research.research_summary=[research.research_summary,technicalReason].filter(Boolean).join(' ');
            research.missing_evidence=[...(research.missing_evidence||[]),technicalReason];
            research.contract_validation={
              ...(research.contract_validation||{}),
              sufficient:false,
              treatment:'BLOCKED',
              reason:technicalReason
            };
          }
        }

        log('research_gate_completed',{status:research.research_status,sourceCount:research.sources.length,missing:research.missing_evidence?.length||0,recoveryUsed:!!research.recovery_used,coreEvidenceRelaxed:!!research.core_evidence_relaxed});
        const checkpoint=researchCheckpointBlock(key,research,researchModel,record.id);
        const checkpointNotes=originalNotes?`${originalNotes}\n\n${checkpoint}\n\n${runningBlock}`:`${checkpoint}\n\n${runningBlock}`;
        try{
          await withAirtableRetry('Research checkpoint save',()=>withTimeout(
            airtableRequest(TABLES.sections,{
              method:'PATCH',
              body:{records:[{id:record.id,fields:{'Notes':checkpointNotes}}],typecast:true},
              timeoutMs:15000
            }),
            16000,
            'Research checkpoint save'
          ),{attempts:3});
          traceLine('Research checkpoint saved','DONE');
        }catch(checkpointSaveError){
          traceLine('Research checkpoint save','FAIL',`continuing to final persistence: ${String(checkpointSaveError?.message||checkpointSaveError).slice(0,160)}`);
          log('research_checkpoint_save_deferred',{message:String(checkpointSaveError?.message||checkpointSaveError)});
        }
        await saveTrace();
      }
    }

    // v1.14.0: no post-validator relaxation is allowed. The research pack that
    // reaches the lock/writer is exactly the contract-filtered pack.
    research=sanitizeResearchGeography(fields,research);

    if(mode==='research'){
      const decision=researchLockDecision(fields,research);
      const retained=(research.sources||[]).map(x=>({title:String(x.title||'').trim(),url:cleanUrl(x.url),supports:cleanEvidenceSupportText(String(x.supports||'')),source_type:String(x.source_type||'')})).filter(x=>x.url).slice(0,8);
      const pack=[
        `RESEARCH PACK v1`,
        `Research ID: rp_${runId}`,
        `Run ID: ${runId}`,
        `State: RESEARCH_COMPLETE`,
        `Evidence Class: ${decision.code}`,
        `Human review: ${decision.humanReview?'Required':'Not required'}`,
        `Decision: ${decision.reason}`,
        `Sources retained: ${retained.length}`,
        ...retained.map((src,i)=>`Source ${i+1}: ${src.title||'Untitled source'} | ${src.url} | ${src.source_type||'reported'} | ${src.supports||'Support not summarised'}`),
        `Missing: ${(research.missing_evidence||[]).join('; ')||'None recorded'}`,
        `Locked: ${new Date().toISOString()}`,
        `END RESEARCH PACK`
      ].join('\n');
      const cleanNotes=stripRuntimeBlocks(originalNotes).replace(/\n?RESEARCH PACK v1[\s\S]*?END RESEARCH PACK\s*/g,'').trim();
      const checkpoint=researchCheckpointBlock(key,research,researchModel,record.id);
      const terminalResearch=!centrallyApprovedResearch(research)&&['RESEARCH_INCOMPLETE','BLOCKED'].includes(String(decision.code||'').toUpperCase());
      const terminalBlock=terminalResearch?[
        `TERMINAL RESEARCH v1`,
        `Status: INSUFFICIENT_EVIDENCE`,
        `Run ID: ${runId}`,
        `Article Contract: ${key}`,
        `Decision: ${decision.reason||'The bounded research path could not establish sufficient evidence.'}`,
        `Recovery used: ${research.recovery_used?'Yes':'No'}`,
        `Technical recovery failed: ${research.technical_recovery_failed?'Yes':'No'}`,
        `Action: Replace this article slot with a distinct profile-valid candidate; do not research this same brief again.`,
        `END TERMINAL RESEARCH`
      ].join('\n'):'';
      const service=[`PRODUCTION SERVICE v3.9.2`,`Run ID: ${runId}`,`Stage: RESEARCH`,`Outcome: ${decision.code}`,`State: ${terminalResearch?'INSUFFICIENT_EVIDENCE':'RESEARCH_COMPLETE'}`,`Decision: ${decision.reason||'No decision detail recorded.'}`,`Missing: ${(research.missing_evidence||[]).join('; ')||'None recorded'}`,`Writer: Not started — staged workflow`,usageLine(),`END PRODUCTION SERVICE`].join('\n');
      const notes=[cleanNotes,checkpoint,pack,terminalBlock,service,traceBlock()].filter(Boolean).join('\n\n');
      const saved=await withAirtableRetry('Final research pack save',()=>airtableRequest(TABLES.sections,{
        method:'PATCH',
        body:{records:[{id:record.id,fields:{
          'Source / Reference Link 1':retained[0]?.url||value(fields,'Source / Reference Link 1')||'',
          'Evidence Status':decision.code==='VERIFIED_NOW'?'Verified':decision.code==='ATTRIBUTED_REPORT'?'Reported — Attribution Required':decision.code==='EDITORIAL'?'Verified':'Researching',
          'Evidence Checked Date':new Date().toISOString().slice(0,10),
          'Section QA Result':'Not Checked',
          'Section Status':'Planned',
          'Notes':notes
        }}],typecast:true},
        timeoutMs:20000
      }),{attempts:4});
      return json(200,{ok:true,record:cleanRecord(saved.records[0]),stage:'RESEARCH_COMPLETE',outcome:decision.code,researchId:`rp_${runId}`,sources:retained,humanReview:decision.humanReview});
    }

    const researchAuthorityLocked=centrallyApprovedResearch(research);
    if(mode==='generate' && cls!=='A — Question Only' && !researchAuthorityLocked){
      research=await stage('Writer contract revalidation',()=>validateAgainstArticleContract(fields,research,researchModel),33000);
    }else if(mode==='generate' && researchAuthorityLocked){
      traceLine('Research authority lock','DONE','central Article Contract approval preserved');
      await saveTrace();
    }

    // Bounded recovery: do not spend a full writer call on an article whose
    // core evidence is still insufficient after the targeted second pass.
    if(cls!=='A — Question Only' && !centrallyApprovedResearch(research)){
      const gateNow=evidenceGate(fields,cls,research);
      const outcomeNow=evidenceOutcome(cls,research,gateNow);
      if(['BLOCKED','RESEARCH_INCOMPLETE'].includes(researchLockDecision(fields,research).code)){
      const retained=(research.sources||[]).map(x=>({
        title:String(x.title||'').trim(),
        url:cleanUrl(x.url),
        supports:stripTags(String(x.supports||'')).trim()
      })).filter(x=>x.url).slice(0,5);
      const missing=[...new Set(outcomeNow.missing||[])].filter(Boolean);
      // A blocked research run must invalidate any older writer/package output.
      // Previously the early return left the prior MASTER ARTICLE PACKAGE in Notes,
      // making a current one-source run appear to contain a fresh zero-source package.
      const priorNotes=removeProductionServiceBlocks(removeWriterCheckpoints(originalNotes))
        .replace(/\n?MASTER ARTICLE PACKAGE v1[\s\S]*?END MASTER ARTICLE PACKAGE\s*/g,'')
        .replace(/\n?MASTER ARTICLE BLOCKED v1[\s\S]*?END MASTER ARTICLE BLOCKED\s*/g,'')
        .trim();
      const blockedBlock=[
        `MASTER ARTICLE BLOCKED v1`,
        `Run ID: ${runId}`,
        `Reason: Source verification required before writing.`,
        `Sources retained: ${retained.length}`,
        ...retained.map((src,i)=>`Source ${i+1}: ${src.title||'Untitled source'} | ${src.url} | ${src.supports||'Support not summarised'}`),
        `Missing: ${missing.join('; ')||'Further primary/local evidence is required before publication.'}`,
        `END MASTER ARTICLE BLOCKED`
      ].join('\n');
      const serviceNotes=[
        `PRODUCTION SERVICE v2.24`,
        `Run ID: ${runId}`,
        `Class: ${cls}`,
        `Outcome: ${outcomeNow.code}`,
        `Writer: Skipped — evidence gate did not pass`,
        `Evidence: ${String(research.research_summary||'Insufficient evidence after bounded recovery.').trim()}`,
        `Sources retained: ${retained.length}`,
        `Exception: ${missing.join('; ')||'Further primary/local evidence is required before publication.'}`,
        usageLine(),`END PRODUCTION SERVICE`
      ].join('\n');
      const currentRun=`${blockedBlock}\n\n${serviceNotes}`;
      const notesBase=priorNotes?`${priorNotes}\n\n${currentRun}`:currentRun;
      const notes=`${notesBase}\n\n${traceBlock()}`;
      await assertRunOwnership('Research incomplete save ownership check');
      const saved=await withTimeout(
        airtableRequest(TABLES.sections,{
          method:'PATCH',
          body:{records:[{id:record.id,fields:{
            'Source / Reference Link 1':retained[0]?.url||value(fields,'Source / Reference Link 1')||'',
            'Evidence Status':'Researching',
            'Evidence Checked Date':new Date().toISOString().slice(0,10),
            'Section QA Result':'Not Checked',
            'Section Status':'Planned',
            'Section Final Copy':'',
            'Notes':notes
          }}],typecast:true},
          timeoutMs:18000
        }),
        20000,
        'Research incomplete save'
      );
      log('request_completed',{qaResult:outcomeNow.code,sourceCount:retained.length,writerSkipped:true});
      return json(200,{
        ok:true,
        record:cleanRecord(saved.records[0]),
        productionClass:cls,
        qaResult:'Fix Required',
        outcome:outcomeNow.code,
        sources:retained,
        writerSkipped:true,
        exception:missing.join('; ')||'Further primary/local evidence is required before publication.'
      });
    }
    }


    const activeResearchKey=researchKey(research)+` | writer:${WRITER_PROMPT_VERSION}`;
    const reusableWriter=(writerCandidate?.research_key&&writerCandidate.research_key===activeResearchKey)?writerCandidate:null;
    if(writerCandidate&&!reusableWriter){
      traceLine('Writer checkpoint invalidated','DONE','research pack changed');
      await saveTrace();
      log('writer_checkpoint_invalidated',{reason:writerCandidate.research_key?'research_key_mismatch':'legacy_checkpoint_without_research_key',sourceCount:research.sources?.length||0});
    }
    const primaryWriterModel=String(process.env.OPENAI_WRITER_MODEL||process.env.OPENAI_PRODUCTION_MODEL||reusableWriter?.model||'gpt-5.6-luna').trim();
    const writerModel=data.forceFallbackWriter?(await alternateWriterModel(primaryWriterModel)||primaryWriterModel):primaryWriterModel;
    if(data.forceFallbackWriter)log('writer_takeover_model_selected',{primary:primaryWriterModel,selected:writerModel});
    let writerRaw='',response={_model_used:writerModel};
    if(reusableWriter){
      writerRaw=String(reusableWriter.raw_output||'');
      response._model_used=reusableWriter.model||writerModel;
      traceLine('Writer checkpoint reused','DONE',response._model_used||'saved');
      await saveTrace();
      log('writer_checkpoint_reused',{outputChars:writerRaw.length});
    }else{
      traceLine('Writer model','DONE',writerModel||'auto-select');
      await saveTrace();
      log('openai_started',{productionClass:cls,useWeb:false,model:writerModel||'auto-select'});
      response=await stage('Writer request',()=>createWriterResponseWithFallback({input:promptFor(fields,cls,research,contentType),writerModel,timeoutMs:50000,traceLine,log}),118000);
      writerRaw=outputText(response);
      log('openai_completed',{model:response._model_used||'',outputChars:writerRaw.length});
      const checkpoint=writerCheckpointBlock(key,activeResearchKey,writerRaw,response._model_used||writerModel);
      await assertRunOwnership('Writer checkpoint ownership check');
      const latestNow=await airtableRequest(TABLES.sections,{params:{filterByFormula:`RECORD_ID()='${record.id.replace(/'/g,"\\'")}'`,maxRecords:'1'}});
      const currentNotes=String(latestNow.records?.[0]?.fields?.Notes||originalNotes);
      const cleanRuntime=stripRuntimeBlocks(currentNotes);
      const writerNotes=cleanRuntime?`${cleanRuntime}\n\n${checkpoint}\n\n${runningBlock}`:`${checkpoint}\n\n${runningBlock}`;
      await withTimeout(
        airtableRequest(TABLES.sections,{
          method:'PATCH',
          body:{records:[{id:record.id,fields:{'Notes':writerNotes}}],typecast:true},
          timeoutMs:15000
        }),
        16000,
        'Writer checkpoint save'
      );
      traceLine('Writer checkpoint saved','DONE');
      await saveTrace();
    }
    log('json_parse_started');
    let result=stabiliseWriterPackage(fields,parseJsonText(writerRaw));
    let publishGate=writerPublishabilityGate(fields,result,research,contentType);
    if(!publishGate.pass){
      traceLine('Publishability gate','FAIL',publishGate.reasons.join(' | ').slice(0,220));
      const repairPrompt=`${promptFor(fields,cls,research,contentType)}\n\nREPAIR PASS — the previous draft failed the publishability gate.\nProblems: ${publishGate.reasons.join('; ')}\nRewrite the COMPLETE JSON package. Do not discuss research methodology, missing checks or internal editorial process in reader-facing fields. Answer the reader question directly with the strongest supported local examples. Previous draft for diagnosis only:\n${JSON.stringify(result).slice(0,12000)}`;
      const repaired=await stage('Automatic writer repair',()=>createResponse({input:repairPrompt,useWeb:false,model:writerModel,timeoutMs:42000}),44000);
      writerRaw=outputText(repaired);
      response._model_used=repaired._model_used||response._model_used||writerModel;
      result=stabiliseWriterPackage(fields,parseJsonText(writerRaw));
      publishGate=writerPublishabilityGate(fields,result,research,contentType);
      if(!publishGate.pass){
        result.qa_result='Fix Required';
        result.exception=[String(result.exception||'').trim(),`Publishability gate failed: ${publishGate.reasons.join('; ')}`].filter(Boolean).join(' ');
      }else{
        traceLine('Automatic writer repair','DONE','publishability gate passed');
      }
    }
    log('json_parse_completed',{qaResult:result.qa_result||'',sourceCount:Array.isArray(result.sources)?result.sources.length:0,publishable:publishGate.pass});
    // Source provenance is locked to the approved research pack. The writer is not a
    // source authority and cannot add or replace URLs.
    const researchSources=(research.sources||[]).map(s=>({title:String(s.title||''),url:cleanUrl(s.url),supports:String(s.supports||'')})).filter(s=>s.url);
    const sources=researchSources;
    result.sources=sources;
    const authorityLocked=centrallyApprovedResearch(research);
    const gate=authorityLocked?{pass:true,reasons:[],authority:'CENTRAL_ARTICLE_CONTRACT'}:evidenceGate(fields,cls,research);
    const lockDecision=authorityLocked?lockedResearchDecision(research):researchLockDecision(fields,research);
    const editorialOutcome=authorityLocked?{code:'COMPLETE',label:'Complete',missing:[],future_tests:Array.isArray(research?.future_tests)?research.future_tests:[],optional_missing:Array.isArray(research?.optional_missing)?research.optional_missing:[]}:evidenceOutcome(cls,research,gate);
    let baseQa=(result.qa_result==='Pass'&&publishGate.pass&&lockDecision.code!=='BLOCKED')?'Pass':'Fix Required';
    let outcome=baseQa==='Pass'?{code:lockDecision.code,label:lockDecision.code==='VERIFIED_NOW'?'Verified now':lockDecision.code==='EDITORIAL'?'Editorial — source checked':'Attributed report',missing:[],future_tests:editorialOutcome.future_tests||[],optional_missing:editorialOutcome.optional_missing||[]}:editorialOutcome;
    if(outcome.code!=='COMPLETE'){
      result.exception=[String(result.exception||'').trim(),...(outcome.missing||[])].filter(Boolean).join(' ');
      result.evidence_summary=[String(result.evidence_summary||'').trim(),String(research.research_summary||'').trim(),outcome.missing?.length?`Missing required-now evidence: ${outcome.missing.join('; ')}`:''].filter(Boolean).join(' ');
    }
    result.editorial_readiness=editorialReadiness(result,publishGate,lockDecision,sources,fields,research);

    // Final convergence pass: deterministic QA runs before the last repair opportunity.
    // This prevents a publishable article being saved NEEDS FIX merely because deterministic
    // checks discovered a small wording/traceability issue after the ordinary writer repair.
    const deterministicPlan=deterministicQaRepairPlan(result.editorial_readiness);
    if(baseQa==='Pass'&&publishGate.pass&&lockDecision.code!=='BLOCKED'&&deterministicPlan.repairable){
      traceLine('Deterministic QA','FAIL',deterministicPlan.edits.map(e=>e.reason||e.original).join(' | ').slice(0,220));
      const finalRepairPrompt=deterministicQaRepairPrompt({basePrompt:promptFor(fields,cls,research,contentType),result,readiness:result.editorial_readiness});
      const repaired=await stage('Final deterministic QA repair',()=>createResponse({input:finalRepairPrompt,useWeb:false,model:writerModel,timeoutMs:42000}),44000);
      const repairedRaw=outputText(repaired);
      let repairedResult=stabiliseWriterPackage(fields,parseJsonText(repairedRaw));
      repairedResult.sources=sources;
      const repairedGate=writerPublishabilityGate(fields,repairedResult,research,contentType);
      const repairedQa=(repairedResult.qa_result==='Pass'&&repairedGate.pass&&lockDecision.code!=='BLOCKED')?'Pass':'Fix Required';
      repairedResult.editorial_readiness=editorialReadiness(repairedResult,repairedGate,lockDecision,sources,fields,research);
      const afterPlan=deterministicQaRepairPlan(repairedResult.editorial_readiness);
      if(repairedGate.pass&&repairedQa==='Pass'){
        result=repairedResult;
        writerRaw=repairedRaw;
        response._model_used=repaired._model_used||response._model_used||writerModel;
        publishGate=repairedGate;
        baseQa=repairedQa;
        outcome={code:lockDecision.code,label:lockDecision.code==='VERIFIED_NOW'?'Verified now':lockDecision.code==='EDITORIAL'?'Editorial — source checked':'Attributed report',missing:[],future_tests:editorialOutcome.future_tests||[],optional_missing:editorialOutcome.optional_missing||[]};
        traceLine('Final deterministic QA repair',afterPlan.repairable?'FAIL':'DONE',afterPlan.repairable?'repair completed but deterministic QA still has publication edits':'deterministic QA passed after one bounded repair');
      }else{
        traceLine('Final deterministic QA repair','FAIL','repair made the package less publishable; original draft retained');
      }
    }

    if(baseQa==='Pass'){
    result=await reviewFactoryArticle({sectionId:record.id,fields,research,pkg:result,voice:writerVoiceProfile(fields),model:writerModel,beforeSave:()=>assertRunOwnership('Editorial review save ownership'),
      validateRevision:async candidate=>{
        const check=writerPublishabilityGate(fields,candidate,research,contentType);
        const ready=editorialReadiness({...candidate,editorial_readiness:{status:'READY',grade:result.editorial_readiness?.grade||'B'}},check,lockDecision,sources,fields,research);
        if(!check.pass||ready.status!=='READY'||ready.publication_check_needed)throw new Error('Post-editorial factual/package QA failed: '+(check.reasons.join('; ')||ready.rationale));
      }});
    result.editorial_review_required=true;
    result.editorial_readiness={...result.editorial_readiness,status:'READY',rationale:result.independent_editorial_review.reason,suggested_edits:[]};
  }
  const finalState=generatedPackageState({fields,pkg:result,research,writerQaPass:baseQa==='Pass',publishGatePass:publishGate.pass,lockDecisionCode:lockDecision.code});
    const qa=finalState.qaResult;
    result.article_title=String(result.article_title||value(fields,'Section Title')||'').trim();
    const priorNotes=removeProductionServiceBlocks(removeWriterCheckpoints(originalNotes)).replace(/\n?MASTER ARTICLE PACKAGE v1[\s\S]*?END MASTER ARTICLE PACKAGE\s*/g,'').trim();
    const block=packageBlock(result,sources,response._model_used,contentType);
    const serviceNotes=[block,'',`PRODUCTION SERVICE v3.9.0`,`Run ID: ${runId}`,`Stage: GENERATE`,`Writer research: Disabled — locked Research Pack only`,`Class: ${cls}`,`Outcome: ${outcome.code}`,`Research recovery: ${research?.recovery_used?'Used':'Not needed'}`,`Evidence: ${String(result.evidence_summary||'').trim()||String(research?.research_summary||'').trim()||'No summary returned.'}`,`Missing evidence: ${outcome.missing?.length?outcome.missing.join('; '):'None'}`,`Exception: ${qa==='Pass'?'None':String(finalState.reason||result.exception||outcome.label)}`,
      usageLine(),`END PRODUCTION SERVICE`].join('\n');
    const update={
      'Section Title':String(value(fields,'Section Title')||result.article_title||'').trim(),
      'Section Final Copy':String(result.article_body||'').trim(),
      'CTA Text':String(result.cta_text||value(fields,'CTA Text')||'').trim(),
      'Source / Reference Link 1':sources[0]?.url||value(fields,'Source / Reference Link 1')||'',
      'Evidence Status':cls==='A — Question Only'?'Question Only':lockDecision.code==='ATTRIBUTED_REPORT'?'Reported — Attribution Required':lockDecision.code==='BLOCKED'?'Researching':'Verified',
      'Evidence Checked Date':new Date().toISOString().slice(0,10),
      'Section QA Result':qa,
      // Writer/package quality cannot invalidate centrally approved research.
      'Section Status':finalState.sectionStatus,
      'Notes':`${priorNotes?`${priorNotes}\n\n${serviceNotes}`:serviceNotes}\n\n${traceBlock()}`
    };
    log('airtable_save_started',{qaResult:qa,bodyChars:String(result.article_body||'').length});
    await assertRunOwnership('Final save ownership check');
    traceLine('Final Airtable save','START'); await saveTrace();
    const saved=await withTimeout(
      airtableRequest(TABLES.sections,{
        method:'PATCH',
        body:{records:[{id:record.id,fields:update}],typecast:true},
        timeoutMs:20000
      }),
      21000,
      'Final Airtable save'
    );
    traceLine('Final Airtable save','DONE');
    log('airtable_save_completed',{savedRecordId:saved.records?.[0]?.id||''});
    log('request_completed',{qaResult:qa});
    let assetBank=null;
    if(qa==='Pass'&&finalState.sectionStatus==='Ready'){
      try{assetBank=await ensureContentAssetForReadySection(cleanRecord(saved.records[0]),{pkg:result,research})}
      catch(error){assetBank={ok:false,error:String(error?.message||error)};console.error('content-asset-bank-generate',{sectionId:record.id,error:assetBank.error})}
    }
    return json(200,{ok:true,record:assetBank?.record||cleanRecord(saved.records[0]),productionClass:cls,qaResult:qa,outcome:outcome.code,researchRecovery:!!research?.recovery_used,sources,articlePackage:parseJsonText(block.split('\n').slice(1,-1).join('\n')),assetBank,exception:qa==='Pass'?'':String(result.exception||outcome.label)});
  }catch(error){
    console.error('master-article-failed',{runId,elapsedMs:Date.now()-started,message:error?.message,status:error?.status,details:error?.details,stack:error?.stack});
    if(error?.code==='RUN_SUPERSEDED'){
      return json(409,{ok:false,error:String(error.message||'This run was superseded by a newer production run.'),runId,superseded:true});
    }
    try{
      if(selectedSectionId){
        const lookup=await withAirtableRetry('Failure marker lookup',()=>airtableRequest(TABLES.sections,{params:{filterByFormula:`RECORD_ID()='${selectedSectionId.replace(/'/g,"\\'")}'`,maxRecords:'1'}}),{attempts:3});
        const current=lookup.records?.[0];
        if(current){
          const notes=stripRuntimeBlocks(current.fields?.Notes||'');
          const failed=[`MASTER ARTICLE FAILED v3.7.1`,`Run ID: ${runId}`,`Error: ${String(error?.message||'Production failed').slice(0,1000)}`,`Failed: ${new Date().toISOString()}`,`END MASTER ARTICLE FAILED`].join('\n');
          const locked=Boolean(approvedResearchCheckpoint({id:current.id,fields:current.fields||{}}));
          await withAirtableRetry('Failure marker save',()=>withTimeout(
            airtableRequest(TABLES.sections,{
              method:'PATCH',
              body:{records:[{id:current.id,fields:{
                'Section Status':'Planned',
                'Evidence Status':locked?'Verified':'Researching',
                'Section QA Result':mode==='generate'?'Fix Required':'Not Checked',
                'Notes':notes?`${notes}\n\n${failed}`:failed
              }}],typecast:true},
              timeoutMs:18000
            }),
            20000,
            'Failure marker save'
          ),{attempts:3});
        }
      }
    }catch(markerError){console.error('failure-marker-save-failed',{runId,message:markerError?.message});}
    return publicError(error,'produce-section')
  }
};


export {researchStrategy,requiredAuthorityCount,contractRequiresMultipleAuthorityEvidence,contractRequiresRelativeLocationEvidence,relativeLocationIntentPhrase,authorityIntentPhrase,authoritySearchTerms,authorityResultCandidate,contractRequiresMultipleFirstPartyExamples,recommendationIntentPhrase,recommendationSearchTerms,recommendationCandidateSearchTerms,firstPartyCandidateResult,firstPartyCandidateScore,candidateNameFromResult};

// C8: this endpoint is explicitly asynchronous. Netlify must acknowledge with 202
// immediately while the research process continues and persists its result to Airtable.
// The -background filename convention is retained as a second safeguard.
export const config={background:true};