import {createResponse,outputText,parseJsonText} from './_openai.mjs';
import {json,publicError,readJson} from './_airtable.mjs';
import {editorialQualityAssessment,deterministicComponentQualityAssessment} from './_editorial-quality.mjs';
import {deterministicNewsletterIntegrityFindings} from './_newsletter-qa-integrity-core.mjs';

const safe=v=>String(v??'').trim();

function familyVoice(publication=''){
  const p=String(publication||'').toLowerCase();
  if(p.includes('taste trail'))return 'Taste Trail: discovery first. Make the reader picture the outing and think “Fancy this?”. Warm, sociable, specific; less verdict/review language, more plans, people, atmosphere and little details worth knowing.';
  if(p.includes('pet insider'))return 'Pet Insider: warm, calm, knowledgeable and conversational; explain as a trusted owner/expert would face-to-face.';
  if(p.includes('home seller')||p.includes('property')||p.includes('money')||p.includes('mortgage'))return 'Money/property: normal spoken English, pounds-and-pence consequences early, jargon explained once, no brochure or textbook voice.';
  if(p.includes('business pulse'))return 'Business: one business owner explaining the change to another; concrete implications, no corporate filler.';
  return 'Spotlight: informed local conversation — specific, human, sometimes funny or challenging where earned, never press-release prose.';
}

