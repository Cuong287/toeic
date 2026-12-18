// The simulation has its own clock and media lifecycle. Practice controls never
// mount here. Only the answer sheet, passage renderer and scoring are shared.
const READING_SECONDS = 75 * 60;
const TEST_SECONDS = 120 * 60;
const prompts = [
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
  const brand = '<strong class="cbt-brand">TOEIC Prep <span>Hub</span></strong>';
  const answered = () => Object.keys(answers).length;
  let started = false;
  let disposed = false;
  let readingDeadline = 0;
  let ticker, delay;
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
    clearTimeout(delay);
    window.removeEventListener('beforeunload', warnBeforeLeaving);
    document.removeEventListener('visibilitychange', tick);
    audio.onended = audio.onerror = audio.onpause = null;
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
    if (!seconds) finish();
  }

  function soundCheck() {
    room.innerHTML = `
      <header class="cbt-top">${brand}<h1>Listening &amp; Reading</h1></header>
      <section class="cbt-check">
        <p>${esc(test.title)}</p>
        <h2>Testing the Volume</h2>
        <p>Put on your headphones. Play the sample and adjust the volume until you can hear the voice clearly.</p>
        <div class="cbt-sample">
          <button data-action="sample" autofocus>Play sample</button>${slider()}
        </div>
        <div role="alert" class="cbt-error"></div>
        <p><b>Part 1 · Photographs</b><br>${esc(directions[1])}</p>
        <p>The first recording starts when you select <b>Start Test</b>. You cannot pause or replay it.</p>
        <div class="cbt-actions"><button data-action="exit" class="outline">Back</button>
          <button data-action="start" ${audio.volume ? '' : 'disabled'}>Start Test</button></div>
      </section>`;
    audio.src = './audio/c1-a1.mp3';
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
        <label><input type="checkbox" name="mark"> Mark item for review <span></span></label>
        <button data-action="review" aria-label="Review" title="Review">${icon('review')}</button>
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
    showPage(0);
  }

  function renderMaterial(page) {
    const key = getPageGroupKey(page);
    const part = page.part;
    const passage = getPassageData(content, page, key);
    const graphics = part === 1 ? [{ src: page.images[0] }] : getGraphicImages(content, key);
    return `<h2>${esc(prompts[part])}</h2>
      <div class="cbt-status" role="status"></div>
      ${graphics.map(img => `<img class="cbt-graphic" src="${esc(img.src)}"
        alt="${part === 1 ? 'Photograph' : 'Graphic'} for questions ${key}">`).join('')}
      ${passage?.intro ? `<p class="cbt-intro">${esc(passage.intro)}</p>` : ''}
      ${passage?.docs.map((doc, idx) => renderDocCard(doc, idx, passage.docs.length, part, content)).join('') || ''}`;
  }

  function renderQuestion(q, part) {
    const data = getQuestionData(content, q);
    const prompt = part <= 2 || part === 6 ? `Question ${q}` : getQuestionStem(data);
    return `<fieldset data-question="${q}" tabindex="-1">
      <legend>${q}. ${esc(prompt)}</legend>
      ${getOptionsForPart(part).map(opt => `
        <label class="cbt-option"><input type="radio" name="q${q}" value="${opt}" ${answers[q] === opt ? 'checked' : ''}>
          <span>(${opt}) ${part <= 2 ? '' : esc(getOptionText(data, opt))}</span></label>`).join('')}
    </fieldset>`;
  }

  function setActive(q) {
    activeQuestion = q;
    if (!readingDeadline) return;
    find('[name="mark"]').checked = flags.has(q);
    find('.cbt-nav label span').textContent = `(${q})`;
    room.querySelectorAll('[data-question]').forEach(el => {
      el.classList.toggle('active', Number(el.dataset.question) === q);
      el.classList.toggle('marked', flags.has(Number(el.dataset.question)));
    });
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
      audio.onended = audio.onerror = audio.onpause = null;
      audio.removeAttribute('src');
      audio.load();
    }
    tick();
    if (disposed) return;
    const range = questions.length > 1 ? `Questions ${questions[0]} – ${questions.at(-1)}` : `Question ${questions[0]}`;
    find('h1').textContent = `${listening ? 'Listening' : 'Reading'}: ${range} of 200`;
    find('.cbt-count').textContent = `${answered()}/200`;
    find('.cbt-stage').innerHTML = `
      <section class="cbt-material" tabindex="0" aria-label="Part ${part} material">${renderMaterial(currentPage)}</section>
      <section class="cbt-questions" aria-label="Questions">
        <h2>Question</h2><div class="cbt-items">${questions.map(q => renderQuestion(q, part)).join('')}</div>
      </section>`;
    find('.cbt-stage').scrollTop = 0;
    find('.cbt-nav').hidden = listening;
    find('[data-action="back"]').disabled = index <= firstReading;
    find('[data-action="next"]').disabled = index === pages.length - 1;
    setActive(jumpTo || questions[0]);
    if (!popup.open && find('.cbt-volume').hidden) {
      const target = find(`[data-question="${activeQuestion}"]`);
      target.focus({ preventScroll: true });
      if (jumpTo) target.scrollIntoView({ block: 'start' });
    }
    if (!listening) return;

    // The source MP3s include time to answer. Only add a preview before
    // grouped questions and written directions where the part changes.
    const newPart = index > 0 && part !== pages[index - 1].part;
    const wait = newPart ? 14000 : part >= 3 ? 5000 : 0;
    audio.onended = audio.onerror = audio.onpause = null;
    audio.src = currentPage.groups[0].audio;
    audio.preload = 'auto';
    if (newPart) find('.cbt-status').textContent = `Part ${part}. ${directions[part]}`;
    if (wait) delay = setTimeout(playQuestion, wait);
    else playQuestion();
  }

  async function playQuestion() {
    const id = ++playbackId;
    const status = find('.cbt-status');
    status.textContent = '';
    function failed() {
      if (disposed || id !== playbackId) return;
      status.innerHTML = 'Audio interrupted. Check your connection. <button data-action="retry">Resume audio</button>';
    }
    audio.onerror = failed;
    audio.onpause = () => {
      if (!audio.ended && audio.paused && !audio.error) failed();
    };
    audio.onended = () => {
      if (disposed || id !== playbackId) return;
      playbackId++;
      showPage(session.pageIdx + 1);
    };
    try {
      if (audio.error) {
        const position = audio.currentTime;
        audio.load();
        if (position) audio.currentTime = position;
      }
      await audio.play();
    } catch {
      failed();
    }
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
    const remaining = 200 - answered();
    const notice = listening
      ? 'Listening is still in progress. Finishing now ends both sections. The recording continues while this window is open.'
      : remaining ? `You have ${remaining} unanswered question${remaining === 1 ? '' : 's'}. Submit anyway?`
        : 'All questions answered. Submit your test?';
    const list = submitting ? missing : readingQs;
    const groups = [5, 6, 7].map(part => {
      const qs = pages.filter(page => page.part === part)
        .flatMap(page => getPageQuestions(page, session.questionSet))
        .filter(q => list.includes(q));
      if (!qs.length) return '';
      return `<h3>Part ${part}</h3><div class="cbt-grid">${qs.map(q => {
        const marked = flags.has(q);
        const answer = answers[q];
        const title = `Question ${q}, ${answer ? 'answered ' + answer : 'unanswered'}${marked ? ', marked' : ''}`;
        return `<button data-jump="${q}" class="${answer ? 'answered' : ''} ${marked ? 'marked' : ''}"
          aria-label="${title}" title="${title}">${q}</button>`;
      }).join('')}</div>`;
    }).join('');
    popup.innerHTML = `
      <h2 id="cbt-popup-title">${submitting ? 'Finish test?' : 'Review'}</h2>
      <p>${submitting ? notice : 'Select a question to return to it.'}</p>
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
      case 'retry': playQuestion(); break;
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
    else showReview(true);
  });
  window.addEventListener('beforeunload', warnBeforeLeaving);
  soundCheck();
  room.showModal();
  return { destroy, askLeave };
}
