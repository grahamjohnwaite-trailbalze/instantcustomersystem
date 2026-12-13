import {radarDomains} from './_research-source-bank.mjs';
import {routeSources,sourceForUrl,domainQuery,REGISTRY_VERSION} from './_source-router-v390.mjs';
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8'}});

function decodeXml(s=''){
  return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
    .replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
    .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n)));
}
function stripTags(s=''){return decodeXml(String(s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim())}
function cleanArea(publication=''){
  let x=String(publication).trim();
  x=x.replace(/\b(Spotlight|Unfiltered|Newsletter|News|Local Pet Insider|Pet Insider|Taste Trail|Business Pulse|Smart Money|Smart Property News|Home Seller Insider|Property Investor Insider|Rental Insider|Local Health Pulse|Health Pulse|Smile Dentist News)\b/gi,' ');
  x=x.replace(/\s+/g,' ').trim();
  return x||String(publication).trim();
}
function hostOf(url=''){try{return new URL(url).hostname.replace(/^www\./,'')}catch{return ''}}
function textBetween(block,tag){const m=block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`,'i'));return m?stripTags(m[1]):''}
function attr(block,tag,name){const m=block.match(new RegExp(`<${tag}[^>]*\\s${name}=["']([^"']+)["'][^>]*>`,'i'));return m?decodeXml(m[1]):''}
function parseRss(xml,provider,query,scope){
  const items=String(xml||'').match(/<item\b[\s\S]*?<\/item>/gi)||[];
  return items.slice(0,18).map(item=>{
    let title=textBetween(item,'title');
    let link=textBetween(item,'link')||attr(item,'link','href');
    const pubDate=textBetween(item,'pubDate')||textBetween(item,'published')||textBetween(item,'updated');
    const source=textBetween(item,'source')||attr(item,'source','url')||hostOf(link);
    // Google News titles often end " - Publisher". Keep headline clean when source is separately available.
    if(source&&title.endsWith(` - ${source}`))title=title.slice(0,-(` - ${source}`.length));
    return {scope,signal:title,question:'',why_now:pubDate||'Current discovery result',why_local:'Discovery lead — local relevance must be judged by the planner and verified during article research.',source_title:source||provider,source_url:link,provider,query,published_at:pubDate||''};
  }).filter(x=>x.signal&&x.source_url);
}
async function fetchText(url,timeoutMs=6500){
  const c=new AbortController();const t=setTimeout(()=>c.abort(),timeoutMs);
  try{const r=await fetch(url,{headers:{'user-agent':'Mozilla/5.0 TBOS-Signal-Collector/1.0','accept':'application/rss+xml, application/xml, text/xml, */*'},signal:c.signal});if(!r.ok)throw new Error(`HTTP ${r.status}`);return await r.text()}finally{clearTimeout(t)}
}
function googleUrl(q){return `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-GB&gl=GB&ceid=GB:en`}
function bingUrl(q){return `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setlang=en-GB`}
function dedupe(items){
  const seen=new Set(),out=[];
  for(const x of items){const k=x.signal.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().slice(0,140);if(!k||seen.has(k))continue;seen.add(k);out.push(x)}
  return out;
}
function publicationProfile(publication=''){
  const p=String(publication||'').toLowerCase();
  if(p.includes('taste trail'))return 'TASTE_TRAIL';
  if(p.includes('pet insider'))return 'PET_INSIDER';
  if(p.includes('home seller insider'))return 'HOME_SELLER';
  return 'SPOTLIGHT';
}
function tasteTrailQueryPack(area,issuePromise,sendDate,pool='CURRENT'){
  const local=`${area} Cambridgeshire UK`;
  const negative=' -Ontario -Canada -Kawartha -Otonabee';
  const promiseWords=String(issuePromise||'').split(/\s+/).filter(w=>w.length>4).slice(0,5).join(' ');
  const byPool={
    CURRENT:[
      `${local} restaurant pub cafe food drink opening closure hospitality when:60d${negative}`,
      `${local} restaurant opening pub opening cafe opening takeaway opening food drink when:90d${negative}`,
      `${local} restaurant closure pub closure cafe closure menu price hospitality when:90d${negative}`
    ],
    FOOD_HOSPITALITY:[
      `${local} restaurants pubs cafes takeaways menus prices dining food drink when:90d${negative}`,
      `${local} chef restaurant pub cafe brewery bakery food producer when:90d${negative}`,
      `${local} breakfast brunch lunch dinner Sunday roast pizza burger curry fish chips when:90d${negative}`
    ],
    WHATSON_DISCOVERY:[
      `${local} food festival street food market beer festival live music bar venue what's on when:90d${negative}`,
      `${local} restaurant event pub event tasting supper club food drink event when:90d${negative}`,
      `${local} comedy live music nightlife bar pub restaurant weekend when:90d${negative}`
    ],
    HUMAN_COMMUNITY:[
      `${local} independent restaurant owner chef publican cafe owner hospitality people when:120d${negative}`,
      `${local} local producer brewery bakery food business restaurant community when:120d${negative}`
    ],
    FUN_READER:[
      `${local} best value restaurant pub cafe takeaway breakfast roast menu prices review when:180d${negative}`,
      `${local} new menu unusual dish food trend restaurant pub cafe when:180d${negative}`
    ],
    EVERGREEN:[
      `${local} restaurant pub cafe takeaway food drink guide menu price when:365d${negative}`,
      `${local} places to eat drink going out restaurant pub cafe live music when:365d${negative}`
    ]
  };
  const qs=(byPool[pool]||byPool.CURRENT).slice();
  if(promiseWords)qs.push(`${local} ${promiseWords} restaurant pub cafe food drink${negative}`);
  return qs.slice(0,5).map((q,i)=>({scope:String(pool||'taste_trail').toLowerCase(),q}));
}

