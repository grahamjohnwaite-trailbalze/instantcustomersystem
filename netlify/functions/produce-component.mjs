import {createResponse,outputText} from './_openai.mjs';
import {editorialQualityAssessment} from './_editorial-quality.mjs';

const json=(status,body)=>new Response(JSON.stringify(body),{
  status,
  headers:{'content-type':'application/json; charset=utf-8'}
});

export default async(request)=>{
  try{
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const data=await request.json().catch(()=>({}));
    const prompt=String(data.prompt||'').trim();
    if(!prompt)return json(400,{ok:false,error:'prompt is required.'});

    const model=String(data.model||process.env.OPENAI_COMPONENT_MODEL||process.env.OPENAI_PRODUCTION_MODEL||'gpt-5.6-luna').trim();
    let response=await createResponse({
      input:prompt,
      useWeb:false,
      model,
      timeoutMs:65000
    });
    let text=outputText(response).trim();
    if(!text)return json(502,{ok:false,error:'The model returned no component copy.'});

    const isReaderComponent=/supporting component|supporting block|partner-presence block|newsletter component|short supporting/i.test(prompt);
    if(isReaderComponent){
      const quality=editorialQualityAssessment({content:text},'component');
      const polishPrompt=`You are the final human editor for one short UK newsletter component.\n\nORIGINAL PRODUCTION INSTRUCTION:\n${prompt.slice(0,9000)}\n\nDRAFT COPY:\n${text}\n\nFINAL EDIT RULES:\n- Return ONLY the finished reader-facing copy. No notes, labels, explanation or QA commentary.\n- Make the first line sound like something a normal person would actually say or recognise.\n- The block must earn its slot with a useful discovery, laugh, concrete action, tempting recommendation, vivid detail, strong opinion or genuinely good question. A category tick-box is not enough.\n- Remove lifestyle-magazine filler, fake-clever metaphors and AI phrases. Do not use quietly, silently, sensible, 'the admin is waiting', 'wardrobe peace treaty', 'that matters because' or 'the question is'.\n- Keep facts and partner boundaries exactly within the original instruction. Do not invent anything.\n- Keep it concise. If the draft is already strong, improve lightly rather than rewriting for the sake of it.\n\nQUALITY ISSUES DETECTED: ${quality.reasons.join('; ')||'Run the human-voice and reader-payoff check even though no deterministic phrase rule fired.'}`;
      const polished=await createResponse({input:polishPrompt,useWeb:false,model,timeoutMs:65000});
      const polishedText=outputText(polished).trim();
      if(polishedText){text=polishedText;response=polished;}
    }

    const finalQuality=isReaderComponent?editorialQualityAssessment({content:text},'component'):{pass:true,reasons:[]};
    if(!finalQuality.pass)return json(422,{ok:false,error:'Supporting component failed the worth-reading gate.',details:finalQuality.reasons,text});
    return json(200,{ok:true,text,modelUsed:response._model_used||model,qualityGate:isReaderComponent?'passed':'not-applicable'});
  }catch(error){
    console.error('produce-component-failed',{message:error?.message,status:error?.status,details:error?.details});
    return json(Number(error?.status)||500,{
      ok:false,
      error:String(error?.message||'Supporting component production failed.'),
      details:error?.details
    });
  }
};
