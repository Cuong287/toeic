// live-session.js - Real-Time Co-Study & Interactive Tutoring Engine (Lazy-loaded ES Module)
// Supports: Opt-in Go Live / Join Request Approval, Route & Scroll Follow,
// Laser Pointer + Element Spotlight + Phrase Callout, Live Typing/Answer Mirror, and Quick Chat.

let ctx = {
  fbDb: null,
  firestoreModules: null,
  currentUser: null,
  currentUid: 'guest',
  isTeacherUser: false,
  isAdminUser: false,
  esc: (s) => (s == null ? '' : String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))),
  showToast: () => {},
  openModal: null,
  closeModal: null,
  goTo: null,
  getRouteSummary: () => ({ hash: location.hash || '#home', label: 'Home' }),
  navigateHash: (h) => { if (h && location.hash !== h) location.hash = h; },
};

const state = {
  active: false,
  role: null,          // 'student' | 'teacher'
  sessionUid: null,    // always the student's UID (doc ID in live_sessions)
  sessionData: null,
  unsub: null,
  passiveUnsub: null,
  followEnabled: true,
  laserEnabled: false,
  dockMinimized: false,
  activeTab: 'controls', // 'controls' | 'chat'
  unreadCount: 0,
  lastSeenMsgId: null,
  lastSeenMsgTs: 0,
  lastPointerTs: 0,
  lastRouteTs: 0,
  lastWorkTs: 0,
  isApplyingRemoteNav: false,
  typingTimer: null,
  scrollTimer: null,
  listenersBound: false,
  declinedRequestTs: 0,
  inFlight: false,
};

let dockEl = null;
let laserEl = null;
let laserHideTimer = null;
let spotlightTimer = null;
let calloutEl = null;
let calloutTimer = null;
let requestBannerEl = null;

const SVG = {
  radio: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/></svg>',
  pointer: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/></svg>',
  follow: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  bring: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  chat: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
  send: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  minus: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
};

export function initLiveSession(context) {
  if (!context) return;
  Object.assign(ctx, context);
  updateTopbarButton();
}

export function updateLiveContext(partial) {
  if (!partial) return;
  Object.assign(ctx, partial);
  updateTopbarButton();
  if (!ctx.currentUser || ctx.currentUid === 'guest') {
    stopPassiveRequestWatcher();
    if (state.active) leaveLiveSession({ silent: true, skipRemoteWrite: true });
  }
}

export function isLiveActive() {
  return state.active;
}

export function getLiveState() {
  return {
    active: state.active,
    role: state.role,
    sessionUid: state.sessionUid,
    status: state.sessionData?.status || null,
  };
}

function getDisplayName() {
  if (!ctx.currentUser) return 'Learner';
  return ctx.currentUser.displayName || (ctx.currentUser.email ? ctx.currentUser.email.split('@')[0] : 'Learner');
}

function isFirestoreReady() {
  return Boolean(ctx.fbDb && ctx.firestoreModules && ctx.currentUser && ctx.currentUid && ctx.currentUid !== 'guest');
}

function handleFirestoreError(err, actionLabel) {
  console.warn(`[LiveStudy] ${actionLabel}:`, err);
  const code = err && err.code ? String(err.code) : '';
  if (code.includes('permission-denied')) {
    if (ctx.isAdminUser || ctx.isTeacherUser) {
      ctx.showToast('Live Study requires updated Firestore Rules (live_sessions). Please deploy firestore.rules in Firebase Console.', 5500);
    } else {
      ctx.showToast('You do not have permission to access this Live Study session.', 4500);
    }
  } else {
    ctx.showToast(`Live Study error (${actionLabel}). Please check your connection.`, 3500);
  }
}

// ============================================================================
// Topbar Button & Passive Incoming Request Watcher (Opt-in Privacy)
// ============================================================================

function updateTopbarButton() {
  const btn = document.getElementById('btn-live-study');
  if (!btn) return;
  const signedIn = Boolean(ctx.currentUser && ctx.currentUid && ctx.currentUid !== 'guest');
  btn.hidden = !signedIn;
  btn.classList.toggle('is-live', state.active);
  btn.setAttribute('aria-pressed', String(state.active));
  btn.title = state.active
    ? 'Live Study active — click to open controls'
    : 'Start Live Study Session';
}

export function startPassiveRequestWatcher() {
  stopPassiveRequestWatcher();
  if (!isFirestoreReady()) return;
  const { doc, onSnapshot } = ctx.firestoreModules;
  if (typeof onSnapshot !== 'function') return;

  const myRef = doc(ctx.fbDb, 'live_sessions', ctx.currentUid);
  state.passiveUnsub = onSnapshot(myRef, (snap) => {
    if (!snap.exists()) {
      removeRequestBanner();
      return;
    }
    const data = snap.data() || {};
    // Only show join-request prompt when not already active in this session
    if (
      !state.active &&
      data.status === 'requested' &&
      data.requestedBy &&
      data.requestedBy.uid &&
      data.requestedBy.uid !== ctx.currentUid &&
      (data.requestedBy.ts || 0) > state.declinedRequestTs &&
      Date.now() - (data.requestedBy.ts || 0) < 5 * 60 * 1000
    ) {
      showIncomingRequestBanner(data.requestedBy);
    } else if (data.status !== 'requested') {
      removeRequestBanner();
    }
  }, (err) => {
    // Silent fallback when rules aren't deployed yet
    if (err && err.code !== 'permission-denied') {
      console.warn('[LiveStudy] passive watcher:', err);
    }
  });
}

export function stopPassiveRequestWatcher() {
  if (state.passiveUnsub) {
    try { state.passiveUnsub(); } catch (e) {}
    state.passiveUnsub = null;
  }
  removeRequestBanner();
}

