import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Quiz, Stage } from '../types'
import { QUESTIONS, type Question } from './questions'

const PANE = 'quiz-break'
const TITLE = 'Quiz break'
/** How long Claude must be busy before the panel opens by itself. */
const WAIT_MS = 15_000
/** Write fresh questions once this many unseen ones (or fewer) are left. */
const TOPUP_AT = 1
/** How many questions to ask the model for each time. */
const GEN_N = 3
/** Larger requests are split into calls of this size, so no reply is cut off. */
const BATCH = 5
/** The most one `/quiz more-N` may ask for. */
const MAX_MORE = 50

/**
 * The live question pool: the hand-written seed, plus anything the model has
 * written this install. Reset on reload, then refilled from $.store in
 * session.start, so generated questions survive restarts.
 */
let pool: Question[] = [...QUESTIONS]
/** Guards against two generations running at once. */
let genInFlight = false

const FIRST: Quiz = {
  id: QUESTIONS[0]!.id,
  stage: 'question',
  known: [],
  isOn: true,
  topic: undefined,
  generating: false,
  genError: undefined,
}

const quiz = atom({ plugin: 'quiz-break', key: 'quiz' } as const, FIRST, {
  shape: 'quiz-1',
})
const isBusy = atom({ plugin: 'quiz-break', key: 'isBusy' } as const, false)

const SYSTEM =
  'You write concise, correct coding interview questions as JSON. Each question has: ' +
  'topic (2 to 4 words), ask (one or two sentences stating the problem), hint (one sentence that nudges without giving the approach away), ' +
  'answer (two to four sentences describing a correct, specific approach), and cost (big-O time and space). ' +
  'Keep them standard, self-contained and verifiable. Do not restate the problem in the answer. Return only the JSON object.'

const SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['topic', 'ask', 'hint', 'answer', 'cost'],
        properties: {
          topic: { type: 'string' },
          ask: { type: 'string' },
          hint: { type: 'string' },
          answer: { type: 'string' },
          cost: { type: 'string' },
        },
      },
    },
  },
}

/** The questions for the chosen topic, or the whole pool when none is set. */
function inTopic(topic?: string): Question[] {
  if (!topic) return pool
  const t = topic.toLowerCase()
  // A seed matches when its own topic contains the word; a generated question
  // matches the exact filter it was written for, whatever sub-topic the model
  // named it.
  return pool.filter(
    one => one.forTopic === t || one.topic.toLowerCase().includes(t),
  )
}

/** Generated questions are listed under the topic asked for, not the model's sub-topic. */
const distinctTopics = () =>
  [...new Set(pool.map(one => one.forTopic ?? one.topic))].sort((a, b) =>
    a.toLowerCase().localeCompare(b.toLowerCase()),
  )

/** The next unseen question in the topic, going round to the start. */
function pickNext(id: string, known: readonly string[], topic?: string): string {
  const list = inTopic(topic)
  if (list.length === 0) return id
  const at = list.findIndex(one => one.id === id)
  const order = at === -1 ? list : [...list.slice(at + 1), ...list.slice(0, at + 1)]
  return (order.find(one => !known.includes(one.id)) ?? order[0]!).id
}

/** Changes the quiz, and saves it so the next session carries on from here. */
async function change($: EngineInterface, fn: (now: Quiz) => Quiz) {
  await update($, quiz, fn)
  await $.store.set('quiz', await read($, quiz))
}

const show = ($: EngineInterface, stage: Stage) =>
  change($, now => ({ ...now, stage }))

async function advance($: EngineInterface, isKnown: boolean) {
  await change($, now => {
    const known =
      isKnown && !now.known.includes(now.id) ? [...now.known, now.id] : now.known
    return { ...now, known, id: pickNext(now.id, known, now.topic), stage: 'question' }
  })
  const { topic } = await read($, quiz)
  void topUp($, topic)
}