function promptFor(body){
  const c=body.component||{};
  const partner=c.hasPartner?`\nPARTNER CONTEXT\nPartner: ${safe(c.partner)||'[not yet named]'}\nRole/category: ${safe(c.partnerRole)||'[not yet set]'}\nPartner CTA: ${safe(c.partnerCta)}\nPartner URL: ${safe(c.partnerUrl)}\nThe partner helps answer or support the reader need. Do not turn the component into an advert unless the component type is PARTNER FEATURE.`:'\nPARTNER CONTEXT\nNo partner is attached. Do not introduce one.';
  return `You are the production editor inside Trail Blaze's Issue Canvas. Generate ONE finished newsletter component ready to paste into Letterman.

PUBLICATION CONTEXT
Publication: ${safe(body.publication)}
Issue number: ${safe(body.issueNumber)}
Send date: ${safe(body.sendDate)}
Issue promise/theme: ${safe(body.theme)}
Voice profile: ${familyVoice(body.publication)}

COMPONENT
Type: ${safe(c.type)}
Working title: ${safe(c.title)}
Reader job/purpose: ${safe(c.purpose)}
Local proof/source available: ${safe(c.proof)}
Final-QA repair instruction (if present): ${safe(c.repairInstruction)}
Primary CTA: ${safe(c.cta)}
${partner}

NEIGHBOURING BLOCKS IN RUNNING ORDER
${JSON.stringify(body.neighbours||[],null,2)}

SUPPORT EVIDENCE POOL — READY ARTICLES NOT CHOSEN AS MAIN ARTICLES
${JSON.stringify(body.availableArticles||[],null,2)}

MAIN ARTICLES ALREADY USED IN THIS NEWSLETTER — TOPICS TO AVOID REPEATING
${JSON.stringify(body.mainArticles||[],null,2)}

SURVIVING SUPPORTING COMPONENTS — DO NOT REPEAT THEIR READER JOB
${JSON.stringify(body.existingComponents||[],null,2)}

RULES
- UK English. Research deeply, write simply, sound like normal people talk. Human, lively and specific; no generic AI filler.
- SLOT MUST BE EARNED: do not write a block merely because a category is missing. It must give the reader at least one of these: a useful discovery, a laugh, a strong/interesting opinion, a concrete action, a tempting recommendation, a vivid local detail or a genuinely good question. If the working idea cannot do that, change the angle while staying inside the component type and available evidence.
- HUMAN SITUATION FIRST: start from something the reader recognises from real life, not from a lifestyle-magazine theme sentence.
- NO FLUFF TEST: if the block could be deleted without the reader losing anything memorable, useful or entertaining, rewrite it.
- NO FAKE-CLEVER PHRASES: do not use polished metaphors or lines nobody would actually say just to sound witty. Humour should come from a recognisable situation.
- DO NOT write internal editorial commentary such as 'that is the tone we need', 'why should a normal reader care?', QA notes, production notes or instructions to the operator.
- Read it as spoken copy. If it sounds like a review template, press release, report, brochure or polished AI summary, loosen it. Explain; do not perform expertise.
- Prefer concrete details and natural observations over “strong option”, “our verdict”, “worth considering”, “the evidence suggests”, “on balance”, “key”, “meaningful”, “practical” or “straightforward”.
- Respect the named publication and its geography/niche. Do not merely swap place names.
- This is a newsletter component, not a 650-word master article. Usually 45-180 words unless the type genuinely needs less.
- Make it flow naturally beside the neighbouring blocks and avoid repeating their job or hook.
- WHOLE-ISSUE DISTINCTNESS: compare against SURVIVING SUPPORTING COMPONENTS as well as the Master Articles. A refill or repair component must add a different reader job, subject and primary action from every surviving support block.
- EVIDENCE ROUTING: factual supporting components should preferentially use the SUPPORT EVIDENCE POOL, which contains READY article research not selected as a main article. MAIN ARTICLES ALREADY USED are there to tell you what not to repeat. Do not turn a selected main article into a shorter version of itself. If no support evidence fits the requested component type, choose a low-claim interaction/observation that needs no invented local fact, or return Fix Required rather than fabricating evidence.
- COMPONENT VARIETY: a supporting block must do a materially different reader job from nearby Master Articles. Do not simply shorten or restate the same venue, product, price, address, offer or conclusion. Prefer a different supported fact, use-case, comparison, action, observation or interaction.
- OPENING VARIETY: do not begin with 'You know when...'. Across an issue, vary openings between a direct local fact, a short scenario, a number, a question, a comparison, an instruction or an observation. Avoid repeated review-template phrases such as 'This is the one...', 'So which one should you choose?' and 'check before setting off'.
- CTA VARIETY: do not repeatedly ask readers to send a venue, dish, favourite or personal pick. Rotate reader jobs: vote, save, compare, try, share, reply, nominate, check, forward, choose, or simply end without a CTA when none is needed.
- If a Final-QA repair instruction is supplied, solve that exact issue while staying inside supported facts. Do not mention the repair instruction in reader-facing copy.
- DUPLICATION REPAIR: when Final QA says this component repeats/overlaps another block, do NOT preserve the original subject merely because it appears in the working title. Change the title and reader job as needed within the same component type. Choose a materially different supported fact, venue, use-case or interaction from the available article evidence, and do not reuse the venue/product/detail named in the duplication finding.
- INTERNAL CTA REPAIR: never output operator/commercial labels such as 'Feature partner', 'Sponsor / Expert Block', 'Partner activation' or 'Commercial slot' as reader-facing CTA/button text. Use a real reader action supported by the copy, or leave CTA/button blank.
- Use the issue theme as context, not as a phrase to mechanically repeat.
- Never invent facts, businesses, quotes, prices, dates, reader consensus or local proof.
- If proof is missing for a factual claim, change the angle or omit the claim. NEVER print verification placeholders, TODO/TBC notes, 'verify before you go', 'price not stated', 'from Article 7', 'source we used', or any other source-gap/editorial note to the reader.
- One primary action/button maximum.
- Local Proof / Source is internal evidence guidance, not a mandatory printed footer.
- POLL: give one sharp question and 3-4 meaningful answer options.
- QUIZ: give a specific question and a clearly marked verified-answer placeholder if the answer is not supported.
- Q&A: ask a real reader question and give a useful answer bounded by available evidence.
- OPENING NOTE: set up this exact issue in 2-4 short paragraphs without cliché.
- CLOSING QUESTION: end on one specific question worth answering. Do not force a question if the component already has a complete natural ending.
- READER RECOMMENDATION: ask for a named recommendation plus a reason/useful detail.
- FACEBOOK DISCUSSION: create a standalone stop-and-comment prompt connected to the issue.
- PARTNER FEATURE: useful content first, partner second; no empty promotional claims.

Return ONLY JSON:
{"title":"","content":"","cta":"","button":"","quality_scores":{"hook":0,"human_voice":0,"reader_payoff":0,"memorability":0},"qa_result":"Pass or Fix Required","exception":""}
Score each quality field 1-10. Be demanding. If any quality score is below 8, rewrite the component before returning JSON. A category tick-box is not a reason to publish filler.`;
}