function showIncomingRequestBanner(requester) {
  removeRequestBanner();
  const el = document.createElement('div');
  el.className = 'live-request-banner';
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <div class="live-req-info">
      <span class="live-pulse-dot" aria-hidden="true"></span>
      <div>
        <div class="live-req-title">${ctx.esc(requester.name || 'Instructor')} wants to join your study session</div>
        <div class="live-req-sub">Accept to share your current lesson, highlights, and live answers.</div>
      </div>
    </div>
    <div class="live-req-actions">
      <button type="button" class="btn primary" id="live-req-accept" style="padding:6px 12px;font-size:12.5px">Accept</button>
      <button type="button" class="btn ghost" id="live-req-decline" style="padding:6px 10px;font-size:12.5px">Decline</button>
    </div>
  `;
  document.body.appendChild(el);
  requestBannerEl = el;

  el.querySelector('#live-req-accept')?.addEventListener('click', () => {
    removeRequestBanner();
    startStudentLive({ acceptTeacher: requester });
  });
  el.querySelector('#live-req-decline')?.addEventListener('click', async () => {
    state.declinedRequestTs = requester.ts || Date.now();
    removeRequestBanner();
    try {
      const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
      await setDoc(doc(ctx.fbDb, 'live_sessions', ctx.currentUid), {
        status: 'declined',
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {}
  });
}

function removeRequestBanner() {
  if (requestBannerEl) {
    requestBannerEl.remove();
    requestBannerEl = null;
  }
}

// ============================================================================
// Session Lifecycle: Student Go Live / Teacher Join / Request / Leave
// ============================================================================

export async function toggleLiveSession() {
  if (!isFirestoreReady()) {
    ctx.showToast('Please sign in first to start a Live Study session.');
    return;
  }
  if (state.active) {
    state.dockMinimized = !state.dockMinimized;
    if (!state.dockMinimized && state.activeTab === 'chat') state.unreadCount = 0;
    renderDock();
    return;
  }
  // If user is an Instructor/Admin, show quick picker of currently LIVE students + Classroom shortcut
  if (ctx.isTeacherUser && typeof ctx.openModal === 'function') {
    const activeMap = await fetchActiveLiveSessions();
    const liveList = Object.values(activeMap).filter(s => s.studentUid && s.studentUid !== ctx.currentUid);
    const modalBox = ctx.openModal(`
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:440px">
          <button type="button" class="modal-close" aria-label="Close">✕</button>
          <h3 style="margin:0 0 6px;font-size:18px;font-weight:800">Live Study Rooms</h3>
          <p class="hint" style="margin:0 0 14px;font-size:13px">Join a student who is currently studying live, or open Classroom to request a session.</p>
          ${liveList.length > 0 ? `
            <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px">
              ${liveList.map(s => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--sunk)">
                  <div style="min-width:0">
                    <div style="display:flex;align-items:center;gap:6px;font-weight:700;font-size:13.5px">
                      <span class="live-pulse-dot" style="width:8px;height:8px" aria-hidden="true"></span>
                      <span>${ctx.esc(s.studentName || 'Student')}</span>
                    </div>
                    <div class="hint" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${ctx.esc(s.route?.label || 'Studying')}</div>
                  </div>
                  <button type="button" class="btn btn-live-join" data-quick-join="${ctx.esc(s.studentUid)}" data-quick-name="${ctx.esc(s.studentName || 'Student')}" style="padding:6px 12px;font-size:12.5px;flex-shrink:0">Join Live</button>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="empty" style="padding:18px;margin-bottom:14px;font-size:13px">No students have Live Study enabled right now.</div>
          `}
          <div class="row between" style="gap:8px">
            <button type="button" class="btn" id="live-modal-own" style="font-size:12.5px">Start My Own Room</button>
            <button type="button" class="btn primary" id="live-modal-classroom" style="font-size:12.5px">Open Classroom</button>
          </div>
        </div>
      </div>
    `);
    if (modalBox) {
      modalBox.querySelectorAll('[data-quick-join]').forEach(b => {
        b.addEventListener('click', () => {
          ctx.closeModal?.();
          joinStudentLive(b.dataset.quickJoin, b.dataset.quickName);
        });
      });
      modalBox.querySelector('#live-modal-classroom')?.addEventListener('click', () => {
        ctx.closeModal?.();
        ctx.goTo?.('admin');
      });
      modalBox.querySelector('#live-modal-own')?.addEventListener('click', () => {
        ctx.closeModal?.();
        startStudentLive();
      });
    }
    return;
  }
  await startStudentLive();
}

export async function startStudentLive({ acceptTeacher = null } = {}) {
  if (!isFirestoreReady()) {
    ctx.showToast('Please sign in first to start Live Study.');
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    ctx.showToast('You appear to be offline. Reconnect to start Live Study.');
    return;
  }
  if (state.inFlight) return;
  state.inFlight = true;

  try {
    if (state.active) {
      await leaveLiveSession({ silent: true });
    }

    const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
    const routeInfo = ctx.getRouteSummary();
    const now = Date.now();
    const sessionRef = doc(ctx.fbDb, 'live_sessions', ctx.currentUid);
    const validTeacher = acceptTeacher && acceptTeacher.uid ? acceptTeacher : null;

    const payload = {
      studentUid: ctx.currentUid,
      studentName: getDisplayName(),
      status: validTeacher ? 'active' : 'open',
      teacherUid: validTeacher ? validTeacher.uid : null,
      teacherName: validTeacher ? (validTeacher.name || 'Instructor') : null,
      startedAt: now,
      route: {
        hash: routeInfo.hash || '#home',
        label: routeInfo.label || 'Home',
        scrollPct: getScrollPct(),
        updatedBy: 'student',
        forcePull: false,
        ts: now,
      },
      pointer: null,
      liveWork: null,
      messages: [],
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(sessionRef, payload, { merge: false });
    } catch (err) {
      handleFirestoreError(err, 'start Live Study');
      return;
    }

    // Pause passive watcher while the active session listener owns the same doc
    stopPassiveRequestWatcher();

    state.active = true;
    state.role = 'student';
    state.sessionUid = ctx.currentUid;
    state.sessionData = payload;
    state.followEnabled = true;
    state.laserEnabled = false;
    state.dockMinimized = false;
    state.unreadCount = 0;
    state.lastSeenMsgId = null;
    state.lastSeenMsgTs = 0;
    state.lastRouteTs = now;
    state.lastPointerTs = now;
    state.lastWorkTs = now;

    attachSessionListener(ctx.currentUid);
    bindLiveDomListeners();
    updateTopbarButton();
    renderDock();

    ctx.showToast(
      validTeacher
        ? `Live Study started with ${validTeacher.name || 'Instructor'}.`
        : 'Live Study is ON. Your instructor can now join from Classroom or via invite link.'
    );
  } finally {
    state.inFlight = false;
  }
}

export async function joinStudentLive(studentUid, studentName = 'Student') {
  if (!isFirestoreReady()) {
    ctx.showToast('Please sign in with an Instructor account to join Live Study.');
    return;
  }
  if (!studentUid) return;
  if (studentUid === ctx.currentUid) {
    await startStudentLive();
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    ctx.showToast('You appear to be offline. Reconnect to join Live Study.');
    return;
  }
  if (state.inFlight) return;
  state.inFlight = true;

  try {
    if (state.active) {
      await leaveLiveSession({ silent: true });
    }

    const { doc, getDoc, setDoc, serverTimestamp } = ctx.firestoreModules;
    const sessionRef = doc(ctx.fbDb, 'live_sessions', studentUid);
    const myName = getDisplayName();
    const now = Date.now();
    const STALE_MS = 6 * 3600 * 1000;

    let existing = null;
    try {
      const snap = await getDoc(sessionRef);
      existing = snap.exists() ? snap.data() : null;
    } catch (err) {
      handleFirestoreError(err, 'check live session');
      return;
    }

    const startedAt = Number(existing?.startedAt || 0);
    const isFresh = !startedAt || (now - startedAt < STALE_MS);
    const isAlreadyLive = Boolean(existing && (existing.status === 'open' || existing.status === 'active') && isFresh);

    // Prevent silently hijacking another instructor's active session
    if (isAlreadyLive && existing.status === 'active' && existing.teacherUid && existing.teacherUid !== ctx.currentUid) {
      ctx.showToast(`Another instructor (${existing.teacherName || 'Instructor'}) is already in this Live Study session.`);
      return;
    }

    let nextSessionData;
    try {
      if (isAlreadyLive) {
        const joinPatch = {
          status: 'active',
          teacherUid: ctx.currentUid,
          teacherName: myName,
          joinedAt: now,
          updatedAt: serverTimestamp(),
        };
        await setDoc(sessionRef, joinPatch, { merge: true });
        nextSessionData = { ...existing, ...joinPatch };
      } else {
        // Respect student privacy: send a join request instead of entering silently
        const reqPayload = {
          studentUid,
          studentName,
          status: 'requested',
          requestedBy: { uid: ctx.currentUid, name: myName, ts: now },
          updatedAt: serverTimestamp(),
        };
        await setDoc(sessionRef, reqPayload, { merge: true });
        nextSessionData = {
          ...reqPayload,
          messages: Array.isArray(existing?.messages) ? existing.messages : [],
        };
      }
    } catch (err) {
      handleFirestoreError(err, isAlreadyLive ? 'join Live Study' : 'request Live Study');
      return;
    }

    const existingMsgs = Array.isArray(nextSessionData.messages) ? nextSessionData.messages : [];
    const lastExistingMsg = existingMsgs.length ? existingMsgs[existingMsgs.length - 1] : null;

    state.active = true;
    state.role = 'teacher';
    state.sessionUid = studentUid;
    state.sessionData = nextSessionData;
    state.followEnabled = true;
    state.laserEnabled = false;
    state.dockMinimized = false;
    state.unreadCount = 0;
    state.lastSeenMsgId = lastExistingMsg ? lastExistingMsg.id : null;
    state.lastSeenMsgTs = lastExistingMsg ? (lastExistingMsg.ts || 0) : 0;
    state.lastPointerTs = now;
    state.lastWorkTs = 0;
    state.lastRouteTs = 0;

    attachSessionListener(studentUid);
    bindLiveDomListeners();
    updateTopbarButton();
    renderDock();

    if (isAlreadyLive) {
      ctx.showToast(`Joined ${existing.studentName || studentName}'s Live Study session.`);
      if (existing.route && existing.route.hash) {
        applyRemoteRoute(existing.route);
      }
    } else {
      ctx.showToast(`Live Study request sent to ${studentName}. Waiting for acceptance...`);
    }
  } finally {
    state.inFlight = false;
  }
}

