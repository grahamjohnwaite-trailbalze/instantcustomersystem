const API_ROOT='https://api.openai.com/v1';

function env(name,{required=true,fallback}={}){
  const value=process.env[name]||fallback;
  if(required&&!value)throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function cleanUrl(value){
  try{
    const url=new URL(String(value||'').trim());
    for(const key of [...url.searchParams.keys()]){
      if(/^utm_/i.test(key)||['gclid','fbclid','mc_cid','mc_eid'].includes(key))url.searchParams.delete(key);
    }
    url.hash='';
    return url.toString();
  }catch{return ''}
}

async function openAIRequest(path,{method='GET',body,timeoutMs=90000}={}){
  const apiKey=env('OPENAI_API_KEY');
  const controller=new AbortController();
  const limit=Math.max(5000,Number(timeoutMs)||90000);
  const requestPromise=(async()=>{
    const response=await fetch(`${API_ROOT}${path}`,{
      method,
      headers:{authorization:`Bearer ${apiKey}`,'content-type':'application/json'},
      body:body?JSON.stringify(body):undefined,
      signal:controller.signal
    });
    const text=await response.text();
    let payload;try{payload=text?JSON.parse(text):{}}catch{payload={raw:text}}
    return {response,payload};
  })();

  let timer;
  const deadline=new Promise((_,reject)=>{
    timer=setTimeout(()=>{
      try{controller.abort()}catch{}
      const e=new Error(`OpenAI request timed out after ${Math.round(limit/1000)} seconds`);
      e.status=408;
      e.code='OPENAI_TIMEOUT';
      reject(e);
    },limit);
  });

  try{
    return await Promise.race([requestPromise,deadline]);
  }catch(err){
    if(err?.code==='OPENAI_TIMEOUT'||err?.name==='AbortError'||/timed out|abort/i.test(String(err?.message||''))){
      const e=new Error(`OpenAI request timed out after ${Math.round(limit/1000)} seconds`);
      e.status=408;
      e.code='OPENAI_TIMEOUT';
      throw e;
    }
    throw err;
  }finally{
    clearTimeout(timer);
  }
}

export async function listAccessibleModels(){
  const {response,payload}=await openAIRequest('/models');
  if(!response.ok){
    const message=payload?.error?.message||`OpenAI model-list request failed (${response.status})`;
    const error=new Error(message);error.status=response.status;error.details=payload;throw error;
  }
  return (payload.data||[]).map(x=>x.id).filter(Boolean).sort();
}

function unique(values){return values.filter((v,i,a)=>v&&a.indexOf(v)===i)}

function preferredModels(available=[],useWeb=false){
  const configured=String(process.env.OPENAI_MODEL||'').trim();
  const visible=new Set(available);

  // A successful plain-text request does not prove that the same model can use
  // hosted web search. For research requests, try models documented for the
  // Responses API web_search tool before any configured legacy model.
  const preferences=useWeb
    ? ['gpt-5.6-luna','gpt-5.6-terra','gpt-5.6','gpt-4.1-mini','gpt-4.1',configured]
    : [configured,'gpt-5.6-luna','gpt-5.6-terra','gpt-5.6','gpt-4.1-mini','gpt-4.1','gpt-4o-mini','gpt-4o'];

  const matched=unique(preferences).filter(model=>visible.has(model));
  const additional=available.filter(model=>{
    if(matched.includes(model))return false;
    if(/audio|realtime|transcribe|tts|search-preview|image|embedding|moderation/i.test(model))return false;
    return useWeb
      ? /^(?:gpt-5(?:\.|-|$)|gpt-4\.1(?:-|$)|o[34](?:-|$))/.test(model)
      : /^(?:gpt-5(?:\.|-|$)|gpt-4\.1(?:-|$)|gpt-4o(?:-|$)|o[34](?:-|$))/.test(model);
  });
  return unique([...matched,...additional]).slice(0,12);
}

async function requestModel({model,input,useWeb,timeoutMs,textFormat}){
  const body={model,input};
  if(textFormat)body.text={format:textFormat};
  if(useWeb)body.tools=[{type:'web_search'}];
  return openAIRequest('/responses',{method:'POST',body,timeoutMs:timeoutMs|| (useWeb?60000:60000)});
}


export function isConcreteModelId(value=''){
  const v=String(value||'').trim();
  // Internal strategy/collector labels such as FAST-EVIDENCE-RSS-v1 and
  // LOCAL-BUSINESS-DISCOVERY-v1 are not OpenAI model ids. Only concrete
  // API model families may be pinned into a request.
  return /^(?:gpt-|o\d(?:-|$))/i.test(v);
}

export function resolveConfiguredModel(value=''){
  const requested=String(value||'').trim();
  if(isConcreteModelId(requested))return requested;
  const configured=[process.env.OPENAI_RESEARCH_MODEL,process.env.OPENAI_PRODUCTION_MODEL,process.env.OPENAI_MODEL,'gpt-5.6-luna']
    .map(v=>String(v||'').trim())
    .find(isConcreteModelId);
  return configured||'';
}

export async function createJsonResponse({input,useWeb=false,model='',timeoutMs=60000,repairTimeoutMs=22000}={}){
  const resolvedModel=resolveConfiguredModel(model);
  const first=await createResponse({input,useWeb,model:resolvedModel,timeoutMs});
  const raw=outputText(first);
  try{
    return {data:parseJsonText(raw),response:first,repaired:false,model:first._model_used||resolvedModel};
  }catch(error){
    if(error?.code!=='INVALID_MODEL_JSON')throw error;
    const repairPrompt=`Repair the following model output into valid JSON only. Preserve the original meaning and keys. Do not add facts, explanations or markdown. If the text was truncated, close the structure conservatively without inventing missing evidence.\n\nBROKEN OUTPUT\n${raw}`;
    const repaired=await createResponse({input:repairPrompt,useWeb:false,model:first._model_used||resolvedModel,timeoutMs:repairTimeoutMs});
    const repairedRaw=outputText(repaired);
    try{
      return {data:parseJsonText(repairedRaw),response:first,repairResponse:repaired,repaired:true,model:repaired._model_used||first._model_used||resolvedModel};
    }catch(repairError){
      const e=new Error(`Structured model output remained invalid after one repair attempt: ${String(repairError?.message||repairError)}`);
      e.code='INVALID_MODEL_JSON_AFTER_REPAIR';
      e.cause=repairError;
      throw e;
    }
  }
}

async function createResponseInner({input,useWeb=false,model='',timeoutMs,textFormat}={}){
  // Production can pin a model that has already succeeded earlier in the same
  // article run. This avoids a second /models lookup and model-shopping loop
  // during the writer stage.
  const requestedModel=String(model||'').trim();
  const pinnedModel=isConcreteModelId(requestedModel)?requestedModel:'';
  if(pinnedModel){
    const limit=Math.max(5000,Number(timeoutMs)||(useWeb?55000:50000));
    let response,payload;
    try{({response,payload}=await requestModel({model:pinnedModel,input,useWeb,timeoutMs:limit,textFormat}));}
    catch(err){
      err.details={...(err.details||{}),useWeb,model:pinnedModel,pinned:true};
      throw err;
    }
    if(response.ok)return {...payload,_model_used:pinnedModel};
    const message=payload?.error?.message||`OpenAI request failed (${response.status})`;
    const error=new Error(message);error.status=response.status;error.details={useWeb,model:pinnedModel,pinned:true,last:payload};throw error;
  }

  const available=await listAccessibleModels();
  const allCandidates=preferredModels(available,useWeb);
  // Discovery is only used when no known-good model has been supplied. Keep it
  // tightly bounded so a production article can fail cleanly rather than spin.
  const candidates=allCandidates.slice(0,2);
  const started=Date.now();
  const globalTimeoutMs=useWeb?70000:60000;
  if(!candidates.length){
    const error=new Error(`The API key connected successfully, but no compatible ${useWeb?'web-search ':''}text model was visible to this project.`);
    error.status=403;error.details={useWeb,candidates,visibleModels:available.slice(0,100)};throw error;
  }
  const attempts=[];
  for(const model of candidates){
    const remaining=globalTimeoutMs-(Date.now()-started);
    if(remaining<=5000)break;
    let response,payload;
    try{({response,payload}=await requestModel({model,input,useWeb,timeoutMs:Math.min(useWeb?55000:50000,remaining),textFormat}));}
    catch(err){
      attempts.push({model,status:err.status||0,message:String(err.message||err),code:'timeout_or_network',useWeb});
      if((err.status||0)===408)continue;
      throw err;
    }
    if(response.ok)return {...payload,_model_used:model};
    const message=payload?.error?.message||`OpenAI request failed (${response.status})`;
    const code=payload?.error?.code||payload?.error?.type||'';
    attempts.push({model,status:response.status,message,code,useWeb});
    const retryable=[400,403,404].includes(response.status)||/model|permission|access|tool|web.search/i.test(message);
    if(!retryable){
      const error=new Error(message);error.status=response.status;error.details={useWeb,attempts,last:payload};throw error;
    }
  }
  const summary=attempts.map(a=>`${a.model}: ${a.status} ${a.message}${a.code?` [${a.code}]`:''}`).join(' | ');
  const elapsed=Math.round((Date.now()-started)/1000);
  const error=new Error(`No visible model completed the ${useWeb?'web-search':'text'} request within the production limit (${elapsed}s). ${summary}`);
  error.status=403;error.details={useWeb,attempts,visibleModels:available.slice(0,100)};throw error;
}

export function outputText(response){
  if(response.output_text)return response.output_text;
  const parts=[];
  for(const item of response.output||[])for(const content of item.content||[])if(content.type==='output_text'&&content.text)parts.push(content.text);
  return parts.join('\n').trim();
}

function extractJsonEnvelope(text){
  const raw=String(text||'');
  let start=-1;
  let opener='';
  for(let i=0;i<raw.length;i++){
    if(raw[i]==='{'||raw[i]==='['){start=i;opener=raw[i];break}
  }
  if(start<0)return '';
  const stack=[];
  let inString=false,escaped=false;
  for(let i=start;i<raw.length;i++){
    const ch=raw[i];
    if(inString){
      if(escaped){escaped=false;continue}
      if(ch==='\\'){escaped=true;continue}
      if(ch==='"')inString=false;
      continue;
    }
    if(ch==='"'){inString=true;continue}
    if(ch==='{'||ch==='['){stack.push(ch);continue}
    if(ch==='}'||ch===']'){
      const expected=ch==='}'?'{':'[';
      if(stack[stack.length-1]!==expected)return '';
      stack.pop();
      if(stack.length===0)return raw.slice(start,i+1);
    }
  }
  return '';
}

function removeTrailingJsonCommas(text){
  const raw=String(text||'');
  let out='';
  let inString=false,escaped=false;
  for(let i=0;i<raw.length;i++){
    const ch=raw[i];
    if(inString){
      out+=ch;
      if(escaped){escaped=false;continue}
      if(ch==='\\'){escaped=true;continue}
      if(ch==='"')inString=false;
      continue;
    }
    if(ch==='"'){inString=true;out+=ch;continue}
    if(ch===','){
      let j=i+1;
      while(j<raw.length&&/\s/.test(raw[j]))j++;
      if(raw[j]==='}'||raw[j]===']')continue;
    }
    out+=ch;
  }
  return out;
}

export function parseJsonText(text){
  const raw=String(text||'').replace(/^\uFEFF/,'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  const candidates=[];
  if(raw)candidates.push(raw);
  const envelope=extractJsonEnvelope(raw);
  if(envelope&&envelope!==raw)candidates.push(envelope);
  let lastError=null;
  for(const candidate of candidates){
    try{return JSON.parse(candidate)}catch(error){lastError=error}
    const repaired=removeTrailingJsonCommas(candidate);
    if(repaired!==candidate){
      try{return JSON.parse(repaired)}catch(error){lastError=error}
    }
  }
  const error=new Error(lastError?.message||'The production model did not return valid JSON.');
  error.code='INVALID_MODEL_JSON';
  throw error;
}

// ---- ICS usage logging (added 8 Dec 2026): token usage, model and elapsed time per run. No credentials, no content. ----
export const usageLog={calls:[]};
export function resetUsage(){usageLog.calls.length=0}
export async function createResponse(args={}){
  const t0=Date.now();
  let payload;
  try{payload=await createResponseInner(args)}
  catch(err){
    try{usageLog.calls.push({model:String(args?.model||''),in:0,out:0,cached:0,reasoning:0,searches:0,web:!!args?.useWeb,ms:Date.now()-t0,failed:true,code:String(err?.code||err?.name||'ERROR').slice(0,40)})}catch{}
    throw err;
  }
  try{
    const u=payload?.usage||{};
    const searches=Array.isArray(payload?.output)?payload.output.filter(o=>o?.type==='web_search_call').length:0;
    usageLog.calls.push({model:String(payload?._model_used||payload?.model||args?.model||''),in:Number(u.input_tokens)||0,out:Number(u.output_tokens)||0,cached:Number(u.input_tokens_details?.cached_tokens)||0,reasoning:Number(u.output_tokens_details?.reasoning_tokens)||0,searches,web:!!args?.useWeb,ms:Date.now()-t0});
  }catch{/* logging must never affect production */}
  return payload;
}
export function usageSummary(){
  const c=usageLog.calls;
  const s={calls:c.length,failed_calls:c.filter(x=>x.failed).length,web_calls:c.filter(x=>x.web).length,web_searches:c.reduce((a,x)=>a+(x.searches||0),0),input_tokens:c.reduce((a,x)=>a+x.in,0),cached_input_tokens:c.reduce((a,x)=>a+(x.cached||0),0),output_tokens:c.reduce((a,x)=>a+x.out,0),reasoning_output_tokens:c.reduce((a,x)=>a+(x.reasoning||0),0),model_seconds:Math.round(c.reduce((a,x)=>a+x.ms,0)/1000),models:[...new Set(c.map(x=>x.model).filter(Boolean))]};
  try{
    const table=JSON.parse(process.env.ICS_PRICE_TABLE||'{}');   // {"model":{"in_per_m":0,"out_per_m":0,"currency":"USD"}} set only from the provider's published price list
    let cost=0,priced=true;
    for(const x of c){const p=table[x.model];if(!p){priced=false;break}cost+=x.in/1e6*p.in_per_m+x.out/1e6*p.out_per_m}
    if(c.length&&priced)s.estimated_cost=Number(cost.toFixed(4)),s.currency=(Object.values(table)[0]||{}).currency||'USD';
  }catch{}
  return s;
}
export function usageLine(){try{return 'Usage: '+JSON.stringify(usageSummary())}catch{return 'Usage: unavailable'}}
