import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FIXTURE_MODEL, forFixture } from './fixtures.ts'

test('forFixture drops what describes the machine and names one model throughout; the chain holds', () => {
  const gateway = 'gateway/~vendor/some-model[1m]'
  const entries = [
    { type: 'user', uuid: 'u1', parentUuid: null, message: { role: 'user', content: 'hi' } },
    { type: 'api-request-blob', sessionId: 's', hash: 'h', message: { role: 'system', content: [{ type: 'text', text: '# Environment\n - OS Version: Darwin 27' }] } },
    { type: 'api-request-shape', sessionId: 's', shape: { system: [{ type: 'text', text: 'You are …' }] } },
    { type: 'attachment', uuid: 'd1', parentUuid: 'u1', attachment: { type: 'deferred_tools_delta', addedNames: ['WebFetch'] } },
    { type: 'attachment', uuid: 'd2', parentUuid: 'd1', attachment: { type: 'deferred_tools_record', entries: [{ name: 'WebFetch' }] } },
    { type: 'api-request-route', provider: 'customEndpoint', credential: 'token', sessionId: 's' },
    { type: 'attachment', uuid: 'e1', parentUuid: 'u1', attachment: { type: 'environment', snapshot: { osVersion: 'Darwin 27' } } },
    { type: 'api-request', uuid: 'q1', parentUuid: 'u1', params: { model: 'gateway/~vendor/some-model' } },
    { type: 'attachment', uuid: 'm1', parentUuid: 'q1', attachment: { type: 'model', identity: { modelId: gateway } } },
    { type: 'assistant', uuid: 'a1', parentUuid: 'm1', requestId: 'req_abc', message: { model: gateway, content: [{ type: 'text', text: `I run on ${gateway}` }] } },
    { type: 'user', uuid: 'u2', parentUuid: 'a1', toolUseResult: { resolvedModel: gateway } },
  ]
  const out = forFixture(entries.map(e => JSON.stringify(e)).join('\n'), { sessionId: 's-real', cwd: '/nowhere' })
  const rows = out.split('\n').map(l => JSON.parse(l))
  assert.deepEqual(rows.map(r => r.type), ['user', 'assistant', 'user'])
  assert.equal(rows[1].parentUuid, 'u1', 'the reply hangs off the prompt the dropped entries hung off')
  assert.equal(rows[1].message.model, FIXTURE_MODEL)
  assert.equal(rows[2].toolUseResult.resolvedModel, FIXTURE_MODEL)
  assert.equal(rows[1].message.content[0].text, `I run on ${gateway}`, 'the conversation\'s words stay as written')
  assert.ok(!out.includes('Darwin'))
  assert.ok(!out.includes('customEndpoint'))
  assert.ok(!out.includes('WebFetch'))
  assert.equal(rows[1].requestId, 'req_fixture_1')
})

test('forFixture drops the machine\'s hooks and replaces the temporary folder', () => {
  const entries = [
    { type: 'user', uuid: 'u1', parentUuid: null, message: { role: 'user', content: 'hi' } },
    { type: 'system', subtype: 'stop_hook_summary', uuid: 'h1', parentUuid: 'u1', hookInfos: [{ command: "'/opt/homebrew/opt/moshi-hook/bin/moshi-hook' claude-hook" }] },
    { type: 'attachment', uuid: 'h2', parentUuid: 'h1', attachment: { type: 'hook_success', hookName: 'Stop', command: 'ORCA_AGENT_HOOK_TOKEN', stdout: '{}\n' } },
    { type: 'user', uuid: 'u2', parentUuid: 'h2', message: { role: 'user', content: 'Output is at /private/tmp/claude-501/abc/tasks/x.output' } },
  ]
  const out = forFixture(entries.map(e => JSON.stringify(e)).join('\n'), { sessionId: 's-real', cwd: '/nowhere' })
  const rows = out.split('\n').map(l => JSON.parse(l))
  assert.deepEqual(rows.map(r => r.type), ['user', 'user'])
  assert.equal(rows[1].parentUuid, 'u1')
  assert.ok(!out.includes('moshi-hook'))
  assert.ok(!out.includes('ORCA_AGENT'))
  assert.ok(!out.includes('claude-501'))
  assert.ok(rows[1].message.content.includes('__ATC_TMP__/abc/tasks/x.output'))
})
