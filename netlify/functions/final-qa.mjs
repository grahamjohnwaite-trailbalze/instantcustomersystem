import {createResponse,outputText,parseJsonText,listAccessibleModels} from './_openai.mjs';
import {deterministicComponentQualityAssessment} from './_editorial-quality.mjs';
import {authoritativeRoleCounts,deterministicNewsletterIntegrityFindings,sanitizeModelFindings} from './_newsletter-qa-integrity-core.mjs';

const json=(status,body)=>new Response(JSON.stringify(body),{
  status,
  headers:{'content-type':'application/json; charset=utf-8'}
});

export default async(request)=>{
  try{
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const data=await request.json().catch(()=>({}));
    const blocks=Array.isArray(data.blocks)?data.blocks:[];
    if(!blocks.length)return json(400,{ok:false,error:'blocks are required.'});

    // Keep the whole-issue check inside the hosting response window. Final QA is an
    // editorial comparison pass, not a second full article review, so it needs enough
    // text to identify angle/voice/repetition without resending every long article in full.
    const clip=(value,limit)=>{const text=String(value||'').trim();return text.length<=limit?text:`${text.slice(0,Math.max(0,limit-180))}\n…[middle omitted for whole-issue QA]…\n${text.slice(-160)}`};
    const compact=blocks.map(b=>{
      const isArticle=String(b.kind||'').toLowerCase()==='article'||!!b.articleMeta;
      const meta=b.articleMeta&&typeof b.articleMeta==='object'?b.articleMeta:null;
      return {
        order:b.order,uid:b.uid,kind:b.kind,type:b.type,title:clip(b.title,220),purpose:clip(b.purpose,260),
        content:clip(b.content,isArticle?760:620),partner:clip(b.partner,160),cta:clip(b.cta,180),button:clip(b.button,180),url:b.url,
        articleMeta:meta?{
          title:clip(meta.title||meta.articleTitle,180),subhead:clip(meta.subhead,220),newsletterHeadline:clip(meta.newsletterHeadline,180),cta:clip(meta.cta,140)
        }:null
      };
    });

    const deterministicQuality=[];
    // v1.19.26: deterministic quality uses full block text; clipping is model-prompt transport only.
    for(const b of blocks){
      const isSupporting=String(b.kind||'').toLowerCase()!=='article' && !b.articleMeta;
      if(!isSupporting)continue;
      const q=deterministicComponentQualityAssessment({title:b.title,content:b.content});
      if(!q.pass){
        deterministicQuality.push({severity:'FIX',code:'COMPONENT_NOT_WORTH_READING',message:`${b.title||'Supporting component'} needs a stronger reader payoff: ${q.reasons.join(' ')}`,blocks:[b.uid].filter(Boolean),safeFix:true});
      }
      const readerText=[b.title,b.content,b.cta,b.button].filter(Boolean).join(' ');
      if(/verification placeholder|verify (?:on|the|before|with)|exact prices?\/terms? not stated|price (?:was|is) not stated|from Article \d+|source we used|proof (?:needed|missing)|\bTBC\b|\bTODO\b/i.test(readerText)){
        deterministicQuality.push({severity:'FIX',code:'UNRESOLVED_VERIFICATION_NOTE',message:`${b.title||'Supporting component'} contains an unresolved verification/source-gap note that must not reach readers.`,blocks:[b.uid].filter(Boolean),safeFix:true});
      }
      if(/^(?:feature partner|sponsor \/ expert block|partner activation|commercial slot)$/i.test(String(b.cta||b.button||'').trim())){
        deterministicQuality.push({severity:'FIX',code:'INTERNAL_CTA_LABEL',message:`${b.title||'Supporting component'} exposes an internal commercial label as its reader CTA. Replace it with a genuine reader action or no CTA.`,blocks:[b.uid].filter(Boolean),safeFix:true});
      }
    }

    const profile=data.profile&&typeof data.profile==='object'?data.profile:{};
    const sectionRange=Array.isArray(profile.targetSections)?profile.targetSections:[12,30];
    const masterRange=Array.isArray(profile.targetMasters)?profile.targetMasters:[5,10];
    const profileName=profile.name||'Local publication';
    const voice=profile.voice||'Research deeply, write simply, sound like normal people talk. Specific local proof with publication-appropriate flavour.';
    const roleCounts=authoritativeRoleCounts(compact);
    // Deterministic overlap checks must use the full reader-facing blocks. The clipped copy below is only for the model prompt.
    // Clipping can remove the exact evidence that proves a support block repeats a Master, so it must never weaken machine blockers.
    const deterministicIntegrity=deterministicNewsletterIntegrityFindings(blocks,{targetSections:sectionRange,targetMasters:masterRange});

    const prompt=`You are the final whole-issue editorial QA editor for a UK local newsletter. This is a FAST editorial comparison pass, not a fresh fact-check and not a rewrite.

PUBLICATION: ${data.publication||''}
PROFILE: ${profileName}
NORMAL SECTION RANGE: ${sectionRange[0]}-${sectionRange[1]}
NORMAL MASTER RANGE: ${masterRange[0]}-${masterRange[1]}
AUTHORITATIVE ROLE COUNTS: ${roleCounts.masters} Master Articles · ${roleCounts.supporting} supporting components · ${roleCounts.total} reader-facing blocks.
ROLE AUTHORITY: kind=article/articleMeta means Master Article. Every other block is a supporting component. Never infer a role from order, length, title or tone. Never report a different Master count from the authoritative count above.
VOICE: ${voice}
ISSUE PROMISE: ${data.issuePromise||''}

Check only meaningful whole-issue problems visible from the supplied running order:
- semantic repetition/overlap between Master Articles and supporting components;
- a supporting block that merely restates a nearby Master or adds no new discovery/action/payoff;
- Feature Article duplication of a Master (hard FIX code FEATURE_DISTINCTIVENESS);
- obvious internal/editorial/commercial labels leaking into reader-facing copy;
- obvious entity identity conflict between a Master and its articleMeta (hard FIX code ENTITY_IDENTITY_MISMATCH);
- wrong Trail Blaze family language (hard FIX code WRONG_FAMILY_LANGUAGE);
- supporting copy that plainly does not earn its place (hard FIX code COMPONENT_NOT_WORTH_READING, safeFix true);
- repeated engagement asks, venue overexposure, theme concentration, flat rhythm or near-identical reader jobs (WARNING);
- repeated polished/template constructions or AI-ish voice across the issue (WARNING);
- weak localisation when a local subject reasonably allows named proof (WARNING);
- architecture outside the ACTIVE PROFILE ranges above (WARNING unless reader-facing copy is actually broken).

Rules:
- Do not fact-check Master Articles here and do not demand web citations.
- Direct first-party partner information is allowed when attributed.
- Do not invent Spotlight rules for another profile.
- Do not flag an excerpt as truncated unless the supplied reader-facing content visibly ends mid-word/mid-sentence.
- Editorial judgement in this model pass is advisory. Return WARNING for repetition, overlap, voice, balance, rhythm, prompts, concentration and component usefulness. Machine hard blockers are enforced separately by deterministic checks.
- safeFix=true only when every affected block is a supporting component that can be regenerated without changing a Master, factual commitment, named partner or commercial commitment.
- Be concise. Return at most 8 findings. Prefer one finding per real problem; do not restate the same issue several ways.
- Decide from the supplied summaries quickly. Do not reason through each block line-by-line and do not rewrite copy.

Return strict JSON only:
{"findings":[{"severity":"FIX|WARNING","code":"SHORT_CODE","message":"specific concise finding","blocks":["uid"],"safeFix":true|false}]}
If nothing meaningful is wrong return {"findings":[]}.

RUNNING ORDER (article bodies are intentionally clipped for this whole-issue pass):
${JSON.stringify(compact)}`;

    // Final newsletter QA is a short comparison task. Use a fast text model rather
    // than the production/article model so the request reliably finishes inside the
    // serverless response window. The browser sends attempt=1 then attempt=2 on its
    // automatic retry; the retry deliberately prefers a different fast model.
    const attempt=Math.max(1,Number(data.attempt)||1);
    const visible=await listAccessibleModels().catch(()=>[]);
    const fastOrder=attempt>1
      ? ['gpt-4o-mini','gpt-4.1-mini','gpt-5.6-luna']
      : ['gpt-4.1-mini','gpt-4o-mini','gpt-5.6-luna'];
    const fastModel=fastOrder.find(m=>visible.includes(m)) || process.env.OPENAI_QA_MODEL || 'gpt-5.6-luna';

    const response=await createResponse({
      input:prompt,
      useWeb:false,
      model:fastModel,
      timeoutMs:16000,
      textFormat:{
        type:'json_schema',
        name:'final_newsletter_qa',
        strict:true,
        schema:{
          type:'object',additionalProperties:false,
          properties:{findings:{type:'array',maxItems:8,items:{
            type:'object',additionalProperties:false,
            properties:{
              severity:{type:'string',enum:['FIX','WARNING']},
              code:{type:'string'},message:{type:'string'},
              blocks:{type:'array',items:{type:'string'}},safeFix:{type:'boolean'}
            },
            required:['severity','code','message','blocks','safeFix']
          }}},required:['findings']
        }
      }
    });
    const parsed=parseJsonText(outputText(response));
    const raw=Array.isArray(parsed?.findings)?parsed.findings.filter(f=>f&&['FIX','WARNING','PASS'].includes(f.severity)):[];

    // v3.17.3 hard-fix discipline: whole-issue editorial repetition/voice/balance concerns
    // are warnings. Do not let the AI promote them into publish blockers and cause repair churn.
    const permittedHardFix=f=>{
      const blob=`${f?.code||''} ${f?.message||''}`.toLowerCase();
      if(/internal|commercial|sponsor(?:ship)? (?:note|rate|amount)|pricing|editor-facing|production note/.test(blob))return true;
      if(/mid[- ]?(?:sentence|word)|truncat|incomplete reader-facing|missing continuation/.test(blob))return true;
      if(/partner tip/.test(blob)&&/(no named partner|no partner|unnamed partner)/.test(blob))return true;
      if(/entity_identity_mismatch|entity identity mismatch|different (?:venue|business|development|person|story)|title.*(?:seo|slug|body).*(?:conflict|contradict|different)/.test(blob))return true;
      if(/wrong_family_language|wrong family|family leakage|tell spotlight/.test(blob))return true;
      if(/feature_distinctiveness|feature distinctiveness|feature article.*(?:repeat|duplicate|shorten)|repeats.*master article|same evidence.*master/.test(blob))return true;
      if(/component_not_worth_reading|component not worth reading|supporting (?:component|block).*(?:filler|generic|does not earn|not worth)/.test(blob))return true;
      if(/unresolved_verification_note|verification placeholder|source-gap note|verify before/.test(blob))return true;
      return false;
    };
    const supportIds=new Set(compact.filter(b=>String(b.kind||'').toLowerCase()!=='article'&&!b.articleMeta).map(b=>String(b.uid||'')));
    // v1.18.1 machine-stability rule: model judgement is advisory only.
    // Automatic mutation may be triggered only by deterministic checks computed above.
    // This prevents probabilistic whole-issue QA from changing 2 FIX into 4 FIX after a
    // repair and repeatedly removing otherwise usable supporting blocks.
    const sanitizedRaw=sanitizeModelFindings(raw,compact,{targetSections:sectionRange,targetMasters:masterRange});
    const modelFindings=sanitizedRaw.map(f=>({
      ...f,
      severity:'WARNING',
      safeFix:false
    }));
    const findings=[...deterministicQuality,...deterministicIntegrity,...modelFindings];
    return json(200,{ok:true,findings});
  }catch(error){
    console.error('final-qa-failed',{message:error?.message,status:error?.status,details:error?.details});
    return json(Number(error?.status)||500,{ok:false,error:String(error?.message||'Final QA failed.'),details:error?.details});
  }
};
