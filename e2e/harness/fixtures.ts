// Sandboxes the sessions run in, and the recorded transcript a session can
// resume so selection scenarios see the same rows on every run.
import { cp, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { PROJECTS_DIR, projectSlug, transcriptPath } from './transcript.ts'

export const E2E_DIR = dirname(dirname(fileURLToPath(import.meta.url)))
export const REPO_DIR = dirname(E2E_DIR)
export const PLUGIN_DIR = join(REPO_DIR, 'add-to-chat')
export const PROBE_DIR = join(E2E_DIR, 'probe')
export const FIXTURES_DIR = join(E2E_DIR, 'fixtures')

/** What the harness names what it starts: tmux and Herdr sessions, the sandbox root. */
export const E2E_PREFIX = 'atc-e2e'

/**
 * Where sandboxes live: fixed per user, so their project folders are known
 * and removable, and inside the user's own temp dir (macOS: /var/folders/…),
 * not the shared /tmp where another user could plant it as a link.
 */
const SANDBOX_ROOT = join(tmpdir(), E2E_PREFIX)

/**
 * The sandbox root, made if missing; refuses one that is a link or another
 * user's, since sandboxes are copied into it and removed recursively.
 */
async function ownRoot(): Promise<string> {
  await mkdir(SANDBOX_ROOT, { recursive: true, mode: 0o700 })
  const stat = await lstat(SANDBOX_ROOT)
  if (stat.isSymbolicLink() || !stat.isDirectory() || stat.uid !== process.getuid?.()) {
    throw new Error(`${SANDBOX_ROOT} is a link or not this user's directory; remove it and run again`)
  }
  return realpath(SANDBOX_ROOT)
}

/** The recorded session's id; installed under each sandbox that resumes it. */
export const FIXTURE_SESSION = 'e2e00000-0000-4000-8000-000000000001'
export const FIXTURE_TRANSCRIPT = join(FIXTURES_DIR, 'transcript.jsonl')

/** Placeholders the recording carries instead of machine-specific values. */
const TOKENS = { cwd: '__ATC_CWD__', slug: '__ATC_SLUG__', home: '__ATC_HOME__', tmp: '__ATC_TMP__' } as const

/**
 * Entries of a recorded session that describe the machine it ran on, not
 * the conversation: the installed skills, agents and MCP servers, the tool
 * list snapshot and the deferred tools, the model's identity, the environment (platform, shell, OS
 * version), reload notices, and the hooks the machine runs (their commands
 * and results); and the API requests as sent (from 2.1.339: the system
 * prompt, the request's parameters, and how the model is reached). No row
 * draws them.
 */
const MACHINE_ATTACHMENTS = ['skill_listing', 'agent_listing_delta', 'mcp_instructions_delta', 'prompt_snapshot', 'deferred_tools_delta', 'deferred_tools_record', 'model', 'environment', 'hook_success']
const MACHINE_ENTRIES = ['api-request', 'api-request-blob', 'api-request-route', 'api-request-shape']

function isMachineContext(entry: { type?: string; subtype?: string; attachment?: { type?: string } }): boolean {
  if (entry.type === 'system' && (entry.subtype === 'informational' || entry.subtype === 'stop_hook_summary')) return true
  if (MACHINE_ENTRIES.includes(entry.type ?? '')) return true
  return MACHINE_ATTACHMENTS.includes(entry.attachment?.type ?? '')
}

/**
 * The model every recorded row names: the one the recording asked for may
 * be a gateway's id (`openrouter/…`), which says how the machine reaches
 * the model; a resumed fixture never calls one.
 */
export const FIXTURE_MODEL = 'claude-haiku-5-5'

/** The fields that name a model, at any depth of an entry. */
const MODEL_FIELDS = new Set(['model', 'requestedModel', 'resolvedModel', 'modelId'])

/** Every model id `value` names, in its model fields at any depth. */
function modelsIn(value: unknown, found: Set<string>): Set<string> {
  if (Array.isArray(value)) for (const v of value) modelsIn(v, found)
  else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (MODEL_FIELDS.has(k) && typeof v === 'string' && v !== '') found.add(v)
      else modelsIn(v, found)
    }
  }
  return found
}

