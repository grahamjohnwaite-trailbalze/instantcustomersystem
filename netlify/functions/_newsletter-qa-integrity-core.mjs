const STOP=new Set(`what when where which who why how should could would will can does did doing done the and for with from into onto before after about your you our their this that these those home house property local newsletter reader readers peterborough cambridgeshire norfolk seller sellers buyer buyers article guide checklist first right now really actually usually need needs make makes making get gets getting help helps helping thing things one two three four five six seven eight nine ten`.split(/\s+/));

export function isMasterBlock(block={}){
  return String(block.kind||'').toLowerCase()==='article' || !!block.articleMeta;
}

export function authoritativeRoleCounts(blocks=[]){
  const masters=blocks.filter(isMasterBlock).length;
  return {masters,supporting:blocks.length-masters,total:blocks.length};
}

function tokens(text=''){
  return String(text||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9£]+/g,' ').split(/\s+/).filter(w=>w.length>2&&!STOP.has(w));
}
function bigrams(list=[]){return new Set(list.slice(0,-1).map((w,i)=>`${w} ${list[i+1]}`))}
export function supportMasterSimilarity(support={},master={}){
  const s=tokens([support.title,support.purpose,support.content,support.cta,support.button].filter(Boolean).join(' '));
  const m=tokens([master.title,master.purpose,master.content,master.cta,master.button].filter(Boolean).join(' '));
  const S=new Set(s),M=new Set(m);if(!S.size||!M.size)return {coverage:0,shared:0,bigrams:0};
  let shared=0;for(const w of S)if(M.has(w))shared++;
  let bi=0;const SB=bigrams(s),MB=bigrams(m);for(const x of SB)if(MB.has(x))bi++;
  return {coverage:shared/S.size,shared,bigrams:bi};
}

export function deterministicNewsletterIntegrityFindings(blocks=[],profile={}){
  const findings=[];
  const counts=authoritativeRoleCounts(blocks);
  const sectionRange=Array.isArray(profile.targetSections)?profile.targetSections:[12,30];
  const masterRange=Array.isArray(profile.targetMasters)?profile.targetMasters:[5,10];
  if(counts.total<sectionRange[0])findings.push({severity:'FIX',code:'ARCHITECTURE_SECTION_MINIMUM',message:`Issue has ${counts.total} reader-facing blocks; active profile minimum is ${sectionRange[0]}. Refill the missing editorial support positions before publication handoff.`,blocks:[],safeFix:false});
  if(counts.total>sectionRange[1])findings.push({severity:'WARNING',code:'ARCHITECTURE_SECTION_MAXIMUM',message:`Issue has ${counts.total} reader-facing blocks; active profile maximum is ${sectionRange[1]}.`,blocks:[],safeFix:false});
  if(counts.masters<masterRange[0]||counts.masters>masterRange[1])findings.push({severity:'WARNING',code:'ARCHITECTURE_MASTER_COUNT',message:`Issue has ${counts.masters} Master Articles; active profile range is ${masterRange[0]}–${masterRange[1]}.`,blocks:[],safeFix:false});

  const masters=blocks.filter(isMasterBlock),supports=blocks.filter(b=>!isMasterBlock(b));
  for(const s of supports){
    let best=null;
    for(const m of masters){const sim=supportMasterSimilarity(s,m);if(!best||sim.coverage>best.sim.coverage||(sim.coverage===best.sim.coverage&&sim.shared>best.sim.shared))best={m,sim};}
    if(!best)continue;
    const {coverage,shared,bigrams:bi}=best.sim;
    const substantial=(shared>=5&&coverage>=0.55)||(shared>=6&&coverage>=0.45&&bi>=1)||(shared>=5&&coverage>=0.45&&bi>=2);
    if(substantial){
      findings.push({severity:'FIX',code:'SUPPORTING_MASTER_DUPLICATION',message:`Supporting component “${s.title||'Untitled component'}” substantially overlaps Master Article “${best.m.title||'Untitled article'}” instead of adding a distinct reader job. Regenerate the supporting component with a different angle.`,blocks:[s.uid].filter(Boolean),safeFix:true});
    }
  }
  for(let i=0;i<supports.length;i++)for(let j=i+1;j<supports.length;j++){
    const a=supports[i],b=supports[j],sim=supportMasterSimilarity(b,a);
    const {coverage,shared,bigrams:bi}=sim;
    // Catch both near-copy supports and realistic unequal-length repeats.
    // The absolute-overlap branch matters when one component adds extra framing around
    // the same evidence/action, which can push percentage coverage below the proportional
    // thresholds even though readers still receive materially duplicated advice.
    const absoluteRepeat=(shared>=12&&bi>=4)||(shared>=16&&bi>=2);
    const substantial=absoluteRepeat||(shared>=5&&coverage>=0.58)||(shared>=6&&coverage>=0.48&&bi>=1)||(shared>=5&&coverage>=0.48&&bi>=2);
    if(substantial){
      findings.push({severity:'FIX',code:'SUPPORTING_COMPONENT_DUPLICATION',message:`Supporting component “${b.title||'Untitled component'}” substantially repeats supporting component “${a.title||'Untitled component'}”. Keep the earlier reader job and regenerate the later component with a different angle.`,blocks:[b.uid].filter(Boolean),safeFix:true});
    }
  }
  return findings;
}

export function sanitizeModelFindings(findings=[],blocks=[],profile={}){
  const counts=authoritativeRoleCounts(blocks);
  const masterIds=new Set(blocks.filter(isMasterBlock).map(b=>String(b.uid||'')));
  const supportIds=new Set(blocks.filter(b=>!isMasterBlock(b)).map(b=>String(b.uid||'')));
  return (Array.isArray(findings)?findings:[]).filter(f=>{
    const msg=String(f?.message||'');
    const code=String(f?.code||'');
    const ids=(Array.isArray(f?.blocks)?f.blocks:[]).map(String);
    // Architecture counts are deterministic. Never retain a model-invented Master count.
    if(/ARCHITECTURE|MASTER_COUNT|MASTER RANGE/i.test(code)||/\b\d+\s+Master Articles?\b|Master Articles?.*(?:exceed|outside|range)|architecture.*Master/i.test(msg))return false;
    // A model may discuss a "Master Article" only if every referenced block is actually a Master.
    if(/Master Article/i.test(msg)&&ids.some(id=>supportIds.has(id)))return false;
    // Likewise, do not describe an authoritative Master record as a supporting component.
    if(/supporting (?:component|block)/i.test(msg)&&ids.some(id=>masterIds.has(id))&&!ids.some(id=>supportIds.has(id)))return false;
    return true;
  });
}