function spotlightFocusQueryPack(area,issuePromise,sendDate,focusLane='LOCAL_LIFE'){
  const lane=String(focusLane||'LOCAL_LIFE').toUpperCase();
  const local=`${area} UK`;
  const map={
    HOME:[`${local} housing homes property planning rent mortgage energy home improvements when:60d`,`${local} new homes planning application housing development residents when:60d`],
    MONEY:[`${local} household costs savings money prices bills consumer scam benefits when:60d`,`UK money mortgage savings tax household bills consumer changes when:30d ${area}`],
    FAMILY:[`${local} schools family children education childcare uniform college activities when:60d`,`${local} parents children family support education costs when:60d`],
    HEALTH:[`${local} NHS health hospital dental mental health wellbeing access when:60d`,`${local} health service GP pharmacy care wellbeing when:60d`],
    FOOD:[`${local} restaurant pub cafe market food drink opening menu value when:90d`,`${local} food market cafe pub restaurant recommendation opening when:90d`],
    COMMUNITY:[`${local} charity community volunteers fundraiser local people support when:90d`,`${local} community group charity residents project people when:90d`],
    TRAVEL:[`${local} roads traffic parking bus train cycling travel motoring when:45d`,`${local} roadworks A10 A14 rail bus journey transport when:45d`],
    PETS:[`${local} dogs pets vet animal welfare walks pet owners when:90d`,`${local} dog training vet pet costs walks animal rescue when:90d`],
    DISCOVERY:[`${local} events attractions days out walks theatre festival weekend things to do when:90d`,`${local} places to visit attraction event walk museum theatre when:90d`],
    LOCAL_LIFE:[`${local} local services council everyday life shops high street neighbourhood when:60d`,`${local} local news services residents everyday life changes when:60d`]
  };
  return (map[lane]||map.LOCAL_LIFE).map(q=>({scope:`focus-${lane.toLowerCase()}`,q}));
}

