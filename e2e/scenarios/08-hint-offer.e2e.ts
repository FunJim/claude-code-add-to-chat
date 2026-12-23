// The line under the prompt while the pane is closed: the offer for the
// selection (✚ Add to chat, its preview, a ✕ that dismisses it), adding
// from there with the pane staying closed, and the count that opens the pane.
import { describe } from 'node:test'

import { ADD_LABEL, CLOSE_TAB, hintLabel } from '../../add-to-chat/hooks/labels.ts'
import { sleep, waitFor } from '../harness/exec.ts'
import { locate, paneArea } from '../harness/screen.ts'
import { assert, scenario } from '../harness/scenario.ts'

const HINT = 'hint offer'

describe(HINT, () => {
  scenario(HINT, 'a session starts with no pane; a selection offers on the line under the prompt, added there with the pane staying closed; the next is offered on the count row', { drivers: ['herdr', 'tmux'] }, async ctx => {
    const claude = await ctx.launchFixture({ openPane: false })
    assert.equal(paneArea(await claude.screen()), undefined, 'no pane at the start')
    await ctx.step('select a phrase in the report: the line under the prompt offers it')
    await claude.select('Ran the')
    await waitFor('the offer under the prompt', async () => locate(await claude.screen(), ADD_LABEL) !== undefined, { timeoutMs: 5_000 })
    const screen = await claude.screen()
    assert.ok(screen.includes('“Ran the”'), `the preview shows:\n${screen}`)
    assert.equal(paneArea(screen), undefined, 'the pane stays closed')
    await ctx.evidence('the offer on the line', screen)
    await ctx.step('✚ Add to chat there: the Annotation is made, the pane still closed, the line counts it')
    const add = locate(screen, ADD_LABEL)!
    await claude.mouse.click({ x: add.x + 2, y: add.y })
    await waitFor('the Annotation', async () => (await claude.probe.pending()).length === 1, { timeoutMs: 3_000 })
    await waitFor('the count under the prompt', async () => locate(await claude.screen(), hintLabel(1, false)) !== undefined, { timeoutMs: 5_000 })
    assert.equal(paneArea(await claude.screen()), undefined, 'the pane stays closed')
    await ctx.step('another selection: offered on the count row, nothing moving; added there too')
    // The last ❯ is the prompt's; the transcript has its own.
    const rowOf = async (text: string) => (await claude.screen()).split('\n').findLastIndex(r => r.includes(text)) + 1
    // From the prompt to the count row: Claude Code's copy notice, above the prompt, may move both.
    const below = async () => (await rowOf(hintLabel(1, false))) - (await rowOf('❯'))
    const gap = await below()
    await claude.select('Anything else you\'d like')
    await waitFor('the second offer', async () => locate(await claude.screen(), ADD_LABEL) !== undefined, { timeoutMs: 5_000 })
    const second = await claude.screen()
    assert.ok(second.split('\n').some(r => r.includes(hintLabel(1, false)) && r.includes(ADD_LABEL)), `offered on the count row:\n${second}`)
    assert.equal(await below(), gap, 'the offer added no row under the prompt')
    const again = locate(second, ADD_LABEL)!
    await claude.mouse.click({ x: again.x + 2, y: again.y })
    await waitFor('the second Annotation', async () => (await claude.probe.pending()).length === 2, { timeoutMs: 3_000 })
    await waitFor('the count of two', async () => locate(await claude.screen(), hintLabel(2, false)) !== undefined, { timeoutMs: 5_000 })
    await ctx.step('the count opens the pane')
    const count = locate(await claude.screen(), hintLabel(2, false))!
    await claude.mouse.click({ x: count.x + 2, y: count.y })
    await waitFor('the pane', async () => paneArea(await claude.screen()) !== undefined, { timeoutMs: 5_000 })
    // Open on the last added.
    assert.ok(await claude.paneShows('Anything else you\'d like'))
  })

  scenario(HINT, 'typing in the prompt keeps the offer; sending the prompt takes it away', { drivers: ['herdr'], usesModel: true }, async ctx => {
    const claude = await ctx.launchFixture({ openPane: false })
    await ctx.step('select a phrase, then type the request: the offer stays')
    await claude.select('Ran the')
    await waitFor('the offer under the prompt', async () => locate(await claude.screen(), ADD_LABEL) !== undefined, { timeoutMs: 5_000 })
    await claude.type('what does this mean')
    await sleep(1_000)
    assert.ok(await claude.isShowing(ADD_LABEL), 'the offer stays while the request is typed')
    await ctx.step('Enter: the offer goes with the prompt')
    await claude.press('enter')
    await waitFor('the offer gone', async () => !(await claude.isShowing(ADD_LABEL)), { timeoutMs: 5_000 })
  })

  scenario(HINT, 'text typed, a selection, then Esc Esc: the box empties and the offer goes with it', { drivers: ['herdr', 'tmux'] }, async ctx => {
    const claude = await ctx.launchFixture({ openPane: false })
    await claude.type('a request typed first')
    await ctx.step('select a phrase beside the typed request: the offer shows')
    await claude.select('Ran the')
    await waitFor('the offer under the prompt', async () => locate(await claude.screen(), ADD_LABEL) !== undefined, { timeoutMs: 5_000 })
    await ctx.step('Esc Esc over text: the box empties, and the offer goes with the highlight')
    await claude.press('escape')
    await sleep(150)
    await claude.press('escape')
    await waitFor('the box empty', async () => (await claude.draft()) === '', { timeoutMs: 5_000 })
    await waitFor('the offer gone', async () => !(await claude.isShowing(ADD_LABEL)), { timeoutMs: 5_000 })
  })

  scenario(HINT, "the offer's ✕ on the line takes it away; the same text, selected again after another, is offered again", { drivers: ['herdr', 'tmux'] }, async ctx => {
    const claude = await ctx.launchFixture({ openPane: false })
    await ctx.step('select a phrase: the line offers it, its ✕ dismisses it')
    await claude.select('Ran the')
    await waitFor('the offer under the prompt', async () => locate(await claude.screen(), ADD_LABEL) !== undefined, { timeoutMs: 5_000 })
    const screen = await claude.screen()
    const offer = screen.split('\n').findIndex(r => r.includes(ADD_LABEL)) + 1
    const row = { top: offer, bottom: offer, left: 0, right: screen.length }
    const x = locate(screen, CLOSE_TAB, 1, row)!
    await claude.mouse.click({ x: x.x, y: x.y })
    await sleep(1_000)
    assert.equal(await claude.isShowing(ADD_LABEL), false, 'the offer is gone from the line')
    assert.deepEqual(await claude.probe.pending(), [])
    await ctx.step('another selection, then the first again: the line offers it')
    await claude.select('Anything else you\'d like')
    await waitFor('the offer under the prompt', async () => locate(await claude.screen(), ADD_LABEL) !== undefined, { timeoutMs: 5_000 })
    await claude.select('Ran the')
    await waitFor('the offer under the prompt', async () => locate(await claude.screen(), ADD_LABEL) !== undefined, { timeoutMs: 5_000 })
    assert.ok((await claude.screen()).includes('“Ran the”'))
  })

  scenario(HINT, 'a drag held halfway: the offer comes onto the hint\'s own row, and nothing moves under the mouse', { drivers: ['herdr', 'tmux'] }, async ctx => {
    const claude = await ctx.launchFixture({ openPane: false })
    const rows = async () => (await claude.screen()).split('\n')
    const rowOf = async (text: string) => (await rows()).findIndex(r => r.includes(text)) + 1
    // The last ❯ is the prompt's; the transcript has its own.
    const promptRow = async () => (await rows()).findLastIndex(r => r.includes('❯')) + 1
    const [reply, prompt, lines] = [await rowOf('Ran the'), await promptRow(), (await rows()).length]
    await ctx.step('press on “Ran the”, hold still halfway while the offer comes, then go on and let go')
    const selected = await claude.slowSelect('Ran the', 900)
    assert.equal(selected?.text, 'Ran the', 'the drag ends where it was aimed')
    assert.equal(await rowOf('Ran the'), reply, 'the transcript did not move')
    assert.equal(await promptRow(), prompt, 'the prompt did not move')
    const screen = await claude.screen()
    const at = screen.split('\n').find(r => r.includes(ADD_LABEL)) ?? ''
    assert.ok(at.includes('shift+tab'), `the offer is on the hint's row:\n${screen}`)
    assert.equal(screen.split('\n').length, lines)
    await ctx.evidence('the offer on the hint row', screen)
  })
})
