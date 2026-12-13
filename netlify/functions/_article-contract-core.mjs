export function buildArticleContract(fields={}){
  const title=String(fields['Section Title']||'').trim();
  const question=String(fields['Core Reader Question']||'').trim();
  const problem=String(fields['Universal Reader Problem']||'').trim();
  const localProof=String(fields['Local Proof Needed']||'').trim();
  const evidenceRequired=String(fields['Evidence Required']||'').trim();
  const publication=String(fields.__publicationName||fields['Publication Name']||'').trim();
  return Object.freeze({
    title,
    reader_job:question||title,
    core_question:question,
    universal_problem:problem,
    local_proof_needed:localProof,
    evidence_required:evidenceRequired,
    publication
  });
}

function norm(v=''){return String(v||'').toLowerCase().replace(/[’']/g,"'").replace(/\s+/g,' ').trim()}

/**
 * Generic claim-semantics classifier for the ONE Article Contract validator.
 * It does not rewrite or relax the approved brief. It tells the validator what
 * kind of proposition the reader job contains so subjective/editorial wording
 * is not accidentally treated as a statistical or countywide factual claim.
 */
export function evidenceProfile(fields={}){
  const contract=buildArticleContract(fields);
  const title=norm(contract.title), q=norm(contract.reader_job), proof=norm(contract.local_proof_needed), req=norm(contract.evidence_required);
  const blob=[title,q,proof,req].join(' ');
  const explicitMetric=/\b(cheapest|lowest|highest|exact|percentage|percent|rate|average|median|how much|how many|rank(?:ed|ing)?|league table|survey|poll|statistic|statistically|measured|compare(?:d|s|ing)? prices?|like[- ]for[- ]like)\b/.test(blob);
  const current=/\b(this month|right now|currently|today|latest|current)\b/.test(blob);
  const market=/\b(house prices?|property prices?|rents?|rental market|housing market|asking prices?|achieved prices?|sold prices?|time to sell|buyer demand|housing supply)\b/.test(blob);
  if(current&&market){
    return {
      code:'CURRENT_MARKET',claim_semantics:'MEASURED_FACT_WITH_REPORTING_LAG',default_treatment:'VERIFIED',
      policy:'Use the latest authoritative local lagging dataset together with genuinely current reputable leading indicators where same-period local official data do not yet exist. State dates and geography honestly. Do not require a same-month local achieved-price dataset if the official reporting cycle makes that impossible.'
    };
  }
  const civic=/\b(council|county council|district council|borough council|public money|public spending|budget|capital programme|investment|taxpayers?)\b/.test(blob)&&/\b(spend|spending|budget|invest|investment|money|notice|visible|see|feel|benefit)\b/.test(blob);
  if(civic){
    return {
      code:'CIVIC_SPEND',claim_semantics:'PUBLIC_DECISION_PLUS_EDITORIAL_JUDGEMENT',default_treatment:'EDITORIAL',
      policy:'For a forward-looking or broad resident-visibility question, official approved spending plus named service/project/purpose/status can establish the factual base. Measured post-delivery outcomes are required only when the reader job asks whether spending has already worked or delivered a measured result. Editorial judgement about what residents may notice must be labelled as judgement, not fact.'
    };
  }
  const multiAuthority=/\b(energy|electricity|gas|water|council tax|broadband|mobile|phone|subscription|subscriptions|recurring payments?|household bills?)\b/.test(blob)&&/\b(check|checking|bill|bills|tariff|price cap|discount|charge|charges|contract|renew|renewal)\b/.test(blob);
  if(multiAuthority){
    return {
      code:'MULTI_AUTHORITY_PRACTICAL',claim_semantics:'PRACTICAL_TRIGGER',default_treatment:'VERIFIED',
      policy:'Judge each factual claim at the geography of the authority that actually governs it. UK-wide regulator rules may validly apply to local readers; regional utility evidence may cover the publication area; district evidence is needed only for genuinely district-variable claims. A reason to check a bill this month can include an imminent announced change or contract/renewal trigger, not only a change that began inside the calendar month.'
    };
  }
  const valueComparison=/\b(worth choosing|worth using|worth it|obvious alternatives?|local shops?|local markets?|farm shops?|trade[- ]?off|value for money)\b/.test(blob);
  if(valueComparison&&!explicitMetric){
    return {
      code:'COMPARISON_VALUE',claim_semantics:'EDITORIAL_DECISION_FRAMEWORK',default_treatment:'EDITORIAL',
      policy:'Verify the objective inputs the reader needs (for example current price, range, provenance, hours, availability, delivery or travel context) and allow the conclusion about when an option is worth choosing to be editorial judgement. Do not demand an independent like-for-like market study unless the approved contract explicitly promises cheapest/best-price superiority or another measurable ranking.'
    };
  }
  const subjective=/\b(strongest loyal following|most often|favourite|favorite|best loved|most loved|most popular|keeps? people going back|loyal following|which .* worth|best supported|what catches .* out)\b/.test(blob);
  if(subjective&&!explicitMetric){
    return {
      code:'OPEN_EDITORIAL',claim_semantics:'OPEN_DISCOVERY',default_treatment:'EDITORIAL',
      policy:'This is an open/editorial reader-discovery question, not an instruction to invent a representative poll or statistically prove a countywide winner. Multiple credible current local examples/proxies can be sufficient if the finished article clearly frames any ranking as editorial judgement, does not claim objective consensus, and invites/permits reader disagreement.'
    };
  }
  return {
    code:'GENERAL_FACT',claim_semantics:'FACTUAL_ANSWER',default_treatment:'VERIFIED',
    policy:'Apply the normal Article Contract: retain only evidence that materially supports the approved reader job, require current/authoritative evidence in proportion to claim risk, and fail closed when a factual premise needed for the answer is not supported.'
  };
}

export function evidenceValidationPrompt(fields={},research={}){
  const contract=buildArticleContract(fields);
  const profile=evidenceProfile(fields);
  const sources=(Array.isArray(research?.sources)?research.sources:[]).map((s,i)=>({
    index:i,title:String(s?.title||''),url:String(s?.url||''),supports:String(s?.supports||''),source_type:String(s?.source_type||'')
  }));
  return `You are the ONE evidence validator for an automated publishing system.\n\nAPPROVED ARTICLE CONTRACT (immutable)\n${JSON.stringify(contract,null,2)}\n\nCLAIM / EVIDENCE PROFILE\n${JSON.stringify(profile,null,2)}\n\nCANDIDATE SOURCES\n${JSON.stringify(sources,null,2)}\n\nYour job is not to rewrite or relax the article. Judge whether the candidate evidence supports the approved reader job at the correct claim semantics. Interpreting an editorial judgement as editorial judgement is NOT changing the Article Contract.\n\nRules:\n- Reject a source if it is only connected by the place name, a number, or a generic word.\n- Reject sources that do not support a factual input needed to answer the core question.\n- Apply the CLAIM / EVIDENCE PROFILE above. Do not silently escalate an editorial/open question into a demand for a representative poll, objective winner or unavailable dataset.\n- For comparisons/list articles, keep enough distinct current examples to make the promised comparison real. A headline or roundup that merely says several places exist is NOT sufficient unless the retained evidence exposes the candidate identities and usable distinguishing facts. Recommendation/list articles should normally retain at least two distinct article-specific sources; one-source list claims must fail closed rather than asking the writer to invent the missing examples.\n- For current/live factual claims, use evidence current enough for the underlying reporting system. Reporting lag is not itself insufficiency when the latest authoritative local measure is combined with current legitimate leading evidence and the dates/geography can be stated honestly.\n- For multi-authority practical articles, evidence is local enough when it comes from the authority/regulator/utility whose rule or tariff actually governs the reader; do not require a Norfolk/Peterborough/Cambridgeshire duplicate of a UK-wide rule.\n- For editorial/value/popularity questions, verify the factual inputs and examples. Do not require proof of a statistically definitive winner unless the Article Contract explicitly requires an objective metric.\n- For public-spending questions, distinguish approved/current spending and named projects/services from measured post-delivery outcomes. Require outcome evidence only when the reader job asks whether it has already worked.\n- For high-stakes claims, prefer authoritative/primary evidence and do not infer missing facts.\n- Do not substitute a different question because evidence is easier to find.\n- If evidence needed under the correct profile is missing, mark sufficient false.\n- Failure is allowed. Never manufacture sufficiency.\n\nReturn ONLY valid JSON:\n{\n  "sufficient": true,\n  "treatment": "VERIFIED|EDITORIAL|ATTRIBUTED",\n  "kept_indices": [0,1],\n  "rejected":[{"index":2,"reason":"specific reason"}],\n  "missing_required":["specific evidence still required"],\n  "reason":"one sentence explaining the decision"\n}`;
}

export function applyEvidenceValidation(research={},decision={},fields={}){
  const sources=Array.isArray(research?.sources)?research.sources:[];
  const keep=[...new Set(Array.isArray(decision?.kept_indices)?decision.kept_indices:[])].filter(i=>Number.isInteger(i)&&i>=0&&i<sources.length);
  const kept=keep.map(i=>sources[i]);
  const missing=(Array.isArray(decision?.missing_required)?decision.missing_required:[]).map(String).filter(Boolean);
  const contract=buildArticleContract(fields);
  const rq=norm(`${contract.title} ${contract.reader_job}`);
  const recommendationList=/\b(?:which|best|top|where|worth|recommend(?:ed|ation)?|shortlist)\b[\s\S]{0,100}\b(?:shops?|restaurants?|pubs?|cafes?|cafés|bars?|takeaways?|venues?|places?|options?|spots?|markets?|producers?|burgers?|chippies|meals?|brunch|desserts?)\b|\b(?:shops?|restaurants?|pubs?|cafes?|cafés|bars?|takeaways?|venues?|places?|options?|spots?|markets?|producers?|burgers?|chippies|meals?|brunch|desserts?)\b[\s\S]{0,100}\b(?:which|best|top|worth|recommend)\b/i.test(rq);
  const distinctSources=new Set(kept.map(s=>norm(String(s?.url||s?.title||''))).filter(Boolean)).size;
  if(decision?.sufficient===true&&recommendationList&&distinctSources<2){
    missing.push('Recommendation/list article requires at least two distinct article-specific sources with concrete candidate identities and distinguishing facts. A headline or roundup that only says a list exists is not enough.');
  }
  const sufficient=decision?.sufficient===true && kept.length>0 && missing.length===0;
  const requested=String(decision?.treatment||'').toUpperCase();
  const treatment=['VERIFIED','EDITORIAL','ATTRIBUTED'].includes(requested)?requested:(research.editorial_state==='EDITORIAL'?'EDITORIAL':research.editorial_state==='ATTRIBUTED'?'ATTRIBUTED':'VERIFIED');
  const out={...research,sources:kept,research_status:sufficient?'Sufficient':'Insufficient',editorial_state:sufficient?treatment:'BLOCKED'};
  out.contract_validation={sufficient,treatment:sufficient?treatment:'BLOCKED',reason:String(decision?.reason||''),rejected:Array.isArray(decision?.rejected)?decision.rejected:[],kept_indices:keep};
  out.required_now_missing=sufficient?[]:[...new Set([...(Array.isArray(research?.required_now_missing)?research.required_now_missing:[]),...missing])];
  out.missing_evidence=sufficient?[]:[...new Set([...(Array.isArray(research?.missing_evidence)?research.missing_evidence:[]),...missing,String(decision?.reason||'Evidence did not satisfy the approved article contract.')].filter(Boolean))];
  delete out.core_evidence_relaxed;
  delete out.open_question_verified;
  delete out.independent_question_recovery;
  return out;
}