/** Asks the model for `count` fresh questions. Returns [] on any failure. */
async function askModel(
  $: EngineInterface,
  topic: string | undefined,
  avoid: readonly string[],
  count: number,
): Promise<Question[]> {
  const scope = topic
    ? `on the topic "${topic}"`
    : 'across common data-structures and algorithms topics'
  const avoidText = avoid.length
    ? `\n\nDo not repeat any of these existing questions:\n- ${avoid.join('\n- ')}`
    : ''
  const prompt =
    `Write ${count} coding interview questions ${scope}, for a software engineering interview. ` +
    `Vary the difficulty.${avoidText}`

  const r = await $.model.complete({
    model: 'haiku',
    effort: 'low',
    maxTokens: 4000,
    timeoutMs: 60_000,
    system: SYSTEM,
    prompt,
    schema: SCHEMA,
  })
  if (!r.isAnswered) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(r.text)
  } catch {
    return []
  }
  const items =
    parsed && typeof parsed === 'object' && Array.isArray((parsed as { questions?: unknown }).questions)
      ? ((parsed as { questions: unknown[] }).questions)
      : []

  const stamp = Date.now().toString(36)
  const fields = ['topic', 'ask', 'hint', 'answer', 'cost'] as const
  const seen = new Set(pool.map(one => one.ask.toLowerCase().trim()))
  const out: Question[] = []
  items.forEach((raw, i) => {
    const q = raw as Record<string, unknown>
    if (!q || fields.some(k => typeof q[k] !== 'string' || !(q[k] as string).trim())) return
    const ask = (q.ask as string).trim()
    if (seen.has(ask.toLowerCase())) return
    seen.add(ask.toLowerCase())
    out.push({
      id: `gen-${stamp}-${i}`,
      topic: (q.topic as string).trim(),
      ask,
      hint: (q.hint as string).trim(),
      answer: (q.answer as string).trim(),
      cost: (q.cost as string).trim(),
      forTopic: topic ? topic.toLowerCase() : undefined,
    })
  })
  return out
}

/** Generates and stores questions when the topic is running low on unseen ones. */
async function topUp($: EngineInterface, topic?: string) {
  if (genInFlight) return
  const { known } = await read($, quiz)
  const unseen = inTopic(topic).filter(one => !known.includes(one.id)).length
  if (unseen > TOPUP_AT) return
  await generate($, topic)
}

async function generate($: EngineInterface, topic?: string, count = GEN_N) {
  if (genInFlight) return
  genInFlight = true
  let added = 0
  let genError: string | undefined
  try {
    await change($, now => ({ ...now, generating: true, genError: undefined }))
    // Repeats are dropped, so allow two spare calls to reach the count.
    const maxCalls = Math.ceil(count / BATCH) + 2
    for (let call = 0; call < maxCalls && added < count; call++) {
      const want = Math.min(BATCH, count - added)
      const avoid = inTopic(topic).map(one => one.ask).slice(-80)
      const made = (await askModel($, topic, avoid, want)).slice(0, want)
      if (made.length === 0) break
      added += made.length
      pool = [...pool, ...made]
      // Saved after each call, so a later failure loses nothing.
      await $.store.set('generated', pool.filter(one => one.id.startsWith('gen-')))
      await change($, now => {
        // The topic on show, which may have changed while the model was writing.
        const isShown = inTopic(now.topic).some(one => one.id === now.id)
        if (isShown && !now.known.includes(now.id)) return { ...now }
        const id = pickNext(now.id, now.known, now.topic)
        return { ...now, id, stage: id === now.id ? now.stage : 'question' }
      })
    }
    if (added === 0) {
      genError = 'The model returned no usable question. Use /quiz more to try again.'
    } else if (added < count) {
      genError = `Added ${added} of ${count}. Use /quiz more-${count - added} to try again for the rest.`
    }
  } catch {
    genError = `Could not reach the model (added ${added} of ${count}). Use /quiz more to try again.`
  } finally {
    genInFlight = false
    await change($, now => ({ ...now, generating: false, genError }))
  }
  // A topic picked meanwhile was refused its own questions; see to it now.
  const now = await read($, quiz)
  if (now.topic !== topic) void topUp($, now.topic)
}

