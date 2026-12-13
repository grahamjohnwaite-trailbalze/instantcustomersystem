import {createResponse,outputText,parseJsonText} from './_openai.mjs';
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8'}});
const clean=s=>String(s||'').trim();
export default async(request)=>{
  try{
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const d=await request.json().catch(()=>({}));
    const publication=clean(d.publication),issuePromise=clean(d.issuePromise),current=d.currentArticle||{};
    const other=(Array.isArray(d.otherArticles)?d.otherArticles:[]).slice(0,40);
    const signals=(Array.isArray(d.signals)?d.signals:[]).slice(0,8).filter(x=>clean(x?.source_url||x?.url)&&clean(x?.signal));
    if(!publication||!signals.length)return json(400,{ok:false,error:'publication and at least one sourced signal are required'});
    const sourcePack=signals.map((s,i)=>`${i+1}. IDEA: ${clean(s.signal)}\nSOURCE TITLE: ${clean(s.source_title)}\nSOURCE URL: ${clean(s.source_url||s.url)}`).join('\n\n');
    const otherTitles=other.map(x=>`${x.order||''}. ${clean(x.title)} — ${clean(x.core_subject||x.question)}`).join('\n');
    const prompt=`You are replacing ONE rejected Master Article in ${publication}. Do not plan an issue. Do not return alternatives. Choose the strongest genuinely different article supported by one of the fresh sourced signals below.\n\nREJECTED ARTICLE — DO NOT REWRITE OR RELOCATE THIS STORY:\nTitle: ${clean(current.title)}\nQuestion: ${clean(current.question)}\nCore subject: ${clean(current.core_subject)}\nProblem: ${clean(current.problem)}\n\nISSUE THEME:\n${issuePromise}\n\nOTHER ARTICLES ALREADY IN THIS ISSUE — DO NOT DUPLICATE THEM:\n${otherTitles||'None supplied'}\n\nFRESH SOURCED SIGNALS — USE ONE OF THESE ONLY:\n${sourcePack}\n\nRules:\n- Return exactly one permanent Master Article idea, not a poll/module/listing prompt.
- NEVER turn the ISSUE THEME itself into the article. The issue theme is context only. The replacement must have a concrete standalone subject, named situation, decision, place, service, cost, change or event supported by a supplied signal.
- Reject titles/questions that restate or paraphrase the issue theme (for example “What does [issue theme] actually change for someone living here?”).\n- It must be materially different from the rejected article and the other issue articles.\n- Use the publication geography naturally; do not invent local facts.\n- Keep source_url exactly from the chosen signal.\n- Never return a homepage/navigation title. Headline must sound like a real reader-facing article, not a homepage or research note.\n- core_subject must describe the underlying subject cleanly.\n- local_proof must say what specific local evidence/research is needed if not already present in the signal.\n- This is planning only; do not invent quotes, prices or claims.\n\nSTRICT JSON ONLY:\n{"article":{"mode":"CREATE NEW","existing_article_id":"","title":"","question":"","problem":"","hook":"","reader":"","value":"","article_length":"FULL|SHORT","core_subject":"","local_proof":"","evidence":"","life_lane":"Home & Property|Home Improvement & Garden|Money & Household Costs|Family & Children|Health & Wellbeing|Food & Dining|Pets & Animals|Motoring & Transport|Travel, Days Out & Experiences|Leisure, Culture & Entertainment|Community & Local Change|Work, Business & Opportunity|Open","lane":"Authority|Feature Partner|Activation|Community|Editorial|Open","partner_path":"","cta_type":"None|Reply|Comment|Save|Nominate|Button|Ask Expert|Booking|Directory","cta_text":"","stance":"PRACTICAL|NEUTRAL|CHALLENGE|CONTRARIAN|DEBATE|UNFILTERED","why_now":"","countercase":"","source_signal":"","source_url":""}}`;
    const resp=await createResponse({input:prompt,useWeb:false,timeoutMs:50000});
    const parsed=parseJsonText(outputText(resp));
    const article=parsed?.article||parsed?.articles?.[0];
    if(!article||!clean(article.title))return json(422,{ok:false,error:'No replacement article returned'});
    const allowed=new Set(signals.map(s=>clean(s.source_url||s.url)));
    const chosenUrl=clean(article.source_url);
    if(!allowed.has(chosenUrl))return json(422,{ok:false,error:'Replacement did not preserve one of the supplied source URLs'});
    article.source_signal=article.source_signal||`Fresh sourced replacement | ${chosenUrl}`;
    return json(200,{ok:true,article});
  }catch(err){return json(err?.status||500,{ok:false,error:String(err?.message||err)});}
};
