---
name: digitize-ets-test
description: >-
  Use this skill when digitizing new ETS TOEIC listening/reading test PDFs into
  lazy-loaded CBT ES modules (ets-data-tXX.js) with transcripts, bolded answer
  clues, cropped Part 3-4 graphics, and automated QA validation.
---

# Digitize ETS TOEIC Test (CBT Pipeline)

## Prerequisites
- Scanned source PDFs (`LISTENING`, `READING`, `TRANSCRIPT`) and per-page WebP images in `img/ets2026/tXX/`.
- Python 3 with `pymupdf` (`fitz`) and `PIL` (`Pillow`), plus Node.js for validation.

## Step 1: Map & Render Transcript Pages
1. Generate a top-header contact sheet from `TRANSCRIPT.pdf` using `pymupdf` to identify exact start/end pages per test.
2. Render each test's transcript pages to 140 DPI JPEGs (`quality=80`) in a scratch folder.

## Step 2: Parallel 5-Stream Vision Digitization (Per Test)
Launch 5 parallel subagents per test (2–3 tests per wave), each referencing `ets-data-t01.js` for exact schema fidelity:
1. **Transcripts** (`tXX_transcripts.json`): 54 keys (`"1"`..`"6"` `{A-D}`, `"7"`..`"31"` `{q, A-C}`, `"32-34"`..`"98-100"` speaker-labeled `\n`-separated strings with `**[Q#] evidence**` bold clue tags for every question).
2. **Part 3–4 Questions & Graphics** (`tXX_lc_q32_100.json` + 5 crops): 69 questions (`"32"`..`"100"`) + PIL-cropped `img/ets2026/tXX/g_q{from}_{to}.webp` visually verified via `read_file`.
3. **Part 5–6** (`tXX_rc_p5_p6.json`): 46 questions (`"101"`..`"146"`, `-------` blanks for Part 5) + 4 passages (`p6-1`..`p6-4` with inline `[131]`..`[146]` blanks).
4. **Part 7 Single** (`tXX_rc_p7_single.json`): 29 questions (`"147"`..`"175"`) + 10 passages (`p7-1`..`p7-10`), preserving `[1]`–`[4]` insertion markers and reporting any `qFrom..qTo` range differences vs. Test 01.
5. **Part 7 Multi** (`tXX_rc_p7_multi.json`): 25 questions (`"176"`..`"200"`) + 5 passages (`p7-11`..`p7-15`: 2 double, 3 triple).

## Step 3: Assemble, Register & Validate
1. Merge the 5 JSON files + auto-discovered `g_q*.webp` graphics into `ets-data-tXX.js` (`export const TEST_CONTENT = ...;`).
2. Add any differing Part 7 Single `qFrom..qTo` splits to `PART7_RANGE_OVERRIDES` and enable the test in `DIGITIZED_TESTS` in `ets-data.js`.
3. Run a Node.js QA check verifying:
   - `node --check` passes on `ets-data.js` and `ets-data-tXX.js`.
   - 200 official answers, 103 pages covering Q1–200 with 0 gaps/overlaps.
   - 54 transcripts (all 69 Part 3–4 `[Q#]` clue tags present), 169 digitized questions, 19 passages (intro ranges matching page `qFrom..qTo`), and 5 existing graphic files on disk.
4. Bump `sw.js` cache version and commit in manageable waves (keep single commits well under GitHub's 100 MB HTTPS push limit).
