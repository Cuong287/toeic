// grammar-view.js - Core TOEIC Grammar Module (13 Topics)
import { GRAMMAR_TOPICS } from './grammar-data.js?v=84';

let appStore = null;
let appEsc = null;
let appSpeak = null;
let appConfirmModal = null;
let appShowToast = null;
let curTopicId = 'tenses';
let hasHydratedTopic = false;
let curFilter = 'all'; // 'all' | 'unanswered' | 'answered'
let curPage = 1;
const PAGE_SIZE = 10;
const GRAMMAR_NAV_KEY = 'grammar_nav';
const grammarState = {};

function loadGrammarNav() {
  let raw = null;
  if (appStore) {
    raw = appStore.get(GRAMMAR_NAV_KEY, null);
  } else {
    try {
      raw = JSON.parse(localStorage.getItem('toeic45:' + GRAMMAR_NAV_KEY) || 'null');
    } catch (e) {}
  }
  if (raw && typeof raw === 'object') {
    return {
      activeTopicId: typeof raw.activeTopicId === 'string' ? raw.activeTopicId : null,
      lastQuestionByTopic: (raw.lastQuestionByTopic && typeof raw.lastQuestionByTopic === 'object')
        ? { ...raw.lastQuestionByTopic }
        : {}
    };
  }
  return { activeTopicId: null, lastQuestionByTopic: {} };
}

function saveGrammarNav(nav) {
  if (appStore) {
    appStore.set(GRAMMAR_NAV_KEY, nav);
  } else {
    try {
      localStorage.setItem('toeic45:' + GRAMMAR_NAV_KEY, JSON.stringify(nav));
    } catch (e) {}
  }
}

function setActiveTopicId(topicId) {
  const tid = String(topicId);
  curTopicId = tid;
  hasHydratedTopic = true;
  const nav = loadGrammarNav();
  nav.activeTopicId = tid;
  saveGrammarNav(nav);
}

function getLastQuestionId(topicId) {
  const nav = loadGrammarNav();
  return nav.lastQuestionByTopic[String(topicId)] || null;
}

function setLastQuestionId(topicId, qId) {
  if (!qId) return;
  const tid = String(topicId);
  const nav = loadGrammarNav();
  nav.activeTopicId = tid;
  nav.lastQuestionByTopic[tid] = String(qId);
  saveGrammarNav(nav);
}

function clearLastQuestionId(topicId) {
  const tid = String(topicId);
  const nav = loadGrammarNav();
  if (nav.lastQuestionByTopic && tid in nav.lastQuestionByTopic) {
    delete nav.lastQuestionByTopic[tid];
    saveGrammarNav(nav);
  }
}

function resolveCurrentQuestion(topic, answers, lastQId) {
  const questions = topic && Array.isArray(topic.questions) ? topic.questions : [];
  if (!questions.length) return null;

  const isAnswered = q => Boolean(answers && answers[q.id]);

  if (lastQId) {
    const lastIdx = questions.findIndex(q => String(q.id) === String(lastQId));
    if (lastIdx !== -1) {
      // First unanswered question at or after lastQuestionId
      for (let i = lastIdx; i < questions.length; i++) {
        if (!isAnswered(questions[i])) {
          return { question: questions[i], index: i, page: Math.floor(i / PAGE_SIZE) + 1 };
        }
      }
      // Fallback: first unanswered question anywhere in the topic
      const firstUnansIdx = questions.findIndex(q => !isAnswered(q));
      if (firstUnansIdx !== -1) {
        return { question: questions[firstUnansIdx], index: firstUnansIdx, page: Math.floor(firstUnansIdx / PAGE_SIZE) + 1 };
      }
      // All answered: return lastQuestionId
      return { question: questions[lastIdx], index: lastIdx, page: Math.floor(lastIdx / PAGE_SIZE) + 1 };
    }
  }

  // No lastQuestionId: pick first unanswered question
  const firstUnansIdx = questions.findIndex(q => !isAnswered(q));
  if (firstUnansIdx !== -1) {
    return { question: questions[firstUnansIdx], index: firstUnansIdx, page: Math.floor(firstUnansIdx / PAGE_SIZE) + 1 };
  }

  return { question: questions[0], index: 0, page: 1 };
}

