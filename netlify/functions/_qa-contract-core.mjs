const text=v=>String(v??'').trim();

const MONTHS='January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';

export function normalizeMoneyToken(x){
  return String(x||'')
    .toLowerCase()
    .replace(/,/g,'')
    .replace(/\s+/g,'')
    .replace(/million$/,'m')
    .replace(/billion$/,'bn');
}

export function extractMoneyTokens(input=''){
  const s=String(input||'');
  const out=[];
  const push=v=>{const n=normalizeMoneyToken(v); if(n&&!out.includes(n))out.push(n);};
  // Sterling amounts. A suffix is accepted only as a complete unit token, so the "m" in
  // ordinary following words such as "meal", "menu" or "months" can never be consumed.
  for(const m of s.matchAll(/£\s*\d+(?:,\d{3})*(?:\.\d+)?(?:\s*(?:million|billion|bn|m)\b)?/gi))push(m[0]);
  // Pence-only material amounts are money too and should be traceable by the same contract.
  for(const m of s.matchAll(/\b\d+(?:\.\d+)?\s*p\b/gi))push(m[0]);
  return out;
}

export function moneyClaimValue(token){
  const s=normalizeMoneyToken(token);
  if(!s)return NaN;
  if(/^\d+(?:\.\d+)?p$/.test(s))return Number.parseFloat(s)/100;
  const body=s.replace(/^£/,'');
  let n=Number.parseFloat(body);
  if(!Number.isFinite(n))return NaN;
  if(body.endsWith('bn'))n*=1e9;
  else if(body.endsWith('m'))n*=1e6;
  return n;
}

export function moneyClaimKey(token){
  const n=moneyClaimValue(token);
  if(!Number.isFinite(n))return '';
  // Stable canonical GBP key. 6dp is enough to preserve ordinary tariff/unit values while
  // avoiding floating point formatting differences.
  return `gbp:${n.toFixed(6).replace(/0+$/,'').replace(/\.$/,'')}`;
}

export function extractNumericClaims(input=''){
  const s=String(input||'');
  const money=extractMoneyTokens(s);
  const percentages=[...new Set([...s.matchAll(/\b\d+(?:\.\d+)?\s*%/g)].map(m=>m[0].replace(/\s+/g,'')))];
  const dates=[...new Set([...s.matchAll(new RegExp(`\\b(?:[0-3]?\\d)\\s+(?:${MONTHS})\\s+\\d{4}\\b`,'gi'))].map(m=>m[0]))];
  const times=[...new Set([...s.matchAll(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi)].map(m=>m[0].replace(/\s+/g,'').toLowerCase()))];
  const durations=[...new Set([...s.matchAll(/\b\d+(?:\.\d+)?\s*(?:minutes?|hours?|days?|weeks?|months?|years?)\b/gi)].map(m=>m[0].replace(/\s+/g,' ').toLowerCase()))];
  const ranges=[...new Set([...s.matchAll(/\b\d+(?:\.\d+)?\s*(?:-|–|—|to)\s*\d+(?:\.\d+)?(?:\s*(?:%|p|minutes?|hours?|days?|weeks?|months?|years?))?/gi)].map(m=>m[0].replace(/\s+/g,' ').toLowerCase()))];
  return {money,percentages,dates,times,durations,ranges};
}

export function approvedEvidenceText(research=null,sources=[]){
  const parts=[];
  if(research){
    parts.push(text(research.research_summary));
    for(const s of Array.isArray(research.sources)?research.sources:[]){
      parts.push(text(s?.title),text(s?.supports),text(s?.url));
    }
  }
  for(const s of Array.isArray(sources)?sources:[]){
    parts.push(text(s?.title),text(s?.supports),text(s?.url));
  }
  return parts.filter(Boolean).join(' ');
}

export function moneyTraceability(packageText='',research=null,sources=[]){
  const materialMoney=extractMoneyTokens(packageText);
  const evidenceMoney=extractMoneyTokens(approvedEvidenceText(research,sources));
  const evidenceKeys=new Set(evidenceMoney.map(moneyClaimKey).filter(Boolean));
  const supported=new Set(materialMoney.filter(x=>evidenceKeys.has(moneyClaimKey(x))));
  return {materialMoney,evidenceMoney,supported,unsupported:materialMoney.filter(x=>!supported.has(x))};
}