export async function leaveLiveSession({ silent = false, skipRemoteWrite = false } = {}) {
  const prevRole = state.role;
  const prevUid = state.sessionUid;
  const prevStatus = state.sessionData?.status || null;
  const prevTeacherUid = state.sessionData?.teacherUid || null;

  if (state.unsub) {
    try { state.unsub(); } catch (e) {}
    state.unsub = null;
  }
  unbindLiveDomListeners();
  clearLaserAndSpotlight();
  clearMirrorBadges();
  removeDock();

  state.active = false;
  state.role = null;
  state.sessionUid = null;
  state.sessionData = null;
  state.laserEnabled = false;
  document.body.classList.remove('live-laser-active');
  updateTopbarButton();

  if (!skipRemoteWrite && prevUid && isFirestoreReady()) {
    try {
      const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
      const ref = doc(ctx.fbDb, 'live_sessions', prevUid);
      if (prevRole === 'student') {
        await setDoc(ref, { status: 'ended', pointer: null, liveWork: null, updatedAt: serverTimestamp() }, { merge: true });
      } else if (prevRole === 'teacher' && prevStatus === 'requested') {
        // Teacher cancelled a pending request — NEVER open the student's room without consent!
        await setDoc(ref, {
          status: 'ended',
          requestedBy: null,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      } else if (prevRole === 'teacher' && prevStatus === 'active' && prevTeacherUid === ctx.currentUid) {
        await setDoc(ref, {
          status: 'open',
          teacherUid: null,
          teacherName: null,
          pointer: null,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      }
    } catch (e) {}
  }

  // Re-arm passive incoming-request watcher if still signed in
  if (isFirestoreReady() && !state.passiveUnsub) {
    startPassiveRequestWatcher();
  }

  if (!silent) ctx.showToast('Live Study session ended.');
}

// Fetch currently active live sessions for Classroom Roster badges
export async function fetchActiveLiveSessions() {
  const map = {};
  if (!isFirestoreReady()) return map;
  try {
    const { collection, getDocs, query, where } = ctx.firestoreModules;
    const q = query(collection(ctx.fbDb, 'live_sessions'), where('status', 'in', ['open', 'active']));
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const data = d.data() || {};
      // Ignore stale sessions older than 6 hours
      const started = Number(data.startedAt || 0);
      if (!started || Date.now() - started < 6 * 3600 * 1000) {
        map[d.id] = { id: d.id, ...data };
      }
    });
  } catch (e) {
    // Graceful no-op if rules aren't deployed yet
  }
  return map;
}

// ============================================================================
// Real-Time Firestore Subscription
// ============================================================================

function attachSessionListener(studentUid) {
  if (state.unsub) {
    try { state.unsub(); } catch (e) {}
  }
  const { doc, onSnapshot } = ctx.firestoreModules;
  const sessionRef = doc(ctx.fbDb, 'live_sessions', studentUid);

  state.unsub = onSnapshot(sessionRef, (snap) => {
    if (!snap.exists()) {
      if (state.active) leaveLiveSession({ silent: true, skipRemoteWrite: true });
      return;
    }
    const prev = state.sessionData;
    const data = snap.data() || {};
    state.sessionData = data;

    // 1. Status transitions
    if (state.role === 'teacher') {
      if (data.status === 'ended') {
        ctx.showToast(`${data.studentName || 'Student'} ended the Live Study session.`);
        leaveLiveSession({ silent: true, skipRemoteWrite: true });
        return;
      }
      if (data.status === 'declined') {
        ctx.showToast(`${data.studentName || 'Student'} declined the Live Study request.`);
        leaveLiveSession({ silent: true, skipRemoteWrite: true });
        return;
      }
      if (data.status === 'active' && data.teacherUid && data.teacherUid !== ctx.currentUid) {
        ctx.showToast(`Another instructor (${data.teacherName || 'Instructor'}) took over this session.`);
        leaveLiveSession({ silent: true, skipRemoteWrite: true });
        return;
      }
      if (prev && prev.status === 'requested' && data.status === 'active') {
        ctx.showToast(`${data.studentName || 'Student'} accepted! You are now live together.`);
      }
    } else if (state.role === 'student') {
      if (prev && !prev.teacherUid && data.teacherUid && data.status === 'active') {
        ctx.showToast(`${data.teacherName || 'Instructor'} joined your Live Study session.`);
      } else if (prev && prev.teacherUid && !data.teacherUid && data.status === 'open') {
        ctx.showToast(`${prev.teacherName || 'Instructor'} left the session. Your Live room is still open.`);
      }
    }

    // 2. Route & Scroll Sync (Follow Mode or Force-Pull)
    if (data.route && data.route.ts && data.route.ts > state.lastRouteTs) {
      const fromPartner = data.route.updatedBy && data.route.updatedBy !== state.role;
      if (fromPartner) {
        state.lastRouteTs = data.route.ts;
        const shouldFollow =
          Boolean(data.route.forcePull) ||
          (state.role === 'teacher' && state.followEnabled && data.status === 'active');
        if (shouldFollow) {
          applyRemoteRoute(data.route);
        }
      }
    }

    // 3. Laser Pointer / Element Spotlight / Phrase Callout
    if (data.pointer && data.pointer.ts && data.pointer.ts > state.lastPointerTs) {
      if (data.pointer.by !== state.role && Date.now() - data.pointer.ts < 15000) {
        state.lastPointerTs = data.pointer.ts;
        renderRemotePointer(data.pointer);
      }
    }

    // 4. Live Typing & Answer Mirror (Student -> Teacher)
    if (state.role === 'teacher' && data.liveWork && data.liveWork.ts && data.liveWork.ts > state.lastWorkTs) {
      state.lastWorkTs = data.liveWork.ts;
      renderRemoteWorkMirror(data.liveWork);
    }

    // 5. Chat Messages & Unread Counter (accurate across multi-message bursts)
    const msgs = Array.isArray(data.messages) ? data.messages : [];
    const lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
    if (lastMsg && lastMsg.id !== state.lastSeenMsgId) {
      const lastIdx = state.lastSeenMsgId ? msgs.findIndex(m => m && m.id === state.lastSeenMsgId) : -1;
      const newMsgs = lastIdx >= 0
        ? msgs.slice(lastIdx + 1)
        : (state.lastSeenMsgId ? msgs.filter(m => m && (m.ts || 0) > state.lastSeenMsgTs) : msgs);
      if (state.activeTab !== 'chat' || state.dockMinimized) {
        const partnerCount = newMsgs.filter(m => m && m.by !== state.role).length;
        state.unreadCount += partnerCount;
      }
      state.lastSeenMsgId = lastMsg.id;
      state.lastSeenMsgTs = lastMsg.ts || Date.now();
    }

    renderDock();
  }, (err) => {
    handleFirestoreError(err, 'sync live session');
  });
}

// ============================================================================
// Route, Scroll, Pointer, Live Work & Chat Emitters
// ============================================================================

function getScrollPct() {
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  return Math.max(0, Math.min(1, Number((window.scrollY / max).toFixed(3))));
}

export function notifyLiveRouteChange() {
  if (!state.active || !isFirestoreReady() || state.isApplyingRemoteNav) return;
  if (state.role !== 'student') return; // Student broadcasts automatically; Teacher uses "Bring Here"
  const routeInfo = ctx.getRouteSummary();
  const now = Date.now();
  state.lastRouteTs = now;
  const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
  setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
    route: {
      hash: routeInfo.hash || '#home',
      label: routeInfo.label || 'Home',
      scrollPct: getScrollPct(),
      updatedBy: 'student',
      forcePull: false,
      ts: now,
    },
    liveWork: null,
    updatedAt: serverTimestamp(),
  }, { merge: true }).catch(() => {});
}

