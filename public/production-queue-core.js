(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.ProductionQueueCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const GENERIC_TOPIC=new Set('worth drive second look need know check really actual actually can do guide update change changes changing'.split(/\s+/));
  const STOPWORDS=new Set(('a about an and are around as at be been before but by can could do does for from had has have how if in into is it its more most new of on or our out over should than that the their them there these they this those to under up was were what when where which who why will with your you cambridge cambridgeshire norfolk peterborough spotlight local resident residents reader readers').split(/\s+/));
  function deficits(mix,target){return {full:Math.max(0,(target.full||0)-(mix.full||0)),short:Math.max(0,(target.short||0)-(mix.short||0)),total:Math.max(0,(target.total||0)-(mix.total||0))}}
  function issueMet(mix,target){return (mix.total||0)>=(target.total||0)&&(!(target.full||0)||(mix.full||0)>=(target.full||0))&&(!(target.short||0)||(mix.short||0)>=(target.short||0))}
  function normalizeText(value){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim()}
  function canonicalUrl(value){
    const raw=String(value||'').trim();if(!raw)return '';
    try{const u=new URL(raw);u.hash='';['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid'].forEach(k=>u.searchParams.delete(k));const q=u.searchParams.toString();return `${u.protocol}//${u.hostname.replace(/^www\./,'')}${u.pathname.replace(/\/$/,'')}${q?`?${q}`:''}`.toLowerCase()}catch{return raw.toLowerCase()}
  }
  function stemWord(w){if(w.length>4&&w.endsWith('ies'))return w.slice(0,-3)+'y';if(w.length>4&&w.endsWith('s')&&!w.endsWith('ss'))return w.slice(0,-1);return w}
  function topicTokens(value){const aliases={smoking:'smoke',smoker:'smoke',smokers:'smoke'};return normalizeText(value).split(' ').filter(w=>w.length>2&&!STOPWORDS.has(w)).map(stemWord).map(w=>aliases[w]||w).filter(w=>!STOPWORDS.has(w))}
  function tokenSet(value){return new Set(topicTokens(value))}
  function similarity(a,b){
    const A=tokenSet(a),B=tokenSet(b);if(!A.size||!B.size)return {jaccard:0,containment:0,shared:0,a:A.size,b:B.size};
    let shared=0;for(const x of A)if(B.has(x))shared++;
    const union=A.size+B.size-shared;return {jaccard:union?shared/union:0,containment:shared/Math.min(A.size,B.size),shared,a:A.size,b:B.size};
  }
  function sameStory(a,b){
    const au=canonicalUrl(a?.url||a?.source_url),bu=canonicalUrl(b?.url||b?.source_url);
    const at=normalizeText(a?.title||a?.signal),bt=normalizeText(b?.title||b?.signal);if(at&&bt&&at===bt)return {duplicate:true,reason:'same headline'};
    const s=similarity(at,bt);
    if(au&&bu&&au===bu){
      let specific=false;try{const u=new URL(au);specific=!!u.pathname&&u.pathname!=='/'&&u.pathname.replace(/\/+$/,'').split('/').filter(Boolean).length>0}catch{}
      if(specific)return {duplicate:true,reason:'same specific source URL'};
      if(s.shared>=3&&s.containment>=0.5)return {duplicate:true,reason:'same source URL and same story subject'};
    }
    if(s.shared>=4&&(s.jaccard>=0.50||s.containment>=0.55))return {duplicate:true,reason:`same underlying story (${s.shared} topic words overlap)`};
    const A=tokenSet(at),B=tokenSet(bt),shared=[...A].filter(x=>B.has(x)&&!GENERIC_TOPIC.has(x));
    if(shared.length>=2&&s.containment>=0.4&&Math.min(s.a,s.b)<=6)return {duplicate:true,reason:`same narrow story subject (${shared.slice(0,3).join(', ')})`};
    return {duplicate:false,reason:''};
  }
  function storyFingerprint(item){const url=canonicalUrl(item?.url||item?.source_url);const title=normalizeText(item?.title||item?.signal);const tokens=topicTokens(title).slice(0,8).sort().join('-');return url?`url:${url}`:`topic:${tokens||title}`}
  function matchesArea(item,currentArea,otherAreas){const title=normalizeText(item?.title||item?.signal),current=normalizeText(currentArea);if(!title||!current)return true;if(title.includes(current))return true;return !(Array.isArray(otherAreas)?otherAreas:[]).map(normalizeText).filter(a=>a&&a!==current&&a.length>3).some(a=>title.includes(a))}
  function candidateMarkerOrder(notes){
    const text=String(notes||'');
    const publish=text.match(/PUBLISH NOW — Final Running Order (\d{1,3})\./i);
    if(publish)return Number(publish[1]);
    const queue=text.match(/ICS CANDIDATE QUEUE(?:\s+V[0-9.]+)?\s+—\s+Article\s+(\d{1,3})\./i);
    if(queue)return Number(queue[1]);
    // v3.40.12 — current Step 2→3 briefs are written with a SMART PLAN marker
    // before the final running-order marker is added. Treat that marker as valid
    // queue identity so a REUSE/LOCALISE/REFRESH row cannot disappear from Step 3.
    const smart=text.match(/SMART PLAN\s+(?:CREATE NEW|REUSE|LOCALISE|REFRESH)\s+—\s+Article\s+(\d{1,3})\./i);
    return smart?Number(smart[1]):NaN;
  }
  function dedupeQueue(queue,keyFn){const seen=new Set(),out=[];for(const item of (Array.isArray(queue)?queue:[])){const key=String((keyFn?keyFn(item):item?.id)||'').trim();if(!key||seen.has(key))continue;seen.add(key);out.push(item)}return out}
  function freeOrders(orders,max=30){const used=new Set((Array.isArray(orders)?orders:[]).map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=max));const out=[];for(let i=1;i<=max;i++)if(!used.has(i))out.push(i);return out}
  function dedupeStories(items,adapter){
    const unique=[],duplicates=[];
    for(const item of (Array.isArray(items)?items:[])){
      const view=adapter?adapter(item):item;let hit=null;
      for(const kept of unique){const keptView=adapter?adapter(kept):kept;const test=sameStory(view,keptView);if(test.duplicate){hit={kept,reason:test.reason};break}}
      if(hit)duplicates.push({item,kept:hit.kept,reason:hit.reason});else unique.push(item);
    }
    return {unique,duplicates};
  }
  async function runQueue(opts){
    const queue=Array.isArray(opts.queue)?opts.queue:[],target=opts.target||{},bankGoal=Number(opts.bankGoal||20);
    let processed=0,readyAdded=0,blocked=0,failed=0;
    for(const candidate of queue){
      let mix=await opts.getMix();
      if((mix.total||0)>=bankGoal)break;
      processed++;
      try{
        const result=await opts.produceCandidate(candidate,processed);
        if(result&&result.status==='READY'){readyAdded++;if(opts.onReady)await opts.onReady(candidate,result);continue}
        if(result&&result.status==='BLOCKED'){blocked++;if(opts.onFailure)await opts.onFailure(candidate,{kind:'BLOCKED',error:result.error||new Error('blocked')});continue}
        failed++;if(opts.onFailure)await opts.onFailure(candidate,{kind:'FAILED',error:result?.error||new Error('candidate failed')});
      }catch(error){failed++;if(opts.onFailure)await opts.onFailure(candidate,{kind:'ERROR',error});}
    }
    const mix=await opts.getMix();
    return {processed,readyAdded,blocked,failed,mix,issueMet:issueMet(mix,target),bankMet:(mix.total||0)>=bankGoal,deficits:deficits(mix,target)};
  }
  return {deficits,issueMet,normalizeText,canonicalUrl,topicTokens,similarity,sameStory,storyFingerprint,matchesArea,candidateMarkerOrder,dedupeQueue,freeOrders,dedupeStories,runQueue};
});
