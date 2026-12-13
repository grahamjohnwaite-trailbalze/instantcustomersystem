import {createResponse,outputText,parseJsonText} from './_openai.mjs';
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8'}});
const normalizeMode=v=>['REUSE','LOCALISE','REFRESH','CREATE NEW'].includes(String(v||'').toUpperCase())?String(v).toUpperCase():'CREATE NEW';
const titleCaseAllWords=text=>String(text||'').replace(/(^|[\s—–:/([{])([a-z])/g,(m,p,c)=>p+c.toUpperCase());
const guardWords=text=>[...new Set(String(text||'').toLowerCase().replace(/£/g,' ').replace(/20,?000/g,'20000').replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w=>w.length>2&&!new Set('the a an and or but to of in on at for from with by is are was were be been this that what which who will would should could can do does did have has had your our norfolk peterborough cambridgeshire spotlight guide explained actually new best how when why'.split(/\s+/)).has(w)))];
const guardSimilarity=(a,b)=>{const A=guardWords(a),B=guardWords(b);if(!A.length||!B.length)return 0;const bs=new Set(B),hit=A.filter(x=>bs.has(x)).length;return hit/Math.min(A.length,B.length)};
const recentDuplicate=(article,blocked)=>{let best=null;const text=[article?.title,article?.question,article?.problem].filter(Boolean).join(' ');for(const title of blocked){const score=guardSimilarity(text,title);if(!best||score>best.score)best={title,score}}return best&&best.score>=0.45?best:null};
const rejectedDuplicate=(article,rejected)=>{let best=null;const text=[article?.title,article?.question,article?.problem].filter(Boolean).join(' ');for(const title of rejected){const score=guardSimilarity(text,title);if(!best||score>best.score)best={title,score}}return best&&best.score>=0.38?best:null};

const storyWordsU17=text=>{
  const stop=new Set('the a an and or but to of in on at for from with by is are was were be been this that what which who will would should could can do does did have has had your our guide explained actually new best how when why around before after again most worth local locally someone people living area peterborough cambridgeshire norfolk spotlight september october november december january february march april may june july august autumn winter spring summer'.split(/\s+/));
  const stem=w=>w.replace(/ies$/,'y').replace(/ing$/,'').replace(/ed$/,'').replace(/es$/,'').replace(/s$/,'');
  return [...new Set(String(text||'').toLowerCase().replace(/£/g,' ').replace(/[^a-z0-9]+/g,' ').split(/\s+/).map(stem).filter(w=>w.length>2&&!stop.has(w)))];
};
const storySimilarityU17=(a,b)=>{const A=storyWordsU17(a),B=storyWordsU17(b);if(!A.length||!B.length)return 0;const bs=new Set(B),hit=A.filter(x=>bs.has(x)).length;return hit/Math.min(A.length,B.length)};
const storyConceptU17=text=>{const t=String(text||'').toLowerCase();const rules=[['HOUSEHOLD_BILL_AUDIT',/household.{0,30}(bill|direct debit|subscription)|(?:bill|direct debit|subscription).{0,30}(check|review|switch|save)/],['ENERGY_BILL_CHECK',/(energy|gas|electric).{0,35}(bill|tariff|meter|direct debit|price cap)|(?:bill|tariff|meter).{0,25}(energy|gas|electric)/],['DEPOSIT_SAVING',/(deposit).{0,30}(save|saving|first.?time|house|home)|(?:save|saving).{0,30}(deposit)/],['DEBT_CONSOLIDATION',/debt consolidation|consolidat.{0,20}(debt|mortgage)/],['BACK_PAIN',/back pain.{0,30}(rest|move|exercise)|(?:rest|move|exercise).{0,30}back pain/],['DENTAL_INTERVAL',/(child|children).{0,35}(dentist|dental)|(?:dentist|dental).{0,35}(child|children)/],['CAR_CHECK',/(car|vehicle).{0,30}(five.?minute|check).{0,25}(summer|journey|trip|winter)|five.?minute.{0,20}car check/],['SURVEY_RED_FLAGS',/(survey|surveyor).{0,30}(red flag|walk away|defect)|(?:defect|red flag).{0,30}(buyer|survey)/],['CONVEYANCER_COMPARE',/(online).{0,20}(conveyanc|solicitor)|(?:conveyanc|solicitor).{0,20}(online|local)/],['AUCTION_FEES',/(auction).{0,30}(fee|seller|receive|net)|(?:fee|receive).{0,30}auction/],['CHARITY_SHOPS',/charity shop|second.?hand.{0,20}(find|bargain)/],['FULL_ENGLISH',/full english|breakfast.{0,30}(price|best|value)/]];return rules.find(([,re])=>re.test(t))?.[0]||''};
const publishedHistoryDuplicateU17=(article,history,publication)=>{
  const text=[article?.title,article?.question,article?.problem,article?.core_subject].filter(Boolean).join(' '),concept=storyConceptU17(text);let best=null;
  for(const row of Array.isArray(history)?history:[]){const rtext=[row?.title,row?.question,row?.core_subject].filter(Boolean).join(' ');if(!rtext)continue;const rc=storyConceptU17(rtext),score=concept&&rc===concept?1:storySimilarityU17(text,rtext);if(!best||score>best.score)best={publication:String(row?.publication||''),title:String(row?.title||''),score}}
  if(!best||best.score<0.62)return null;
  const same=best.publication===String(publication||''),mode=String(article?.mode||'CREATE NEW').toUpperCase();
  if(!same&&['LOCALISE','REFRESH'].includes(mode))return null;
  return best;
};
const themeEchoU17=(article,issuePromise='')=>{const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9£]+/g,' ').replace(/\s+/g,' ').trim(),theme=norm(issuePromise),text=norm([article?.title,article?.question,article?.core_subject].filter(Boolean).join(' '));if(!theme||!text)return false;if(theme.length>=24&&text.includes(theme))return true;const stop=new Set('the a an and or of to for in on with is are be this that what which when where why how does do did someone people living actually'.split(/\s+/)),tt=[...new Set(theme.split(' ').filter(w=>w.length>2&&!stop.has(w)))],ct=new Set(text.split(' ').filter(w=>w.length>2&&!stop.has(w))),shared=tt.filter(w=>ct.has(w));return tt.length>=5&&shared.length>=5&&shared.length/tt.length>=0.72};

