// The simulation has its own clock and media lifecycle. Practice controls never
// mount here. Only the answer sheet, passage renderer and scoring are shared.
const READING_SECONDS = 75 * 60;
const TEST_SECONDS = 120 * 60;
const listeningParts = ['', 'Photographs', 'Question–Response', 'Conversations', 'Talks'];
export const brand = '<strong class="cbt-brand">TOEIC Prep <span>Hub</span></strong>';
export const prompts = [
  '', 'Select the one statement that best describes what you see in the picture.',
  'Select the best response to the question.', 'Select the best response to each question.',
  'Select the best response to each question.', 'Select the best answer to complete the sentence.',
  'Select the best answer to complete the text.', 'Select the best response to each question.',
];

const paths = {
  audio: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  time: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 3',
  back: 'M16 3l-9 9 9 9',
  next: 'M8 3l9 9-9 9',
  review: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
};
function icon(name) {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

export function renderPhoto(page, key, esc) {
  const src = esc(page.images[0]);
  if (!page.photoBounds) return `<img class="cbt-graphic" src="${src}" alt="Photograph for question ${key}">`;
  const [x, y, w, h, width, height] = page.photoBounds;
  return `<div class="cbt-photo" style="--ratio:${w / h}">
    <img src="${src}" alt="Photograph for question ${key}"
      style="width:${100 * width / w}%;height:${100 * height / h}%;left:${-100 * x / w}%;top:${-100 * y / h}%">
  </div>`;
}

// On phones each pane keeps its own scroll position. Both stay in the DOM
// so changing views preserves answers, selection and passage highlights.
export function setReadingPane(stage, pane) {
  const toggle = stage?.querySelector('.cbt-switch');
  if (!toggle) return;
  stage.dataset.pane = pane;
  toggle.querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.pane === pane));
  });
}

export function prepareStage(stage, part, questions, jumpTo) {
  if (!stage) return;
  stage.dataset.part = part;
  delete stage.dataset.pane;
  if (part < 6) return;
  const toggle = document.createElement('div');
  toggle.className = 'cbt-switch';
  toggle.setAttribute('role', 'group');
  toggle.setAttribute('aria-label', 'Reading view');
  toggle.innerHTML = `<button type="button" data-pane="material">Passage</button>
    <button type="button" data-pane="questions">Questions (${questions.length})</button>`;
  stage.prepend(toggle);
  toggle.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) setReadingPane(stage, button.dataset.pane);
  });
  setReadingPane(stage, jumpTo ? 'questions' : 'material');
}

export function shortHeading(part, questions) {
  const range = questions.length > 1 ? `${questions[0]}–${questions.at(-1)}` : questions[0];
  return `<span class="cbt-compact">Part ${part} · Q${range}</span>`;
}

