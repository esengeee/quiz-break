import { expect, mock, test } from 'claude-code/testing'

import { QUESTIONS } from './questions'

const PANE = {
  plugin: 'quiz-break',
  component: 'Pane',
  requestId: 'quiz-break',
  surface: 'terminal',
  props: {
    title: 'Quiz break',
    isFocused: false,
    bodyColumns: 44,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const START = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const END = { answer: '', durationMs: 1, isAborted: false, reason: 'answer' } as const

function world(on: any) {
  const opened: string[] = []
  const clock = mock.clock(on)
  mock.store(on)
  on('command.register', () => ({ value: { command: 'quiz' } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', (_: unknown, e: any) => {
    opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  return { clock, opened }
}

test('it opens on a long turn, not on a short one', async ($, on) => {
  const { clock, opened } = world(on)
  await $.session.start(START)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await clock.advance(5_000)
  await $.turn.complete({ ...END, turnId: 't1' })
  await clock.advance(60_000)
  expect(opened.length).toBe(0)

  await $.turn.start({ text: 'hi', turnId: 't2' })
  await clock.advance(16_000)
  expect(opened.length).toBe(1)
})

test('/quiz off stops it opening by itself', async ($, on) => {
  const { clock, opened } = world(on)
  await $.session.start(START)
  await $.command.run({ command: 'quiz', args: 'off' } as any)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  await clock.advance(60_000)
  expect(opened.length).toBe(0)
})

test('hint, answer, then the next question', async ($, on) => {
  world(on)
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  const [first, second] = QUESTIONS
  expect((await ui.find({ type: 'Text', text: first!.ask })) !== undefined).toBe(true)
  await ui.press({ key: 'hint' })
  expect((await ui.find({ type: 'Text', text: /^Hint/ })) !== undefined).toBe(true)
  await ui.press({ key: 'answer' })
  expect((await ui.find({ type: 'Text', text: first!.answer })) !== undefined).toBe(true)
  await ui.press({ key: 'got' })
  expect((await ui.find({ type: 'Text', text: second!.ask })) !== undefined).toBe(true)
  expect((await ui.find({ type: 'Text', text: /1\/20 known/ })) !== undefined).toBe(true)
  await ui.unmount()
})

const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve()
}

test('a topic filter asks only within that topic', async ($, on) => {
  world(on)
  await $.session.start(START)
  // "Dynamic" matches the "Dynamic programming" topic (2 seed questions).
  await $.command.run({ command: 'quiz', args: 'topic Dynamic' } as any)
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Text', text: /Dynamic programming/ })) !== undefined).toBe(true)
  expect((await ui.find({ type: 'Text', text: /0\/2 known/ })) !== undefined).toBe(true)
  await ui.unmount()
})

test('/quiz <name> switches topic, and /quiz all clears it', async ($, on) => {
  world(on)
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  await $.command.run({ command: 'quiz', args: 'trees' } as any)
  expect((await ui.find({ type: 'Text', text: /Trees.*0\/2 known/ })) !== undefined).toBe(true)
  await $.command.run({ command: 'quiz', args: 'Stack' } as any)
  expect((await ui.find({ type: 'Text', text: /stack.*0\/2 known/i })) !== undefined).toBe(true)
  await $.command.run({ command: 'quiz', args: 'all' } as any)
  expect((await ui.find({ type: 'Text', text: /0\/20 known/ })) !== undefined).toBe(true)
  await ui.unmount()
})

test('a brand-new topic makes the model write questions', async ($, on) => {
  world(on)
  ;(on as any)('model.complete', () => ({
    value: {
      isAnswered: true,
      usage: {},
      text: JSON.stringify({
        questions: [
          { topic: 'Bit tricks', ask: 'Count the set bits in a 32-bit integer.', hint: 'Clear the lowest set bit.', answer: 'Loop n &= n - 1, counting iterations until n is 0.', cost: 'O(set bits) time, O(1) space' },
          { topic: 'Bit tricks', ask: 'Find the number that appears once while others appear twice.', hint: 'XOR cancels pairs.', answer: 'XOR every number; the duplicates cancel and the single one is left.', cost: 'O(n) time, O(1) space' },
          { topic: 'Bit tricks', ask: 'Decide whether an integer is a power of two.', hint: 'How many set bits?', answer: 'Return n > 0 and (n & (n - 1)) === 0.', cost: 'O(1) time, O(1) space' },
        ],
      }),
    },
  }))

  await $.session.start(START)
  await $.command.run({ command: 'quiz', args: 'topic Bit tricks' } as any)
  await flush()
  const ui = await $.ui.mount(PANE)
  await flush()
  expect((await ui.find({ type: 'Text', text: /set bits|appears once|power of two/ })) !== undefined).toBe(true)
  await ui.unmount()
})

test('generation runs once for a topic, not in a loop', async ($, on) => {
  const { clock } = world(on)
  let calls = 0
  ;(on as any)('model.complete', () => {
    calls++
    return {
      value: {
        isAnswered: true,
        usage: {},
        text: JSON.stringify({
          questions: [
            { topic: 'Locks', ask: 'Explain a mutex versus a spinlock.', hint: 'h', answer: 'a', cost: 'O(1)' },
            { topic: 'Semaphores', ask: 'What is a counting semaphore for?', hint: 'h', answer: 'a', cost: 'O(1)' },
            { topic: 'Atomics', ask: 'When is compare-and-swap enough?', hint: 'h', answer: 'a', cost: 'O(1)' },
          ],
        }),
      },
    }
  })

  await $.session.start(START)
  await $.command.run({ command: 'quiz', args: 'topic concurrency' } as any)
  await flush()
  // A long turn also tops up; with 3 matching questions now present it must not regenerate.
  await $.turn.start({ text: 'x', turnId: 't1' })
  await clock.advance(16_000)
  await flush()
  expect(calls).toBe(1)

  // And the model-chosen sub-topics still show under the requested filter.
  const ui = await $.ui.mount(PANE)
  await flush()
  expect((await ui.find({ type: 'Text', text: /mutex|semaphore|compare-and-swap/i })) !== undefined).toBe(true)
  await ui.unmount()
})

test('/quiz more and the button each add questions to the topic', async ($, on) => {
  world(on)
  let calls = 0
  ;(on as any)('model.complete', () => {
    calls++
    const questions = [1, 2, 3].map(n => ({
      topic: 'Tree walks', ask: `Tree question ${calls}-${n}`, hint: 'h', answer: 'a', cost: 'O(n)',
    }))
    return { value: { isAnswered: true, usage: {}, text: JSON.stringify({ questions }) } }
  })
  await $.session.start(START)
  await $.command.run({ command: 'quiz', args: 'trees' } as any)
  await flush()
  expect(calls).toBe(0)
  const ui = await $.ui.mount(PANE)
  await $.command.run({ command: 'quiz', args: 'more' } as any)
  await flush()
  expect((await ui.find({ type: 'Text', text: /0\/5 known/ })) !== undefined).toBe(true)
  await ui.press({ key: 'more' })
  await flush()
  expect((await ui.find({ type: 'Text', text: /0\/8 known/ })) !== undefined).toBe(true)
  expect(calls).toBe(2)
  await ui.unmount()
})

/** A model that writes as many questions as it is asked for. */
function writer(on: any, limit = Infinity) {
  const asked: number[] = []
  let n = 0
  on('model.complete', (_: unknown, e: any) => {
    if (asked.length >= limit) return { value: { isAnswered: false, reason: 'empty-reply' } }
    const count = Number(/Write (\d+)/.exec(e.prompt)![1])
    asked.push(count)
    const questions = Array.from({ length: count }, () => ({
      topic: 'Sub', ask: `Written ${++n}`, hint: 'h', answer: 'a', cost: 'O(n)',
    }))
    return { value: { isAnswered: true, usage: {}, text: JSON.stringify({ questions }) } }
  })
  return asked
}
const settle = async () => {
  for (let i = 0; i < 20; i++) await flush()
}

test('/quiz trees more-20 adds 20 to trees, in batches', async ($, on) => {
  world(on)
  const asked = writer(on)
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  await $.command.run({ command: 'quiz', args: 'trees more-20' } as any)
  await settle()
  expect(asked.join()).toBe('5,5,5,5')
  expect((await ui.find({ type: 'Text', text: /0\/22 known/ })) !== undefined).toBe(true)
  await $.command.run({ command: 'quiz', args: 'more 7' } as any)
  await settle()
  expect((await ui.find({ type: 'Text', text: /0\/29 known/ })) !== undefined).toBe(true)
  await ui.unmount()
})

test('a request that fails part way keeps what it got', async ($, on) => {
  world(on)
  writer(on, 2)
  await $.session.start(START)
  const ui = await $.ui.mount(PANE)
  await $.command.run({ command: 'quiz', args: 'trees more-20' } as any)
  await settle()
  expect((await ui.find({ type: 'Text', text: /0\/12 known/ })) !== undefined).toBe(true)
  expect((await ui.find({ type: 'Text', text: /Added 10 of 20/ })) !== undefined).toBe(true)
  await ui.unmount()
})

test('a failed generation shows a retry message', async ($, on) => {
  world(on)
  ;(on as any)('model.complete', () => ({ value: { isAnswered: false, reason: 'empty-reply' } }))

  await $.session.start(START)
  await $.command.run({ command: 'quiz', args: 'topic Totally new topic zzz' } as any)
  await flush()
  const ui = await $.ui.mount(PANE)
  await flush()
  expect((await ui.find({ type: 'Text', text: /try again/i })) !== undefined).toBe(true)
  await ui.unmount()
})
