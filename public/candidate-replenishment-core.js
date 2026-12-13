(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.CandidateReplenishmentCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const LANES=['HOME','MONEY','FAMILY','HEALTH','FOOD','COMMUNITY','TRAVEL','PETS','LOCAL_LIFE','DISCOVERY'];
  function norm(v){return String(v||'').toLowerCase().replace(/[^a-z0-9£]+/g,' ').replace(/\s+/g,' ').trim()}
  function lifeLane(text){
    const t=norm(text);
    if(/mortgage|rent|house|home|property|planning|landlord|tenant|garden|energy grant|new homes?/.test(t))return 'HOME';
    if(/money|cost|price|saving|bill|tax|rate|£|consumer|scam|benefit|wage/.test(t))return 'MONEY';
    if(/school|family|child|parent|uniform|education|college|trainee|student/.test(t))return 'FAMILY';
    if(/health|nhs|hospital|mental|doctor|dent|testicular|smoke|care home|wellbeing/.test(t))return 'HEALTH';
    if(/food|restaurant|pub|cafe|coffee|market|lunch|dinner|takeaway|beer|drink/.test(t))return 'FOOD';
    if(/charity|community|volunteer|fundrais|rough sleeper|resident group|church/.test(t))return 'COMMUNITY';
    if(/road|a10|train|bus|travel|traffic|parking|journey|airport|cycle/.test(t))return 'TRAVEL';
    if(/dog|pet|cat|vet|animal/.test(t))return 'PETS';
    if(/attraction|visit|walk|weekend|event|festival|things to do|day out|worth the drive/.test(t))return 'DISCOVERY';
    return 'LOCAL_LIFE';
  }
  function sponsorLane(text){
    const lane=lifeLane(text),map={HOME:'Home / Property',MONEY:'Money / Mortgage',FAMILY:'Family / Education',HEALTH:'Health / Wellbeing',FOOD:'Food / Hospitality',COMMUNITY:'Community / Charity',TRAVEL:'Motoring / Travel',PETS:'Pets / Animal Care',DISCOVERY:'Events / Experiences',LOCAL_LIFE:'Local Services'};
    return map[lane]||'Local Services';
  }
  function coverage(items,adapter){const counts=Object.fromEntries(LANES.map(x=>[x,0]));for(const item of (items||[])){const view=adapter?adapter(item):item;counts[lifeLane(view?.title||view?.signal||'')]++}return counts}
  function lanePriority(items,adapter){const c=coverage(items,adapter);return [...LANES].sort((a,b)=>c[a]-c[b]||LANES.indexOf(a)-LANES.indexOf(b))}
  function searchRounds(items,needed,adapter){const order=lanePriority(items,adapter);const out=[];for(let i=0;i<Math.max(needed,order.length);i++)out.push(order[i%order.length]);return out}
  function candidateClass(index,shortNeeded,fullNeeded){if(index<shortNeeded)return 'SHORT';if(index<shortNeeded+fullNeeded)return 'FULL';return ((index+1)%3===0)?'SHORT':'FULL'}
  return {LANES,lifeLane,sponsorLane,coverage,lanePriority,searchRounds,candidateClass};
});