export function componentDistinctnessFindings(result={},body={}){
  const candidate={uid:'candidate',kind:'component',type:safe(body?.component?.type)||'Component',title:safe(result.title)||safe(body?.component?.title),purpose:safe(body?.component?.purpose),content:safe(result.content),cta:safe(result.cta)||safe(result.button),button:safe(result.button)||safe(result.cta)};
  // v1.19.26: use the exact same full reader-facing comparison universe/schema as Final QA.
  const canonical=(Array.isArray(body.comparisonBlocks)?body.comparisonBlocks:[]).map((b,i)=>({
    order:b?.order??i+1,uid:safe(b?.uid)||`existing-${i+1}`,kind:safe(b?.kind)||'component',type:safe(b?.type)||'Component',
    title:safe(b?.title),purpose:safe(b?.purpose),content:safe(b?.content),partner:safe(b?.partner),cta:safe(b?.cta),button:safe(b?.button),url:safe(b?.url),
    articleMeta:b?.articleMeta&&typeof b.articleMeta==='object'?b.articleMeta:null
  }));
  let existing=canonical;
  if(!existing.length){
    const masters=(Array.isArray(body.availableArticles)?body.availableArticles:[]).map((a,i)=>({uid:`master-${i+1}`,kind:'article',type:'Master Article',title:safe(a?.title),purpose:safe(a?.subhead)||safe(a?.summary),content:safe(a?.body)||safe(a?.summary)||safe(a?.teaser),cta:safe(a?.cta),button:safe(a?.cta),articleMeta:{title:safe(a?.title)}}));
    const supports=(Array.isArray(body.existingComponents)?body.existingComponents:[]).map((c,i)=>({uid:`support-${i+1}`,kind:'component',type:safe(c?.type)||'Component',title:safe(c?.title),purpose:safe(c?.purpose),content:safe(c?.copy),cta:safe(c?.cta),button:safe(c?.cta)}));
    existing=[...masters,...supports];
  }
  const findings=deterministicNewsletterIntegrityFindings([...existing,candidate],{targetSections:[0,999],targetMasters:[0,999]});
  return findings.filter(f=>f?.severity==='FIX'&&Array.isArray(f.blocks)&&f.blocks.includes('candidate')&&/SUPPORTING_(?:MASTER|COMPONENT)_DUPLICATION/.test(String(f.code||'')));
}

function unresolvedReaderNote(result={}){
  const text=[result.title,result.content,result.cta,result.button].filter(Boolean).join(' ');
  const hit=/verification placeholder|verify (?:on|the|before|with)|exact prices?\/terms? not stated|price (?:was|is) not stated|from Article \d+|source we used|proof (?:needed|missing)|\bTBC\b|\bTODO\b/i.test(text);
  if(hit)return 'Reader-facing copy contains an unresolved verification/source-gap note.';
  const cta=String(result.cta||result.button||'').trim();
  if(/^(?:feature partner|sponsor \/ expert block|partner activation|commercial slot)$/i.test(cta))return 'Reader-facing CTA exposes an internal commercial label.';
  return '';
}

export function normalizeFailureMemory(items=[]){
  return (Array.isArray(items)?items:[]).map(x=>String(x||'').trim()).filter(Boolean).slice(-6).map(x=>x.slice(0,1200));
}

