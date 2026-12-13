/**
 * Rebuild main-chat markdown exports from the Cursor agent transcript store.
 * Output is written unredacted; run package-conversation-history.mjs afterward
 * to apply surgical secret redaction for submission packaging.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(HERE, '..');
const MAIN_ID = 'af050c0d-e1fa-42f8-bb62-e09096ed48dc';
const TRANSCRIPTS_ROOT = path.join(
  process.env.USERPROFILE || process.env.HOME || '',
  '.cursor',
  'projects',
  'd-Event-Ticket-Booking',
  'agent-transcripts'
);
const root = path.join(TRANSCRIPTS_ROOT, MAIN_ID);
const jsonl = path.join(root, `${MAIN_ID}.jsonl`);
const compactionDir = path.join(root, 'compaction');
const outDir = path.join(WORKSPACE, 'prompts');
fs.mkdirSync(outDir, { recursive: true });

const fullPath = path.join(outDir, 'CHAT_HISTORY_full.md');
const usersPath = path.join(outDir, 'CHAT_HISTORY_user_messages.md');

function extractText(content) {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') {
          if (typeof part.text === 'string') return part.text;
          if (part.type === 'text' && typeof part.text === 'string') return part.text;
          if (typeof part.content === 'string') return part.content;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  if (typeof content === 'object') {
    if (typeof content.text === 'string') return content.text;
    if (content.content) return extractText(content.content);
  }
  return '';
}

function roleOf(obj) {
  if (!obj || typeof obj !== 'object') return 'UNKNOWN';
  return (
    obj.role ||
    obj.type ||
    obj.message?.role ||
    obj.message?.type ||
    'UNKNOWN'
  );
}

function contentOf(obj) {
  if (!obj || typeof obj !== 'object') return '';
  return obj.message?.content ?? obj.content ?? obj.text ?? obj.message?.text ?? '';
}

const full = [];
const usersOnly = [];

full.push('# Chat History — Event Ticket Booking / commercial-platform-upgrade');
full.push('');
full.push(`Exported from Cursor agent transcript \`${MAIN_ID}\`.`);
full.push('');
full.push(
  '> Long chats are compacted by Cursor. Earlier turns appear in compaction segments; later turns are live transcript messages.'
);
full.push('');

usersOnly.push('# User messages only — commercial-platform-upgrade chat');
usersOnly.push('');
usersOnly.push(`Source transcript: \`${MAIN_ID}\``);
usersOnly.push('');

const segments = fs
  .readdirSync(compactionDir)
  .filter((f) => /^segment_\d+\.md$/.test(f))
  .sort();

for (const seg of segments) {
  const body = fs.readFileSync(path.join(compactionDir, seg), 'utf8');
  full.push('---');
  full.push('');
  full.push(`## Compaction: ${seg}`);
  full.push('');
  full.push(body.trim());
  full.push('');

  const userBlocks = body.match(
    /(?:^|\n)(?:#{1,3}\s*)?(?:User|USER|Human)\b[\s\S]*?(?=\n(?:#{1,3}\s*)?(?:Assistant|ASSISTANT|AI)\b|$)/gi
  );
  if (userBlocks) {
    for (const block of userBlocks) {
      usersOnly.push('---');
      usersOnly.push('');
      usersOnly.push(`## From ${seg}`);
      usersOnly.push('');
      usersOnly.push(block.trim());
      usersOnly.push('');
    }
  }
}

full.push('---');
full.push('');
full.push('## Live transcript messages');
full.push('');

const raw = fs.readFileSync(jsonl, 'utf8');
const entries = raw.split('\n').filter(Boolean);
let n = 0;
let userCount = 0;
let assistantCount = 0;
let skipped = 0;

for (const line of entries) {
  let obj;
  try {
    obj = JSON.parse(line);
  } catch {
    skipped += 1;
    continue;
  }
  if (obj == null) {
    skipped += 1;
    continue;
  }

  const roleRaw = roleOf(obj);
  const text = extractText(contentOf(obj)).trim();
  if (!text) {
    skipped += 1;
    continue;
  }

  const label =
    roleRaw === 'user' || roleRaw === 'human'
      ? 'USER'
      : roleRaw === 'assistant' || roleRaw === 'ai'
        ? 'ASSISTANT'
        : String(roleRaw).toUpperCase();

  if (label !== 'USER' && label !== 'ASSISTANT') {
    if (text.length < 80) {
      skipped += 1;
      continue;
    }
  }

  n += 1;
  if (label === 'USER') userCount += 1;
  if (label === 'ASSISTANT') assistantCount += 1;

  full.push(`### ${n}. ${label}`);
  full.push('');
  full.push(text);
  full.push('');

  if (label === 'USER') {
    usersOnly.push('---');
    usersOnly.push('');
    usersOnly.push(`## User message ${userCount}`);
    usersOnly.push('');
    usersOnly.push(text);
    usersOnly.push('');
  }
}

const stats = [
  '---',
  '',
  '## Export stats',
  '',
  `- Compaction segments: ${segments.length}`,
  `- Transcript lines: ${entries.length}`,
  `- Text messages exported: ${n} (user=${userCount}, assistant=${assistantCount})`,
  `- Skipped/empty/tool-only lines: ${skipped}`,
  `- Source jsonl: <CURSOR_TRANSCRIPTS>/${MAIN_ID}/${MAIN_ID}.jsonl`,
  '',
];

full.push(...stats);
usersOnly.push(...stats);

fs.writeFileSync(fullPath, full.join('\n'), 'utf8');
fs.writeFileSync(usersPath, usersOnly.join('\n'), 'utf8');

console.log(
  JSON.stringify(
    {
      fullPath: path.relative(WORKSPACE, fullPath),
      fullBytes: fs.statSync(fullPath).size,
      usersPath: path.relative(WORKSPACE, usersPath),
      usersBytes: fs.statSync(usersPath).size,
      segments: segments.length,
      messages: n,
      userCount,
      assistantCount,
    },
    null,
    2
  )
);
