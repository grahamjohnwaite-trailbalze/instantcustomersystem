import {TABLES,listAll,cleanRecord,json,publicError,readJson} from './_airtable.mjs';
import {ensureContentAssetForReadySection} from './_content-asset-bank.mjs';

export default async(request)=>{
  try{
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const data=await readJson(request);
    const issueId=String(data.issueId||'').trim();
    const refreshExisting=data.refreshExisting===true;
    if(!issueId)return json(400,{ok:false,error:'issueId is required.'});
    const ready=(await listAll(TABLES.sections)).map(cleanRecord).filter(r=>(r.fields?.Issues||[]).includes(issueId)&&String(r.fields?.['Section Status']||'').toUpperCase()==='READY'&&String(r.fields?.['Section QA Result']||'').toUpperCase()==='PASS');
    const results=[];
    for(const r of ready){
      try{results.push({sectionId:r.id,...await ensureContentAssetForReadySection(r,{refreshExisting})})}
      catch(error){results.push({sectionId:r.id,ok:false,error:String(error?.message||error)})}
    }
    const failed=results.filter(x=>x.ok===false);
    return json(failed.length?409:200,{ok:!failed.length,ready:ready.length,linked:results.filter(x=>x.ok&&x.reason==='already-linked').length,refreshed:results.filter(x=>x.ok&&x.refreshed).length,processed:results.length-failed.length,failed:failed.length,results});
  }catch(error){return publicError(error,'backfill-content-assets')}
};