function recoveryInstruction(memory=[],attempt=1){
  if(!memory.length&&attempt<=1)return '';
  return `\n\nBOUNDED COMPONENT RECOVERY — ATTEMPT ${attempt} OF 5\nThe component has already failed one or more deterministic checks. Treat every item below as a FORBIDDEN repeat, not as inspiration.\n${memory.map((m,i)=>`${i+1}. ${m}`).join('\n')}\n\nRECOVERY RULES\n- If any prior failure was overlap/duplication, abandon that subject, venue, price, hook and reader job completely. Do not paraphrase it.\n- Pick a different supported detail or interaction from SUPPORT EVIDENCE POOL — READY ARTICLES NOT CHOSEN AS MAIN ARTICLES.\n- If the failure was AI-ish/default wording, avoid the rejected opening and sentence pattern entirely.\n- Do not return to any rejected subject later in this run.\n- Keep the component type, factual boundaries and one-action rule.\n- This is a bounded recovery. Make the attempt materially different rather than cosmetically different.\n\nDETERMINISTIC DISTINCTNESS REPAIR is mandatory whenever an overlap finding appears.`;
}

function diagnosticFailure(result,quality,deterministicQuality,unresolved,distinctness){
  const reasons=[...quality.reasons,...deterministicQuality.reasons,unresolved,...distinctness.map(f=>f.message)].filter(Boolean);
  const title=safe(result?.title)||'[untitled]';
  const content=safe(result?.content).replace(/\s+/g,' ').slice(0,420);
  return `${reasons.join(' | ')||'Component did not pass.'} REJECTED SUBJECT/DRAFT: ${title}${content?` — ${content}`:''}`.slice(0,1200);
}

export default async(request)=>{
  if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
  try{
    const body=await readJson(request);
    const basePrompt=promptFor(body);
    const memory=normalizeFailureMemory(body.failureMemory);
    let response=null,result={},quality={pass:false,reasons:[]},deterministicQuality={pass:false,reasons:[]},unresolved='',distinctness=[];
    // v1.19.31: one model attempt per HTTP request. Netlify/proxy idle limits must never
    // sit in front of a five-attempt model loop. The browser owns the bounded sequence and
    // sends failure memory back on the next short request.
    const attempt=Math.max(1,Math.min(5,Number(body.recoveryAttempt)||1));
    const input=basePrompt+recoveryInstruction(memory,attempt);
    const componentModel=String(process.env.OPENAI_COMPONENT_MODEL||process.env.OPENAI_PRODUCTION_MODEL||'gpt-5.6-luna').trim();
    response=await createResponse({input,useWeb:false,model:componentModel,timeoutMs:22000});
    result=parseJsonText(outputText(response));
    quality=editorialQualityAssessment(result,'component');
    deterministicQuality=deterministicComponentQualityAssessment(result);
    unresolved=unresolvedReaderNote(result);
    distinctness=quality.pass&&deterministicQuality.pass&&!unresolved?componentDistinctnessFindings(result,body):[];
    const passes=quality.pass&&deterministicQuality.pass&&!unresolved&&!distinctness.length;
    const modelSaysPass=(safe(result.qa_result)||'Pass').toLowerCase()==='pass';
    if(passes&&modelSaysPass){
      return json(200,{ok:true,title:safe(result.title),content:safe(result.content),cta:safe(result.cta),button:safe(result.button),quality_scores:result.quality_scores||{},qa_result:'Pass',exception:safe(result.exception),distinctness_findings:[],model_used:response._model_used||'',recovery_attempts:attempt-1});
    }
    const failure=diagnosticFailure(result,quality,deterministicQuality,unresolved,distinctness);
    memory.push(failure);
    while(memory.length>6)memory.shift();
    const distinctnessMessage=distinctness.map(f=>f.message).join(' | ');
    const exception=[safe(result.exception),...quality.reasons,...deterministicQuality.reasons,unresolved,distinctnessMessage,attempt>=5?'Bounded component recovery exhausted after 5 materially different attempts.':'Component needs another materially different bounded attempt.'].filter(Boolean).join(' | ');
    return json(200,{ok:true,title:safe(result.title),content:safe(result.content),cta:safe(result.cta),button:safe(result.button),quality_scores:result.quality_scores||{},qa_result:'Fix Required',exception,distinctness_findings:distinctness,model_used:response?response._model_used||'':'',recovery_attempts:attempt-1,failure_memory:memory,can_retry:attempt<5});
  }catch(error){return publicError(error,'component-generator')}
}