function queryPack(area,issuePromise,sendDate,publication='',pool='CURRENT'){
  if(publicationProfile(publication)==='TASTE_TRAIL')return tasteTrailQueryPack(area,issuePromise,sendDate,pool);
  if(String(pool||'').toUpperCase().startsWith('LIFE_'))return spotlightFocusQueryPack(area,issuePromise,sendDate,String(pool).slice(5));
  const dateHint=sendDate?` ${sendDate}`:'';
  if(String(pool||'').toUpperCase()==='INTELLIGENCE_RADAR'){
    const domains=radarDomains();
    const groups=[domains.slice(0,4),domains.slice(4,8),domains.slice(8,12)].filter(x=>x.length);
    return groups.map((g,i)=>({scope:'intelligence-radar',q:`UK ${i===0?'money savings mortgage property lettings':i===1?'home health family pets consumer':'motoring small business household costs'} (${g.map(d=>`site:${d}`).join(' OR ')}) when:30d`}));
  }
  return [
    {scope:'local',q:`${area} UK council transport housing health business local news when:14d`},
    {scope:'events',q:`${area} UK events festival theatre food attraction what's on${dateHint} when:30d`},
    {scope:'national',q:`UK mortgage tax business rates energy household costs NHS travel property regulation when:14d`},
    {scope:'seasonal',q:`${area} UK summer weather roads tourism family food property money when:30d`},
    {scope:'promise',q:`${area} UK ${String(issuePromise||'').split(/\s+/).filter(w=>w.length>4).slice(0,6).join(' ')} when:30d`}
  ];
}
function normGeoText(v=''){return String(v||'').toLowerCase().replace(/[’']/g,"'")}
const GEO_PROFILES={
  norfolk:{
    terms:['norfolk','norwich','great yarmouth',"king's lynn",'kings lynn','fakenham','thetford','dereham','wymondham','cromer','sheringham','diss','hunstanton','downham market','swaffham','north walsham','aylsham','holt','wells-next-the-sea','wells next the sea','norfolk broads','breckland','broadland','south norfolk','north norfolk','west norfolk'],
    sources:['norfolk county council','eastern daily press','edp24','norwich evening news','north norfolk district council','great yarmouth borough council',"king's lynn and west norfolk",'borough council of king'],
  },
  cambridgeshire:{
    terms:['cambridgeshire','cambridge','ely','wisbech','march','st ives','st neots','huntingdon','whittlesey','fenland','south cambridgeshire','east cambridgeshire','huntingdonshire','chatteris','sawston','waterbeach','saffron walden'],
    sources:['cambridgeshire county council','cambridge city council','cambridge independent','cambridgeshire live','fenland district council','east cambridgeshire district council','huntingdonshire district council','south cambridgeshire district council'],
  },
  peterborough:{
    terms:['peterborough','werrington','orton','hampton','bretton','eye','dogsthorpe','fletton','stanground','westwood','paston','woodston','longthorpe','thorney'],
    sources:['peterborough city council','peterborough telegraph','peterborough matters'],
  }
};
function geoProfileFor(area='',publication=''){
  const key=normGeoText(`${area} ${publication}`);
  if(key.includes('norfolk'))return GEO_PROFILES.norfolk;
  if(key.includes('cambridgeshire')||key.includes('cambridge'))return GEO_PROFILES.cambridgeshire;
  if(key.includes('peterborough'))return GEO_PROFILES.peterborough;
  return {terms:[normGeoText(area)].filter(Boolean),sources:[]};
}
function localAffinity(x,area='',publication=''){
  const profile=geoProfileFor(area,publication);
  const t=normGeoText(`${x?.signal||''} ${x?.source_title||''} ${x?.source_url||''}`);
  return profile.terms.some(term=>term&&t.includes(term))||profile.sources.some(term=>term&&t.includes(term));
}
function portablePool(scope='',discoveryPool=''){
  const p=String(discoveryPool||scope||'').toUpperCase();
  return p==='INTELLIGENCE_RADAR'||p==='NATIONAL'||p==='PORTABLE';
}
function obviousForeignLocality(x,area='',publication=''){
  if(localAffinity(x,area,publication))return false;
  const t=normGeoText(`${x?.signal||''} ${x?.source_title||''}`);
  // Explicit out-of-catchment place signals are not portable national ideas.
  return /\b(rotherham|markinch|london|manchester|birmingham|leeds|liverpool|sheffield|bristol|nottingham|derby|leicester|coventry|york|newcastle|sunderland|middlesbrough|plymouth|exeter|portsmouth|southampton|brighton|oxford|reading|luton|bedford|northampton|ipswich|colchester|essex|suffolk|lincoln|nottinghamshire|yorkshire|kent|surrey|sussex|cornwall|devon|wales|scotland|glasgow|edinburgh|fife)\b/.test(t)||/\b(?:S\d{1,2}|KY\d{1,2}|LS\d{1,2}|M\d{1,2}|B\d{1,2}|L\d{1,2}|NE\d{1,2}|NG\d{1,2}|LE\d{1,2}|CV\d{1,2}|BS\d{1,2}|PL\d{1,2}|EX\d{1,2}|PO\d{1,2}|SO\d{1,2}|BN\d{1,2}|OX\d{1,2}|RG\d{1,2}|LU\d{1,2}|NN\d{1,2}|IP\d{1,2}|CO\d{1,2})\b/i.test(String(x?.signal||''));
}
function classifyGeography(x,publication='',area='',discoveryPool=''){
  if(localAffinity(x,area,publication))return {keep:true,lane:'LOCAL',reason:'explicit publication geography/source match'};
  if(portablePool(x?.scope,discoveryPool)&&!obviousForeignLocality(x,area,publication))return {keep:true,lane:'PORTABLE',reason:'national/industry idea radar; requires local proof before planning'};
  return {keep:false,lane:'REJECT',reason:'no publication geography match'};
}
function wrongPeterboroughGeography(x){
  const t=`${x?.signal||''} ${x?.source_title||''} ${x?.source_url||''}`.toLowerCase();
  return /\bontario\b|\bcanada\b|\bkawartha\b|\botonabee\b|\btrent university\b|peterborough\s*,?\s*on\b/.test(t);
}
function tasteTrailRelevant(x){
  const t=`${x?.signal||''} ${x?.source_title||''}`.toLowerCase();
  return /\b(restaurant|restaurants|pub|pubs|cafe|cafes|café|coffee|food|drink|drinks|bar|bars|beer|brewery|wine|takeaway|takeaways|menu|menus|dining|diner|eat|eating|chef|kitchen|breakfast|brunch|lunch|dinner|roast|pizza|burger|curry|fish\s*(?:and|&)\s*chips|bakery|baker|street food|hospitality|supper|tasting|cocktail|nightlife|night club|nightclub|live music|gig|comedy|food festival|beer festival)\b/.test(t);
}
function filterForPublication(items,publication,area,discoveryPool='CURRENT'){
  const profile=publicationProfile(publication);
  const out=[];
  for(const x of (Array.isArray(items)?items:[])){
    if(/^peterborough\b/i.test(String(area||''))&&wrongPeterboroughGeography(x))continue;
    if(profile==='TASTE_TRAIL'&&!tasteTrailRelevant(x))continue;
    if(profile==='SPOTLIGHT'){
      const geo=classifyGeography(x,publication,area,discoveryPool);
      if(!geo.keep)continue;
      out.push({...x,signal_lane:geo.lane,geography_reason:geo.reason});
      continue;
    }
    out.push({...x,signal_lane:'LOCAL',geography_reason:'publication niche gate'});
  }
  return out;
}

export default async(request)=>{
  try{
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const data=await request.json().catch(()=>({}));
    const publication=String(data.publication||'').trim();
    const issuePromise=String(data.issuePromise||'').trim();
    const sendDate=String(data.sendDate||'').trim();
    if(!publication||!issuePromise)return json(400,{ok:false,error:'publication and issuePromise are required'});
    const area=String(data.area||cleanArea(publication)).trim();
    const discoveryPool=String(data.discoveryPool||'CURRENT').trim().toUpperCase();
    let queries=queryPack(area,issuePromise,sendDate,publication,discoveryPool);
    // v3.39.0 Source Registry routing: current discovery now deliberately queries known
    // publication/country sources as well as broad RSS discovery. One registry source failing
    // cannot fail the pass; Google/Bing broad discovery remains the fallback.
    const portable=discoveryPool==='INTELLIGENCE_RADAR'||discoveryPool==='NATIONAL'||discoveryPool==='PORTABLE';
    const routedSources=routeSources({publication,country:'UK',role:'current_discovery',scope:portable?'NATIONAL':'LOCAL',limit:portable?10:12,allowReview:true});
    const registryDomainQuery=domainQuery(routedSources);
    if(registryDomainQuery){
      const instructionWords=String(data.discoveryInstruction||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(w=>w.length>5&&!['publication','reader','current','local','strong','returned','result','question','questions'].includes(w)).slice(0,6).join(' ');
      const focus=instructionWords||String(issuePromise||'').split(/\s+/).filter(w=>w.length>4).slice(0,5).join(' ');
      queries=[...queries,{scope:portable?'registry-portable':'registry-local',q:`${portable?'UK':area+' UK'} ${focus} ${registryDomainQuery} when:60d`}];
    }
    const google=await Promise.allSettled(queries.map(async q=>parseRss(await fetchText(googleUrl(q.q)), 'Google News',q.q,q.scope)));
    let items=google.flatMap(x=>x.status==='fulfilled'?x.value:[]);
    let provider='Google News RSS';
    if(dedupe(items).length<8){
      const bing=await Promise.allSettled(queries.slice(0,4).map(async q=>parseRss(await fetchText(bingUrl(q.q)), 'Bing News',q.q,q.scope)));
      items=items.concat(bing.flatMap(x=>x.status==='fulfilled'?x.value:[]));provider+=' + Bing News RSS fallback';
    }
    const beforeFilter=dedupe(items);
    const signals=dedupe(filterForPublication(beforeFilter,publication,area,discoveryPool)).slice(0,40).map(x=>{
      const src=sourceForUrl(x.source_url);
      return src?{...x,registry_source_id:src.source_id,registry_source_name:src.name,registry_source_role:src.primary_role,registry_source_priority:src.priority,registry_version:REGISTRY_VERSION}:x;
    });
    if(signals.length<3)return json(502,{ok:false,error:`Signal collector found only ${signals.length} usable publication-matched discovery leads.`,area,provider,discoveryPool});
    const localCount=signals.filter(x=>x.signal_lane==='LOCAL').length;
    const portableCount=signals.filter(x=>x.signal_lane==='PORTABLE').length;
    return json(200,{ok:true,area,provider,discoveryPool,collectedAt:new Date().toISOString(),discoveryOnly:true,registryVersion:REGISTRY_VERSION,routedSourceCount:routedSources.length,routedSourceIds:routedSources.map(s=>s.source_id),signals,localCount,portableCount,rejectedByPublicationGate:Math.max(0,beforeFilter.length-signals.length)});
  }catch(error){
    console.error('collect-issue-signals-failed',{message:error?.message});
    return json(500,{ok:false,error:String(error?.message||'Signal collection failed.')});
  }
};