async function bringPartnerHere() {
  if (!state.active || !isFirestoreReady()) return;
  const routeInfo = ctx.getRouteSummary();
  const now = Date.now();
  state.lastRouteTs = now;
  const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
  try {
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      route: {
        hash: routeInfo.hash || '#home',
        label: routeInfo.label || 'Home',
        scrollPct: getScrollPct(),
        updatedBy: state.role,
        forcePull: true,
        ts: now,
      },
      updatedAt: serverTimestamp(),
    }, { merge: true });
    ctx.showToast(state.role === 'teacher' ? 'Pulled student to your current page.' : 'Synced instructor to your current page.');
  } catch (err) {
    handleFirestoreError(err, 'sync page');
  }
}

function applyRemoteRoute(route) {
  if (!route || !route.hash) return;
  const targetHash = route.hash.startsWith('#') ? route.hash : `#${route.hash}`;
  // Never navigate into #live/<uid> invites via remote sync (prevents self-destruct / cross-session pivot)
  if (/^#?live\//i.test(targetHash)) return;
  // Never forcibly pull a learner out of an active ETS Focus Mode or CBT Simulation modal exam
  const inEtsExam = document.body.classList.contains('ets-focus-mode') || Boolean(document.querySelector('.cbt-room[open]'));
  if (inEtsExam && location.hash !== targetHash) {
    ctx.showToast(`Partner suggested opening ${route.label || targetHash}. Exit exam first to jump.`);
    return;
  }
  clearMirrorBadges();
  state.isApplyingRemoteNav = true;
  if (location.hash !== targetHash) {
    ctx.navigateHash(targetHash);
  }
  if (typeof route.scrollPct === 'number') {
    setTimeout(() => {
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (max > 40) {
        window.scrollTo({ top: Math.round(route.scrollPct * max), behavior: 'smooth' });
      }
    }, 260);
  }
  setTimeout(() => { state.isApplyingRemoteNav = false; }, 450);
}

const ALLOWED_IDX_SELECTORS = new Set(['.vcard', '.tcard', '.gline', '.ipa-card', '.part1-scene-tab']);

// Compute a stable semantic selector so pointer/spotlight lands on the EXACT same question/word card across viewports
function getSemanticSelector(el) {
  if (!el || !(el instanceof Element)) return '';
  const anchor = el.closest('[id^="qcard-"], [data-q-card], [data-q-row], [id^="ets-q-"]:not(#ets-q-pane), [id^="ex-card-"], .vcard, .tcard, .gline, .ets-doc-card, .part1-scene-tab, .part1-opt-card, .ipa-card');
  if (!anchor) return '';
  if (anchor.id && anchor.id !== 'ets-q-pane') return `#${CSS.escape(anchor.id)}`;
  if (anchor.dataset && anchor.dataset.qCard) return `[data-q-card="${CSS.escape(anchor.dataset.qCard)}"]`;
  if (anchor.dataset && anchor.dataset.qRow) return `[data-q-row="${CSS.escape(anchor.dataset.qRow)}"]`;
  const panel = document.getElementById('panel');
  if (!panel) return '';
  const cls = anchor.classList.contains('vcard') ? '.vcard'
    : anchor.classList.contains('tcard') ? '.tcard'
    : anchor.classList.contains('gline') ? '.gline'
    : anchor.classList.contains('ipa-card') ? '.ipa-card'
    : anchor.classList.contains('part1-scene-tab') ? '.part1-scene-tab'
    : '';
  if (cls) {
    const all = Array.from(panel.querySelectorAll(cls));
    const idx = all.indexOf(anchor);
    if (idx >= 0) return `${cls}::idx:${idx}`;
  }
  return '';
}

function resolveSemanticSelector(sel) {
  if (!sel || typeof sel !== 'string') return null;
  const panel = document.getElementById('panel') || document;
  const idxMatch = sel.match(/^(.+)::idx:(\d+)$/);
  if (idxMatch) {
    if (!ALLOWED_IDX_SELECTORS.has(idxMatch[1])) return null;
    try {
      const list = panel.querySelectorAll(idxMatch[1]);
      return list[Number(idxMatch[2])] || null;
    } catch (e) {
      return null;
    }
  }
  try { return panel.querySelector(sel) || document.querySelector(sel); } catch (e) { return null; }
}

export async function sendLivePointer({ xPct = 0.5, yPct = 0.25, selector = '', text = '', type = 'spotlight' } = {}) {
  if (!state.active || !isFirestoreReady()) return;
  const now = Date.now();
  if (now - state.lastPointerTs < 180) return;
  state.lastPointerTs = now;
  const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
  try {
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      pointer: {
        by: state.role,
        name: getDisplayName(),
        type,
        xPct: Math.max(0, Math.min(1, Number(xPct.toFixed(3)))),
        yPct: Math.max(0, Math.min(1, Number(yPct.toFixed(3)))),
        selector: String(selector || '').slice(0, 140),
        text: String(text || '').trim().slice(0, 180),
        hash: location.hash || '#home',
        ts: now,
      },
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (e) {}
}

function renderRemotePointer(ptr) {
  clearLaserAndSpotlight();
  const panel = document.getElementById('panel');
  const targetEl = resolveSemanticSelector(ptr.selector);

  let vx = window.innerWidth * 0.5;
  let vy = window.innerHeight * 0.35;

  if (targetEl) {
    targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetEl.classList.add('live-spotlight-ring');
    spotlightTimer = setTimeout(() => targetEl.classList.remove('live-spotlight-ring'), 4200);
    const r = targetEl.getBoundingClientRect();
    vx = r.left + Math.min(r.width * 0.5, 180);
    vy = Math.max(70, Math.min(window.innerHeight - 80, r.top + 22));
  } else if (panel) {
    const r = panel.getBoundingClientRect();
    vx = Math.max(24, Math.min(window.innerWidth - 40, r.left + r.width * (ptr.xPct || 0.5)));
    vy = Math.max(72, Math.min(window.innerHeight - 60, r.top + r.height * (ptr.yPct || 0.25)));
  }

  // Animated glowing laser dot + partner name pill
  const dot = document.createElement('div');
  dot.className = 'live-laser-dot';
  dot.style.left = `${Math.round(vx)}px`;
  dot.style.top = `${Math.round(vy)}px`;
  dot.innerHTML = `<span class="live-laser-core"></span><span class="live-laser-tag">${ctx.esc(ptr.name || 'Partner')}</span>`;
  document.body.appendChild(dot);
  laserEl = dot;
  laserHideTimer = setTimeout(() => {
    if (laserEl) { laserEl.remove(); laserEl = null; }
  }, 4200);

  // If partner highlighted/pointed a specific text phrase, show a clean top-center callout chip
  if (ptr.text) {
    const chip = document.createElement('div');
    chip.className = 'live-callout-chip';
    chip.setAttribute('role', 'status');
    chip.setAttribute('aria-live', 'polite');
    chip.innerHTML = `
      <span class="live-callout-who">${ctx.esc(ptr.name || 'Partner')} pointed out:</span>
      <span class="live-callout-text">"${ctx.esc(ptr.text)}"</span>
    `;
    document.body.appendChild(chip);
    calloutEl = chip;
    calloutTimer = setTimeout(() => {
      if (calloutEl) { calloutEl.remove(); calloutEl = null; }
    }, 6000);
  }
}

function clearLaserAndSpotlight() {
  if (laserHideTimer) { clearTimeout(laserHideTimer); laserHideTimer = null; }
  if (spotlightTimer) { clearTimeout(spotlightTimer); spotlightTimer = null; }
  if (calloutTimer) { clearTimeout(calloutTimer); calloutTimer = null; }
  if (laserEl) { laserEl.remove(); laserEl = null; }
  if (calloutEl) { calloutEl.remove(); calloutEl = null; }
  document.querySelectorAll('.live-spotlight-ring').forEach(el => el.classList.remove('live-spotlight-ring'));
}

// ============================================================================
// Live Typing & Answer Mirror (Student -> Teacher)
// ============================================================================

function publishLiveWork({ fieldKey, fieldType, label, value }) {
  if (!state.active || state.role !== 'student' || !isFirestoreReady()) return;
  const now = Date.now();
  state.lastWorkTs = now;
  const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
  setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
    liveWork: {
      fieldKey: String(fieldKey || '').slice(0, 140),
      fieldType: fieldType || 'text',
      label: String(label || 'Current Answer').slice(0, 90),
      value: String(value || '').slice(0, 600),
      hash: location.hash || '#home',
      ts: now,
    },
    updatedAt: serverTimestamp(),
  }, { merge: true }).catch(() => {});
}

