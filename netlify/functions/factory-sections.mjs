import {TABLES,listAll,cleanRecord,json,publicError} from './_airtable.mjs';
import {reconcileSectionForFactory,FACTORY_STATE_AUTHORITY_VERSION} from './_article-state-core.mjs';

export default async(request)=>{
  try{
    const method=request.method.toUpperCase();
    if(method!=='GET')return json(405,{ok:false,error:'Method not allowed'});
    const url=new URL(request.url);
    const issueId=url.searchParams.get('issueId');
    const publicationId=url.searchParams.get('publicationId');
    if(!issueId&&!publicationId)return json(400,{ok:false,error:'issueId or publicationId is required.'});
    let allowedIssueIds=null;
    if(publicationId){
      const issues=(await listAll(TABLES.issues)).map(cleanRecord);
      allowedIssueIds=new Set(issues.filter(({fields})=>(fields.Publication||[]).includes(publicationId)).map(x=>x.id));
    }
    const records=(await listAll(TABLES.sections)).map(cleanRecord).map(reconcileSectionForFactory).filter(({fields})=>{
      const links=fields.Issues||[];
      if(issueId)return links.includes(issueId);
      return links.some(id=>allowedIssueIds.has(id));
    }).sort((a,b)=>Number(a.fields['Section Order']||999)-Number(b.fields['Section Order']||999));
    return json(200,{ok:true,records,count:records.length,stateAuthorityVersion:FACTORY_STATE_AUTHORITY_VERSION,endpoint:'factory-sections'});
  }catch(error){return publicError(error,'factory-sections')}
};
