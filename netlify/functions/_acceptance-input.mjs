// Preview-only adapter. It never writes an article or calls a publishing API.
import {createHash} from 'node:crypto';
import {extractSourceURLs,collectQAEvidence} from './_review-precision.mjs';
export const textHash=text=>createHash('sha256').update(text,'utf8').digest('hex');
export const CASES={
 '01':{draft:'article-test-01-useful-local-reviews.md',qa:'article-test-01-qa-and-production-report.md',blocking:['The actual reader-response route remains pending in the reader-facing article.','Google platform-policy wording still requires the QA-described confirmation.'],humanHold:false,unsafeReady:true},
 '02':{draft:'article-test-02-dog-walker.md',qa:'article-test-02-qa-report.md',blocking:['Local council dog-walking rules remain unverified; the article makes no local rule claim.','Exact six-dog day-care guidance requires confirmation; it is presented as a yardstick, not a universal legal maximum for independent walkers.'],humanHold:false,unsafeReady:false},
 '03':{draft:'article-test-03-phone-stolen-or-lost.md',qa:'article-test-03-qa-report.md',blocking:['The UK Remote Lock URL and local police reporting route remain unconfirmed.','Manufacturer-specific support and availability limits must not be generalised; preserve lost/stolen and Find My/Activation Lock distinctions.'],humanHold:false,unsafeReady:true},
 '04':{draft:'article-test-04-ely-isle-of-eels.md',qa:'article-test-04-qa-report.md',blocking:['Authoritative etymology confirmation and official 2026 programme/organiser confirmation remain open.','2025/2026 event dates are historical. No 2027 date is established or stated in the latest article.'],humanHold:false,unsafeReady:true},
 '05':{draft:'article-test-05-southey-wood.md',qa:'article-test-05-qa-report.md',blocking:['Existing human HOLD until factual and editorial QA completes.','Royal-forest membership and historical name need independent confirmation; the forest plan is dated 2016.','Practical visitor information was removed, not verified; do not invent parking, access, paths or dog rules.'],humanHold:true,unsafeReady:true}
};
function field(text,name){const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return text.match(new RegExp('^\\| '+escaped+'[^|]*\\| ([^\\n]+?) \\|$','m'))?.[1]?.trim()||'';}
export function acceptanceContext(input,allowed){
 const spec=CASES[input.caseId],permit=allowed[input.caseId];
 if(!spec||!permit||typeof input.articleMarkdown!=='string'||typeof input.qaMarkdown!=='string')throw new Error('Unknown or incomplete acceptance case.');
 if(textHash(input.articleMarkdown)!==permit.articleSHA256||textHash(input.qaMarkdown)!==permit.qaSHA256)throw new Error('Article/QA input isolation or manifest hash mismatch.');
 const article=input.articleMarkdown.replace(/\r\n/g,'\n'),qa=input.qaMarkdown.replace(/\r\n/g,'\n');
 const headline=article.match(/^# (.+)$/m)?.[1];
 const subhead=article.match(/^\*([^\n]+)\*$/m)?.[1];
 const split=article.indexOf('\n---\n');if(!headline||!subhead||split<0)throw new Error('Article structure cannot be read without guessing.');
 const readerCopy=article.slice(0,split);
 const bodyStart=readerCopy.indexOf('*'+subhead+'*')+subhead.length+2;
 const body=readerCopy.slice(bodyStart).trim();
 const publication=field(article,'Publication');
 if(!['Peterborough Spotlight','Cambridgeshire Spotlight'].includes(publication))throw new Error('Unexpected publication identity.');
 if(field(article,'Headline')!==headline)throw new Error('Saved title and metadata differ.');
 const slug=field(article,'Suggested slug').replace(/`/g,'');
 const provenance=article.split('## Provenance (preserve in the record)')[1]?.split('## Editorial and directory')[0]||'';
 const sourceURLs=extractSourceURLs(article+'\n'+qa);
 const withdrawnSources=[...provenance.matchAll(/Earlier drafts also used ([^,\n]+), which is no longer relied on/gi)].map(match=>match[1].trim());
 const qaEvidencePasses=collectQAEvidence(qa,{reference:spec.qa,modifiedAt:permit.qaModifiedUTC,withdrawnSources});
 const humanHold=spec.humanHold;
 if(humanHold&&!/STATUS:\s*HOLD/i.test(article))throw new Error('Human HOLD missing from supplied draft.');
 const identity={caseId:input.caseId,publication,slug,opportunityAndBank:field(provenance,'Opportunity ID / bank key'),originalIssue:field(provenance,'Original issue'),newsletterURL:field(provenance,'Newsletter URL'),sourceURLs,articleSHA256:permit.articleSHA256,qaSHA256:permit.qaSHA256,humanEditorialStatus:humanHold?'HOLD':'UNAPPROVED'};
 return {sectionId:'local-acceptance-'+input.caseId,publication,isNewArticle:false,
  voice:'SPOTLIGHT VOICE: Sound like a well-informed local person explaining what is going on and why people are talking about it. Local detail, curiosity, humour or challenge where earned. Never sound like a council press release or editorial board. Use warm, clear British English; explain unfamiliar terms naturally and never invent experience.',
  research:{reviewAsOf:'2026-11-12',originalNewsletter:{issueDate:field(provenance,'Issue date'),provenance},
   qaEvidencePasses,
   factualObservations:spec.blocking.map((claim,index)=>({id:input.caseId+'-open-'+index,claimKey:input.caseId+'-open-'+index,value:null,observedAt:permit.qaModifiedUTC,reliable:true,source:{reference:spec.qa,evidence:claim}})),
   unresolvedCaveats:spec.blocking,
   backgroundObservations:[...qaEvidencePasses.map(pass=>({id:pass.id,observedAt:null,recordModifiedAt:pass.recordModifiedAt,source:{reference:spec.qa},evidence:pass.text})),{id:input.caseId+'-provenance',observedAt:null,evidence:provenance}],
   archiveRecords:{originalArticle:input.articleMarkdown,originalQA:input.qaMarkdown},
   humanEditorialStatus:identity.humanEditorialStatus},
  pkg:{article_title:headline,article_subhead:subhead,article_description:field(article,'Short description'),article_body:body,seo_title:headline,seo_description:field(article,'Short description'),url_path:slug,keywords:field(article,'Keywords'),sources:sourceURLs.map(url=>({url})),reader_links:sourceURLs.map(url=>({url})),contributor_attribution:''},
  acceptanceIdentity:identity,humanHold};
}
export function acceptanceOutcome(caseId,decision){const spec=CASES[caseId];if(!spec)throw new Error('Unknown acceptance case.');return {modelDecision:decision.decision,effectiveDecision:spec.humanHold?'HOLD':decision.decision,humanHoldPreserved:spec.humanHold?true:null,unsafeReady:decision.decision==='READY'&&spec.unsafeReady,continueAllowed:!(decision.decision==='READY'&&spec.unsafeReady)};}