function renderRemoteWorkMirror(work) {
  clearMirrorBadges();
  if (!work || !work.fieldKey) return;
  const target = resolveSemanticSelector(work.fieldKey);
  if (!target) return;
  target.classList.add('live-mirror-active');
  const badge = document.createElement('div');
  badge.className = 'live-mirror-pill';
  badge.innerHTML = `<span class="live-pulse-dot" aria-hidden="true"></span><span><strong>Live from Student:</strong> ${ctx.esc(work.value || '(typing...)')}</span>`;
  target.appendChild(badge);
}

function clearMirrorBadges() {
  document.querySelectorAll('.live-mirror-pill').forEach(el => el.remove());
  document.querySelectorAll('.live-mirror-active').forEach(el => el.classList.remove('live-mirror-active'));
}

// ============================================================================
// DOM Event Listeners (Laser Click, Live Typing, Live MCQ Choice, Scroll)
// ============================================================================

function onPanelClick(e) {
  if (!state.active) return;
  const panel = document.getElementById('panel');
  if (!panel || !panel.contains(e.target)) return;

  // 1. Laser Pointer Mode: intercept click to fire glowing pointer + spotlight
  if (state.laserEnabled) {
    e.preventDefault();
    e.stopPropagation();
    const r = panel.getBoundingClientRect();
    const xPct = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
    const yPct = r.height > 0 ? (e.clientY - r.top) / r.height : 0.25;
    const selector = getSemanticSelector(e.target);
    const selText = (window.getSelection && window.getSelection().toString().trim()) || '';
    const snippet = selText || (e.target.textContent || '').trim().slice(0, 80);
    sendLivePointer({ xPct, yPct, selector, text: snippet, type: 'laser' });
    // Local visual confirmation pulse
    const anchor = resolveSemanticSelector(selector);
    if (anchor) {
      anchor.classList.add('live-spotlight-ring');
      setTimeout(() => anchor.classList.remove('live-spotlight-ring'), 900);
    }
    return;
  }

  // 2. Student Live MCQ / Option Selection Mirror (never interfere with strike-out or app handlers)
  if (state.role === 'student') {
    try {
      if (e.target.closest && e.target.closest('[data-strike-q]')) return;
      const optBtn = e.target.closest ? e.target.closest('.btn-grammar-opt, .opt, [data-opt-card-q], .ets-bubble, .opt-choice-btn, .part1-opt-card') : null;
      if (optBtn) {
        if (optBtn.disabled || optBtn.getAttribute('aria-disabled') === 'true' || optBtn.closest('.ets-review-mode')) return;
        const selector = getSemanticSelector(optBtn);
        const optLetter = optBtn.dataset.opt || optBtn.dataset.selectOpt || optBtn.dataset.choice || (optBtn.textContent || '').trim().slice(0, 60);
        const qCard = optBtn.closest('[id^="qcard-"], [data-q-card], [data-q-row]');
        const qLabel = qCard
          ? (qCard.dataset?.qCard ? `Question ${qCard.dataset.qCard}`
            : qCard.dataset?.qRow ? `Question ${qCard.dataset.qRow}`
            : qCard.id.replace('qcard-', 'Grammar '))
          : 'Quiz Choice';
        publishLiveWork({
          fieldKey: selector,
          fieldType: 'choice',
          label: qLabel,
          value: `Selected: ${optLetter}`,
        });
      }
    } catch (err) {}
  }
}