function escapeDomId(val) {
  const s = String(val);
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(s);
  return s.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}

function focusQuestionCard(container, qId) {
  if (!container || !qId) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!container.isConnected) return;
      const card = container.querySelector(`#qcard-${escapeDomId(qId)}`);
      if (!card) return;
      try {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch (e) {
        try { card.scrollIntoView(); } catch (_) {}
      }
      card.classList.remove('grammar-q-focus');
      void card.offsetWidth;
      card.classList.add('grammar-q-focus');
      setTimeout(() => {
        if (card.isConnected) card.classList.remove('grammar-q-focus');
      }, 2200);
    });
  });
}

export function resetGrammarTopicState() {
  Object.keys(grammarState).forEach(k => delete grammarState[k]);
  hasHydratedTopic = false;
}

export function initGrammarView(context) {
  appStore = context.store;
  appEsc = context.esc;
  appSpeak = context.speak;
  appConfirmModal = context.confirmModal;
  appShowToast = context.showToast;
}

export function getGrammarTopicState(topicId) {
  const key = String(topicId);
  const saved = appStore ? appStore.get('grammar_ex:' + key, null) : null;
  const savedObj = (saved && typeof saved === 'object') ? saved : null;

  if (!grammarState[key]) {
    grammarState[key] = savedObj || { answers: {}, notes: {}, updatedAt: Date.now() };
    if (!grammarState[key].notes) grammarState[key].notes = {};
    if (!grammarState[key].answers) grammarState[key].answers = {};
  } else if (savedObj && savedObj.updatedAt && savedObj.updatedAt > (grammarState[key].updatedAt || 0)) {
    grammarState[key] = savedObj;
    if (!grammarState[key].notes) grammarState[key].notes = {};
    if (!grammarState[key].answers) grammarState[key].answers = {};
  }
  return grammarState[key];
}

export function saveGrammarTopicAnswer(topicId, qId, val) {
  const key = String(topicId);
  const state = getGrammarTopicState(key);
  if (qId && val !== undefined) {
    state.answers[qId] = val;
  }
  if (qId) {
    setLastQuestionId(key, qId);
  }
  state.updatedAt = Date.now();
  if (appStore) {
    appStore.set('grammar_ex:' + key, state);
  }
  const badge = document.querySelector('#grammar-autosave-badge');
  if (badge) {
    badge.textContent = '✓ Auto-saved at ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    badge.style.color = 'var(--good-ink)';
  }
}