/**
 * A recorded session made fit to commit: machine context dropped (each
 * child relinked to the dropped entry's parent, so the chain holds), API
 * request ids numbered, thinking signatures emptied, and the session id, paths and home folder
 * replaced by placeholders.
 */
export function forFixture(jsonl: string, { sessionId, cwd }: { sessionId: string; cwd: string }): string {
  const entries = jsonl.split('\n').filter(Boolean).map(line => JSON.parse(line) as Record<string, any>)
  const parentOf = new Map<string, string | null>()
  for (const e of entries) if (isMachineContext(e) && typeof e.uuid === 'string') parentOf.set(e.uuid, e.parentUuid ?? null)
  // API request ids say which gateway served the recording; numbered ids
  // say enough (the models: FIXTURE_MODEL).
  const requests = new Map<string, string>()
  const kept = entries
    .filter(e => !isMachineContext(e))
    .map(e => {
      let parent = e.parentUuid
      while (typeof parent === 'string' && parentOf.has(parent)) parent = parentOf.get(parent)
      const out: Record<string, any> = e.parentUuid === undefined ? { ...e } : { ...e, parentUuid: parent }
      if (typeof e.requestId === 'string') {
        if (!requests.has(e.requestId)) requests.set(e.requestId, `req_fixture_${requests.size + 1}`)
        out.requestId = requests.get(e.requestId)
      }
      // Thinking signatures are opaque to everyone but the API that made
      // them, and carry its routing; a resumed fixture never calls a model.
      if (Array.isArray(e.message?.content)) {
        out.message = { ...out.message, content: e.message.content.map((b: Record<string, any>) => (b.type === 'thinking' ? { ...b, signature: '' } : b)) }
      }
      return out
    })
  // Whole JSON strings only, so no id rewrites the conversation's words.
  let text = kept.map(e => JSON.stringify(e)).join('\n')
  for (const m of modelsIn(kept, new Set())) text = text.replaceAll(JSON.stringify(m), JSON.stringify(FIXTURE_MODEL))
  return text
    .replaceAll(sessionId, FIXTURE_SESSION)
    .replaceAll(projectSlug(cwd), TOKENS.slug)
    .replaceAll(cwd, TOKENS.cwd)
    .replaceAll(homedir(), TOKENS.home)
    // The engine's temporary folder carries the user's uid (`claude-501`).
    .replace(/(?:\/private)?\/tmp\/claude-\d+/g, TOKENS.tmp)
}

/** A fresh sandbox holding the fixture project; resolves its real path. */
export async function sandbox(name: string): Promise<string> {
  const dir = join(await ownRoot(), name)
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  await cp(join(FIXTURES_DIR, 'project'), dir, { recursive: true })
  return realpath(dir)
}

/** Installs the recorded transcript for `cwd`, so `claude --resume FIXTURE_SESSION` opens it there. */
export async function installTranscript(cwd: string) {
  const recorded = await readFile(FIXTURE_TRANSCRIPT, 'utf8')
  const text = recorded
    .replaceAll(TOKENS.slug, projectSlug(cwd))
    .replaceAll(TOKENS.cwd, cwd)
    .replaceAll(TOKENS.home, homedir())
  const path = transcriptPath(cwd, FIXTURE_SESSION)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text)
}

/** The pane dock width Claude Code keeps from a drag (`pluginPanes.dockColumns` in ~/.claude.json), if any. */
export async function keptDockColumns(): Promise<number | undefined> {
  const config = await readFile(join(homedir(), '.claude.json'), 'utf8').then(JSON.parse, () => ({}))
  const columns = config?.pluginPanes?.dockColumns
  return typeof columns === 'number' ? columns : undefined
}

/** Removes the sandboxes and the project folders Claude Code made for them. */
export async function removeSandboxes() {
  const exists = await lstat(SANDBOX_ROOT).then(() => true, () => false)
  if (!exists) return
  const root = await ownRoot()
  const prefix = projectSlug(root)
  for (const name of await readdir(PROJECTS_DIR).catch(() => [] as string[])) {
    if (name.startsWith(prefix)) await rm(join(PROJECTS_DIR, name), { recursive: true, force: true })
  }
  await rm(root, { recursive: true, force: true })
}