export function createSimulation({
  session, test, esc, formatTimer, getOptionsForPart, getQuestionData, getOptionText,
  getQuestionStem, getPageGroupKey, getPageQuestions, getPassageData, getGraphicImages,
  renderDocCard, directions, volume, saveVolume, finish, exit,
}) {
  const { pages, answers, flags, content } = session;
  const firstReading = pages.findIndex(page => page.part === 5);
  const readingQs = session.questionList.filter(q => q > 100);
  const audio = new Audio();
  audio.volume = volume;
  const room = document.createElement('dialog');
  room.className = 'cbt-room';
  room.lang = 'en';
  room.setAttribute('aria-label', 'TOEIC Listening and Reading simulation');
  document.body.append(room);
  const find = selector => room.querySelector(selector);
  const slider = () => `<label class="cbt-slider">${icon('audio')}<input type="range" min="0" max="100"
    aria-label="Volume" value="${Math.round(audio.volume * 100)}"><output>${Math.round(audio.volume * 100)}%</output></label>`;
  const answered = () => Object.keys(answers).length;
  let started = false;
  let disposed = false;
  let readingDeadline = 0;
  let ticker;
  let resumeTrack;
  let buffering;
  let nextPicture;
  let playbackId = 0;
  let activeQuestion;
  let popup;

  function warnBeforeLeaving(event) {
    if (!started) return;
    event.preventDefault();
    event.returnValue = '';
  }

  function destroy() {
    disposed = true;
    clearInterval(ticker);
    clearTimeout(buffering);
    resumeTrack = null;
    window.removeEventListener('beforeunload', warnBeforeLeaving);
    document.removeEventListener('visibilitychange', tick);
    audio.onended = audio.onerror = audio.onpause = audio.onwaiting = audio.onplaying = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    popup?.close();
    room.close();
    room.remove();
  }

  function tick() {
    if (!started || disposed) return;
    const now = Date.now();
    session.elapsedSec = Math.floor((now - session.startedAt) / 1000);
    // Listening follows the recording, never borrowing from the Reading budget.
    const seconds = readingDeadline
      ? Math.max(0, Math.ceil((readingDeadline - now) / 1000))
      : Math.max(READING_SECONDS, TEST_SECONDS - session.elapsedSec);
    session.remainingSec = seconds;
    const time = find('time');
    const display = formatTimer(seconds);
    time.textContent = display.length === 5 ? '00:' + display : display.padStart(8, '0');
    time.classList.toggle('urgent', seconds <= 300);
    if (!seconds) {
      session.timedOut = true;
      finish();
    }
  }

  function soundCheck() {
    room.innerHTML = `
      <header class="cbt-top">${brand}<h1>Listening &amp; Reading</h1></header>
      <section class="cbt-check">
        <p>${esc(test.title)}</p>
        <h2>Volume check</h2>
        <p>Adjust the volume until you hear the sample clearly.</p>
        <div class="cbt-sample">
          <button data-action="sample" autofocus>Play sample</button>${slider()}
        </div>
        <div role="alert" class="cbt-error"></div>
        <h3>Before you begin</h3>
        <p><b>Listening</b> · 100 questions. Answer before each recording ends. No replays.</p>
        <p><b>Reading</b> · 75 minutes to answer and review 100 questions.</p>
        <p>You cannot pause once the test begins.</p>
        <div class="cbt-actions"><button data-action="exit" class="outline">Back</button>
          <button data-action="start" ${audio.volume ? '' : 'disabled'}>Start Test</button></div>
      </section>`;
    audio.src = './audio/cbt/volume.mp3';
    audio.onended = () => { find('[data-action="sample"]').textContent = 'Play sample'; };
  }

  async function playSample(button) {
    if (!audio.paused) {
      audio.pause();
      audio.currentTime = 0;
      button.textContent = 'Play sample';
      return;
    }
    find('.cbt-error').textContent = '';
    if (audio.error) audio.load();
    try {
      await audio.play();
      if (!started) button.textContent = 'Stop sample';
    } catch {
      if (!started && !disposed) find('.cbt-error').textContent = 'Could not play the sample. Check your connection and try again.';
    }
  }

  function start() {
    if (started) return;
    started = true;
    session.startedAt = Date.now();
    audio.pause();
    audio.onended = null;
    room.innerHTML = `
      <header class="cbt-top">
        ${brand}<h1 aria-live="polite"></h1>
        <div class="cbt-tools">
          <button data-action="volume" aria-label="Volume" aria-expanded="false" title="Volume">${icon('audio')}</button>
          <div class="cbt-volume" hidden>${slider()}</div>
          <span class="cbt-count" title="Answered questions"></span>
          <span class="cbt-clock">${icon('time')}<time role="timer" aria-label="Time remaining"></time></span>
          <button data-action="submit">Submit</button>
        </div>
      </header>
      <div class="cbt-stage"></div>
      <footer class="cbt-nav" hidden>
        <label><input type="checkbox" name="mark"><span class="cbt-wide">Mark item for review</span><span class="cbt-compact">Mark</span> <span class="cbt-mark-number"></span></label>
        <button data-action="review" aria-label="Review" title="Review">${icon('review')}<span class="cbt-compact">Review</span></button>
        <button data-action="back" aria-label="Back" title="Back">${icon('back')}</button>
        <button data-action="next" aria-label="Next" title="Next">${icon('next')}</button>
      </footer>
      <dialog class="cbt-popup" aria-labelledby="cbt-popup-title"></dialog>`;
    popup = find('.cbt-popup');
    popup.addEventListener('close', () => {
      if (!popup.open) popup.replaceChildren();
    });
    document.addEventListener('visibilitychange', tick);
    ticker = setInterval(tick, 500);
    advanceListening(0);
  }

  function renderMaterial(page) {
    const key = getPageGroupKey(page);
    const part = page.part;
    const passage = getPassageData(content, page, key);
    const graphics = getGraphicImages(content, key);
    return `<h2>${esc(prompts[part])}</h2>
      <div class="cbt-status" role="status"></div>
      ${part === 5 && page === pages[firstReading] ? `<div class="cbt-reading-note">
        <h3>Reading test</h3>
        <p>You have 75 minutes for Parts 5–7. Mark questions to revisit them in <b>Review</b> before you submit.</p>
      </div>` : ''}
      ${part === 1 ? renderPhoto(page, key, esc) : graphics.map(img => `<img class="cbt-graphic" src="${esc(img.src)}"
        alt="Graphic for questions ${key}">`).join('')}
      ${passage?.intro ? `<p class="cbt-intro">${esc(passage.intro)}</p>` : ''}
      ${passage?.docs.map((doc, idx) => renderDocCard(doc, idx, passage.docs.length, part, content)).join('') || ''}`;
  }

  function renderQuestion(q, part) {
    const data = getQuestionData(content, q);
    const prompt = part <= 2 || part === 6 ? `Question ${q}` : getQuestionStem(data);
    return `<fieldset data-question="${q}" tabindex="-1">
      <legend>${part > 2 && part !== 6 ? `${q}. ` : ''}${esc(prompt)}</legend>
      ${getOptionsForPart(part).map(opt => `
        <label class="cbt-option"><input type="radio" name="q${q}" value="${opt}" ${answers[q] === opt ? 'checked' : ''}>
          <span>(${opt}) ${part <= 2 ? '' : esc(getOptionText(data, opt))}</span></label>`).join('')}
    </fieldset>`;
  }

  function setActive(q) {
    activeQuestion = q;
    if (!readingDeadline) return;
    find('[name="mark"]').checked = flags.has(q);
    find('.cbt-mark-number').textContent = `(${q})`;
    room.querySelectorAll('[data-question]').forEach(el => {
      el.classList.toggle('active', Number(el.dataset.question) === q);
      el.classList.toggle('marked', flags.has(Number(el.dataset.question)));
    });
  }

  function syncVisibleQuestion() {
    const { top, bottom } = this.getBoundingClientRect();
    const visible = Array.from(room.querySelectorAll('[data-question]')).filter(field => {
      const rect = field.getBoundingClientRect();
      return rect.top < bottom - 30 && rect.bottom > top + 30;
    });
    if (visible.length && !visible.some(el => Number(el.dataset.question) === activeQuestion)) {
      setActive(Number(visible[0].dataset.question));
    }
  }

  function showPage(index, jumpTo) {
    if (disposed || !pages[index] || (readingDeadline && index < firstReading)) return;
    session.pageIdx = index;
    const currentPage = pages[index];
    const { part } = currentPage;
    const listening = part <= 4;
    const questions = getPageQuestions(currentPage, session.questionSet);
    if (!listening && !readingDeadline) {
      readingDeadline = Date.now() + READING_SECONDS * 1000;
      popup.close();
      audio.onended = audio.onerror = audio.onpause = audio.onwaiting = audio.onplaying = null;
      audio.removeAttribute('src');
      audio.load();
    }
    tick();
    if (disposed) return;
    const range = questions.length > 1 ? `Questions ${questions[0]} – ${questions.at(-1)}` : `Question ${questions[0]}`;
    find('h1').innerHTML = `<span class="cbt-wide">${listening ? 'Listening' : 'Reading'}: ${range} of 200</span>${shortHeading(part, questions)}`;
    if (!listening) closeVolume();
    find('[data-action="volume"]').hidden = !listening;
    find('.cbt-count').textContent = `${answered()}/200`;
    find('.cbt-stage').innerHTML = `
      <section class="cbt-material" tabindex="0" aria-label="Part ${part} material">${renderMaterial(currentPage)}</section>
      <section class="cbt-questions" aria-label="Questions">
        <h2 class="cbt-wide">Question</h2><div class="cbt-items">${questions.map(q => renderQuestion(q, part)).join('')}</div>
      </section>`;
    const stage = find('.cbt-stage');
    stage.scrollTop = 0;
    prepareStage(stage, part, questions, jumpTo);
    find('.cbt-nav').hidden = listening;
    find('[data-action="back"]').disabled = index <= firstReading;
    find('[data-action="next"]').disabled = index === pages.length - 1;
    setActive(jumpTo || questions[0]);
    if (!listening && questions.length > 1) {
      // Keep the footer checkbox tied to a visible question when scrolling a group.
      const items = find('.cbt-items');
      items.onscroll = syncVisibleQuestion;
      find('.cbt-stage').onscroll = syncVisibleQuestion;
    } else {
      find('.cbt-stage').onscroll = null;
    }
    if (!popup.open && find('.cbt-volume').hidden) {
      const target = find(`[data-question="${activeQuestion}"]`);
      if (target.getClientRects().length) {
        target.focus({ preventScroll: true });
        if (jumpTo) target.scrollIntoView({ block: 'start' });
      }
    }
    if (listening) {
      // Each recording already includes the spoken lead-in and the answer interval.
      playTrack(currentPage.groups[0].audio, () => advanceListening(index + 1));
      preloadPhoto(index + 1);
    }
  }

  function preloadPhoto(index) {
    if (pages[index]?.part !== 1) return;
    nextPicture = new Image();
    nextPicture.src = pages[index].images[0];
  }

  function advanceListening(index) {
    const { part } = pages[index];
    if (part > 4 || part === pages[index - 1]?.part) {
      showPage(index);
      return;
    }
    // Directions play on a separate screen. The next set of questions stays hidden.
    find('h1').textContent = `Listening: Part ${part}`;
    delete find('.cbt-stage').dataset.part;
    find('.cbt-count').textContent = `${answered()}/200`;
    find('.cbt-stage').innerHTML = `
      <section class="cbt-directions" tabindex="-1">
        <h2>Part ${part} · ${listeningParts[part]}</h2>
        ${part === 1 ? '<p>There are four parts to the Listening test. Each recording plays once. You cannot return to a previous question.</p>' : ''}
        <p><b>Directions</b> &nbsp;${esc(directions[part])}</p>
        ${part === 2 ? '<p>Listen to the example. The example is not scored.</p>' : ''}
        <div class="cbt-status" role="status"></div>
      </section>`;
    find('.cbt-stage').scrollTop = 0;
    if (!popup.open && find('.cbt-volume').hidden) find('.cbt-directions').focus();
    tick();
    preloadPhoto(index);
    playTrack(`./audio/cbt/part-${part}.mp3`, () => showPage(index));
  }

  function playTrack(src, onComplete) {
    const status = find('.cbt-status');
    audio.onended = audio.onerror = audio.onpause = audio.onwaiting = audio.onplaying = null;
    audio.src = src;
    audio.preload = 'auto';
    // Keep a single media element so the user's start gesture applies throughout.
    async function play() {
      const id = ++playbackId;
      const current = () => !disposed && id === playbackId;
      resumeTrack = null;
      status.textContent = '';
      function failed() {
        if (!current()) return;
        clearTimeout(buffering);
        resumeTrack = play;
        status.innerHTML = 'Audio interrupted. Check your connection. <button data-action="retry">Resume audio</button>';
      }
      function waiting() {
        clearTimeout(buffering);
        buffering = setTimeout(() => {
          if (current() && !resumeTrack) status.textContent = 'Loading audio…';
        }, 1500);
      }
      audio.onwaiting = waiting;
      audio.onplaying = () => {
        clearTimeout(buffering);
        status.textContent = '';
        resumeTrack = null;
      };
      audio.onerror = failed;
      audio.onpause = () => {
        if (!audio.ended && audio.paused && !audio.error) failed();
      };
      audio.onended = () => {
        if (!current()) return;
        clearTimeout(buffering);
        playbackId++;
        resumeTrack = null;
        onComplete();
      };
      try {
        if (audio.error) {
          const position = audio.currentTime;
          audio.load();
          if (position) audio.currentTime = position;
        }
        waiting();
        await audio.play();
      } catch {
        failed();
      }
    }
    play();
  }

  function askLeave() {
    if (!started || disposed) return false;
    closeVolume();
    popup.innerHTML = `
      <h2 id="cbt-popup-title">Leave the test?</h2>
      <p>This simulation cannot be resumed and your answers will not be saved. The test clock keeps running while this window is open.</p>
      <div class="cbt-actions">
        <button class="outline" data-action="exit">Leave test</button>
        <button data-action="close" autofocus>Continue test</button>
      </div>`;
    if (!popup.open) popup.showModal();
    popup.querySelector('[autofocus]').focus({ preventScroll: true });
    return true;
  }

  function showReview(submitting = false) {
    closeVolume();
    const missing = readingQs.filter(q => !answers[q]);
    const listening = !readingDeadline;
    const remaining = session.questionList.length - answered();
    const skippedListening = remaining - missing.length;
    const notice = listening
      ? 'Listening is still in progress. Finishing now ends both sections. The recording continues while this window is open.'
      : remaining ? `You have ${remaining} unanswered question${remaining === 1 ? '' : 's'}. Submit anyway?`
        : 'All questions answered. Submit your test?';
    const list = readingQs.filter(q => !submitting || flags.has(q) || !answers[q]);
    const groups = [5, 6, 7].map(part => {
      const qs = pages.filter(page => page.part === part)
        .flatMap(page => getPageQuestions(page, session.questionSet))
        .filter(q => list.includes(q));
      if (!qs.length) return '';
      return `<h3>Part ${part}</h3><div class="cbt-grid">${qs.map(q => {
        const marked = flags.has(q);
        const answer = answers[q];
        const title = `Question ${q}, ${answer ? 'answered ' + answer : 'unanswered'}${marked ? ', marked' : ''}`;
        return `<button data-jump="${q}" class="${answer ? 'answered' : 'unanswered'} ${marked ? 'marked' : ''}"
          aria-label="${title}" title="${title}">${q}</button>`;
      }).join('')}</div>`;
    }).join('');
    popup.innerHTML = `
      <h2 id="cbt-popup-title" class="${submitting ? 'cbt-notice' : ''}">${submitting ? 'Notification' : 'Review'}</h2>
      <p>${submitting ? notice : 'Select a question to return to it.'}</p>
      ${submitting && !listening && skippedListening ? `<p class="cbt-locked">Listening has ended. Unanswered Listening questions (${skippedListening}) are locked.</p>` : ''}
      ${!listening && groups ? `<div class="cbt-summary">Reading</div>
        <div class="cbt-key">
          ${!submitting ? `<span class="answered">${100 - missing.length} answered</span>` : ''}
          <span>${missing.length} unanswered</span><span class="marked">${flags.size} marked</span>
        </div>${groups}` : ''}
      <div class="cbt-actions">
        <button class="outline" data-action="${submitting && !listening ? 'review' : 'close'}" autofocus>${submitting && !listening ? 'Review' : 'Back'}</button>
        <button data-action="${submitting ? 'finish' : 'submit'}">${submitting ? 'Finish test' : 'Submit'}</button>
      </div>`;
    if (!popup.open) popup.showModal();
    popup.scrollTop = 0;
    popup.querySelector('[autofocus]').focus({ preventScroll: true });
  }

  room.addEventListener('input', event => {
    if (event.target.type !== 'range') return;
    const percent = Number(event.target.value);
    audio.volume = percent / 100;
    saveVolume(audio.volume);
    find('output').textContent = `${percent}%`;
    if (!started) find('[data-action="start"]').disabled = !percent;
  });

  room.addEventListener('change', ({ target }) => {
    if (!started) return;
    tick();
    if (disposed) return;
    if (target.type === 'radio') {
      const q = Number(target.closest('[data-question]').dataset.question);
      answers[q] = target.value;
      find('.cbt-count').textContent = `${answered()}/200`;
      setActive(q);
    } else if (target.name === 'mark') {
      if (target.checked) flags.add(activeQuestion);
      else flags.delete(activeQuestion);
      setActive(activeQuestion);
    }
  });

  function closeVolume() {
    find('.cbt-volume').hidden = true;
    find('[data-action="volume"]').setAttribute('aria-expanded', 'false');
  }
  room.addEventListener('focusin', ({ target }) => {
    const item = target.closest('[data-question]');
    if (item) setActive(Number(item.dataset.question));
  });
  room.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (started && !event.target.closest('.cbt-tools')) closeVolume();
    const item = event.target.closest('[data-question]');
    if (item) setActive(Number(item.dataset.question));
    if (!button || disposed) return;
    if (button.dataset.jump) {
      const q = Number(button.dataset.jump);
      const index = pages.findIndex(page => page.groups.some(g => q >= g.qFrom && q <= g.qTo));
      popup.close();
      showPage(index, q);
      return;
    }
    switch (button.dataset.action) {
      case 'exit': exit(); break;
      case 'sample': playSample(button); break;
      case 'start': start(); break;
      case 'retry': resumeTrack?.(); break;
      case 'volume': {
        const panel = find('.cbt-volume');
        panel.hidden = !panel.hidden;
        button.setAttribute('aria-expanded', String(!panel.hidden));
        if (!panel.hidden) panel.querySelector('input').focus();
        break;
      }
      case 'back': showPage(session.pageIdx - 1); break;
      case 'next': showPage(session.pageIdx + 1); break;
      case 'review': showReview(); break;
      case 'close': popup.close(); break;
      case 'submit': showReview(true); break;
      case 'finish': tick(); if (!disposed) finish(); break;
    }
  });
  room.addEventListener('cancel', event => {
    if (event.target !== room) return;
    event.preventDefault();
    if (!started) exit();
    else if (!find('.cbt-volume').hidden) closeVolume();
    else askLeave();
  });
  window.addEventListener('beforeunload', warnBeforeLeaving);
  soundCheck();
  room.showModal();
  return { destroy, askLeave };
}

