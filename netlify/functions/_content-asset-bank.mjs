import {TABLES,airtableRequest,cleanRecord} from './_airtable.mjs';

const arr=v=>Array.isArray(v)?v:[];
const text=v=>String(v??'').trim();
const escFormula=v=>String(v||'').replace(/'/g,"\\'");

export function masterArticlePackageFromNotes(notes=''){
  const matches=[...String(notes||'').matchAll(/MASTER ARTICLE PACKAGE v1\n([\s\S]*?)\nEND MASTER ARTICLE PACKAGE/g)];
  if(!matches.length)return null;
  try{return JSON.parse(matches[matches.length-1][1])}catch{return null}
}

export function deterministicAssetId(sectionId=''){
  return `FACTORY-${String(sectionId||'').replace(/[^A-Za-z0-9]/g,'').toUpperCase()}-V1`;
}

function sourceText(pkg={}){
  return arr(pkg.sources).map((s,i)=>`${i+1}. ${text(s?.title)}\n${text(s?.url)}${text(s?.supports)?`\nSupports: ${text(s.supports)}`:''}`).join('\n\n');
}

function publishingPackageNote({sectionId,pkg,expectedUrl=''}){
  const payload={
    source_section_id:sectionId,
    title:text(pkg.article_title||pkg.newsletter_headline),
    subheading:text(pkg.article_subhead),
    short_description:text(pkg.short_content_description||pkg.summary_content||pkg.summary_subhead),
    article_description:text(pkg.article_description||pkg.summary_subhead||pkg.summary_content),
    seo_title:text(pkg.seo_title),
    seo_description:text(pkg.seo_description),
    slug:text(pkg.url_path).replace(/^\/+|\/+$/g,''),
    keywords:text(pkg.keywords),
    newsletter_headline:text(pkg.newsletter_headline),
    newsletter_teaser:text(pkg.newsletter_teaser),
    cta_text:text(pkg.cta_text),
    facebook:text(pkg.social_facebook),
    linkedin:text(pkg.social_linkedin),
    x:text(pkg.social_x),
    image_prompt:text(pkg.featured_image_brief),
    image_alt:text(pkg.featured_image_alt),
    partner_expert_angle:text(pkg.partner_expert_angle),
    reader_links:arr(pkg.reader_links).map(x=>({label:text(x?.label),url:text(x?.url)})).filter(x=>x.url),
    expected_published_url:text(expectedUrl)
  };
  return `LETTERMAN PUBLISHING PACKAGE v1\n${JSON.stringify(payload,null,2)}\nEND LETTERMAN PUBLISHING PACKAGE`;
}

async function issueAndPublication(sectionFields={}){
  const issueId=arr(sectionFields.Issues)[0];
  if(!issueId)return {issue:null,publication:null};
  const issueRes=await airtableRequest(TABLES.issues,{params:{filterByFormula:`RECORD_ID()='${escFormula(issueId)}'`,maxRecords:'1'}});
  const issue=issueRes.records?.[0];
  const publicationId=arr(issue?.fields?.Publication)[0];
  if(!publicationId)return {issue,publication:null};
  const pubRes=await airtableRequest(TABLES.publications,{params:{filterByFormula:`RECORD_ID()='${escFormula(publicationId)}'`,maxRecords:'1'}});
  return {issue,publication:pubRes.records?.[0]||null};
}

function expectedArticleUrl(publicationFields={},pkg={}){
  const slug=text(pkg.url_path).replace(/^\/+|\/+$/g,'');
  const base=text(publicationFields['Main URL']).replace(/\/+$/,'');
  return base&&slug?`${base}/a/${slug}`:'';
}

export async function ensureContentAssetForReadySection(sectionRecord,{pkg=null,research=null,refreshExisting=false}={}){
  if(!sectionRecord?.id)throw new Error('Section record is required for Content Asset banking.');
  const sectionFields=sectionRecord.fields||{};
  const status=text(sectionFields['Section Status']).toUpperCase();
  const qa=text(sectionFields['Section QA Result']).toUpperCase();
  if(status!=='READY'||qa!=='PASS')return {ok:true,skipped:true,reason:'section-not-ready'};

  const linked=arr(sectionFields['Content Asset']);

  const pack=pkg||masterArticlePackageFromNotes(sectionFields.Notes);
  if(!pack)throw new Error('READY section has no MASTER ARTICLE PACKAGE v1; permanent Content Asset cannot be created safely.');

  const assetKey=deterministicAssetId(sectionRecord.id);
  let asset=null;
  if(linked.length){const linkedRes=await airtableRequest(TABLES.assets,{params:{filterByFormula:`RECORD_ID()='${escFormula(linked[0])}'`,maxRecords:'1'}});asset=linkedRes.records?.[0]||null}
  if(!asset){const existingRes=await airtableRequest(TABLES.assets,{params:{filterByFormula:`{Asset ID}='${escFormula(assetKey)}'`,maxRecords:'1'}});asset=existingRes.records?.[0]||null}
  const {publication}=await issueAndPublication(sectionFields);
  const publicationId=publication?.id||'';
  const expectedUrl=expectedArticleUrl(publication?.fields||{},pack);

  if(!asset){
    const fields={
      'Asset ID':assetKey,
      ...(publicationId?{'Publication':[publicationId]}:{}),
      'Headline':text(pack.article_title||pack.newsletter_headline||sectionFields['Section Title']),
      'Subhead':text(pack.article_subhead),
      'Article':text(sectionFields['Section Final Copy']),
      'Research Pack':text(research?.research_summary||pack.evidence_summary),
      'Sources':sourceText(pack),
      'Status':'READY',
      'Version':'V1',
      'Created Date':new Date().toISOString().slice(0,10),
      'Newsletter Teaser':text(pack.newsletter_teaser),
      'Facebook Post':text(pack.social_facebook),
      'Image Prompt':text(pack.featured_image_brief),
      'SEO Title':text(pack.seo_title),
      'SEO Description':text(pack.seo_description),
      'Notes':publishingPackageNote({sectionId:sectionRecord.id,pkg:pack,expectedUrl}),
      'Issue Sections':[sectionRecord.id]
    };
    const created=await airtableRequest(TABLES.assets,{method:'POST',body:{records:[{fields}],typecast:true}});
    asset=created.records?.[0];
    if(!asset)throw new Error('Content Asset creation returned no record.');
  }

  if(asset&&refreshExisting){
    const refreshFields={
      'Headline':text(pack.article_title||pack.newsletter_headline||sectionFields['Section Title']),
      'Subhead':text(pack.article_subhead),
      'Article':text(sectionFields['Section Final Copy']),
      'Research Pack':text(research?.research_summary||pack.evidence_summary),
      'Sources':sourceText(pack),
      'Status':'READY','Version':'V1',
      'Newsletter Teaser':text(pack.newsletter_teaser),
      'Facebook Post':text(pack.social_facebook),
      'Image Prompt':text(pack.featured_image_brief),
      'SEO Title':text(pack.seo_title),
      'SEO Description':text(pack.seo_description),
      'Notes':publishingPackageNote({sectionId:sectionRecord.id,pkg:pack,expectedUrl})
    };
    const refreshed=await airtableRequest(TABLES.assets,{method:'PATCH',body:{records:[{id:asset.id,fields:refreshFields}],typecast:true}});
    asset=refreshed.records?.[0]||asset;
  }
  const linkedSection=linked.length&&linked[0]===asset.id?{records:[sectionRecord]}:await airtableRequest(TABLES.sections,{method:'PATCH',body:{records:[{id:sectionRecord.id,fields:{'Content Asset':[asset.id]}}],typecast:true}});
  return {ok:true,created:!linked.length&&assetKey===text(asset.fields?.['Asset ID']),refreshed:!!refreshExisting,asset:cleanRecord(asset),record:cleanRecord(linkedSection.records?.[0]||sectionRecord),expectedUrl};
}