export function renderGrammar(box, options = {}) {
  const esc = appEsc || (s => String(s ?? ''));
  const autoJump = options.autoJump !== false;

  if (!hasHydratedTopic || autoJump) {
    const nav = loadGrammarNav();
    if (nav.activeTopicId && GRAMMAR_TOPICS.some(t => t.id === nav.activeTopicId)) {
      curTopicId = nav.activeTopicId;
    }
    hasHydratedTopic = true;
  }

  const currentTopic = GRAMMAR_TOPICS.find(t => t.id === curTopicId) || GRAMMAR_TOPICS[0];
  curTopicId = currentTopic.id;
  appStore?.set('last_grammar', { label: currentTopic.title });
  const tState = getGrammarTopicState(currentTopic.id);
  const answers = tState.answers || {};

  // Calculate statistics for active topic
  const totalQuestions = currentTopic.questions.length;
  const answeredCount = Object.keys(answers).length;
  const progressPct = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  // Determine target question for resume/auto-jump
  const lastQId = getLastQuestionId(currentTopic.id);
  let focusQId = options.focusQId || null;
  if (autoJump) {
    curFilter = 'all';
    const target = resolveCurrentQuestion(currentTopic, answers, lastQId);
    if (target) {
      curPage = target.page;
      const shouldScroll = Boolean(lastQId || answeredCount > 0 || target.index > 0);
      if (shouldScroll) {
        focusQId = target.question.id;
      }
    } else {
      curPage = 1;
    }
  }

  // Correct count for questions that have known keys
  let correctCount = 0;
  let gradedCount = 0;
  currentTopic.questions.forEach(q => {
    if (q.answer && answers[q.id]) {
      gradedCount++;
      if (answers[q.id] === q.answer) correctCount++;
    }
  });

  box.innerHTML = `
    <!-- Top Header -->
    <div class="card" style="margin-bottom:16px;padding:20px 24px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
        <div>
          <div style="display:inline-flex;align-items:center;gap:6px;background:var(--accent-soft);color:var(--accent-ink);padding:4px 10px;border-radius:6px;font-size:11.5px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:8px">
            COMPREHENSIVE TOEIC GRAMMAR
          </div>
          <h1 style="font-size:clamp(22px,3vw,26px);font-weight:800;margin:2px 0 6px;letter-spacing:-0.02em;color:var(--ink)">Core TOEIC Grammar</h1>
          <p class="hint" style="margin:0;font-size:13.5px;color:var(--muted)">
            13 Topics · 974 ETS TOEIC aligned practice questions with instant grading and notes
          </p>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <span id="grammar-autosave-badge" style="font-size:12px;color:var(--muted);font-weight:600">Auto-save active</span>
        </div>
      </div>

      <!-- Topic Selector Carousel / Grid -->
      <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--line)">
        <div style="font-weight:700;font-size:12px;margin-bottom:10px;color:var(--muted);letter-spacing:0.05em;text-transform:uppercase">13 GRAMMAR TOPICS:</div>
        <div class="practice-pills-scroll">
          ${GRAMMAR_TOPICS.map(t => {
            const st = getGrammarTopicState(t.id);
            const ansNum = Object.keys(st.answers || {}).length;
            const isFinished = ansNum >= t.questions.length && t.questions.length > 0;
            const isActive = t.id === currentTopic.id;
            return `
              <button class="btn ${isActive ? 'primary' : ''} btn-select-topic" data-tid="${t.id}" style="font-size:12.5px;padding:7px 12px;border-radius:6px;white-space:nowrap;display:inline-flex;align-items:center;gap:6px">
                <span>${esc(t.title.split('(')[0].trim())}</span>
                <span class="badge" style="background:${isActive ? 'rgba(255,255,255,0.22)' : 'var(--sunk)'};color:${isActive ? 'var(--on-accent, #FFF)' : 'var(--muted)'};font-size:11px">
                  ${isFinished ? '✓ ' : ''}${ansNum}/${t.questions.length}
                </span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <!-- Active Topic Action Bar -->
    <div class="card" style="margin-bottom:16px;padding:16px 20px">
      <div class="grammar-topic-header" style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
        <div style="min-width:0;flex:1 1 min(100%, 240px)">
          <h2 style="margin:0 0 4px;font-size:17px;font-weight:700;color:var(--ink)">${esc(currentTopic.title)}</h2>
          <div class="hint" style="font-size:13px;color:var(--muted)">${esc(currentTopic.desc)}</div>
        </div>

        <!-- Progress summary -->
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <span id="grammar-answered-count" style="font-size:13px;font-weight:700;color:var(--ink)">${answeredCount}/${totalQuestions} completed</span>
          <div style="width:96px;height:6px;background:var(--sunk);border-radius:3px;overflow:hidden">
            <div id="grammar-progress-bar" style="width:${progressPct}%;height:100%;background:var(--accent);transition:width 0.2s"></div>
          </div>
          <span id="grammar-correct-badge" style="font-size:12px;color:var(--good-ink);font-weight:700;display:${gradedCount > 0 ? 'inline' : 'none'}">✓ ${correctCount}/${gradedCount} correct</span>
        </div>
      </div>

      <!-- Filter & Reset Controls -->
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">
        <div class="seg grammar-filter-seg" role="group" aria-label="Filter questions">
          <button class="btn-filter ${curFilter === 'all' ? 'active' : ''}" id="grammar-filter-all" data-f="all" style="padding:6px 9px;font-size:12.5px">All (${totalQuestions})</button>
          <button class="btn-filter ${curFilter === 'unanswered' ? 'active' : ''}" id="grammar-filter-unanswered" data-f="unanswered" style="padding:6px 9px;font-size:12.5px">Unanswered (${totalQuestions - answeredCount})</button>
          <button class="btn-filter ${curFilter === 'answered' ? 'active' : ''}" id="grammar-filter-answered" data-f="answered" style="padding:6px 9px;font-size:12.5px">Answered (${answeredCount})</button>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button class="btn primary btn-continue-grammar" id="grammar-continue-btn" style="font-size:12px;padding:6px 11px;display:none"></button>
          <button class="btn ghost btn-reset-topic" style="font-size:12px;color:var(--bad-ink);border-color:var(--bad)">Reset Topic</button>
        </div>
      </div>
    </div>

    <!-- Questions Container -->
    <div id="grammar-questions-list" style="display:flex;flex-direction:column;gap:14px"></div>
  `;

  // Attach Topic selector events
  box.querySelectorAll('.btn-select-topic').forEach(btn => {
    btn.onclick = () => {
      setActiveTopicId(btn.dataset.tid);
      curFilter = 'all';
      renderGrammar(box, { autoJump: true });
    };
  });

  // Only adjust horizontal scroll inside the pill bar if it overflows horizontally (never hijack vertical page scroll)
  const pillsWrap = box.querySelector('.practice-pills-scroll');
  const activeTopicPill = box.querySelector('.btn-select-topic.primary');
  if (pillsWrap && activeTopicPill && pillsWrap.scrollWidth > pillsWrap.clientWidth) {
    const targetLeft = activeTopicPill.offsetLeft - (pillsWrap.clientWidth - activeTopicPill.offsetWidth) / 2;
    try { pillsWrap.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' }); } catch (e) {}
  }

  // Attach Filter events
  box.querySelectorAll('.btn-filter').forEach(btn => {
    btn.onclick = () => {
      curFilter = btn.dataset.f;
      curPage = 1;
      renderGrammar(box, { autoJump: false });
    };
  });

  // Reset Topic
  const resetBtn = box.querySelector('.btn-reset-topic');
  if (resetBtn) {
    resetBtn.onclick = async () => {
      const ok = appConfirmModal ? await appConfirmModal({
        title: 'Reset Topic?',
        message: `Are you sure you want to reset all answers for "${currentTopic.title}"?`,
        confirmText: 'Reset',
        cancelText: 'Cancel',
        danger: true
      }) : true;
      if (ok) {
        tState.answers = {};
        clearLastQuestionId(currentTopic.id);
        curPage = 1;
        if (appStore) appStore.set('grammar_ex:' + currentTopic.id, tState);
        renderGrammar(box, { autoJump: false });
        if (appShowToast) appShowToast(`Reset answers for "${currentTopic.title}"`);
      }
    };
  }

  // Render question cards
  const qListContainer = box.querySelector('#grammar-questions-list');
  renderQuestionsList(qListContainer, currentTopic, box, { focusQId });
}


function updateContinueButton(box, topic) {
  if (!box || !topic) return;
  const tState = getGrammarTopicState(topic.id);
  const answers = tState.answers || {};
  const lastQId = getLastQuestionId(topic.id);
  const target = resolveCurrentQuestion(topic, answers, lastQId);
  const answeredCount = Object.keys(answers).length;
  const hasProgress = Boolean(lastQId || answeredCount > 0);
  const isAway = Boolean(target && hasProgress && (curFilter !== 'all' || curPage !== target.page));

  const headerBtn = box.querySelector('#grammar-continue-btn');
  if (headerBtn) {
    if (isAway) {
      headerBtn.textContent = `Continue Q${target.question.num}`;
      headerBtn.style.display = 'inline-flex';
      headerBtn.onclick = () => {
        curFilter = 'all';
        curPage = target.page;
        renderGrammar(box, { autoJump: true, focusQId: target.question.id });
      };
    } else {
      headerBtn.style.display = 'none';
      headerBtn.onclick = null;
    }
  }
}


function updateGrammarStatsUI(box, topic) {
  if (!box || !topic) return;
  const tState = getGrammarTopicState(topic.id);
  const answers = tState.answers || {};
  const totalQuestions = topic.questions.length;
  const answeredCount = Object.keys(answers).length;
  const progressPct = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const isFinished = answeredCount >= totalQuestions && totalQuestions > 0;

  let correctCount = 0;
  let gradedCount = 0;
  topic.questions.forEach(q => {
    if (q.answer && answers[q.id]) {
      gradedCount++;
      if (answers[q.id] === q.answer) correctCount++;
    }
  });

  const countEl = box.querySelector('#grammar-answered-count');
  if (countEl) countEl.textContent = `${answeredCount}/${totalQuestions} completed`;

  const progEl = box.querySelector('#grammar-progress-bar');
  if (progEl) progEl.style.width = `${progressPct}%`;

  const corrEl = box.querySelector('#grammar-correct-badge');
  if (corrEl) {
    if (gradedCount > 0) {
      corrEl.textContent = `✓ ${correctCount}/${gradedCount} correct`;
      corrEl.style.display = 'inline';
    } else {
      corrEl.style.display = 'none';
    }
  }

  const fAll = box.querySelector('#grammar-filter-all');
  if (fAll) fAll.textContent = `All (${totalQuestions})`;
  const fUnans = box.querySelector('#grammar-filter-unanswered');
  if (fUnans) fUnans.textContent = `Unanswered (${totalQuestions - answeredCount})`;
  const fAns = box.querySelector('#grammar-filter-answered');
  if (fAns) fAns.textContent = `Answered (${answeredCount})`;

  const topicBadge = box.querySelector(`.btn-select-topic[data-tid="${topic.id}"] .badge`);
  if (topicBadge) {
    topicBadge.textContent = `${isFinished ? '✓ ' : ''}${answeredCount}/${totalQuestions}`;
  }
  updateContinueButton(box, topic);
}

function renderQuestionsList(container, topic, box, opts = {}) {
  const esc = appEsc || (s => String(s ?? ''));
  const tState = getGrammarTopicState(topic.id);
  const answers = tState.answers || {};
  const notes = tState.notes || {};

  // Filter questions
  let displayQuestions = topic.questions;
  if (curFilter === 'unanswered') {
    displayQuestions = topic.questions.filter(q => !answers[q.id]);
  } else if (curFilter === 'answered') {
    displayQuestions = topic.questions.filter(q => answers[q.id]);
  }

  updateContinueButton(box, topic);

  if (displayQuestions.length === 0) {
    container.innerHTML = `
      <div class="card" style="text-align:center;padding:40px 20px">
        <div style="font-weight:700;font-size:15px;margin-bottom:4px;color:var(--ink)">No questions found in this filter</div>
        <div class="hint" style="color:var(--muted);font-size:13px">Select 'All' or switch to another topic.</div>
      </div>
    `;
    return;
  }

  const totalPages = Math.max(1, Math.ceil(displayQuestions.length / PAGE_SIZE));
  if (curPage > totalPages) curPage = totalPages;
  if (curPage < 1) curPage = 1;

  const startIndex = (curPage - 1) * PAGE_SIZE;
  const pageQuestions = displayQuestions.slice(startIndex, startIndex + PAGE_SIZE);

  const questionsHtml = pageQuestions.map(q => {
    const selectedOpt = answers[q.id] || null;
    const hasAnswerKey = Boolean(q.answer);
    const isCorrect = hasAnswerKey && selectedOpt === q.answer;
    const isWrong = hasAnswerKey && selectedOpt && selectedOpt !== q.answer;

    // Highlight blank lines in stem (single clean dashed underline, no duplicate underscore text)
    const formattedStem = esc(q.stem).replace(/(----+|____+|[._]{4,})/g, '<span style="display:inline-block;min-width:64px;border-bottom:2px dashed var(--accent);margin:0 4px;vertical-align:baseline" aria-label="blank">&nbsp;</span>')
      .replace(esc(q.focus || ''), (words) => words && `<u>${words}</u>`);

    return `
      <div class="card q-card" id="qcard-${esc(q.id)}" style="padding:16px 18px;border:1px solid ${selectedOpt ? (isCorrect ? 'var(--good)' : (isWrong ? 'var(--bad)' : 'var(--line)')) : 'var(--line)'};background:var(--surface);border-radius:8px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="font-weight:700;font-size:13px;background:var(--sunk);padding:2px 8px;border-radius:4px;color:var(--ink)">
              Question ${q.num}
            </span>
            <span class="grammar-q-status">
              ${isCorrect ? `<span style="font-size:12px;color:var(--good-ink);font-weight:700">✓ Correct</span>` : ''}
              ${isWrong ? `<span style="font-size:12px;color:var(--bad-ink);font-weight:700">✕ Incorrect, try again!</span>` : ''}
            </span>
          </div>
          <button class="icon-btn btn-speak-q" data-stem="${esc(q.stem)}" title="Listen to question" aria-label="Listen" style="flex-shrink:0">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
          </button>
        </div>

        <!-- Question Stem -->
        <div style="font-size:15px;line-height:1.6;font-weight:600;margin-bottom:14px;color:var(--ink)">
          ${formattedStem}
          ${q.focus ? '<div class="hint" style="font-weight:500">Choose the option closest in meaning to the underlined words.</div>' : ''}
        </div>

        <!-- 4 Options Grid -->
        <div class="grammar-options-grid">
          ${['A', 'B', 'C', 'D'].map(optKey => {
            const optVal = q.options[optKey] || '';
            if (!optVal) return '';

            const isThisSelected = selectedOpt === optKey;

            let btnStyle = 'background:var(--bg);border:1px solid var(--line);color:var(--ink)';
            let iconMark = `<span style="font-weight:700;width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;background:var(--sunk);color:var(--ink);margin-right:8px;font-size:12px">${optKey}</span>`;

            if (selectedOpt) {
              if (hasAnswerKey) {
                if (isCorrect && isThisSelected) {
                  btnStyle = 'background:var(--good-soft);border:1.5px solid var(--good);color:var(--good-ink);font-weight:700';
                  iconMark = `<span style="font-weight:700;width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;background:var(--surface);border:1.5px solid var(--good);color:var(--good-ink);margin-right:8px;font-size:12px">✓</span>`;
                } else if (isThisSelected && isWrong) {
                  btnStyle = 'background:var(--bad-soft);border:1.5px solid var(--bad);color:var(--bad-ink);font-weight:700';
                  iconMark = `<span style="font-weight:700;width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;background:var(--surface);border:1.5px solid var(--bad);color:var(--bad-ink);margin-right:8px;font-size:12px">✕</span>`;
                }
              } else {
                if (isThisSelected) {
                  btnStyle = 'background:var(--accent);border:1.5px solid var(--accent);color:var(--on-accent, #FFFFFF);font-weight:700';
                  iconMark = `<span style="font-weight:700;width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;background:rgba(255,255,255,0.22);color:var(--on-accent, #FFFFFF);margin-right:8px;font-size:12px">✓</span>`;
                }
              }
            }

            return `
              <button class="btn btn-grammar-opt" data-qid="${esc(q.id)}" data-opt="${optKey}" style="text-align:left;padding:9px 12px;border-radius:6px;display:flex;align-items:flex-start;white-space:normal;min-width:0;line-height:1.4;cursor:pointer;font-size:13.5px;transition:all 0.15s;${btnStyle}">
                ${iconMark}
                <span style="flex:1;min-width:0;overflow-wrap:break-word">${esc(optVal)}</span>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Explanation if available (Only shown when answered correctly) -->
        <div class="grammar-q-explanation">
          ${(isCorrect && q.explanation) ? `
            <div style="margin-top:12px;padding:8px 12px;background:var(--warn-soft);border-left:3px solid var(--warn);border-radius:4px;font-size:13px;color:var(--ink)">
              <span style="font-weight:700;color:var(--warn-ink)">Grammar Note:</span> ${esc(q.explanation)}
            </div>
          ` : ''}
        </div>

        <!-- User Note Field -->
        <div style="margin-top:12px;display:flex;align-items:center;gap:8px">
          <span style="font-size:12px;color:var(--muted);white-space:nowrap;font-weight:600">Note:</span>
          <input type="text" class="grammar-user-note" data-qid="${esc(q.id)}" value="${esc(notes[q.id] || '')}" placeholder="Add personal notes for this question (auto-saved)..." style="flex:1;padding:6px 10px;border-radius:6px;border:1px dashed var(--line);background:var(--bg);color:var(--ink);font-size:13px;outline:none" />
        </div>
      </div>
    `;
  }).join('');

  const lastQId = getLastQuestionId(topic.id);
  const resumeTarget = resolveCurrentQuestion(topic, answers, lastQId);
  const showPageContinue = Boolean(
    resumeTarget &&
    (lastQId || Object.keys(answers).length > 0) &&
    (curFilter !== 'all' || curPage !== resumeTarget.page)
  );

  const paginationHtml = `
    <div class="grammar-pagination card" style="display:flex;align-items:center;justify-content:space-between;padding:12px 18px;margin-top:4px;flex-wrap:wrap;gap:10px">
      <div style="font-size:13.5px;color:var(--muted)">
        Showing <b>${startIndex + 1}–${Math.min(startIndex + PAGE_SIZE, displayQuestions.length)}</b> of <b>${displayQuestions.length}</b> questions
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        ${showPageContinue ? `
          <button class="btn primary" id="grammar-page-continue" style="font-size:12.5px;padding:6px 11px">
            Continue Q${resumeTarget.question.num}
          </button>
        ` : ''}
        <button class="btn" id="grammar-prev-page" ${curPage <= 1 ? 'disabled' : ''} style="display:inline-flex;align-items:center;gap:6px;font-size:13px">
          ← Previous
        </button>
        <span style="font-size:13.5px;font-weight:700;color:var(--ink);min-width:85px;text-align:center">
          Page ${curPage} of ${totalPages}
        </span>
        <button class="btn" id="grammar-next-page" ${curPage >= totalPages ? 'disabled' : ''} style="display:inline-flex;align-items:center;gap:6px;font-size:13px">
          Next →
        </button>
      </div>
    </div>
  `;

  container.innerHTML = questionsHtml + paginationHtml;

  const pageContinueBtn = container.querySelector('#grammar-page-continue');
  if (pageContinueBtn && resumeTarget) {
    pageContinueBtn.onclick = () => {
      curFilter = 'all';
      curPage = resumeTarget.page;
      renderGrammar(box, { autoJump: true, focusQId: resumeTarget.question.id });
    };
  }

  // Attach Pagination events
  const prevBtn = container.querySelector('#grammar-prev-page');
  if (prevBtn) {
    prevBtn.onclick = () => {
      if (curPage > 1) {
        curPage--;
        renderQuestionsList(container, topic, box);
        container.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
  }
  const nextBtn = container.querySelector('#grammar-next-page');
  if (nextBtn) {
    nextBtn.onclick = () => {
      if (curPage < totalPages) {
        curPage++;
        renderQuestionsList(container, topic, box);
        container.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
  }

  // Attach option selection click events
  container.querySelectorAll('.btn-grammar-opt').forEach(btn => {
    btn.onclick = () => {
      const qId = btn.dataset.qid;
      const opt = btn.dataset.opt;
      saveGrammarTopicAnswer(topic.id, qId, opt);
      updateGrammarStatsUI(box, topic);

      if (curFilter === 'unanswered') {
        // Update card in-place so the question does not immediately vanish while user reads feedback
        const cardEl = btn.closest('.q-card');
        const q = topic.questions.find(item => item.id === qId);
        if (cardEl && q) {
          const hasAnswerKey = Boolean(q.answer);
          const isCorrect = hasAnswerKey && opt === q.answer;
          const isWrong = hasAnswerKey && opt !== q.answer;

          cardEl.style.borderColor = isCorrect ? 'var(--good)' : (isWrong ? 'var(--bad)' : 'var(--line)');

          const statusEl = cardEl.querySelector('.grammar-q-status');
          if (statusEl) {
            statusEl.innerHTML = isCorrect
              ? `<span style="font-size:12px;color:var(--good-ink);font-weight:700">✓ Correct</span>`
              : (isWrong ? `<span style="font-size:12px;color:var(--bad-ink);font-weight:700">✕ Incorrect, try again!</span>` : '');
          }

          cardEl.querySelectorAll('.btn-grammar-opt').forEach(optBtn => {
            const k = optBtn.dataset.opt;
            const isThisSelected = k === opt;
            const optVal = (q.options && q.options[k]) || '';
            let bg = 'var(--bg)';
            let border = '1px solid var(--line)';
            let color = 'var(--ink)';
            let weight = '';
            let iconHtml = `<span style="font-weight:700;width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;background:var(--sunk);color:var(--ink);margin-right:8px;font-size:12px">${k}</span>`;

            if (hasAnswerKey) {
              if (isCorrect && isThisSelected) {
                bg = 'var(--good-soft)';
                border = '1.5px solid var(--good)';
                color = 'var(--good-ink)';
                weight = '700';
                iconHtml = `<span style="font-weight:700;width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;background:var(--surface);border:1.5px solid var(--good);color:var(--good-ink);margin-right:8px;font-size:12px">✓</span>`;
              } else if (isThisSelected && isWrong) {
                bg = 'var(--bad-soft)';
                border = '1.5px solid var(--bad)';
                color = 'var(--bad-ink)';
                weight = '700';
                iconHtml = `<span style="font-weight:700;width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;background:var(--surface);border:1.5px solid var(--bad);color:var(--bad-ink);margin-right:8px;font-size:12px">✕</span>`;
              }
            } else if (isThisSelected) {
              bg = 'var(--accent)';
              border = '1.5px solid var(--accent)';
              color = 'var(--on-accent, #FFFFFF)';
              weight = '700';
              iconHtml = `<span style="font-weight:700;width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;background:rgba(255,255,255,0.22);color:var(--on-accent, #FFFFFF);margin-right:8px;font-size:12px">✓</span>`;
            }

            optBtn.style.background = bg;
            optBtn.style.border = border;
            optBtn.style.color = color;
            optBtn.style.fontWeight = weight;
            optBtn.innerHTML = `${iconHtml}<span style="flex:1;min-width:0;overflow-wrap:break-word">${esc(optVal)}</span>`;
          });

          const expEl = cardEl.querySelector('.grammar-q-explanation');
          if (expEl) {
            expEl.innerHTML = (isCorrect && q.explanation)
              ? `<div style="margin-top:12px;padding:8px 12px;background:var(--warn-soft);border-left:3px solid var(--warn);border-radius:4px;font-size:13px;color:var(--ink)"><span style="font-weight:700;color:var(--warn-ink)">Grammar Note:</span> ${esc(q.explanation)}</div>`
              : '';
          }
          return;
        }
      }

      // Re-render current page in-place to update active card states without jumping pages
      renderQuestionsList(container, topic, box);
    };
  });

  // Attach Note typing auto-save
  container.querySelectorAll('.grammar-user-note').forEach(input => {
    let noteTimer = null;
    const saveNote = () => {
      const qId = input.dataset.qid;
      if (!tState.notes) tState.notes = {};
      tState.notes[qId] = input.value;
      saveGrammarTopicAnswer(topic.id, qId);
    };
    input.oninput = () => {
      const qId = input.dataset.qid;
      if (!tState.notes) tState.notes = {};
      tState.notes[qId] = input.value;
      clearTimeout(noteTimer);
      noteTimer = setTimeout(saveNote, 300);
    };
    input.onblur = saveNote;
    input.onchange = saveNote;
  });

  // Attach Speak events
  container.querySelectorAll('.btn-speak-q').forEach(btn => {
    btn.onclick = () => {
      const stem = btn.dataset.stem;
      if (stem && appSpeak) {
        // Clean blanks for smoother TTS
        const cleanForTts = stem.replace(/(----+|____+|[._]{4,})/g, 'blank');
        appSpeak(cleanForTts);
      }
    };
  });

  if (opts && opts.focusQId) {
    focusQuestionCard(container, opts.focusQId);
  }
}
