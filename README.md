### Franco

A free French-learning app — from your first alphabet lesson to C2, with a TCF Canada focus.

*French, made a little brighter.*

[View Demo](https://72013728.franco-dsh.pages.dev) · [Report Bug](https://github.com/SnJTwoTales/franco/issues) · [Request Feature](https://github.com/SnJTwoTales/franco/issues)

## Table of Contents

1. [About The Project](#about-the-project)
   - [Built With](#built-with)
   - [Features](#features)
     - [Learn](#learn)
     - [Practice](#practice)
     - [Stories](#stories)
     - [Friend Race](#friend-race)
2. [Deployment](#deployment)
3. [Getting Started](#getting-started)
   - [Prerequisites](#prerequisites)
   - [Installation](#installation)
4. [Acknowledgements](#acknowledgements)

## About The Project

![Learn topic cards](docs/screenshots/learn-redesign/grid-light.png)

Franco teaches French across four skills — reading, listening, writing, and speaking — for levels **A1 to C2** (with Canadian CLB equivalents shown alongside CEFR).

A learner places themselves with a short quiz, works through structured lessons, practices with instant feedback, and reviews what they got wrong on a spaced schedule. Nothing is locked: the app recommends an order but never blocks you from opening a lesson, and it never shows fake progress.

### Built With

- [React](https://react.dev/) 19
- [Vite](https://vite.dev/) 7
- [TypeScript](https://www.typescriptlang.org/)
- [Node.js](https://nodejs.org/) (HTTP API, no framework)
- [Supabase](https://supabase.com/) PostgreSQL
- [Groq](https://groq.com/) Whisper + feedback models (server-side only)
- [Resend](https://resend.com/) for email
- [next-themes](https://github.com/pacocoursey/next-themes) for theming
- [lucide-react](https://lucide.dev/) for icons
- [Cloudflare Pages](https://pages.cloudflare.com/) (web) + [Render](https://render.com/) (API)
- [GitHub Actions](https://github.com/features/actions) for CI

### Features

#### Learn

90 topics (15 per level, A1–C2), organised Topic → Subtopic → Concept. Lessons explain ideas in plain English, with every French example translated or glossed, a short reading passage, and questions that test the actual skill.

![Expanded topic with subtopics](docs/screenshots/learn-redesign/expanded-light.png)

![A lesson page](docs/screenshots/learn-redesign/lesson-light.png)

![A lesson on mobile](docs/screenshots/learn-redesign/lesson-phone-light.png)

#### Practice

Multiple choice, word order, spelling/dictation, listening, writing, speaking, and free-text questions, plus exam-style Past Questions by skill and level. Answers are graded the moment you tap: correct and incorrect are clearly coloured, a miss shows the correct answer, and you can retry right away. Practice answers are graded the moment you tap.

![Practice by level](docs/screenshots/fra-164/after/light-levels.png)

![Practice instant feedback](docs/screenshots/fra-164/after/light-mcq-feedback.png)

![Practice on mobile](docs/screenshots/fra-164/after/light-mcq-feedback-mobile.png)

![Speaking practice](docs/screenshots/fra-164/after/light-speaking.png)

![Word-order practice](docs/screenshots/fra-164/after/light-word-order.png)

#### Stories

50 original stories with 300 questions, grouped into per-level chapters. All open from the start; progress is informational, never a lock.

![Stories library](docs/screenshots/stories-redesign/light-desktop-library.png)

![A story chapter](docs/screenshots/stories-redesign/light-desktop-chapter.png)

![Reading a story](docs/screenshots/stories-redesign/light-desktop-reader.png)

![Story questions](docs/screenshots/stories-redesign/light-desktop-questions.png)

#### Friend Race

Race a friend on an invite link (`/race/<code>`). The host sets the rules; guests can join by name, with or without an account.

![Race lobby](docs/screenshots/fra-146/light-host-lobby.png)

![A live race](docs/screenshots/fra-146/light-live.png)

![Open races](docs/screenshots/fra-146/open-races-light.png)

#### Also in the app

- **Words of the Day** — 5 new words a day at your level, with 10 practice questions. These never count toward your streak, by design.
- **Streaks and progress** — a daily streak (one submitted attempt a day, in your timezone), spaced-review scheduling (SM-2), and concept mastery.
- **Language tools** — FR↔EN translator, translate-a-selection, and a personal diary notebook. Saved diary words never feed the review queue.
- **Placement** — a 10-question quiz that sets your CEFR level.

Grading happens on the server, never in the browser: every answer goes to `POST /api/me/attempts`, which grades it and updates spaced-repetition state and mastery. Content is published only through the editorial review queue — never by hand-editing a database row.

## Deployment

With Cloudflare Pages at **[72013728.franco-dsh.pages.dev](https://72013728.franco-dsh.pages.dev)**, API on Render.

## Getting Started

To get a local copy up and running follow these simple steps.

### Prerequisites

- Node 22.12.0 (pinned in `.nvmrc`)
- npm
- A Supabase PostgreSQL database (for `DATABASE_URL`)

### Installation

1. Clone the repo
   ```sh
   git clone https://github.com/SnJTwoTales/franco.git
   ```
2. Install dependencies
   ```sh
   npm ci
   ```
3. Set up your environment (see `.env.example`) and start the app
   ```sh
   npm run dev
   ```
   App: http://127.0.0.1:5173, API: http://127.0.0.1:8787 — check `http://127.0.0.1:8787/api/health` returns `{"ok": true}` if the app shows loading.
4. Seed the content
   ```sh
   npm run seed:concepts   # the 90-topic curriculum
   npm run seed:words      # the Words of the Day bank
   ```

Useful checks before raising a PR (see `AGENTS.md` first):

```sh
npm test
npm run lint:ui
npm run typecheck
npm run build
```

## Acknowledgements

Made with ❤️ by:

- **Juhi Bhandari** ([@jabhandari](https://github.com/jabhandari)) — creator, built Franco as part of her own French learning for TCF Canada
- **Samyak** ([@Samyakk123](https://github.com/Samyakk123)) — collaborator and reviewer, UI-boundary check, redesign foundation, shared agent workflow

*Bonne chance — et bon apprentissage !* 🇫🇷
