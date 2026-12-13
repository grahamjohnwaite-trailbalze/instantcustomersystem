import { createHash } from 'node:crypto';

export const REVIEW_VERSION = 'ics-editorial-v4';
export const CRITERIA = ['personality', 'curiosity', 'readerIdentification', 'accessibility', 'clarityUsefulness', 'originality', 'accuracy', 'headlineIntegrity'];
const EDITABLE = ['article_title', 'article_subhead', 'article_description', 'article_body', 'summary_title', 'summary_subhead', 'summary_content', 'seo_title', 'seo_description', 'newsletter_headline', 'newsletter_teaser', 'social_facebook', 'social_linkedin', 'social_x'];
const PROTECTED = ['url_path', 'keywords', 'cta_text', 'featured_image_brief', 'featured_image_alt', 'contributor_attribution'];

const protectedValues = pkg => Object.fromEntries(PROTECTED.map(key => [key, pkg[key] || '']));

export function reviewedPackageFields(pkg) {
  if (!pkg.independent_editorial_review) return {};
  return { ...Object.fromEntries([...EDITABLE.filter(key => key !== 'article_body'), ...PROTECTED].map(key => [key, pkg[key] || ''])), reader_links: pkg.reader_links || [], editorial_review_required: true, independent_editorial_review: pkg.independent_editorial_review };
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value;
}

export function digest(value) {
  return createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
}

export function reviewKey({ sectionId, publication, voice, examples, research, pkg, humanHold }) {
  const copy = Object.fromEntries(EDITABLE.map(key => [key, pkg[key] || '']));
  return digest({ version: REVIEW_VERSION, sectionId, publication, voice, examples, research, humanHold:humanHold===true, copy, sources: pkg.sources, readerLinks: pkg.reader_links, protected: protectedValues(pkg) });
}

export function copyKey(pkg, fields = {}) {
  const copy = Object.fromEntries(EDITABLE.map(key => [key, String(pkg[key] || (key === 'article_title' ? fields['Section Title'] : key === 'article_body' ? fields['Section Final Copy'] : '') || '').trim()]));
  return digest({ copy, sources: pkg.sources || [], readerLinks: (pkg.reader_links || []).map(link => link.url).sort(), protected: protectedValues(pkg) });
}

export function assertSavedEditorialApproval(fields, pkg, research) {
  if(research?.humanEditorialStatus==='HOLD'||fields?.__humanHold===true)throw new Error('Human editorial HOLD cannot be overridden.');
  const approval = pkg?.independent_editorial_review;
  if (approval?.version !== REVIEW_VERSION || approval.sectionId !== fields.__sectionId || approval.copyKey !== copyKey(pkg, fields) || approval.researchKey !== digest(research)) throw new Error('Independent editorial approval is missing or stale.');
  validateDecision(approval);
  if (approval.decision !== 'READY') throw new Error('Independent editorial review requires rework.');
}

export function links(text = '') {
  return [...text.matchAll(/\]\((https?:\/\/[^)]+)\)|href=["'](https?:\/\/[^"']+)["']/g)].map(match => match[1] || match[2]).sort();
}

export function validateDecision(decision) {
  if (!decision || !['READY', 'REWORK'].includes(decision.decision) || !decision.reason?.trim()) throw new Error('Independent editorial decision is incomplete.');
  for (const key of CRITERIA) {
    const check = decision.criteria?.[key];
    if (!check || typeof check.pass !== 'boolean' || !check.reason?.trim()) throw new Error('Independent editorial criterion missing: ' + key);
  }
  if (!Array.isArray(decision.edits)) throw new Error('Independent editorial edits must be an array.');
  for (const edit of decision.edits) {
    if (!EDITABLE.includes(edit.field)) throw new Error('Protected identity or non-editorial field cannot be changed: ' + edit.field);
  }
  if(decision.edits.length)throw new Error('Assessment-only review cannot return replacement wording or edits.');
  const passed = CRITERIA.every(key => decision.criteria[key].pass);
  if (decision.decision === 'READY' && (!passed || decision.edits.length)) throw new Error('READY conflicts with editorial findings.');
}

export function assertEditorialApproval(context) {
  if(context.humanHold===true||context.research?.humanEditorialStatus==='HOLD')throw new Error('Human editorial HOLD cannot be overridden.');
  const approval = context.pkg.independent_editorial_review;
  if (approval?.version !== REVIEW_VERSION || approval.key !== reviewKey(context)) throw new Error('Independent editorial approval is missing or stale.');
  validateDecision(approval);
  if (approval.decision !== 'READY') throw new Error('Independent editorial review requires rework.');
}

// The reviewer is a separate request. Writer scores and writer-supplied approvals
// are never used to decide acceptance. Persistence precedes final acceptance.
export async function independentlyReview(context, { reviewer, readCheckpoint, saveCheckpoint, validateRevision }) {
  let pkg = structuredClone(context.pkg);
  delete pkg.independent_editorial_review;
  const originalKey = reviewKey({ ...context, pkg });
  const saved = await readCheckpoint(originalKey);
  if (saved) {
    pkg = structuredClone(saved.pkg);
    if (saved.originalKey !== originalKey || saved.resultKey !== reviewKey({ ...context, pkg })) throw new Error('Editorial checkpoint does not match the article.');
    assertEditorialApproval({ ...context, pkg });
    await validateRevision(pkg);
    return pkg;
  }
  {
    const decision = await reviewer({ ...context, pkg: structuredClone(pkg) });
    validateDecision(decision);
    const held=context.humanHold===true||context.research?.humanEditorialStatus==='HOLD'||decision.effectiveDecision==='HOLD';
    if (decision.decision === 'READY'&&!held) {
      await validateRevision(pkg);
      const resultKey = reviewKey({ ...context, pkg });
      pkg.independent_editorial_review = { ...decision, version: REVIEW_VERSION, key: resultKey, sectionId: context.sectionId, copyKey: copyKey(pkg), researchKey: digest(context.research) };
      await saveCheckpoint({ originalKey, resultKey, pkg });
      return pkg;
    }
    const error=new Error('Independent editorial assessment: '+(held?'HOLD':'REWORK')+': '+decision.reason);
    error.assessment=decision;error.articleUnchanged=true;throw error;
  }
}

