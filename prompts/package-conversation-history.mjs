/**
 * Package Cursor agent transcripts for Incubyte submission.
 * - Copies unredacted originals to a private backup outside the repo
 * - Writes redacted copies under prompts/ (surgical token replace only)
 * Does not summarize, rewrite, or fabricate history.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { redactText } from './redact-secrets.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(HERE, '..');
const TRANSCRIPTS_ROOT = path.join(
  process.env.USERPROFILE || process.env.HOME || '',
  '.cursor',
  'projects',
  'd-Event-Ticket-Booking',
  'agent-transcripts'
);
const MAIN_ID = 'af050c0d-e1fa-42f8-bb62-e09096ed48dc';
const PROMPTS = HERE;
const BACKUP_ROOT = path.join(
  process.env.USERPROFILE || process.env.HOME || '',
  'Documents',
  'EventHub-chat-history-UNREDACTED-backup-2026-12-13'
);

const OTHER_CONVERSATION_IDS = [
  '86729406-7de9-493a-aca5-3e9f40626e9c',
  '651acdde-eb16-4f41-b911-fc2e8d332e5d',
  '9eb5ca07-3692-4994-a857-d3ac0984a4c5',
  'da6a17a0-315a-4476-afb8-cda0373fae2f',
  '190c2128-6beb-4726-a995-660182d3dda1',
  'c1c5cc13-da13-4c17-a955-7094b7439cf4',
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyFile(src, dest) {
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  return dest;
}

function writeRedactedCopy(src, dest) {
  const raw = fs.readFileSync(src, 'utf8');
  const redacted = redactText(raw);
  ensureDir(path.dirname(dest));
  fs.writeFileSync(dest, redacted, 'utf8');
  return { bytes: Buffer.byteLength(redacted, 'utf8'), lines: redacted.split(/\r?\n/).length };
}

function listJsonl(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.jsonl'))
    .sort()
    .map((f) => path.join(dir, f));
}

const report = { backedUp: [], exported: [], notes: [] };

ensureDir(BACKUP_ROOT);
const backupSubagents = path.join(BACKUP_ROOT, 'subagents-af050c0d');
const backupOther = path.join(BACKUP_ROOT, 'other-conversations');
const backupNested = path.join(BACKUP_ROOT, 'other-conversations-nested-subagents');
ensureDir(backupSubagents);
ensureDir(backupOther);
ensureDir(backupNested);

const mainSubagentsDir = path.join(TRANSCRIPTS_ROOT, MAIN_ID, 'subagents');
const mainSubagentFiles = listJsonl(mainSubagentsDir);
if (mainSubagentFiles.length !== 9) {
  report.notes.push(
    `Expected 9 main-chat subagent JSONL files, found ${mainSubagentFiles.length}`
  );
}

for (const src of mainSubagentFiles) {
  const name = path.basename(src);
  copyFile(src, path.join(backupSubagents, name));
  report.backedUp.push(`subagents-af050c0d/${name}`);
}

for (const id of OTHER_CONVERSATION_IDS) {
  const src = path.join(TRANSCRIPTS_ROOT, id, `${id}.jsonl`);
  if (!fs.existsSync(src)) {
    report.notes.push(`Missing other conversation jsonl: ${id}`);
    continue;
  }
  copyFile(src, path.join(backupOther, `${id}.jsonl`));
  report.backedUp.push(`other-conversations/${id}.jsonl`);

  const nestedDir = path.join(TRANSCRIPTS_ROOT, id, 'subagents');
  for (const nested of listJsonl(nestedDir)) {
    const destName = `${id}__${path.basename(nested)}`;
    copyFile(nested, path.join(backupNested, destName));
    report.backedUp.push(`other-conversations-nested-subagents/${destName}`);
  }
}

const mainJsonl = path.join(TRANSCRIPTS_ROOT, MAIN_ID, `${MAIN_ID}.jsonl`);
const mainCompaction = path.join(TRANSCRIPTS_ROOT, MAIN_ID, 'compaction');
if (fs.existsSync(mainJsonl)) {
  copyFile(mainJsonl, path.join(BACKUP_ROOT, `${MAIN_ID}.jsonl`));
  report.backedUp.push(`${MAIN_ID}.jsonl`);
}
if (fs.existsSync(mainCompaction)) {
  const destComp = path.join(BACKUP_ROOT, 'compaction');
  ensureDir(destComp);
  for (const f of fs.readdirSync(mainCompaction)) {
    const src = path.join(mainCompaction, f);
    if (fs.statSync(src).isFile()) {
      copyFile(src, path.join(destComp, f));
      report.backedUp.push(`compaction/${f}`);
    }
  }
}

fs.writeFileSync(
  path.join(BACKUP_ROOT, 'README-BACKUP.txt'),
  [
    'UNREDACTED backup of Cursor chat history for Event Ticket Booking.',
    `Updated: ${new Date().toISOString()}`,
    `Main transcript: ${MAIN_ID}`,
    'Includes: main jsonl + compaction, 9 main subagent jsonl, other project conversations, nested subagents.',
    'KEEP OUTSIDE the public git repository. Do not commit.',
    '',
  ].join('\n'),
  'utf8'
);

const outSubagents = path.join(PROMPTS, 'subagents');
const outOther = path.join(PROMPTS, 'other-conversations');
const outNested = path.join(PROMPTS, 'other-conversations', 'nested-subagents');
ensureDir(outSubagents);
ensureDir(outOther);
ensureDir(outNested);

for (const src of mainSubagentFiles) {
  const name = path.basename(src);
  const dest = path.join(outSubagents, name);
  const meta = writeRedactedCopy(src, dest);
  report.exported.push({ path: `prompts/subagents/${name}`, ...meta, kind: 'main-subagent-jsonl' });
}

for (const id of OTHER_CONVERSATION_IDS) {
  const src = path.join(TRANSCRIPTS_ROOT, id, `${id}.jsonl`);
  if (!fs.existsSync(src)) continue;
  const dest = path.join(outOther, `${id}.jsonl`);
  const meta = writeRedactedCopy(src, dest);
  report.exported.push({
    path: `prompts/other-conversations/${id}.jsonl`,
    ...meta,
    kind: 'other-conversation-jsonl',
  });

  const nestedDir = path.join(TRANSCRIPTS_ROOT, id, 'subagents');
  for (const nested of listJsonl(nestedDir)) {
    const destName = `${id}__${path.basename(nested)}`;
    const destNested = path.join(outNested, destName);
    const nestedMeta = writeRedactedCopy(nested, destNested);
    report.exported.push({
      path: `prompts/other-conversations/nested-subagents/${destName}`,
      ...nestedMeta,
      kind: 'nested-subagent-jsonl',
    });
  }
}

for (const name of ['CHAT_HISTORY_full.md', 'CHAT_HISTORY_user_messages.md']) {
  const p = path.join(PROMPTS, name);
  if (!fs.existsSync(p)) continue;
  const before = fs.readFileSync(p, 'utf8');
  const after = redactText(before);
  const withBanner = after.startsWith('<!-- SECURITY REDACTION')
    ? after
    : `<!-- SECURITY REDACTION APPLIED: secrets, credentials, personal email, Windows username, and absolute workspace paths were replaced with <REDACTED_*> / <WORKSPACE> placeholders. Unredacted backup retained outside the repository. Conversation text otherwise unchanged. -->\n\n${after}`;
  fs.writeFileSync(p, withBanner, 'utf8');
  report.exported.push({
    path: `prompts/${name}`,
    bytes: Buffer.byteLength(withBanner, 'utf8'),
    kind: 'main-markdown',
  });
}

const manifest = {
  generatedAt: new Date().toISOString(),
  mainTranscriptId: MAIN_ID,
  mainSubagentCount: mainSubagentFiles.length,
  otherConversationIds: OTHER_CONVERSATION_IDS,
  backupRoot:
    '<USERPROFILE>/Documents/EventHub-chat-history-UNREDACTED-backup-2026-12-13',
  exported: report.exported,
  notes: report.notes,
};
fs.writeFileSync(
  path.join(PROMPTS, 'CHAT_HISTORY_MANIFEST.json'),
  JSON.stringify(manifest, null, 2),
  'utf8'
);

console.log(
  JSON.stringify(
    {
      workspace: WORKSPACE,
      mainSubagents: mainSubagentFiles.length,
      exportedCount: report.exported.length,
      backedUpCount: report.backedUp.length,
      notes: report.notes,
    },
    null,
    2
  )
);
