import {json,publicError,readJson} from './_airtable.mjs';
import {finalizeSavedWriterCheckpoint} from './research-section-background.mjs';

export default async(request)=>{
  try{
    if(request.method.toUpperCase()!=='POST')return json(405,{ok:false,error:'Method not allowed'});
    const data=await readJson(request);
    const result=await finalizeSavedWriterCheckpoint({sectionId:data.sectionId,runId:data.runId,articleMode:data.articleMode,publicationName:data.publicationName});
    return json(200,result);
  }catch(error){return publicError(error,'checkpoint-finalizer')}
};
