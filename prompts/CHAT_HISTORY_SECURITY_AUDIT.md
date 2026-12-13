# Chat History Security Audit (submission packaging)

Date: 2026-12-13 (submission pass: latest compaction segments `006`–`009`, live transcript, re-audit)

## Scope

Audited packaged files under `prompts/` and the git history of this repository.

- `CHAT_HISTORY_full.md` (compaction segments `000`–`009` plus live transcript messages)
- `CHAT_HISTORY_user_messages.md`
- `subagents/*.jsonl` (9 main-chat subagents)
- `other-conversations/*.jsonl` (6 additional project conversations)
- `other-conversations/nested-subagents/*.jsonl` (6 nested Phase 7 subagents)
- `CHAT_HISTORY_MANIFEST.json`
- `README.md`
- Helper scripts (`export-chat-history.mjs`, `package-conversation-history.mjs`, `redact-secrets.mjs`)

Source main transcript id: `af050c0d-e1fa-42f8-bb62-e09096ed48dc`

Application code, databases, and production data were not modified. The full test suites were not rerun.

## Backup (unredacted)

Unredacted originals were copied **outside** the public repository before redaction:

`<USERPROFILE>/Documents/EventHub-chat-history-UNREDACTED-backup-2026-12-13/`

Keep that folder private. Do not commit it.

## Findings in the redacted package

| Category | Status in packaged exports |
|---|---|
| Real Neon password tokens (`npg_…`) | Absent after redaction |
| Real Neon endpoint id for this project | Absent after redaction |
| Local `JWT_SECRET` concrete value | Absent after redaction |
| Admin bootstrap password concrete value | Absent after redaction |
| Compact JWT access tokens (`eyJ…`) | Absent after redaction. Two live tokens were present in the pre-redaction user-message export and were replaced with `<REDACTED_JWT>` |
| Personal Gmail address | Absent after redaction |
| Personal addresses at `myvenue.in` and `pmail.com` inside history | Absent after redaction |
| Local Windows username and `~1` short name | Absent after redaction |
| Absolute workspace paths | Replaced with `<WORKSPACE>` |
| GitHub / OpenAI / AWS-style API keys | Absent |

### Intentionally retained

| Category | Rationale |
|---|---|
| Fixture DB URLs (`postgresql://user:secret@ep-prod-123…`, `fixture-user:fixture-pass@…example.test`) | Test fixture placeholders, not the live Neon endpoint |
| Demo and typo-example emails (`admin@eventhub.local`, `*@example.com`, `gamil.com`, `company.co.uk`) | Non-personal fixtures used by tests and the typo suggestion |
| `i@izs.me` | npm package author address, not a project user |
| Co-author trailers (`cursoragent@cursor.com`, `chatgpt@openai.com`) | Required attribution |
| Public product URL `console.neon.tech` | Not a secret |

## Git history and tracked files

`backend/.env` is gitignored and is not tracked. A search of every commit for `npg_` tokens, compact `eyJ` JWTs, `gho_` GitHub tokens, and `postgresql://neondb_owner:` URLs found no matches.

The custom-domain fixture in `frontend/src/test/auth.test.tsx` and `frontend/src/test/emailDomainSuggestion.test.ts` is now `guest@example.com`. Older commits still contain a personal `myvenue.in` address. History was not rewritten. `pmail.com` was not found in application source.

## Co-author attribution

96 commits on `main`. 77 include both `Co-authored-by: Cursor <cursoragent@cursor.com>` and `Co-authored-by: ChatGPT <chatgpt@openai.com>`. None lack the Cursor trailer. These 19 early commits have the Cursor trailer and are missing the ChatGPT trailer. They were not amended:

`397984b`, `81d0ae4`, `f9f6808`, `394139c`, `655a2a2`, `f0e89fc`, `bddfb75`, `955782d`, `b27582b`, `1dfc24d`, `c1947b0`, `d4ad048`, `c3e517e`, `2cd4e7f`, `e9773de`, `28ea696`, `624215f`, `15712ff`, `8f2bcdf`

## Compaction / recovery limitations

1. Main chat compaction segments `000`–`009` are present. Curated summaries are lossy.
2. Full uncompacted tool-result history is **not** recoverable from the agent-transcript export.
3. No transcript segment before `segment_000` was stored.
4. Agent JSONL is not a complete IDE bubble dump.
5. No official Cursor UI export reconstructed a continuous pre-compaction transcript.
6. The assistant reply that performs this packaging is written after the export, so that final reply is not in the transcript.

## Redaction method

Surgical token replacement only via `redact-secrets.mjs`. Conversation wording, turn order, tool traces, and JSONL structure were not summarized, rewritten, shortened, or fabricated.

## Final export pass

Date: 2026-12-13, after the reviewer-account and ChatGPT-link turns.

`CHAT_HISTORY_full.md` was rebuilt from compaction segments `000`–`009` and 718 live transcript messages (204 user, 514 assistant). Subagent and other-conversation JSONL files were redacted again from the transcript store. `prompts/ChatGPT-history.md` records the ChatGPT role split and the single share link. That file does not copy the ChatGPT conversation.

A scan of `prompts/` after redaction found no Neon password tokens, compact JWTs, GitHub tokens, `neondb_owner` connection strings, Windows username, or absolute workspace paths. The domains named in this audit are the categories that were removed from the conversation text. Published demo-account passwords remain because they are the public reviewer credentials in `README.md`.

The assistant reply that writes this final pass is produced after the export, so that reply is not inside the transcript. Curated compaction summaries remain lossy. No transcript before `segment_000` exists.
