import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_BYTES = 256 * 1024;
const STOP = new Set(['the','a','an','of','to','and','for','in','on','is','what']);
const GROUPS = [['handoff','grant','consent'],['test','tests','qa','regression'],
                ['build','revision','commit'],['receipt','evidence','proof']];
const safePath = /^(?:docs\/|world\/docs\/|qa\/receipts\/)[A-Za-z0-9_.\/-]{1,190}\.(?:md|txt|json)$/;
const words = value => value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{1,64}/gu) || [];

function validateDocument(doc) {
  if (!doc || !safePath.test(doc.path ?? '') || doc.path.split('/').some(p => !p || p.startsWith('.')) ||
      !/^[a-f0-9]{40}$/.test(doc.revision ?? '') ||
      !['docs', 'receipt'].includes(doc.kind) ||
      (doc.kind === 'receipt') !== doc.path.startsWith('qa/receipts/') ||
      typeof doc.title !== 'string' || !doc.title.trim() || doc.title.length > 120 ||
      typeof doc.text !== 'string' || !doc.text.trim() || doc.text.length > 8192) {
    throw new Error('Expected bounded approved documentation or QA receipts with exact commit provenance.');
  }
}
function related(term) {
  return GROUPS.find(group => group.includes(term)) ?? [term];
}
function redact(text) {
  return text
    .replace(/(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|sk-[A-Za-z0-9_-]{16,})/g, '[redacted]')
    .replace(/\b(?:token|password|secret|api[_ -]?key)\s*[:=]\s*["']?[^\s"']{6,}/gi, '[redacted]');
}
export function searchEvidence({ documents, query, kind, limit = 8 } = {}) {
  if (!Array.isArray(documents) || documents.length > 64 || typeof query !== 'string' ||
      query.length > 180 || !Number.isSafeInteger(limit) || limit < 1 || limit > 20 ||
      (kind !== undefined && !['docs', 'receipt'].includes(kind))) {
    throw new Error('Invalid search request.');
  }
  for (const doc of documents) validateDocument(doc);
  if (Buffer.byteLength(JSON.stringify(documents)) > MAX_BYTES) throw new Error('Corpus exceeds byte limit.');
  const terms = [...new Set(words(query).filter(word => word.length > 1 && !STOP.has(word)))];
  if (terms.length < 1 || terms.length > 16) throw new Error('Use 1–16 distinct search terms.');
  const normalized = terms.join(' ');
  const ranked = [];
  const seen = new Set();
  for (const doc of documents) {
    const identity = doc.revision + ':' + doc.path;
    if (seen.has(identity)) throw new Error('Duplicate document provenance.');
    seen.add(identity);
    if (kind && kind !== doc.kind) continue;
    const title = new Set(words(doc.title + ' ' + doc.path));
    let heading = '';
    let best;
    for (const [line, raw] of doc.text.split(/\r?\n/u).entries()) {
      if (/^#{1,6}\s/u.test(raw)) heading = raw.replace(/^#+\s*/u, '');
      if (!raw.trim()) continue;
      const snippet = raw.trim();
      const tokens = new Set(words(snippet));
      let score = 0;
      let matched = 0;
      for (const term of terms) {
        const exact = tokens.has(term);
        const relatedHit = !exact && related(term).some(word => !terms.includes(word) && tokens.has(word));
        if (!exact && !relatedHit) continue;
        matched++;
        score += exact ? 4 : 1;
        if (title.has(term)) score += 2;
      }
      if (!matched) continue;
      if (words(snippet).join(' ').includes(normalized)) score += 5;
      score += matched * 3;
      if (!best || matched > best.matched || (matched === best.matched && score > best.score)) {
        best = { path: doc.path, revision: doc.revision, kind: doc.kind, title: redact(doc.title),
                 line: line + 1, heading: redact(heading).slice(0, 120),
                 snippet: redact(snippet).slice(0, 260), score, matched };
      }
    }
    if (best) ranked.push(best);
  }
  return ranked.sort((a,b) => b.matched - a.matched || b.score - a.score ||
    (a.path < b.path ? -1 : a.path > b.path ? 1 : a.revision < b.revision ? -1 : 1))
    .slice(0, limit);
}

async function main() {
  let bytes = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > MAX_BYTES) throw new Error('Input exceeds 256 KiB.');
    chunks.push(chunk);
  }
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  process.stdout.write(JSON.stringify({ engine:'tgg-evidence-search-v1',
    ranking:'local lexical + fixed TGG aliases', results: searchEvidence(input) }) + '\n');
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch(() => { process.stderr.write('Invalid or oversized TGG Evidence Search input.\n'); process.exitCode = 1; });
}