// Scope-aware validation (patch v3, 13 Dec 2026). A brief declares its scope on the FIRST line of the existing 'Local Proof Needed'
// field as `SCOPE: UNIVERSAL|NATIONAL|JURISDICTION|ADAPTABLE|LOCAL`. UNIVERSAL, NATIONAL and JURISDICTION articles are not failed for lacking
// local facts (local proof is not the right test for a rule that is the same in every place). ADAPTABLE, LOCAL and any brief with no declaration
// keep the existing behaviour exactly. Every other safeguard (evidence, jurisdiction, independent review, writer QA) is unchanged.
export function declaredScope(fields={}){
  const m=text(fields['Local Proof Needed']).match(/^\s*SCOPE:\s*(UNIVERSAL|NATIONAL|JURISDICTION|ADAPTABLE|LOCAL)\b/i);
  return m?m[1].toUpperCase():'';
}
export function scopeExemptsLocalProof(fields={}){return ['UNIVERSAL','NATIONAL','JURISDICTION'].includes(declaredScope(fields))}

export function requiresStrongLocalIdentity(fields={}){
  if(scopeExemptsLocalProof(fields))return false;
  const proof=text(fields['Local Proof Needed']).toLowerCase();
  const evidence=text(fields['Evidence Required']).toLowerCase();
  const contract=`${proof} ${evidence}`;
  if(!contract)return false;
  // Hard local identity is required only when the approved contract explicitly asks for
  // local entities/examples/figures, not merely because the publication itself is local.
  // Patch v3: a trigger phrase that is itself negated ("No named agents", "do not use named venues") is an instruction NOT to name, not a demand for named proof.
  const re=/\b(named|local (?:business|businesses|venue|venues|place|places|example|examples|price|prices|road|roads|development|developments|case study|case studies)|specific (?:local|place|venue|business)|current (?:local )?(?:prices|menus|listings)|in[- ]area)\b/gi;
  for(const m of contract.matchAll(re)){
    const before=contract.slice(Math.max(0,m.index-28),m.index);
    if(/\b(?:no|not|never|nor|without|avoid|don'?t|cannot|can'?t|neither)\b[^.;\n]*$/i.test(before))continue;
    return true;
  }
  return false;
}

export function localIdentityDecision(fields={},pkg=null){
  const local=Number(pkg?.quality_scores?.local_identity);
  if(!Number.isFinite(local))return {pass:true,required:false,score:null};
  const required=requiresStrongLocalIdentity(fields);
  if(scopeExemptsLocalProof(fields))return {pass:true,required:false,score:local,scope:declaredScope(fields),note:`Declared scope ${declaredScope(fields)}: local identity score ${local}/10 is not a pass/fail test for this scope.`};
  if(required&&local<8)return {pass:false,required:true,score:local,reason:`Local identity score ${local}/10 is below the READY threshold of 8 for a brief that explicitly requires strong local proof.`};
  return {pass:true,required,score:local};
}


export function deterministicQaRepairPlan(readiness={}){
  const status=String(readiness?.status||'').toUpperCase().trim();
  const edits=Array.isArray(readiness?.suggested_edits)?readiness.suggested_edits.map(e=>({
    original:String(e?.original||'').trim(),
    replacement:String(e?.replacement||'').trim(),
    reason:String(e?.reason||'').trim()
  })).filter(e=>e.original&&e.replacement&&e.original!==e.replacement).slice(0,3):[];
  return {repairable:status==='MINOR EDIT'&&edits.length>0,status,edits};
}

export function deterministicQaRepairPrompt({basePrompt='',result={},readiness={}}={}){
  const plan=deterministicQaRepairPlan(readiness);
  if(!plan.repairable)return '';
  const instructions=plan.edits.map((e,i)=>`${i+1}. FIND/PROBLEM: ${e.original}\n   REQUIRED FIX: ${e.replacement}\n   WHY: ${e.reason||'Deterministic publication QA requires this correction.'}`).join('\n');
  return `${String(basePrompt||'').trim()}\n\nFINAL DETERMINISTIC QA REPAIR\nThe draft is already research-approved and otherwise publishable. Apply ONLY the concrete publication fixes below. Preserve the approved title, reader question, factual meaning, source boundaries, structure and useful local detail. Do not add new facts, new prices, new dates, new percentages, new source URLs or new claims merely to make the wording sound better. If a flagged rounded/derived figure is not directly supported, replace it with wording or an exact figure already supported by the approved Research Pack. Return the COMPLETE JSON package only.\n\n${instructions}\n\nCURRENT PACKAGE FOR REPAIR ONLY:\n${JSON.stringify(result).slice(0,14000)}`;
}