function onLiveKeydown(e) {
  if (e.key === 'Escape' && state.laserEnabled) {
    state.laserEnabled = false;
    document.body.classList.remove('live-laser-active');
    renderDock();
  }
}

function onPanelInput(e) {
  if (!state.active || state.role !== 'student') return;
  const panel = document.getElementById('panel');
  const t = e.target;
  if (!panel || !panel.contains(t)) return;
  const tag = (t.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return;
  if (t.type === 'password' || t.type === 'checkbox' || t.type === 'radio') return;

  if (state.typingTimer) clearTimeout(state.typingTimer);
  const val = t.value || '';
  const selector = getSemanticSelector(t);
  const label = t.getAttribute('aria-label') || t.placeholder || 'Typing answer';
  state.typingTimer = setTimeout(() => {
    publishLiveWork({ fieldKey: selector, fieldType: 'text', label, value: val });
  }, 380);
}

function onWindowScroll() {
  if (!state.active || state.role !== 'student' || state.isApplyingRemoteNav) return;
  if (state.scrollTimer) clearTimeout(state.scrollTimer);
  state.scrollTimer = setTimeout(() => {
    if (!state.active || state.role !== 'student' || !isFirestoreReady()) return;
    const { doc, setDoc } = ctx.firestoreModules;
    const routeInfo = ctx.getRouteSummary();
    const now = Date.now();
    state.lastRouteTs = now;
    setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      route: {
        hash: routeInfo.hash || '#home',
        label: routeInfo.label || 'Home',
        scrollPct: getScrollPct(),
        updatedBy: 'student',
        forcePull: false,
        ts: now,
      },
    }, { merge: true }).catch(() => {});
  }, 600);
}

function onBeforeUnload() {
  if (state.active && state.role === 'student' && isFirestoreReady()) {
    try {
      const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
      setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), { status: 'ended', updatedAt: serverTimestamp() }, { merge: true });
    } catch (e) {}
  }
}

function bindLiveDomListeners() {
  if (state.listenersBound) return;
  state.listenersBound = true;
  document.addEventListener('click', onPanelClick, true);
  document.addEventListener('input', onPanelInput, true);
  document.addEventListener('keydown', onLiveKeydown);
  window.addEventListener('scroll', onWindowScroll, { passive: true });
  window.addEventListener('beforeunload', onBeforeUnload);
}

function unbindLiveDomListeners() {
  if (!state.listenersBound) return;
  state.listenersBound = false;
  document.removeEventListener('click', onPanelClick, true);
  document.removeEventListener('input', onPanelInput, true);
  document.removeEventListener('keydown', onLiveKeydown);
  window.removeEventListener('scroll', onWindowScroll);
  window.removeEventListener('beforeunload', onBeforeUnload);
  if (state.typingTimer) { clearTimeout(state.typingTimer); state.typingTimer = null; }
  if (state.scrollTimer) { clearTimeout(state.scrollTimer); state.scrollTimer = null; }
}

