# AI conversation history packaging

This folder packages **available** Cursor agent conversation history for the Event Ticket Booking / EventHub commercial-platform-upgrade work.

Exports preserve original available content (user messages, assistant replies, tool calls/results where present in the transcript store). Sensitive values and local absolute paths are surgically redacted. History is **not** summarized, rewritten, or fabricated.

## Files

### Main commercial-platform chat (`af050c0d-e1fa-42f8-bb62-e09096ed48dc`)

| File | Description |
|---|---|
| `CHAT_HISTORY_full.md` | Readable export: compaction segments `000`–`009` plus live transcript messages |
| `CHAT_HISTORY_user_messages.md` | User-message oriented extract from the same source |
| `subagents/*.jsonl` | **All 9** Task/subagent transcripts for the main chat, in Cursor’s original JSONL format (redacted) |

### Other Cursor conversations found for this project

Discovered under the project’s local `agent-transcripts` store and exported to `other-conversations/`:

| File | Role (from first user turn) |
|---|---|
| `86729406-7de9-493a-aca5-3e9f40626e9c.jsonl` | Earlier full “build Event Ticket Booking System” chat |
| `651acdde-eb16-4f41-b911-fc2e8d332e5d.jsonl` | Phase 5 User Account Task agent |
| `9eb5ca07-3692-4994-a857-d3ac0984a4c5.jsonl` | Phase 7 Admin Dashboard Task agent |
| `da6a17a0-315a-4476-afb8-cda0373fae2f.jsonl` | Phase 7 frontend recreate |
| `190c2128-6beb-4726-a995-660182d3dda1.jsonl` | Phase 7 analytics rebuild |
| `c1c5cc13-da13-4c17-a955-7094b7439cf4.jsonl` | Phase 7 race / rewrite |

Nested subagents under the Phase 7 Task chat are in:

`other-conversations/nested-subagents/`

### Manifest and audit

| File | Description |
|---|---|
| `CHAT_HISTORY_MANIFEST.json` | Generated inventory of exported paths/sizes |
| `CHAT_HISTORY_SECURITY_AUDIT.md` | Security audit report |
| `ChatGPT-history.md` | ChatGPT share link for the assessment session. The conversation itself is not copied or rewritten |
| `export-chat-history.mjs` | Rebuilds the main markdown exports from Cursor transcripts |
| `package-conversation-history.mjs` | Backs up unredacted sources outside the repo and writes redacted copies here |
| `redact-secrets.mjs` | Surgical redaction helper (loads needles from `backend/.env` + OS username) |

## Cursor automatic compaction (limitation)

Long Cursor agent chats are **automatically compacted**. For the main chat:

1. Earlier turns are stored as compaction **segments** (`segment_000.md` … `segment_009.md`). An earlier packaging pass only included `000`–`005`. This export includes `006`–`009` as well.
2. Each segment includes a **curated summary** plus that segment’s **verbatim turns**.
3. The curated summary is **lossy**: it is not a full word-for-word replay of every earlier tool result.
4. After the last compaction, newer turns live in the main `*.jsonl` transcript.

**Unavailable / incomplete via this packaging:**

- A single continuous **pre-compaction** transcript with every historical tool result restored is **not** available from Cursor’s agent-transcript export alone. Compaction summaries are lossy.
- Segments `000`–`009` and the live JSONL are what Cursor stored. Nothing before `segment_000` was present in the transcript store.
- Agent JSONL emphasizes message/tool-call text; some IDE-only bubble metadata / tool result payloads may be incomplete versus internal composer storage.
- No first-party Cursor UI control was used that reconstructs a guaranteed complete uncompacted history.
- Third-party `state.vscdb` readers exist but are **not** official Cursor export and were **not** used (to avoid inventing or altering history).
- The latest rebuild contains compaction segments `000`–`009` and 718 live transcript messages. The assistant reply that performs that rebuild is written after the export, so that final reply is not inside the exported transcript.

## What was preserved

Where the transcript store contains them, exports keep:

- User queries and follow-ups
- Assistant responses
- Tool calls and available tool/debug output
- Compaction segment verbatim blocks
- Subagent JSONL records in original line-oriented format

## Redaction policy

Only permitted sensitive material and local paths are replaced, for example:

- Neon password tokens / live connection strings
- Local JWT secret and admin bootstrap password literals
- Personal email addresses
- Windows username and absolute workspace paths → `<REDACTED_*>` / `<WORKSPACE>`

Intentionally retained: fixture DB URLs (`user:secret@ep-prod-123…`, `example.test`), demo emails (`*@example.com`, `admin@eventhub.local`), co-author trailers.

## Private unredacted backup

Before redaction, originals were copied **outside** this repository to:

`<USERPROFILE>/Documents/EventHub-chat-history-UNREDACTED-backup-2026-12-13/`

Do not commit that folder.

## Rebuilding exports

```bash
# Rebuild main markdown from Cursor transcripts (unredacted)
node prompts/export-chat-history.mjs

# Copy unredacted backup + write redacted packaging under prompts/
node prompts/package-conversation-history.mjs
```

## Git

This packaging is the approved submission export. Commit the redacted `prompts/` files. Do not commit the Documents backup.