// Show a score-only screen once, after the attempt is saved. Exiting reveals
// the usual practice breakdown and answer review underneath.
export function showSimulationScore(box, attempt, breakdown, esc) {
  const report = document.createElement('dialog');
  report.className = 'cbt-room cbt-result';
  report.lang = 'en';
  report.setAttribute('aria-label', 'Test result');
  function scale(label, value, max) {
    return `<div class="cbt-scale">
      <strong>${label} <b>${value}</b></strong>
      <div><span>0</span><meter min="0" max="${max}" value="${value}" aria-label="${label}"></meter><span>${max}</span></div>
    </div>`;
  }
  function section(id, name, score, correct) {
    const rows = breakdown.filter(row => row.section === id);
    const skipped = rows.reduce((sum, row) => sum + row.skipped, 0);
    return `<section class="cbt-section-score">
      <h2>${name}</h2>
      ${scale(name + ' score', score, 495)}
      <p>${correct} correct · ${100 - skipped - correct} incorrect · ${skipped} unanswered</p>
      <ul>${rows.map(row => `<li><span>${esc(row.name)} · ${esc(row.title)}</span><b>${row.correct} / ${row.total}</b></li>`).join('')}</ul>
    </section>`;
  }
  report.innerHTML = `
    <header class="cbt-top">${brand}<h1>Result</h1></header>
    <div class="cbt-score-body">
      <h2>${esc(attempt.testTitle)}</h2>
      ${attempt.timedOut ? '<p>Time expired. Your answers were submitted automatically.</p>' : ''}
      ${scale('Estimated total score', attempt.totalScaled, 990)}
      <div class="cbt-score-columns">
        ${section('L', 'Listening', attempt.lcScaled, attempt.lcCorrect)}
        ${section('R', 'Reading', attempt.rcScaled, attempt.rcCorrect)}
      </div>
      <p>This score is an estimate for practice. Exit to review your answers.</p>
    </div>
    <footer><button autofocus>Exit</button></footer>`;
  box.append(report);
  report.querySelector('button').onclick = () => report.close();
  report.addEventListener('close', () => {
    report.remove();
    box.querySelector('#ets-res-review')?.focus({ preventScroll: true });
  }, { once: true });
  report.showModal();
}