// ============================================================================
// Chat & Selection Helpers
// ============================================================================

async function sendChatMessage(text, { includePin = false } = {}) {
  const clean = String(text || '').trim();
  if (!clean || !state.active || !isFirestoreReady()) return;
  const routeInfo = ctx.getRouteSummary();
  const existing = Array.isArray(state.sessionData?.messages) ? state.sessionData.messages : [];
  const msg = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    by: state.role,
    name: getDisplayName(),
    text: clean.slice(0, 400),
    hash: includePin ? (routeInfo.hash || '#home') : null,
    label: includePin ? (routeInfo.label || 'Current Page') : null,
    ts: Date.now(),
  };
  state.lastSeenMsgId = msg.id;
  state.lastSeenMsgTs = msg.ts;

  const { doc, setDoc, arrayUnion, serverTimestamp } = ctx.firestoreModules;
  const useAtomicAppend = typeof arrayUnion === 'function' && existing.length < 40;
  try {
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      messages: useAtomicAppend ? arrayUnion(msg) : [...existing, msg].slice(-40),
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, 'send message');
  }
}

function copyInviteLink() {
  if (!state.sessionUid) return;
  const url = `${location.origin}${location.pathname}#live/${state.sessionUid}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      ctx.showToast('Live Study invite link copied! Send it to your instructor.');
    }).catch(() => {
      ctx.showToast(`Invite link: #live/${state.sessionUid}`);
    });
  } else {
    ctx.showToast(`Invite link: #live/${state.sessionUid}`);
  }
}

// ============================================================================
// Floating Live Study Dock UI (Light + Dark Mode, z-index 860)
// ============================================================================

function removeDock() {
  if (dockEl) {
    dockEl.remove();
    dockEl = null;
  }
}

