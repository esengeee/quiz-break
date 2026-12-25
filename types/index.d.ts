export type Stage = 'question' | 'hint' | 'answer'

export type Quiz = {
  /** The question on show. */
  id: string
  stage: Stage
  /** Questions marked "Got it", which are not asked again. */
  known: string[]
  /** Whether the panel opens by itself on a long turn. */
  isOn: boolean
  /** The chosen topic to keep asking on; undefined means every topic. */
  topic?: string
  /** True while the model is writing fresh questions. */
  generating?: boolean
  /** Why the last generation produced nothing, if it did; else undefined. */
  genError?: string
}

declare module 'claude-code' {
  interface PluginState {
    'quiz-break': { quiz: Shaped<Quiz>; isBusy: boolean }
  }
}
