import { TABLES, airtableRequest } from './_airtable.mjs';
import { createJsonResponse } from './_openai.mjs';
import { reviewForFactory } from './_independent-editorial.mjs';
import { editorialExamples } from './_editorial-examples.mjs';
export { reviewedPackageFields } from './_independent-editorial-core.mjs';

export async function reviewFactoryArticle({ sectionId, fields, research, pkg, voice, model, validateRevision, beforeSave = async () => {} }) {
  const publication = fields.__publicationName || fields['Publication Name'] || 'Trail Blaze';
  const lookup = async () => {
    const data = await airtableRequest(TABLES.sections, { params: { filterByFormula: `RECORD_ID()='${sectionId.replace(/'/g, "\\'")}'`, maxRecords: '1' } });
    const row = data.records?.[0];
    if (row?.id !== sectionId) throw new Error('Editorial review section identity changed.');
    return row;
  };
  return reviewForFactory({ sectionId, publication, voice, examples: editorialExamples(publication), research, pkg }, {
    model, createJsonResponse, validateRevision,
    readCheckpoint: async key => {
      const row = await lookup();
      for (const match of String(row.fields.Notes || '').matchAll(/INDEPENDENT EDITORIAL CHECKPOINT v1\n([\s\S]*?)\nEND INDEPENDENT EDITORIAL CHECKPOINT/g)) {
        const saved = JSON.parse(match[1]);
        if (saved.originalKey === key) return saved;
      }
      return null;
    },
    saveCheckpoint: async saved => {
      await beforeSave();
      const row = await lookup();
      const note = `INDEPENDENT EDITORIAL CHECKPOINT v1\n${JSON.stringify(saved)}\nEND INDEPENDENT EDITORIAL CHECKPOINT`;
      await airtableRequest(TABLES.sections, { method: 'PATCH', body: { records: [{ id: sectionId, fields: { Notes: `${row.fields.Notes || ''}\n\n${note}` } }] } });
    }
  });
}