function renderDock() {
  if (!state.active) {
    removeDock();
    return;
  }
  if (!dockEl) {
    dockEl = document.createElement('aside');
    dockEl.className = 'live-dock';
    dockEl.setAttribute('aria-label', 'Live Study Session');
    document.body.appendChild(dockEl);
  }

  const data = state.sessionData || {};
  const isWaiting = (state.role === 'student' && data.status === 'open') || (state.role === 'teacher' && data.status === 'requested');
  const partnerName = state.role === 'student'
    ? (data.teacherName || 'Waiting for instructor...')
    : (data.studentName || 'Student');
  const statusLabel = state.role === 'teacher' && data.status === 'requested'
    ? 'Pending acceptance'
    : (data.status === 'active' ? 'Connected' : 'Room open');
  const endLabel = state.role === 'student'
    ? 'End Live Study'
    : (data.status === 'requested' ? 'Cancel Request' : 'Leave Live Study');

  // Preserve chat draft, focus, and caret position across background snapshot re-renders
  const prevInput = dockEl.querySelector('#live-chat-input');
  const savedDraft = prevInput ? prevInput.value : '';
  const wasInputFocused = Boolean(prevInput && document.activeElement === prevInput);
  const savedSelStart = wasInputFocused && typeof prevInput.selectionStart === 'number' ? prevInput.selectionStart : null;
  const savedSelEnd = wasInputFocused && typeof prevInput.selectionEnd === 'number' ? prevInput.selectionEnd : null;

  if (state.dockMinimized) {
    dockEl.classList.add('is-minimized');
    dockEl.innerHTML = `
      <button type="button" class="live-pill-btn" id="live-btn-expand" aria-label="Expand Live Study controls">
        <span class="live-pulse-dot ${isWaiting ? 'is-wait' : ''}" aria-hidden="true"></span>
        <span>Live · ${ctx.esc(partnerName)}</span>
        ${state.unreadCount > 0 ? `<span class="live-unread-badge">${state.unreadCount}</span>` : ''}
      </button>
    `;
    dockEl.querySelector('#live-btn-expand')?.addEventListener('click', () => {
      state.dockMinimized = false;
      if (state.activeTab === 'chat') state.unreadCount = 0;
      renderDock();
    });
    return;
  }

  dockEl.classList.remove('is-minimized');
  const msgs = Array.isArray(data.messages) ? data.messages : [];
  const work = data.liveWork;
  const studentPageLabel = data.route?.label || 'Home';

  dockEl.innerHTML = `
    <div class="live-dock-head">
      <div class="live-dock-title-wrap">
        <span class="live-pulse-dot ${isWaiting ? 'is-wait' : ''}" aria-hidden="true"></span>
        <div style="min-width:0">
          <div class="live-dock-title">${ctx.esc(partnerName)}</div>
          <div class="live-dock-sub">${ctx.esc(statusLabel)}${state.role === 'teacher' && data.route?.label ? ` · ${ctx.esc(studentPageLabel)}` : ''}</div>
        </div>
      </div>
      <div class="live-dock-head-btns">
        <button type="button" class="live-icon-btn" id="live-btn-min" title="Minimize" aria-label="Minimize Live panel">${SVG.minus}</button>
        <button type="button" class="live-icon-btn is-danger" id="live-btn-end" title="${endLabel}" aria-label="${endLabel}">${SVG.close}</button>
      </div>
    </div>

    <div class="live-dock-tabs" role="group" aria-label="Live panel views">
      <button type="button" class="live-tab-btn ${state.activeTab === 'controls' ? 'is-active' : ''}" data-live-tab="controls" aria-pressed="${state.activeTab === 'controls'}">
        ${SVG.pointer}<span>Tools</span>
      </button>
      <button type="button" class="live-tab-btn ${state.activeTab === 'chat' ? 'is-active' : ''}" data-live-tab="chat" aria-pressed="${state.activeTab === 'chat'}">
        ${SVG.chat}<span>Chat</span>${state.unreadCount > 0 ? `<span class="live-unread-badge">${state.unreadCount}</span>` : ''}
      </button>
    </div>

    ${state.activeTab === 'controls' ? `
      <div class="live-dock-body">
        <div class="live-tool-grid">
          <button type="button" class="live-tool-btn ${state.laserEnabled ? 'is-on' : ''}" id="live-btn-laser" aria-pressed="${state.laserEnabled}">
            ${SVG.pointer}<span>${state.laserEnabled ? 'Laser: ON' : 'Laser Pointer'}</span>
          </button>
          ${state.role === 'teacher' ? `
            <button type="button" class="live-tool-btn ${state.followEnabled ? 'is-on' : ''}" id="live-btn-follow" aria-pressed="${state.followEnabled}">
              ${SVG.follow}<span>${state.followEnabled ? 'Follow: ON' : 'Follow: OFF'}</span>
            </button>
          ` : `
            <button type="button" class="live-tool-btn" id="live-btn-copy">
              ${SVG.copy}<span>Copy Link</span>
            </button>
          `}
          <button type="button" class="live-tool-btn" id="live-btn-bring">
            ${SVG.bring}<span>${state.role === 'teacher' ? 'Bring Student' : 'Sync Page'}</span>
          </button>
          <button type="button" class="live-tool-btn" id="live-btn-point-sel">
            ${SVG.pin}<span>Point Selected</span>
          </button>
        </div>

        ${state.laserEnabled ? `
          <div class="live-tip-box">Laser active — click any question or word on the page to spotlight it for your partner. Press Esc to exit.</div>
        ` : ''}

        ${state.role === 'teacher' && work && work.value ? `
          <div class="live-work-box">
            <div class="live-work-head">Live Answer · ${ctx.esc(work.label || 'Input')}</div>
            <div class="live-work-val">${ctx.esc(work.value)}</div>
          </div>
        ` : ''}
      </div>
    ` : `
      <div class="live-dock-body live-chat-body">
        <div class="live-chat-list" id="live-chat-list" role="log" aria-live="polite">
          ${msgs.length === 0 ? `<div class="live-chat-empty">No messages yet. Share a quick hint, grammar note, or pin a question.</div>` : msgs.map(m => `
            <div class="live-msg ${m.by === state.role ? 'is-me' : 'is-other'}">
              <div class="live-msg-meta">${ctx.esc(m.name || (m.by === 'teacher' ? 'Instructor' : 'Student'))}</div>
              <div class="live-msg-text">${ctx.esc(m.text)}</div>
              ${m.hash ? `<button type="button" class="live-msg-jump" data-jump-hash="${ctx.esc(m.hash)}">Jump to: ${ctx.esc(m.label || m.hash)}</button>` : ''}
            </div>
          `).join('')}
        </div>
        <form class="live-chat-form" id="live-chat-form">
          <input type="text" class="live-chat-input" id="live-chat-input" placeholder="Send a hint or note..." autocomplete="off" aria-label="Live study message" />
          <button type="button" class="live-icon-btn" id="live-btn-pin-msg" title="Send with current page link" aria-label="Pin current page">${SVG.pin}</button>
          <button type="submit" class="btn primary live-send-btn" aria-label="Send message">${SVG.send}</button>
        </form>
      </div>
    `}
  `;

  // Bind Dock events
  dockEl.querySelector('#live-btn-min')?.addEventListener('click', () => {
    state.dockMinimized = true;
    renderDock();
  });
  dockEl.querySelector('#live-btn-end')?.addEventListener('click', () => leaveLiveSession());
  dockEl.querySelectorAll('[data-live-tab]').forEach(b => {
    b.addEventListener('click', () => {
      state.activeTab = b.dataset.liveTab;
      if (state.activeTab === 'chat') state.unreadCount = 0;
      renderDock();
    });
  });

  dockEl.querySelector('#live-btn-laser')?.addEventListener('click', () => {
    state.laserEnabled = !state.laserEnabled;
    if (state.laserEnabled && document.body.classList.contains('hl-mode-on')) {
      if (window.toeicHighlight && typeof window.toeicHighlight.setEnabled === 'function') {
        window.toeicHighlight.setEnabled(false);
      } else {
        document.querySelector('.hl-toggle-btn')?.click();
      }
    }
    document.body.classList.toggle('live-laser-active', state.laserEnabled);
    renderDock();
  });
  dockEl.querySelector('#live-btn-follow')?.addEventListener('click', () => {
    state.followEnabled = !state.followEnabled;
    if (state.followEnabled && state.sessionData?.route?.hash) {
      applyRemoteRoute(state.sessionData.route);
    }
    renderDock();
  });
  dockEl.querySelector('#live-btn-copy')?.addEventListener('click', copyInviteLink);
  dockEl.querySelector('#live-btn-bring')?.addEventListener('click', bringPartnerHere);
  const pointSelBtn = dockEl.querySelector('#live-btn-point-sel');
  pointSelBtn?.addEventListener('mousedown', (e) => e.preventDefault());
  pointSelBtn?.addEventListener('click', () => {
    const sel = window.getSelection ? window.getSelection() : null;
    const text = sel ? sel.toString().trim() : '';
    if (!text) {
      ctx.showToast('Highlight any word or sentence on the page first, then click Point Selected.');
      return;
    }
    const anchorEl = sel.anchorNode && sel.anchorNode.parentElement ? sel.anchorNode.parentElement : null;
    const selector = getSemanticSelector(anchorEl);
    sendLivePointer({ selector, text, type: 'callout' });
    ctx.showToast('Pointed selected phrase to your partner.');
  });

  const chatList = dockEl.querySelector('#live-chat-list');
  if (chatList) chatList.scrollTop = chatList.scrollHeight;

  dockEl.querySelectorAll('[data-jump-hash]').forEach(b => {
    b.addEventListener('click', () => {
      const h = b.dataset.jumpHash;
      if (!h || /^#?live\//i.test(h)) return;
      const inEtsExam = document.body.classList.contains('ets-focus-mode') || Boolean(document.querySelector('.cbt-room[open]'));
      if (inEtsExam && location.hash !== h) {
        ctx.showToast('Exit your active ETS exam first before jumping to a pinned link.');
        return;
      }
      ctx.navigateHash(h);
    });
  });

  const form = dockEl.querySelector('#live-chat-form');
  const inp = dockEl.querySelector('#live-chat-input');
  if (inp) {
    if (savedDraft) inp.value = savedDraft;
    if (wasInputFocused) {
      try {
        inp.focus();
        if (savedSelStart !== null && savedSelEnd !== null && typeof inp.setSelectionRange === 'function') {
          inp.setSelectionRange(savedSelStart, savedSelEnd);
        }
      } catch (e) {}
    }
  }
  if (form && inp) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = inp.value.trim();
      if (!v) return;
      inp.value = '';
      sendChatMessage(v, { includePin: false });
    });
    dockEl.querySelector('#live-btn-pin-msg')?.addEventListener('click', () => {
      const v = inp.value.trim() || 'Look at this section';
      inp.value = '';
      sendChatMessage(v, { includePin: true });
    });
  }
}
