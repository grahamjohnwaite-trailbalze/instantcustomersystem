import {TABLES,airtableRequest,cleanRecord,json,listAll,publicError} from './_airtable.mjs';
import {archiveDecision} from './_archive-similarity-core.mjs';
const HISTORY='Publication History';
const CACHE=new Map(),CACHE_MS=10*60*1000;
function arr(v){return Array.isArray(v)?v.map(String):(v?[String(v)]:[])}
function text(v){return String(v||'').trim()}
function key(v){return text(v).toLowerCase().replace(/\s+/g,' ')}
function pushUnique(out,seen,row){const title=text(row?.title);if(!title)return;const k=key(title);if(!k||seen.has(k))return;seen.add(k);out.push({...row,title})}
function decodeHtml(s=''){return String(s).replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n))).replace(/\s+/g,' ').trim()}
function stripTags(s=''){return decodeHtml(String(s).replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' '))}
function siteFromPublication(pub={}){const f=pub.fields||{};for(const n of ['Main URL','Latest URL','Archive URL','Website','Publication Website','Website URL','URL','Domain']){let v=text(f[n]);if(!v)continue;if(!/^https?:\/\//i.test(v))v='https://'+v.replace(/^\/+|\/+$/g,'');try{return new URL(v).origin}catch{}}
  const name=text(f['Publication Name']||f.Name).toLowerCase();if(name.includes('peterborough'))return 'https://peterboroughspotlight.co.uk';if(name.includes('cambridgeshire'))return 'https://cambridgeshirespotlight.co.uk';if(name.includes('norfolk'))return 'https://norfolkspotlight.co.uk';return ''}
async function fetchText(url,timeoutMs=7000){const c=new AbortController(),t=setTimeout(()=>c.abort(),timeoutMs);try{const r=await fetch(url,{headers:{'user-agent':'ICS-Content-Factory-History/1.11'},signal:c.signal,redirect:'follow'});if(!r.ok)throw new Error(`HTTP ${r.status}`);return await r.text()}finally{clearTimeout(t)}}
export function discoverContentLinks(html,site){
  const out=[],seen=new Set();let origin='';try{origin=new URL(site).origin}catch{return out}
  for(const m of String(html||'').matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)){
    try{const u=new URL(decodeHtml(m[1]),origin);if(u.origin!==origin)continue;if(!/^\/(?:n|a)\/[^/?#]+/i.test(u.pathname))continue;u.hash='';const k=u.href;if(seen.has(k))continue;seen.add(k);out.push(k)}catch{}
  }
  return out
}
export function rowsFromContentHtml(html,url){
  const out=[],seen=new Set();const add=(s)=>{const t=stripTags(s);if(t.length<12||t.length>220)return;if(/\b(?:continue reading|subscribe|sign in|privacy|terms|contact us|view in browser|unsubscribe)\b/i.test(t))return;if(t.split(/\s+/).length>24)return;pushUnique(out,seen,{title:t,url,source:'public-content'})};
  for(const m of String(html||'').matchAll(/<(?:h1|h2|h3|h4)\b[^>]*>([\s\S]*?)<\/(?:h1|h2|h3|h4)>/gi))add(m[1]);
  for(const m of String(html||'').matchAll(/<a\b[^>]*href=["'][^"']*\/a\/[^"']+["'][^>]*>([\s\S]*?)<\/a>/gi))add(m[1]);
  for(const m of String(html||'').matchAll(/"(?:title|headline)"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/gi)){try{add(JSON.parse('"'+m[1]+'"'))}catch{add(m[1])}}
  return out
}
export function historyCompleteness({structuredPublishedCount=0,publicArchiveLoaded=false,publicContentPagesLoaded=0,publicContentPagesDiscovered=0,publicRows=0}={}){
  const structuredAuthoritative=Number(structuredPublishedCount)>0;
  const publicAuthoritative=Boolean(publicArchiveLoaded)&&Number(publicContentPagesDiscovered)>0&&Number(publicContentPagesLoaded)===Number(publicContentPagesDiscovered)&&Number(publicRows)>0;
  return {complete:structuredAuthoritative||publicAuthoritative,structuredAuthoritative,publicAuthoritative}
}
export function contentKind(url=''){try{const p=new URL(url).pathname;return /^\/n\//i.test(p)?'newsletter':(/^\/a\//i.test(p)?'article':'other')}catch{return 'other'}}
export function representedArticleLinks(html,pageUrl){
  const out=new Set();let origin='';try{origin=new URL(pageUrl).origin}catch{return out}
  for(const m of String(html||'').matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
    try{
      const u=new URL(decodeHtml(m[1]),origin);if(u.origin!==origin||!/^\/a\/[^/?#]+/i.test(u.pathname))continue;
      const title=stripTags(m[2]);if(title.length<12||title.length>220||title.split(/\s+/).length>24)continue;
      if(/\b(?:continue reading|subscribe|sign in|privacy|terms|contact us|view in browser|unsubscribe)\b/i.test(title))continue;
      u.hash='';out.add(u.href)
    }catch{}
  }
  return out
}
export async function publicArchiveRows(site){
  if(!site)return {ok:false,rows:[],reason:'publication website not configured',indexPagesLoaded:0,contentPagesDiscovered:0,contentPagesLoaded:0};
  const paths=['/archive','/latest','/articles','/newsletters'];const settled=await Promise.allSettled(paths.map(p=>fetchText(site+p)));let indexPagesLoaded=0;const links=[],seenLinks=new Set();
  for(const r of settled){if(r.status!=='fulfilled')continue;indexPagesLoaded++;for(const link of discoverContentLinks(r.value,site)){if(seenLinks.has(link))continue;seenLinks.add(link);links.push(link)}}
  if(indexPagesLoaded<1)return {ok:false,rows:[],reason:`0/${paths.length} public history index pages loaded`,indexPagesLoaded,contentPagesDiscovered:0,contentPagesLoaded:0};
  if(!links.length)return {ok:false,rows:[],reason:`${indexPagesLoaded}/${paths.length} public history index pages loaded, but no real /n/ newsletter or /a/ article links were found`,indexPagesLoaded,contentPagesDiscovered:0,contentPagesLoaded:0};

  // A real newsletter page is authoritative for the article titles/links it actually contains.
  // Fetch newsletter pages first, then fetch only article pages that are not represented there.
  // This keeps the public-history fallback complete without imposing an arbitrary small page-count limit.
  const newsletterLinks=links.filter(u=>contentKind(u)==='newsletter');
  const articleLinks=links.filter(u=>contentKind(u)==='article');
  const rows=[],seen=new Set(),representedArticles=new Set();let newsletterPagesLoaded=0,standaloneArticlePagesLoaded=0;

  const newsletters=await Promise.allSettled(newsletterLinks.map(u=>fetchText(u)));
  for(let i=0;i<newsletters.length;i++){
    const r=newsletters[i];if(r.status!=='fulfilled')continue;newsletterPagesLoaded++;
    for(const row of rowsFromContentHtml(r.value,newsletterLinks[i]))pushUnique(rows,seen,row);
    for(const u of representedArticleLinks(r.value,newsletterLinks[i]))representedArticles.add(u);
  }

  const standaloneArticleLinks=articleLinks.filter(u=>!representedArticles.has(u));
  const articles=await Promise.allSettled(standaloneArticleLinks.map(u=>fetchText(u)));
  for(let i=0;i<articles.length;i++){
    const r=articles[i];if(r.status!=='fulfilled')continue;standaloneArticlePagesLoaded++;
    for(const row of rowsFromContentHtml(r.value,standaloneArticleLinks[i]))pushUnique(rows,seen,row);
  }

  const requiredPagesDiscovered=newsletterLinks.length+standaloneArticleLinks.length;
  const requiredPagesLoaded=newsletterPagesLoaded+standaloneArticlePagesLoaded;
  const completeRealPages=requiredPagesLoaded===requiredPagesDiscovered;
  const ok=completeRealPages&&rows.length>0;
  const representedCount=articleLinks.filter(u=>representedArticles.has(u)).length;
  return {ok,rows,reason:`${indexPagesLoaded}/${paths.length} public history index pages loaded; ${links.length} real content links found (${newsletterLinks.length} newsletter, ${articleLinks.length} article); ${newsletterPagesLoaded}/${newsletterLinks.length} newsletter pages loaded; ${representedCount} article links represented by loaded newsletters; ${standaloneArticlePagesLoaded}/${standaloneArticleLinks.length} standalone article pages loaded; ${rows.length} unique content titles extracted`,indexPagesLoaded,contentPagesDiscovered:requiredPagesDiscovered,contentPagesLoaded:requiredPagesLoaded,realContentLinksFound:links.length,newsletterPagesDiscovered:newsletterLinks.length,newsletterPagesLoaded,articleLinksDiscovered:articleLinks.length,articleLinksRepresented:representedCount,standaloneArticlePagesDiscovered:standaloneArticleLinks.length,standaloneArticlePagesLoaded};
}
async function buildHistory(publicationIds,currentIssueId,publication){
  const cacheKey=`${publicationIds.join(',')}|${currentIssueId}`;const cached=CACHE.get(cacheKey);if(cached&&Date.now()-cached.at<CACHE_MS)return cached.value;
  const promise=(async()=>{const [historyRows,assetsRaw,issuesRaw,sectionsRaw,publicResult]=await Promise.all([listAll(HISTORY),listAll(TABLES.assets),listAll(TABLES.issues),listAll(TABLES.sections),publicArchiveRows(siteFromPublication(publication))]);
    const assets=assetsRaw.map(cleanRecord),issues=issuesRaw.map(cleanRecord),sections=sectionsRaw.map(cleanRecord),out=[],seen=new Set();
    const sameHistory=historyRows.map(cleanRecord).filter(h=>{const pubs=arr(h.fields?.Publication);return !publicationIds.length||pubs.some(id=>publicationIds.includes(id))});
    const assetByAssetId=new Map(),assetByRecordId=new Map();for(const a of assets){assetByRecordId.set(a.id,a);const k=text(a.fields?.['Asset ID']);if(k)assetByAssetId.set(k,a)}
    for(const h of sameHistory){const af=assetByAssetId.get(text(h.fields?.['Asset ID']))?.fields||{};pushUnique(out,seen,{title:text(af.Headline||h.fields?.Headline||h.fields?.Title),question:text(af['Question ID']||h.fields?.['Question ID']),subject:text(af['Question ID']||h.fields?.['Question ID']),url:text(h.fields?.['Published URL']||af['Published URL']),assetId:text(h.fields?.['Asset ID']),source:'publication-history'})}
    const sameIssueIds=new Set(issues.filter(i=>arr(i.fields?.Publication).some(id=>publicationIds.includes(id))).map(i=>i.id));sameIssueIds.delete(currentIssueId);
    const priorSections=sections.filter(s=>arr(s.fields?.Issues).some(id=>sameIssueIds.has(id)));
    const priorPublishedish=priorSections.filter(s=>{const f=s.fields||{};const st=text(f['Section Status']).toUpperCase();return ['READY','PUBLISHED'].includes(st)||Boolean(text(f['Section Final Copy']))||arr(f['Content Asset']).length>0});
    const usedAssetIds=new Set();
    for(const s of priorPublishedish){const f=s.fields||{};for(const id of arr(f['Content Asset']))usedAssetIds.add(id);pushUnique(out,seen,{title:text(f['Section Title']),question:text(f['Core Reader Question']),subject:text((f.Notes||'').match(/MASTER SUBJECT:\s*([^\n]+)/i)?.[1]),text:text(f['Section Final Copy']).slice(0,2500),url:text(f['Action Destination URL']||f['Source / Reference Link 1']),source:'prior-issue-section'})}
    let publishedAssets=0;for(const a of assets){const f=a.fields||{},pubs=arr(f.Publication);if(publicationIds.length&&!pubs.some(id=>publicationIds.includes(id)))continue;const isPublished=Boolean(text(f['Published URL']))||text(f.Status).toUpperCase()==='PUBLISHED'||usedAssetIds.has(a.id);if(!isPublished)continue;publishedAssets++;pushUnique(out,seen,{title:text(f.Headline),question:text(f['Question ID']),subject:text(f['Question ID']),url:text(f['Published URL']),assetId:text(f['Asset ID']),source:'content-asset'})}
    for(const row of publicResult.rows)pushUnique(out,seen,row);
    const structuredPublishedCount=sameHistory.length+priorPublishedish.length+publishedAssets;
    const authority=historyCompleteness({structuredPublishedCount,publicArchiveLoaded:publicResult.ok,publicContentPagesLoaded:publicResult.contentPagesLoaded,publicContentPagesDiscovered:publicResult.contentPagesDiscovered,publicRows:publicResult.rows.length});
    const complete=authority.complete;
    return {history:out,complete,sources:{publicationHistory:sameHistory.length,priorIssueSections:priorSections.length,priorPublishedish:priorPublishedish.length,publishedAssets,structuredPublishedCount,structuredAuthoritative:authority.structuredAuthoritative,publicArchive:publicResult.rows.length,publicArchiveLoaded:publicResult.ok,publicAuthoritative:authority.publicAuthoritative,publicIndexPagesLoaded:publicResult.indexPagesLoaded||0,publicContentPagesDiscovered:publicResult.contentPagesDiscovered||0,publicContentPagesLoaded:publicResult.contentPagesLoaded||0,publicArchiveReason:publicResult.reason,totalUnique:out.length}}})();
  CACHE.set(cacheKey,{at:Date.now(),value:promise});try{return await promise}catch(e){CACHE.delete(cacheKey);throw e}
}
export default async(request)=>{
  try{
    if(request.method!=='POST')return json(405,{ok:false,error:'POST required.'});
    const {sectionId}=await request.json().catch(()=>({}));if(!sectionId)return json(400,{ok:false,error:'sectionId is required.'});
    const sections=await listAll(TABLES.sections,{filterByFormula:`RECORD_ID()='${sectionId.replace(/'/g,"\\'")}'`});
    const section=sections.map(cleanRecord).find(x=>x.id===sectionId);if(!section)return json(404,{ok:false,error:'Issue article was not found.'});
    const issueId=arr(section.fields?.Issues)[0];const issues=issueId?await listAll(TABLES.issues,{filterByFormula:`RECORD_ID()='${issueId.replace(/'/g,"\\'")}'`}):[];const issue=issues.map(cleanRecord).find(x=>x.id===issueId);const publicationIds=arr(issue?.fields?.Publication);
    const pubs=publicationIds.length?await listAll(TABLES.publications):[];const publication=pubs.map(cleanRecord).find(p=>publicationIds.includes(p.id))||{fields:{}};
    let loaded;try{loaded=await buildHistory(publicationIds,issueId,publication)}catch(error){loaded={history:[],complete:false,sources:{error:String(error?.message||error)}}}
    const decision=archiveDecision(section.fields||{},loaded.history,{complete:loaded.complete});
    const now=new Date().toISOString();const marker=`FACTORY ARCHIVE CHECK v1.13.2\nStatus: ${decision.status}\nClassification: ${decision.classification}\nClosest: ${decision.best?.title||'None'}\nScore: ${decision.best?decision.best.score.toFixed(2):'n/a'}\nHistory complete: ${loaded.complete?'YES':'NO'}\nSources: ${JSON.stringify(loaded.sources)}\nChecked: ${now}\nEND FACTORY ARCHIVE CHECK`;
    const existing=text(section.fields?.Notes);const notes=[existing,marker].filter(Boolean).join('\n\n');const patch={'Archive Similarity Status':decision.status,'Archive Similarity Note':decision.note,'Notes':notes};
    const updated=await airtableRequest(TABLES.sections,{method:'PATCH',body:{records:[{id:sectionId,fields:patch}],typecast:true}});
    return json(200,{ok:true,...decision,historyCount:loaded.history.length,historyComplete:loaded.complete,historySources:loaded.sources,record:cleanRecord(updated.records?.[0]||{id:sectionId,fields:patch})});
  }catch(error){return publicError(error,'archive-similarity-check')}
};
