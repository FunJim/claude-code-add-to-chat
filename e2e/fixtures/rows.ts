// The rows of transcript.jsonl as Claude Code draws them, one entry per
// kind, and what adding text from each must give. Scenarios select from
// these; after re-recording (record.ts), check the texts still show.

import type { AnnotationSource } from '../../add-to-chat/types/index.d.ts'

export type FixtureRow = {
  kind: string
  /** Text shown in that row, picked so it is not at a line end (a drag there takes the newline). */
  text: string
  /** Which occurrence on screen, when the text shows more than once. */
  nth?: number
  source: AnnotationSource
  /** The ui.render component the row is drawn as; undefined: one no hook sees. */
  components?: readonly string[]
  /** What the row shows once the Annotation is pending: where its mark lands. */
  mark?: 'after' | 'head'
  /** For `mark: 'after'`: the text the mark follows, when not `text` itself. */
  markAfter?: string
}

/** Rows from the person's prompt and Claude's replies: they get marks. */
export const REPLY_ROWS: readonly FixtureRow[] = [
  { kind: 'your prompt', text: 'Read the file missing.txt', source: 'user', components: ['UserMessage'], mark: 'after' },
  { kind: 'reply text', text: 'Anything else you\'d like', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'table cell', text: 'replied SUB-OK the answer is 42', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'blockquote', text: 'so reading it failed', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'nested list item', text: 'Defines add(a, b) and greet', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'numbered list item', text: 'Ran the', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'link text', text: 'Read the notes', source: 'assistant', components: ['AssistantMessage'], mark: 'after', markAfter: 'the notes (https://example.com/notes)' },
  { kind: 'inline code', text: 'snake_case_name', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'CJK text', text: '混合中文', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'emoji', text: 'emoji 🚀 with', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'strikethrough (drawn with its tildes)', text: '~~struck~~', source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
  { kind: 'table row across cells', text: 'Subagent           │ Done', source: 'assistant', components: ['AssistantMessage'], mark: 'head' },
  { kind: 'code block', text: 'print("hi " + name', source: 'assistant', components: ['AssistantMessage'], mark: 'head' },
  { kind: 'reply to a plugin prompt', text: 'PLUGIN-AC', nth: 2, source: 'assistant', components: ['AssistantMessage'], mark: 'after' },
]

/** Rows that are neither a reply nor a prompt: tool rows, Claude Code's own, and rows no hook sees. No marks. */
export const OTHER_ROWS: readonly FixtureRow[] = [
  { kind: 'tool call', text: 'Agent(Reply with exact', source: 'tool', components: ['ToolUse', 'ToolResult'] },
  { kind: 'tool result', text: 'Backgrounded agent', source: 'tool', components: ['ToolUse', 'ToolResult'] },
  { kind: 'collapsed tool group', text: 'read 3 files', source: 'tool', components: ['ToolGroup'] },
  { kind: 'turn duration', text: 'Baked for 17s', source: 'system', components: ['TurnDuration'] },
  { kind: 'subagent notification', text: 'Reply with exact string" finished', source: 'system', components: ['UserMessage'] },
  { kind: 'background command notification', text: 'Background command "Run background', source: 'system', components: ['UserMessage'] },
  { kind: 'bash-mode input', text: 'echo BANG-MODE', source: 'transcript' },
  { kind: 'bash-mode output', text: 'BANG-MODE outpu', nth: 2, source: 'transcript' },
  { kind: 'slash command input', text: '/probe-ou', source: 'transcript' },
  { kind: 'command output', text: 'PROBE-OUT line two', source: 'system', components: ['CommandOutput'] },
  // UserMessage rows with origin `plugin`: the probe sent them, so its own hooks never see them.
  { kind: 'plugin prompt header', text: 'Prompt from the atc-probe', source: 'system' },
  { kind: 'plugin prompt', text: 'PLUGIN-PROMPT: reply with exactly', source: 'system' },
]
