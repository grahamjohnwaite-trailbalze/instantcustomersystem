import {TABLES,airtableRequest,cleanRecord,json,listAll,pick,publicError,readJson} from './_airtable.mjs';

const FIELDS=['QA Check Name','Issue','QA Area','QA Status','Problem Found','Fix Required','Fixed?','Checked By','Checked Date','Notes'];

export default async(request)=>{
  try{
    const method=request.method.toUpperCase();
    const url=new URL(request.url);
    if(method==='GET'){
      const issueId=url.searchParams.get('issueId');
      const area=String(url.searchParams.get('area')||'').trim();
      const records=(await listAll(TABLES.qa)).map(cleanRecord)
        .filter(({fields})=>!issueId||(fields.Issue||[]).includes(issueId))
        .filter(({fields})=>!area||String(fields['QA Area']||'')===area)
        .sort((a,b)=>String(b.createdTime||'').localeCompare(String(a.createdTime||'')));
      return json(200,{ok:true,records,count:records.length});
    }
    const data=await readJson(request);
    if(method==='POST'){
      const fields=pick(data.fields,FIELDS);
      if(!fields.Issue?.length)return json(400,{ok:false,error:'Issue is required.'});
      const result=await airtableRequest(TABLES.qa,{method:'POST',body:{fields,typecast:true}});
      return json(201,{ok:true,record:cleanRecord(result)});
    }
    if(method==='PATCH'){
      if(!data.id)return json(400,{ok:false,error:'QA check id is required.'});
      const fields=pick(data.fields,FIELDS);
      const result=await airtableRequest(TABLES.qa,{method:'PATCH',body:{records:[{id:data.id,fields}],typecast:true}});
      return json(200,{ok:true,record:cleanRecord(result.records[0])});
    }
    return json(405,{ok:false,error:'Method not allowed'});
  }catch(error){
    return publicError(error,'qa-checks');
  }
};
