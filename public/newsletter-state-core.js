(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.NewsletterStateCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const VERSION='1.0';
  const QA_CONTRACT_VERSION='newsletter-qa-contract-v7';
  function stable(value){
    if(value===null||value===undefined)return null;
    if(Array.isArray(value))return value.map(stable);
    if(typeof value==='object'){
      const out={};
      for(const k of Object.keys(value).sort())out[k]=stable(value[k]);
      return out;
    }
    if(typeof value==='number'&&!Number.isFinite(value))return String(value);
    return value;
  }
  function stableStringify(value){return JSON.stringify(stable(value));}
  function fnv1a64(text){
    let h=0xcbf29ce484222325n;
    const prime=0x100000001b3n;
    for(let i=0;i<text.length;i++){
      h^=BigInt(text.charCodeAt(i));
      h=BigInt.asUintN(64,h*prime);
    }
    return h.toString(16).padStart(16,'0');
  }
  function fingerprint(snapshot){return `nqa${VERSION}-${fnv1a64(stableStringify(snapshot))}`;}
  function qaStatus(result){return result&&result.hasFix?'Needs Fix':'Passed';}
  function normalizeFindings(findings=[]){
    return (Array.isArray(findings)?findings:[]).map(f=>({
      severity:String(f?.severity||'WARNING').toUpperCase()==='FIX'?'FIX':'WARNING',
      code:String(f?.code||''),
      message:String(f?.message||''),
      safeFix:!!f?.safeFix,
      blocks:Array.isArray(f?.blocks)?f.blocks.map(String):[]
    }));
  }
  function makeCheckpointNotes({fingerprint:fp,result,checkedAt=new Date().toISOString(),stateVersion=QA_CONTRACT_VERSION}={}){
    const findings=normalizeFindings(result?.findings||[]);
    const payload={stateVersion,fingerprint:String(fp||''),checkedAt:String(checkedAt),hasFix:!!result?.hasFix,warningCount:findings.filter(x=>x.severity==='WARNING').length,findings};
    return `NEWSLETTER QA CHECKPOINT v1\n${JSON.stringify(payload)}\nEND NEWSLETTER QA CHECKPOINT`;
  }
  function parseCheckpointNotes(notes=''){
    const matches=[...String(notes||'').matchAll(/NEWSLETTER QA CHECKPOINT v1\n([\s\S]*?)\nEND NEWSLETTER QA CHECKPOINT/g)];
    if(!matches.length)return null;
    try{return JSON.parse(matches[matches.length-1][1]);}catch{return null;}
  }
  function countRecoveryBatches(notesList=[],contract=QA_CONTRACT_VERSION){
    const ids=new Set();
    const esc=String(contract||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const re=new RegExp(`QA RECOVERY BATCH: ${esc}\\|([^\\n]+)`,'g');
    for(const notes of Array.isArray(notesList)?notesList:[]){
      for(const m of String(notes||'').matchAll(re))ids.add(String(m[1]||'').trim());
    }
    return ids.size;
  }
  function restoreState(record,currentFingerprint,{requiredStateVersion=QA_CONTRACT_VERSION}={}){
    if(!record)return {status:'missing',result:null,reason:'No saved Final Newsletter QA result exists for this issue.'};
    const p=parseCheckpointNotes(record.fields?.Notes||'');
    if(!p||!p.fingerprint)return {status:'invalid',result:null,reason:'The saved Final Newsletter QA checkpoint is incomplete, so a fresh check is required.'};
    if(String(p.stateVersion||'')!==String(requiredStateVersion||''))return {status:'stale',result:null,reason:`Final Newsletter QA rules changed from ${p.stateVersion||'an older contract'} to ${requiredStateVersion}. A fresh whole-issue QA check is required before publication handoff.`};
    const savedStatus=String(record.fields?.['QA Status']||'');
    if(savedStatus!=='Passed'&&savedStatus!=='Needs Fix')return {status:'stale',result:null,reason:'The saved Final Newsletter QA result was invalidated by a later newsletter change.'};
    if(String(p.fingerprint)!==String(currentFingerprint))return {status:'stale',result:null,reason:'The newsletter changed after the saved Final Newsletter QA result, so a fresh check is required.'};
    const findings=normalizeFindings(p.findings||[]);
    const hasFix=!!p.hasFix||savedStatus==='Needs Fix'||findings.some(x=>x.severity==='FIX');
    return {status:'restored',result:{hasFix,warningCount:findings.filter(x=>x.severity==='WARNING').length,findings,restored:true,fingerprint:p.fingerprint},reason:''};
  }
  return {VERSION,QA_CONTRACT_VERSION,stableStringify,fingerprint,qaStatus,normalizeFindings,makeCheckpointNotes,parseCheckpointNotes,countRecoveryBatches,restoreState};
});
