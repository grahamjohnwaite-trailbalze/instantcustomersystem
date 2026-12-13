const NORMALISE=s=>String(s||'').replace(/\s+/g,' ').trim();

const INTERNAL_PATTERNS=[
  /\b(?:research pack|source pack|supplied evidence|the brief|our research process|material currently available)\b/i,
  /\b(?:editorial note|operator note|internal qa|for the editor|production note|that is the tone we need|why should a normal reader care)\b/i,
  /\b(?:qa result|suggested edits|ready for letterman|build separately in letterman)\b/i
];

const AI_PATTERNS=[
  /\bquietly\b/gi,/\bsilently\b/gi,/\bsensible\b/gi,/\bstraightforward\b/gi,
  /\bmeaningful\b/gi,/\bcrucial\b/gi,/\bnavigate\b/gi,/\bimportantly\b/gi,
  /\bthe question is\b/gi,/\bthat matters because\b/gi,/\bimportant distinction\b/gi,
  /\bworth considering\b/gi,/\bon balance\b/gi,/\bthe evidence suggests\b/gi,
  /\badmin is (?:still )?waiting\b/gi,/\bthe admin is (?:still )?waiting\b/gi,
  /\bwardrobe peace treaty\b/gi,/\bdoing all the work\b/gi,/\bdoing the heavy lifting\b/gi,
  /\bthe bit (?:worth|to) remember(?:ing)?\b/gi,/\bthe line worth remember(?:ing)?\b/gi,
  /\bthere(?:'|’)s no prize for being first\b/gi,/\bcompeting for your attention\b/gi,/\bmore elbow room\b/gi,
  /\bthe tension here\b/gi,/\bmain tension\b/gi
];

function countMatches(text,patterns){
  let count=0;
  for(const re of patterns){
    const flags=re.flags.includes('g')?re.flags:`${re.flags}g`;
    const clone=new RegExp(re.source,flags);
    count+=(String(text||'').match(clone)||[]).length;
  }
  return count;
}

export function readerFacingText(result={}){
  return [result.article_title,result.article_subhead,result.article_body,result.summary_title,result.summary_subhead,result.summary_content,result.newsletter_headline,result.newsletter_teaser,result.social_facebook,result.social_linkedin,result.social_x,result.title,result.content].filter(Boolean).join(' ');
}

export function editorialQualityAssessment(result={},kind='article'){
  const text=readerFacingText(result);
  const reasons=[];
  const internal=INTERNAL_PATTERNS.filter(re=>re.test(text)).map(re=>re.source);
  if(internal.length)reasons.push('Reader-facing copy contains internal editorial/production language.');
  const aiCount=countMatches(text,AI_PATTERNS);
  if(aiCount>=1)reasons.push(`AI-ish/default phrasing detected (${aiCount} hit${aiCount===1?'':'s'}).`);
  const whetherCount=(text.match(/\bwhether\b/gi)||[]).length;
  if(whetherCount>=3)reasons.push(`The word \"whether\" is repeated too often (${whetherCount} times). Rewrite in more natural spoken English.`);

  const scores=result?.quality_scores&&typeof result.quality_scores==='object'?result.quality_scores:{};
  const required=kind==='component'
    ?['hook','human_voice','reader_payoff','memorability']
    :['stop_scroll','human_readability','friend_test','local_identity','conversation','practical_value','evidence_discipline'];
  const low=[];
  for(const key of required){
    const n=Number(scores[key]);
    if(Number.isFinite(n)&&n<8)low.push(`${key}=${n}`);
  }
  if(low.length)reasons.push(`Editorial quality scores below publishable target: ${low.join(', ')}.`);


  if(kind==='article'){
    const title=NORMALISE(result.article_title||result.title||'');
    const body=NORMALISE(result.article_body||result.content||'').toLowerCase();
    const promiseTerms=[...new Set((title.toLowerCase().match(/[a-z0-9'-]{5,}/g)||[]).filter(w=>!['peterborough','cambridgeshire','cambridge','norfolk','spotlight','which','what','where','when','should','could','would','worth','right','things','about','their','there','these','those','local'].includes(w)))];
    const hardPromise=promiseTerms.filter(w=>/^(?:tower|towers|price|prices|cost|costs|deposit|deposits|parking|dentist|dentists|restaurant|restaurants|takeaway|takeaways|survey|surveys|mortgage|mortgages|council|market|markets|shops|shopping|cathedral|festival|festivals|event|events|route|routes|check|checks|rules|rights)$/.test(w));
    const missing=hardPromise.filter(w=>!body.includes(w));
    if(missing.length)reasons.push(`Headline promise is not delivered in the article body: ${missing.join(', ')}.`);
  }

  if(kind==='component'){
    const body=NORMALISE(result.content||'');
    const title=NORMALISE(result.title||'');
    if(body.length<90)reasons.push('Supporting component is too thin to earn its slot.');
    if(/^(?:the )?(?:september|autumn) (?:reset|check|pick|buy|layer|tip|thing)/i.test(title)&&body.length<500)reasons.push('Supporting component uses a generic seasonal-filler framing.');
    if(/\b(?:buy|choose|look for|check)\b/i.test(body)&&!/\b(?:because|so that|which means|the catch|what goes wrong|if you|when you|instead|why)\b/i.test(body))reasons.push('Supporting component gives advice without a clear human problem or payoff.');
  }

  return {pass:reasons.length===0,reasons,aiCount};
}

export function deterministicComponentQualityAssessment(result={}){
  return editorialQualityAssessment({...result,quality_scores:{}},'component');
}

export function sourceClaimRelevance(source={},fields={}){
  const sourceText=NORMALISE([source.title,source.supports,source.description,source.url].filter(Boolean).join(' ')).toLowerCase();
  const articleText=NORMALISE([fields['Section Title'],fields['Core Reader Question'],fields['Local Proof Needed'],fields['Evidence Required']].filter(Boolean).join(' ')).toLowerCase();
  const stop=new Set(['what','when','where','which','should','could','would','about','before','after','their','there','these','those','with','from','your','have','will','into','than','then','this','that','local','cambridgeshire','cambridge','peterborough','norfolk','spotlight','article','people']);
  const words=s=>[...new Set((s.match(/[a-z0-9£'-]{4,}/g)||[]).filter(w=>!stop.has(w)))];
  const articleWords=words(articleText);
  const shared=articleWords.filter(w=>sourceText.includes(w));
  const authority=/\.gov\.uk|gov\.uk|nhs\.uk|police\.uk|parliament\.uk|fca\.org\.uk|ofcom\.org\.uk|moneyhelper\.org\.uk|official|primary/i.test(`${source.url||''} ${source.source_type||''}`);
  return {pass:shared.length>=2||(authority&&shared.length>=1),shared,authority};
}

export const EDITORIAL_QUALITY_VERSION='EDITORIAL-QUALITY-v3.42.0';
