# TOEIC Prep Hub — Workspace Rules

## UI, Language & Styling
- Keep all UI chrome (buttons, headings, badges, modals, tooltips, toast messages) in clean, concise **English** with **zero decorative emojis**. Use Vietnamese only for vocabulary meanings, example translations, and learner hints.
- Every new UI style must support both **Light Mode** and **Dark Mode** (`@media (prefers-color-scheme: dark)` AND `:root[data-theme="dark"]`) and meet WCAG AA contrast (use `--good-ink`, `--warn-ink`, `--bad-ink` for status text on soft backgrounds).
- Respect the normalized `z-index` stack in `styles.css`:
  - `.live-sel-overlay`: `840` < `.hl-toolbar`: `850` < `.live-comment-fab`: `855` < `.live-dock`: `860` < `.live-laser-dot` / `.live-click-ripple`: `870` < `.live-callout-chip`: `880` < `.side-backdrop`: `1040` < `.side`: `1050` < `.ets-palette-pane` (mobile): `1060` < `.modal-backdrop`: `1500` < `.app-toast`: `1600` < `.live-request-banner`: `1620` < `.pwa-update-banner`: `1650` < `.ets-lightbox`: `2000` < `.sel-popover`: `2100`.

## Vocabulary & Quiz Invariants
- All vocabulary quiz modes (`quiz`, `renderT0Quiz`, `renderQuizStage`, `runHardWordsQuiz`) and directions (`EN → VI`, `VI → EN`, `Mixed`, `Cloze`) must display **IPA phonetic transcription** via `getWordIpa()` / `formatWordOptHtml()` on prompts (`EN → VI`), English options (`VI → EN` / `Cloze`), answer feedback, and wrong-word summaries.
- Always filter distractors so no two options share the same cleaned word or Vietnamese meaning, and guard against `pool.length < 2` to prevent `NaN%` scores.

## Highlight Mode & DOM Safety
- Keep `mark.user-hl` at `padding: 0; margin: 0;` (never add horizontal padding) and merge adjacent same-color `<mark.user-hl>` siblings after wrapping so text never splits mid-word.
- When highlighting/recoloring inside an existing `mark.user-hl` or `mark.ets-hl`, split the parent mark cleanly rather than nesting marks or recoloring the entire mark.
- Never query `.theme-btn` without `:not(.hl-toggle-btn)` so theme updates do not overwrite Highlight Mode toggle buttons.

## ETS CBT Exam Engine Invariants
- In Practice Mode, `Check Answer`, `Audio Transcript` (2-column split-pane), `Hide Clues`, and `Pause/Resume` must update the DOM **in-place** without destroying `activeAudio` or interrupting audio playback.
- Match both underscores and hyphens (`/(?:_{3,}|-{3,})/g`) for Part 5 interactive blanks.
- Guard `finalizeExam()` with `session.finalized` to prevent timer-vs-modal duplicate submissions.

## Caching, Verification & Deployment
- On every code change, bump `const V = 'so-tu-toeic-vXX'` in `sw.js` and align `?v=XX` query strings across `index.html` and all ES module imports (`ets-view.js`, `part1-view.js`, `pronunciation-view.js`, `grammar-view.js`, `practice-view.js`, `admin-view.js`, `live-session.js`) so the browser never loads duplicate ES module instances.
- Keep `{ cache: 'no-cache' }` on `index.html`, `.js`, and `.css` fetches in `sw.js` to bypass GitHub Pages' 10-minute HTTP cache.
- On Windows PowerShell 5, use `;` (not `&&`) to chain commands. Before committing, verify JS syntax for all `<script>` blocks in `index.html` and all modified `.js` files with `node --check`, and confirm balanced braces in `styles.css`.
