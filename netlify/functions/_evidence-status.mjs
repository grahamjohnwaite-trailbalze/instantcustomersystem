// Only explicit observations are classified. No facts, dates or freshness
// windows are inferred from narrative prose or from the order of a source list.
export function classifyEvidence(observations = [], asOf = '') {
  const rows=structuredClone(observations);
  const timestamp=value=>value&&Number.isFinite(Date.parse(value))?Date.parse(value):null;
  const now=timestamp(asOf);
  const classified=[],applicable=[];
  for(const claimKey of [...new Set(rows.map(row=>row.claimKey))]){
    const group=rows.filter(row=>row.claimKey===claimKey);
    if(!claimKey||group.some(row=>!row.id))throw new Error('Evidence requires stable claim and observation identifiers.');
    const usable=group.filter(row=>row.reliable===true&&(row.authoritative===true||row.value===null));
    const replaced=new Set(usable.flatMap(row=>row.supersedes||[]));
    const candidates=usable.filter(row=>!replaced.has(row.id));
    const dated=candidates.filter(row=>timestamp(row.observedAt)!==null);
    const latestTime=dated.length?Math.max(...dated.map(row=>timestamp(row.observedAt))):null;
    const latest=candidates.filter(row=>latestTime===null||timestamp(row.observedAt)===latestTime);
    const unresolved=latest.some(row=>(row.conflictsWith||[]).some(id=>group.some(other=>other.id===id&&!replaced.has(id))));
    const fresh=row=>now!==null&&timestamp(row.observedAt)!==null&&timestamp(row.observedAt)<=now&&timestamp(row.verifiedThrough)!==null&&timestamp(row.verifiedThrough)>=now;
    const verified=latest.filter(row=>row.value!==null&&row.authoritative===true&&fresh(row));
    const conflicting=unresolved||new Set(verified.map(row=>JSON.stringify(row.value))).size>1;
    const uncertain=!latest.length||latest.some(row=>row.value===null)||verified.length!==latest.length;
    const status=conflicting?'Conflicting':uncertain?'Current uncertain':'Current verified';
    const active=conflicting?[...new Map([...latest,...group.filter(row=>latest.some(other=>(other.conflictsWith||[]).includes(row.id)))].map(row=>[row.id,row])).values()]:latest;
    const ids=active.map(row=>row.id);
    applicable.push({claimKey,status,value:status==='Current verified'?verified[0].value:null,sourceObservationIds:ids,currentAssertionAllowed:status==='Current verified',checkNeeded:status==='Current verified'?null:'Verify this claim using applicable authoritative current evidence; do not infer available or sold out.'});
    for(const row of group){
      const isLatest=ids.includes(row.id);
      const superseded=replaced.has(row.id)||(!isLatest&&latest.length>0&&timestamp(row.observedAt)!==null&&latestTime!==null&&timestamp(row.observedAt)<latestTime);
      classified.push({observation:row,status:superseded?'Superseded':isLatest?(status==='Current uncertain'&&row.value!==null&&!fresh(row)?'Historical':status):'Historical',currentAssertionAllowed:isLatest&&status==='Current verified',qualifiedBy:superseded?ids:[]});
    }
  }
  return {asOf:asOf||null,applicable,observations:classified};
}