const priorDuplicate=(candidate,priorArticles)=>{
  const text=[candidate?.title,candidate?.question,candidate?.problem,candidate?.purpose,candidate?.topic].filter(Boolean).join(' ');
  let best=null;
  for(const p of Array.isArray(priorArticles)?priorArticles:[]){
    const title=String(p?.title||'').trim();
    if(!title)continue;
    const score=guardSimilarity(text,title);
    if(!best||score>best.score)best={title,score};
  }
  return best&&best.score>=0.42?best:null;
};

const leadNumber=value=>{const m=String(value||'').match(/lead\s*(\d+)/i);return m?Number(m[1]):0};
const moduleLikeCandidate=article=>{
  const t=[article?.title,article?.question,article?.problem,article?.purpose,article?.topic].filter(Boolean).join(' ').toLowerCase();
  return /\b(make me smile|caption this|quick poll|vote now|one-word answer|tell us below|nominate|try this week|community voice|food \/ drink find|opening note|one-minute win|this or that|before you go)\b/.test(t)
    || /what small .{0,50} deserves a mention/.test(t)
    || /^remember this\??/.test(String(article?.title||'').trim().toLowerCase())
    || /deliver one concise .{0,80} supporting job/.test(t)
    || /without repeating a master article/.test(t)
    || /automatic safe-candidate fallback/.test(t);
};
const contaminatedInventoryCandidate=c=>moduleLikeCandidate({title:c?.title,question:c?.purpose,problem:c?.topic,purpose:c?.purpose,topic:c?.topic});
const exactCurrentConceptDuplicate=(article,current=[])=>{
  const text=[article?.title,article?.question,article?.problem].filter(Boolean).join(' ');
  let best=null;
  for(const p of Array.isArray(current)?current:[]){
    const ptext=[p?.title,p?.question,p?.problem].filter(Boolean).join(' ');
    if(!ptext)continue;
    const score=guardSimilarity(text,ptext);
    if(!best||score>best.score)best={title:p?.title||p?.question||'existing candidate',score};
  }
  return best&&best.score>=0.52?best:null;
};
const foreignCatchmentHit=(article,terms=[])=>{
  const hay=` ${[article?.title,article?.question,article?.problem,article?.hook,article?.local_proof].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g,' ')} `;
  const hits=[];
  for(const raw of terms){const term=String(raw||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();if(term&&hay.includes(` ${term} `))hits.push(raw)}
  return hits;
};

const safeDeterministicCandidate=(candidates,{blocked=[],rejected=[],prior=[],publishedHistory=[],publication='',issuePromise=''}={})=>{
  for(const c of candidates){
    const probe={title:c.title,question:c.purpose||c.topic,problem:c.topic||c.purpose,core_subject:c.topic||'',mode:String(c.history_status||'').toUpperCase().startsWith('LOCALISE')?'LOCALISE':'REFRESH'};
    if(recentDuplicate(probe,blocked))continue;
    if(rejectedDuplicate(probe,rejected))continue;
    if(priorDuplicate(c,prior))continue;
    if(publishedHistoryDuplicateU17(probe,publishedHistory,publication))continue;
    if(themeEchoU17(probe,issuePromise))continue;
    return c;
  }
  return null;
};
const deterministicArticleFromCandidate=(c,publication)=>{
  const hs=String(c.history_status||'').toUpperCase();
  const mode=hs.startsWith('LOCALISE')?'LOCALISE':hs.startsWith('AVAILABLE')?'REUSE':'REFRESH';
  const q=String(c.purpose||c.topic||c.title||'').trim();
  return {
    mode,
    existing_article_id:String(c.id||''),
    title:titleCaseAllWords(String(c.title||'').trim()),
    question:q||String(c.title||'').trim(),
    problem:q||'Needs current research and localisation.',
    hook:`A strong unused ${publication} angle selected automatically after the planner rejected a duplicate.`,
    reader:`Readers of ${publication}.`,
    value:`Give readers a distinct, current and locally specific answer.`,
    local_proof:`Research and localise this angle specifically for ${publication}; do not assume archived facts are still current.`,
    evidence:`Fresh research required before production.`,
    life_lane:'Open',
    lane:'Editorial',
    partner_path:'Open',
    cta_type:'None',
    cta_text:'',
    stance:'PRACTICAL',
    why_now:'Selected automatically from unused Article Bank inventory after the normal planner candidate was rejected.',
    countercase:'',
    source_signal:'Archive/idea-bank fallback — research before production'
  };
};

const signalDuplicate=(signal,{blocked=[],rejected=[],prior=[],publishedHistory=[],publication='',issuePromise=''}={})=>{
  const probe={title:signal.signal,question:signal.signal,problem:signal.source_title||'',core_subject:signal.signal,mode:'CREATE NEW'};
  if(recentDuplicate(probe,blocked))return true;
  if(rejectedDuplicate(probe,rejected))return true;
  if(publishedHistoryDuplicateU17(probe,publishedHistory,publication))return true;
  if(themeEchoU17(probe,issuePromise))return true;
  const pseudo={title:signal.signal,purpose:signal.signal,topic:signal.source_title||''};
  if(priorDuplicate(pseudo,prior))return true;
  return false;
};
const safeSignalCandidate=(signals,opts={})=>{
  for(let i=0;i<signals.length;i++){
    const s=signals[i];
    if(!s||!String(s.signal||'').trim())continue;
    if(signalDuplicate(s,opts))continue;
    return {...s,_signal_index:i+1,_lead:s._lead||i+1};
  }
  return null;
};
const deterministicArticleFromSignal=(s,publication)=>{
  const q=String(s.signal||'').trim();
  const sourceTitle=String(s.source_title||'').trim();
  return {
    mode:'CREATE NEW',
    existing_article_id:'',
    title:titleCaseAllWords(q),
    question:q,
    problem:q,
    hook:`A distinct unused ${publication} question selected from the saved planning signal pool after the normal planner route was blocked.`,
    reader:`Readers of ${publication}.`,
    value:'Research this question and turn it into a current, locally specific Master Article.',
    local_proof:`Research and localise this question specifically for ${publication}. Do not treat the planning seed as evidence.`,
    evidence:'Fresh research required before production. The saved signal/question-bank item is an idea unless independently verified.',
    life_lane:'Open',
    lane:'Editorial',
    partner_path:'Open',
    cta_type:'None',
    cta_text:'',
    stance:'PRACTICAL',
    why_now:'Deterministic saved-signal fallback used so a duplicate cannot stop the 15-candidate plan.',
    countercase:'',
    source_signal:`Lead ${s._lead||s._signal_index}${sourceTitle?` — ${sourceTitle}`:''}${s.url?` | ${s.url}`:''}`
  };
};
const wrongPublicationHit=(article,terms=[])=>{
  const hay=[article?.title,article?.question,article?.problem,article?.hook,article?.reader,article?.value,article?.local_proof,article?.why_now].filter(Boolean).join(' ').toLowerCase();
  const hits=terms.filter(t=>t&&hay.includes(t));
  return hits.length?hits:[];
};
export default async(request)=>{
  try{
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const d=await request.json().catch(()=>({}));
    const publication=String(d.publication||'').trim(),issueNumber=String(d.issueNumber||'').trim(),issuePromise=String(d.issuePromise||'').trim();
    if(!publication||!issuePromise)return json(400,{ok:false,error:'publication and issuePromise are required'});
    const batch=Number(d.batch||1),totalBatches=Math.max(1,Number(d.totalBatches)||9),label=String(d.batchLabel||`Decision ${batch}`),requestedCount=Math.max(1,Math.min(2,Number(d.targetCount)||1)),brief=String(d.batchBrief||`Produce ${requestedCount} distinct article decision.`);
    const rawSignals=(Array.isArray(d.signals)?d.signals:[]).slice(0,60).map((x,i)=>({
      signal:String(x?.signal||'').trim(),
      source_title:String(x?.source_title||'').trim(),
      url:String(x?.source_url||x?.url||'').trim(),
      kind:String(x?.kind||x?.type||'').trim(),
      _lead:i+1
    })).filter(x=>x.signal);
    // Step 1 surgery: rotate through the whole saved signal pool instead of showing
    // every one of 30 planner decisions the same first 18 leads.
    const signalWindow=[];
    if(rawSignals.length){
      const size=Math.min(18,rawSignals.length),start=((batch-1)*7)%rawSignals.length;
      for(let i=0;i<size;i++)signalWindow.push(rawSignals[(start+i)%rawSignals.length]);
    }
    const signals=signalWindow.map(x=>`${x._lead}. ${String(x.signal||'').slice(0,150)} | ${String(x.source_title||'').slice(0,60)}`).join('\n');
    const blockedRecentHistory=(Array.isArray(d.blockedRecentHistory)?d.blockedRecentHistory:[]).slice(0,50).map(x=>String(x||'').trim()).filter(Boolean);
    const publishedHistory=(Array.isArray(d.publishedHistory)?d.publishedHistory:[]).slice(0,500).map(x=>({publication:String(x?.publication||''),title:String(x?.title||''),question:String(x?.question||''),core_subject:String(x?.core_subject||'')})).filter(x=>x.title);
    const blockedPack=blockedRecentHistory.map((x,i)=>`${i+1}. ${x}`).join('\n');
    const rejectedCandidates=(Array.isArray(d.rejectedCandidates)?d.rejectedCandidates:[]).slice(0,30).map(String).filter(Boolean);
    const forbiddenPublicationTerms=(Array.isArray(d.forbiddenPublicationTerms)?d.forbiddenPublicationTerms:[]).slice(0,30).map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);
    const foreignCatchmentTerms=(Array.isArray(d.foreignCatchmentTerms)?d.foreignCatchmentTerms:[]).slice(0,60).map(x=>String(x||'').trim()).filter(Boolean);
    const existing=(Array.isArray(d.existingArticles)?d.existingArticles:[]).slice(0,90).map(x=>({id:String(x.id||''),title:String(x.title||''),purpose:String(x.purpose||'').slice(0,100),freshness:String(x.freshness||''),topic:String(x.topic||''),history_status:String(x.history_status||''),history_match:String(x.history_match||''),history_publication:String(x.history_publication||''),history_score:Number(x.history_score||0)})).filter(x=>x.id&&x.title);
    // v3.40.8: Article Bank inventory can contain historical supporting-content records.
    // Never expose those records to the Master Article planner or deterministic fallback.
    const usableExisting=existing.filter(x=>!contaminatedInventoryCandidate(x)&&!rejectedCandidates.some(t=>guardSimilarity(x.title,t)>=0.38));
    const rankedExisting=[...usableExisting].sort((a,b)=>{const rank=x=>String(x.history_status||'').startsWith('LOCALISE')?0:String(x.history_status||'').startsWith('AVAILABLE')?1:2;return rank(a)-rank(b)}).slice(0,36);
    const inventory=rankedExisting.map((x,i)=>`${i+1}. ${x.id} | ${x.title} | ${x.topic||x.purpose} | ${x.freshness} | ${x.history_status||'UNKNOWN'}${x.history_publication?` | from ${x.history_publication}`:''}`).join('\n');
    const priorArticlesRaw=(Array.isArray(d.priorArticles)?d.priorArticles:[]).slice(0,40);
    const usedLeadNumbers=new Set(priorArticlesRaw.map(x=>leadNumber(x?.source_signal)).filter(Boolean));
    const prior=priorArticlesRaw.map((x,i)=>`${i+1}. ${x.title} — ${x.question} | mode=${x.mode||''} | life_lane=${x.life_lane||''} | commercial=${x.lane||''} | source=${x.source_signal||''}`).join('\n');

    // v3.24.1: Step 5 replacement recovery already supplies one grounded current lead.
    // Do not spend another model-planning call merely to restate that lead, and never return
    // a 0-article planner response for a valid grounded replacement. The research/writer
    // stages remain responsible for verifying facts and shaping the final publishable copy.
    if(/READY BANK AUTO REPLACEMENT/i.test(label)&&requestedCount===1&&rawSignals.length===1){
      const grounded=rawSignals[0];
      if(!grounded.url)return json(422,{ok:false,error:'Grounded replacement lead is missing its source URL.'});
      if(signalDuplicate(grounded,{blocked:blockedRecentHistory,rejected:rejectedCandidates,prior:priorArticlesRaw}))
        return json(409,{ok:false,error:'Grounded replacement lead duplicates recent, rejected, or already-chosen coverage.'});
      const article=deterministicArticleFromSignal({...grounded,_signal_index:1},publication);
      return json(200,{ok:true,batch,label,issue_summary:'',articles:[article],modelUsed:'deterministic-grounded-lead',fallbackUsed:true,deterministicFallback:true,fallbackSource:'grounded-step5-lead'});
    }

    const prompt=`You are the senior editor for Trail Blaze ${publication}. Choose ONE Master Article for decision ${batch}/${totalBatches}. Return JSON only. Do not browse.

ISSUE: ${publication} #${issueNumber||'—'} | send ${String(d.sendDate||'')}
PROMISE: ${issuePromise}
JOB: ${brief}

CURRENT LEADS (leads, not verified facts):
${signals}

RECENT TARGET-PUBLICATION TOPICS — HARD BLOCK, including close rewrites:
${blockedPack||'None'}

REJECTED THIS RUN — HARD BLOCK:
${rejectedCandidates.length?rejectedCandidates.join(' | '):'None'}

SAFE/REVIEW ARTICLE CANDIDATES:
${inventory||'None'}

ALREADY CHOSEN:
${prior||'None'}

RULES:
- Never repeat a recent blocked, rejected, or already-chosen question/angle. Same concept under a new title is still a duplicate.\n- PUBLICATION GUARD: this is for ${publication}. Do not frame the story for, address readers of, or use local proof from these other publication/geography terms unless an explicit cross-border comparison is required: ${forbiddenPublicationTerms.join(', ')||'none'}.
- Prefer LOCALISE from another publication when strong and not already used in ${publication}.
- REUSE only when history does not show recent same-publication use. UNKNOWN HISTORY must be stated in why_now.
- REFRESH requires a real changed fact/rule/figure/decision that materially changes the answer.
- CREATE NEW must use one UNUSED current lead and source_signal must start with its exact Lead number. Never reuse a Lead number already shown in ALREADY CHOSEN.
- MASTER-ARTICLE ONLY: do not return polls, caption prompts, nominations, Make Me Smile, Remember This?, Try This Week, one-line reader questions or other magazine modules. Every candidate must sustain a researched permanent article of at least 300 words without padding.
- GEOGRAPHY LOCK: local proof must belong to ${publication}. Do not choose an explicitly named place from another publication catchment (${foreignCatchmentTerms.join(', ')||'none'}) unless the ${publication} impact is itself the article and is stated in the title/question.
- Fill a missing Life Lane/tone. Avoid another civic/council/transport piece if the current slate is already serious. Aim for human/discovery/recommendation/value/shareability and natural commercial routes without forcing sponsors.
- Facts/answers first. Do not invent businesses, experts, prices, events, sources or quotes.
- ARTICLE LENGTH CLASS: choose SHORT for a tight 300–450 word permanent search asset that can answer one narrow question without padding; choose FULL for a substantive 550–850 word article. SHORT is not a lesser article and uses the same research/SEO/Letterman pipeline.
- CORE SUBJECT: state the reusable underlying subject/question without the local place name where possible. The finished article will still require local proof; this supports future local editions without copy-and-replace localisation.

STRICT JSON ONLY:
{"issue_summary":"","articles":[{"mode":"REUSE|LOCALISE|REFRESH|CREATE NEW","existing_article_id":"","title":"","question":"","problem":"","hook":"","reader":"","value":"","article_length":"FULL|SHORT","core_subject":"","local_proof":"","evidence":"","life_lane":"Home & Property|Home Improvement & Garden|Money & Household Costs|Family & Children|Health & Wellbeing|Food & Dining|Pets & Animals|Motoring & Transport|Travel, Days Out & Experiences|Leisure, Culture & Entertainment|Community & Local Change|Work, Business & Opportunity|Open","lane":"Authority|Feature Partner|Activation|Community|Editorial|Open","partner_path":"","cta_type":"None|Reply|Comment|Save|Nominate|Button|Ask Expert|Booking|Directory","cta_text":"","stance":"PRACTICAL|NEUTRAL|CHALLENGE|CONTRARIAN|DEBATE|UNFILTERED","why_now":"","countercase":"","source_signal":""}]}`;
    const model=String(process.env.OPENAI_PRODUCTION_MODEL||'gpt-5.6-luna').trim();
    const validIds=new Set(rankedExisting.map(x=>x.id));
    // v3.9.8 uses one compact model call with a 24s ceiling. A duplicate or timeout is returned quickly
    // The prompt is intentionally compact so one decision can finish before the platform inactivity window.
    let response,result;
    try{
      response=await createResponse({input:prompt,useWeb:false,model,timeoutMs:16000,textFormat:{type:'json_object'}});
      result=parseJsonText(outputText(response));
    }catch(primaryError){
      const msg=String(primaryError?.message||'').toLowerCase();
      const isTimeout=msg.includes('timeout')||msg.includes('timed out')||msg.includes('aborted')||msg.includes('inactivity');
      if(!isTimeout)throw primaryError;

      // v3.42.1: timeout-proof planning. Never start a second model call inside the same
      // Netlify request after a timeout; that can exceed the proxy inactivity window and
      // return an HTML 504 before ICS can save the decision. Recover immediately from
      // the already-saved Step 1 opportunity pool / Article Bank instead. Step 3 still
      // performs fresh research, so these deterministic planner briefs are ideas, not evidence.
      const fallbackOpts={blocked:blockedRecentHistory,rejected:rejectedCandidates,prior:priorArticlesRaw,publishedHistory,publication,issuePromise};
      const cleanSignals=rawSignals.filter(s=>!wrongPublicationHit({title:s.signal,question:s.signal,problem:s.source_title},forbiddenPublicationTerms).length);
      const safeSignal=safeSignalCandidate(cleanSignals,fallbackOpts);
      if(safeSignal){
        const fallbackArticle=deterministicArticleFromSignal(safeSignal,publication);
        return json(200,{ok:true,batch,label,issue_summary:'',articles:[fallbackArticle],modelUsed:model,fallbackUsed:true,deterministicFallback:true,fallbackSource:'timeout-saved-signal',fallbackReason:'primary planner timed out; recovered without a second model call'});
      }
      const safe=safeDeterministicCandidate(rankedExisting.filter(c=>!wrongPublicationHit({title:c.title,question:c.purpose,problem:c.topic},forbiddenPublicationTerms).length),fallbackOpts);
      if(safe){
        const fallbackArticle=deterministicArticleFromCandidate(safe,publication);
        return json(200,{ok:true,batch,label,issue_summary:'',articles:[fallbackArticle],modelUsed:model,fallbackUsed:true,deterministicFallback:true,fallbackSource:'timeout-article-library',fallbackReason:'primary planner timed out; recovered without a second model call'});
      }
      return json(503,{ok:false,error:`Planner timed out on decision ${batch}/${totalBatches}, and no safe unused saved signal or Article Bank candidate remained. All earlier decisions are preserved.`});
    }
    const articles=(Array.isArray(result.articles)?result.articles:[]).slice(0,requestedCount).map(a=>{
      let mode=normalizeMode(a.mode),id=String(a.existing_article_id||'').trim();
      if((mode==='REUSE'||mode==='LOCALISE'||mode==='REFRESH')&&!validIds.has(id)){mode='CREATE NEW';id='';}
      return {mode,existing_article_id:id,title:titleCaseAllWords(String(a.title||'').trim()),question:String(a.question||'').trim(),problem:String(a.problem||'').trim(),hook:String(a.hook||'').trim(),reader:String(a.reader||'').trim(),value:String(a.value||'').trim(),article_length:['FULL','SHORT'].includes(String(a.article_length||'').toUpperCase())?String(a.article_length).toUpperCase():'FULL',core_subject:String(a.core_subject||a.question||a.title||'').trim(),local_proof:String(a.local_proof||'').trim(),evidence:String(a.evidence||'').trim(),life_lane:String(a.life_lane||'Open').trim(),lane:String(a.lane||'Editorial').trim(),partner_path:String(a.partner_path||'Open').trim(),cta_type:String(a.cta_type||'None').trim(),cta_text:String(a.cta_text||'').trim(),stance:String(a.stance||'PRACTICAL').trim(),why_now:String(a.why_now||'').trim(),countercase:String(a.countercase||'').trim(),source_signal:String(a.source_signal||'').trim()};
    }).filter(a=>a.title&&a.question);
    const dupHits=articles.map(a=>recentDuplicate(a,blockedRecentHistory)).filter(Boolean);
    const rejectedHits=articles.map(a=>rejectedDuplicate(a,rejectedCandidates)).filter(Boolean);
    const publicationHits=articles
      .map(a=>({title:a.title,hits:[...wrongPublicationHit(a,forbiddenPublicationTerms),...foreignCatchmentHit(a,foreignCatchmentTerms)]}))
      .filter(x=>x.hits.length);
    const priorHits=articles.map(a=>exactCurrentConceptDuplicate(a,priorArticlesRaw)).filter(Boolean);
    const publishedHits=articles.map(a=>publishedHistoryDuplicateU17(a,publishedHistory,publication)).filter(Boolean);
    const themeHits=articles.filter(a=>themeEchoU17(a,issuePromise));
    const moduleHits=articles.filter(moduleLikeCandidate);
    const leadReuseHits=articles.filter(a=>String(a.mode||'').toUpperCase()==='CREATE NEW'&&usedLeadNumbers.has(leadNumber(a.source_signal)));
    const badLeadHits=articles.filter(a=>String(a.mode||'').toUpperCase()==='CREATE NEW'&&(!leadNumber(a.source_signal)||!rawSignals.some(s=>s._lead===leadNumber(a.source_signal))));
    if(articles.length!==requestedCount){
      const fallbackOpts={blocked:blockedRecentHistory,rejected:rejectedCandidates,prior:priorArticlesRaw,publishedHistory,publication,issuePromise};
      const safeSignal=safeSignalCandidate(rawSignals.filter(s=>!wrongPublicationHit({title:s.signal,question:s.signal,problem:s.source_title},forbiddenPublicationTerms).length),fallbackOpts);
      if(requestedCount===1&&safeSignal){
        const fallbackArticle=deterministicArticleFromSignal(safeSignal,publication);
        return json(200,{ok:true,batch,label,issue_summary:String(result.issue_summary||'').trim(),articles:[fallbackArticle],modelUsed:response._model_used||model,fallbackUsed:true,deterministicFallback:true,fallbackSource:'empty-planner-saved-signal',fallbackReason:`planner returned ${articles.length} usable articles`});
      }
      return json(502,{ok:false,error:`Planner batch returned ${articles.length} usable articles; expected ${requestedCount}.`});
    }
    if(dupHits.length||rejectedHits.length||publicationHits.length||priorHits.length||publishedHits.length||themeHits.length||moduleHits.length||leadReuseHits.length||badLeadHits.length){
      const fallbackOpts={blocked:blockedRecentHistory,rejected:rejectedCandidates,prior:priorArticlesRaw,publishedHistory,publication,issuePromise};
      const safe=safeDeterministicCandidate(rankedExisting.filter(c=>!wrongPublicationHit({title:c.title,question:c.purpose,problem:c.topic},forbiddenPublicationTerms).length),fallbackOpts);
      if(safe){
        const fallbackArticle=deterministicArticleFromCandidate(safe,publication);
        return json(200,{
          ok:true,batch,label,issue_summary:String(result.issue_summary||'').trim(),
          articles:[fallbackArticle],modelUsed:response._model_used||model,
          fallbackUsed:true,deterministicFallback:true,fallbackSource:'article-library',
          rejectedModelCandidate:articles[0]?.title||'',
          fallbackReason:publicationHits.length?'wrong-publication/geography leakage':themeHits.length?'issue-theme echo':publishedHits.length?'published-history repeat':moduleHits.length?'magazine-module candidate':leadReuseHits.length||badLeadHits.length?'source-lead integrity':priorHits.length?'same-issue duplicate':dupHits.length?'recent-history duplicate':'planning-run duplicate'
        });
      }

      // v3.12h: if the reusable article pool is exhausted, use one distinct saved
      // current/evergreen planning signal as a CREATE NEW brief. The signal is
      // explicitly an idea, not evidence, and must be researched in Step 3.
      const safeSignal=safeSignalCandidate(rawSignals.filter(s=>!wrongPublicationHit({title:s.signal,question:s.signal,problem:s.source_title},forbiddenPublicationTerms).length),fallbackOpts);
      if(safeSignal){
        const fallbackArticle=deterministicArticleFromSignal(safeSignal,publication);
        return json(200,{
          ok:true,batch,label,issue_summary:String(result.issue_summary||'').trim(),
          articles:[fallbackArticle],modelUsed:response._model_used||model,
          fallbackUsed:true,deterministicFallback:true,fallbackSource:'saved-signal',
          rejectedModelCandidate:articles[0]?.title||'',
          fallbackReason:publicationHits.length?'wrong-publication/geography leakage':themeHits.length?'issue-theme echo':publishedHits.length?'published-history repeat':moduleHits.length?'magazine-module candidate':leadReuseHits.length||badLeadHits.length?'source-lead integrity':priorHits.length?'same-issue duplicate':dupHits.length?'recent-history duplicate':'planning-run duplicate'
        });
      }
      return json(409,{ok:false,error:`Planner rejected an invalid Step 1 candidate (duplicate, reused lead, module, or wrong geography) and no distinct unused article or saved-signal candidate remained for decision ${batch}/${totalBatches}.`});
    }
    return json(200,{ok:true,batch,label,issue_summary:String(result.issue_summary||'').trim(),articles,modelUsed:response._model_used||model,fallbackUsed:!!response._planner_fallback_used,deterministicFallback:false});
  }catch(error){
    console.error('plan-issue-batch-failed',{message:error?.message,status:error?.status,details:error?.details});
    return json(Number(error?.status)||500,{ok:false,error:String(error?.message||'Planning batch failed.'),details:error?.details});
  }
};