export const register: Register = on => {
  let timer: { cancel: () => void } | undefined
  let hasToldWidth = false

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'quiz',
      description:
        'Interview questions while you wait: /quiz [<topic>] [more-N] | all | topics | on | off | reset',
    })
    const savedGen = (await $.store.get('generated')) as Question[] | undefined
    if (Array.isArray(savedGen)) {
      const have = new Set(pool.map(one => one.id))
      const extra = savedGen.filter(
        one => one && typeof one.id === 'string' && !have.has(one.id),
      )
      pool = [...pool, ...extra]
    }
    const saved = (await $.store.get('quiz')) as Quiz | undefined
    if (saved && Array.isArray(saved.known)) {
      await update($, quiz, () => ({ ...FIRST, ...saved, generating: false }))
    }
    return next(e)
  })

  on('command.run', { command: 'quiz' }, async ($, e) => {
    // `more`, `more-20`, `trees more-20`: write that many, on that topic if named.
    const ask = /^(.*?)(?:^|\s+)more(?:[-\s]*(\d+))?$/i.exec(e.args.trim())
    if (ask) {
      if (genInFlight) return { text: 'Already writing questions. Try again when they are in.' }
      const wanted = ask[2] === undefined ? GEN_N : Number(ask[2])
      const count = Math.min(MAX_MORE, Math.max(1, wanted))
      const name = ask[1]!.trim().replace(/^topic\s+/i, '')
      if (name) {
        const topic = name.toLowerCase() === 'all' ? undefined : name
        await change($, now => ({
          ...now,
          topic,
          id: pickNext(now.id, now.known, topic),
          stage: 'question',
        }))
      }
      const { topic } = await read($, quiz)
      await $.ui.open({ id: PANE, title: TITLE })
      void generate($, topic, count)
      return {
        text:
          `Writing ${count} more ${topic ? `"${topic}" ` : ''}questions (this uses tokens).` +
          (wanted > MAX_MORE ? ` ${MAX_MORE} is the most at once.` : ''),
      }
    }

    const parts = e.args.trim().split(/\s+/).filter(Boolean)
    const sub = (parts[0] ?? '').toLowerCase()
    const isCommand = ['', 'on', 'off', 'reset', 'topics', 'topic'].includes(sub)
    // `/quiz trees` means the same as `/quiz topic trees`.
    const rest = (isCommand ? parts.slice(1) : parts).join(' ')

    if (sub === 'on' || sub === 'off') {
      const isOn = sub === 'on'
      await change($, now => ({ ...now, isOn }))
      if (!isOn) {
        timer?.cancel()
        await $.ui.close({ id: PANE })
      }
      return {
        text: isOn
          ? 'Quiz will open by itself when Claude is busy.'
          : 'Quiz will not open by itself. /quiz still opens it.',
      }
    }
    if (sub === 'reset') {
      await change($, now => ({ ...FIRST, isOn: now.isOn, topic: now.topic }))
      return { text: 'Quiz progress cleared.' }
    }
    if (sub === 'topics') {
      return {
        text:
          `Topics in the pool: ${distinctTopics().join(', ')}.\n` +
          'Use /quiz <name> to focus on one. Any name works; new topics are written by the model on the fly (that uses tokens).',
      }
    }
    if (sub === 'topic' || !isCommand) {
      if (!rest) {
        const cur = (await read($, quiz)).topic
        return {
          text:
            (cur ? `Current topic: ${cur}.` : 'No topic set (all topics).') +
            `\nTopics: ${distinctTopics().join(', ')}.` +
            '\nUse /quiz <name> to set one, or /quiz all to clear it.',
        }
      }
      if (rest.toLowerCase() === 'all') {
        await change($, now => ({
          ...now,
          topic: undefined,
          id: pickNext(now.id, now.known, undefined),
          stage: 'question',
        }))
        return { text: 'Topic cleared. Asking across all topics.' }
      }
      await change($, now => ({
        ...now,
        topic: rest,
        id: pickNext(now.id, now.known, rest),
        stage: 'question',
      }))
      await $.ui.open({ id: PANE, title: TITLE })
      void topUp($, rest)
      return {
        text: `Topic set to "${rest}". If no questions are ready, the model writes some now (this uses tokens).`,
      }
    }
    await $.ui.open({ id: PANE, title: TITLE, focus: true })
    return { text: 'Quiz opened. Click it, or press ctrl+x then tab, to use its keys.' }
  })

  on('turn.start', async ($, e, next) => {
    // A subagent's turn is part of the main one.
    if (e.agentId === undefined) {
      timer?.cancel()
      await update($, isBusy, () => true)
      timer = $.clock.after(WAIT_MS, async () => {
        if (!(await read($, quiz)).isOn || !(await read($, isBusy))) {
          return
        }
        // No focus: it must not take the keys while you type.
        const opened = await $.ui.open({ id: PANE, title: TITLE })
        if (!opened.isPlaced && !hasToldWidth) {
          hasToldWidth = true
          $.ui.toast('Claude is busy. Type /quiz for an interview question.')
        }
        const { topic } = await read($, quiz)
        void topUp($, topic)
      })
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      timer?.cancel()
      // The panel stays open, so a question is never pulled away mid-thought.
      await update($, isBusy, () => false)
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const { id, stage, known, topic, generating, genError } = await read($, quiz)
    const busy = await read($, isBusy)

    const list = inTopic(topic)
    const one =
      list.find(each => each.id === id) ??
      list.find(each => !known.includes(each.id)) ??
      list[0] ??
      pool.find(each => each.id === id) ??
      pool[0]!
    const done = list.filter(each => known.includes(each.id)).length
    const label = topic ? topic : 'All topics'
    const belongs = topic ? list.some(each => each.id === one.id) : true

    // Chosen topic has no questions yet (new topic, nothing generated so far).
    if (topic && list.length === 0) {
      return (
        <Box flexDirection="column" gap={1}>
          <Text dimColor>{label}{generating ? ' · writing questions...' : ''}</Text>
          {generating ? (
            <Text>Asking the model for fresh {topic} questions...</Text>
          ) : (
            <Text>No {topic} questions yet. Press a to write some (uses tokens).</Text>
          )}
          {genError && <Text dimColor>{genError}</Text>}
          <Box gap={1} flexWrap="wrap">
            {!generating && (
              <Button key="gen" hotkey="a" label="Generate (a)" onPress={() => generate($, topic)} />
            )}
            <Button key="close" hotkey="x" label="Close (x)" role="dismiss" dimColor onPress={() => $.ui.close({ id: PANE })} />
          </Box>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Text dimColor>
          {one.topic} · {done}/{list.length} known{generating ? ' · writing more...' : ''}
        </Text>
        <Text bold>{one.ask}</Text>
        {stage === 'hint' && belongs && <Text>Hint: {one.hint}</Text>}
        {stage === 'answer' && belongs && <Text>{one.answer}</Text>}
        {stage === 'answer' && belongs && <Text dimColor>{one.cost}</Text>}
        {genError && <Text dimColor>{genError}</Text>}
        {stage === 'answer' ? (
          <Box gap={1} flexWrap="wrap">
            <Button key="got" hotkey="g" label="Got it (g)" onPress={() => advance($, true)} />
            <Button key="again" hotkey="r" label="Ask again later (r)" onPress={() => advance($, false)} />
          </Box>
        ) : (
          <Box gap={1} flexWrap="wrap">
            {stage === 'question' && (
              <Button key="hint" hotkey="h" label="Hint (h)" onPress={() => show($, 'hint')} />
            )}
            <Button key="answer" hotkey="a" label="Answer (a)" onPress={() => show($, 'answer')} />
            <Button key="skip" hotkey="n" label="Skip (n)" onPress={() => advance($, false)} />
          </Box>
        )}
        <Box gap={1} flexWrap="wrap">
          <Text dimColor>{busy ? 'Claude is working...' : 'Claude has finished.'}</Text>
          {!generating && (
            <Button key="more" hotkey="m" label={`${GEN_N} more (m)`} dimColor onPress={() => generate($, topic)} />
          )}
          <Button key="close" hotkey="x" label="Close (x)" role="dismiss" dimColor onPress={() => $.ui.close({ id: PANE })} />
        </Box>
      </Box>
    )
  })
}
