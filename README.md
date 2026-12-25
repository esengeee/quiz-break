# quiz-break

A Claude Code mod that shows a coding interview question in a side panel while Claude is busy.

When Claude has been working for 15 seconds, the panel opens with one question. Think it through, ask for a hint or the answer, then move on. It never takes the keyboard while you are typing.

It comes with 20 questions. When you run low on a topic, or ask for more, Claude writes new ones.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install quiz-break --marketplace esengeee/quiz-break
```

Answer `y` to add the marketplace, then choose a scope.

Or from a shell:

```
claude plugin install quiz-break --marketplace esengeee/quiz-break
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `esengeee/quiz-break`, then Add plugin.

## Commands

| Command | What it does |
| --- | --- |
| `/quiz` | Open the panel |
| `/quiz trees` | Ask only about one topic. Any name works |
| `/quiz trees more-20` | Switch to a topic and write 20 more questions for it |
| `/quiz more` | Write 3 more for the current topic (`more-N` for N, up to 50) |
| `/quiz topics` | List the topics |
| `/quiz all` | Go back to every topic |
| `/quiz off`, `/quiz on` | Stop or start the panel opening by itself |
| `/quiz reset` | Clear what you have marked as known |

## Keys

Click the panel first, or press ctrl+x then tab.

| Key | Action |
| --- | --- |
| `h` | Hint |
| `a` | Answer |
| `g` | Got it, do not ask again |
| `r` | Ask again later |
| `n` | Skip |
| `m` | Write 3 more |
| `x` | Close |

## Good to know

- **Writing questions uses your tokens.** The 20 built-in questions are free. New ones are written by Claude Haiku through your own Claude Code session and count towards your usage. This happens when you ask for more, and also by itself when a topic has one or no unseen questions left. A mistyped topic counts as a new topic.
- **Written answers are not checked.** They can be wrong, so verify anything that looks off.
- The panel needs a wide terminal to open by itself. In a narrow one, type `/quiz`.
- Your progress and the written questions are saved on your own computer.

## Add your own questions

Copy a block in `hooks/questions.ts` and give it a new `id`.

## Development

```
claude plugin validate .
claude plugin test .
```

## License

MIT, see [LICENSE](LICENSE).
