import {TABLES,airtableRequest,cleanRecord,json,listAll,pick,publicError,readJson} from './_airtable.mjs';
const FIELDS=['Component Name','Issue','Publication','Component Type','Position','Component Copy','CTA Text','CTA URL','Status','Sponsor / Partner','Notes'];
export default async(request)=>{
 try{
  const method=request.method.toUpperCase();const url=new URL(request.url);
  if(method==='GET'){const issueId=url.searchParams.get('issueId');const records=(await listAll(TABLES.components)).map(cleanRecord).filter(({fields})=>!issueId||(fields.Issue||[]).includes(issueId)).sort((a,b)=>Number(a.fields.Position||999)-Number(b.fields.Position||999));return json(200,{ok:true,records,count:records.length})}
  const data=await readJson(request);
  if(method==='POST'){const fields=pick(data.fields,FIELDS);if(!fields.Issue?.length)return json(400,{ok:false,error:'Issue is required.'});const result=await airtableRequest(TABLES.components,{method:'POST',body:{fields,typecast:true},params:{},timeoutMs:20000});return json(201,{ok:true,record:cleanRecord(result)})}
  if(method==='PATCH'){if(!data.id)return json(400,{ok:false,error:'Component id is required.'});const fields=pick(data.fields,FIELDS);const result=await airtableRequest(TABLES.components,{method:'PATCH',body:{records:[{id:data.id,fields}],typecast:true}});return json(200,{ok:true,record:cleanRecord(result.records[0])})}
  return json(405,{ok:false,error:'Method not allowed'});
 }catch(error){return publicError(error,'issue-components')}
};
