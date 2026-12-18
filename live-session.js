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
  followAutoPaused: false,
  laserEnabled: false,
  dockMinimized: false,
  activeTab: 'controls', // 'controls' | 'chat' | 'notes'
  unreadCount: 0,
  lastSeenMsgId: null,
  lastSeenMsgTs: 0,
  lastPointerTs: 0,
  lastRouteTs: 0,
  lastWorkTs: 0,
  isApplyingRemoteNav: false,
  remoteNavTimer: null,
  typingTimer: null,
  scrollTimer: null,
  selTimer: null,
  lastScrollEmitTs: 0,
  lastWorkEmitTs: 0,
  lastHoverEmitTs: 0,
  lastSelEmitTs: 0,
  lastSentSelKey: '',
  remoteSelection: null,
  listenersBound: false,
  declinedRequestTs: 0,
  inFlight: false,
  p2pConnected: false,
  lastDockKey: '',
};

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const rtc = {
  pc: null,
  dc: null,
  sid: null,
  answeredSid: null,
  appliedAnswerSid: null,
};

let dockEl = null;
let laserEl = null;
let laserHideTimer = null;
let spotlightTimer = null;
let calloutEl = null;
let calloutTimer = null;
let requestBannerEl = null;
let presenceEl = null;
let selOverlayEl = null;
let commentFabEl = null;
let pendingCommentTarget = null;

const SVG = {
  radio: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/></svg>',
  pointer: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/></svg>',
  follow: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  bring: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  chat: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  comment: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><line x1="12" y1="8" x2="12" y2="14"/><line x1="9" y1="11" x2="15" y2="11"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  cursorArrow: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 2l13 7.2-5.6 1.6L8.2 16.8 3 2z" fill="currentColor" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round"/></svg>',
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

function getInitials(name) {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (parts[0] || 'P').slice(0, 2).toUpperCase();
}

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
  updatePresenceAvatar();
}

// Google Docs-style collaborator avatar pill right in the top header bar
function updatePresenceAvatar() {
  const liveBtn = document.getElementById('btn-live-study');
  const data = state.sessionData;
  const partnerActive = Boolean(state.active && data && data.status === 'active');

  if (!partnerActive || !liveBtn || !liveBtn.parentNode) {
    if (presenceEl) { presenceEl.remove(); presenceEl = null; }
    return;
  }

  const partnerRole = state.role === 'student' ? 'teacher' : 'student';
  const partnerName = state.role === 'student'
    ? (data.teacherName || 'Instructor')
    : (data.studentName || 'Student');
  const initials = getInitials(partnerName);

  if (!presenceEl) {
    const el = document.createElement('button');
    el.type = 'button';
    el.id = 'live-presence-pill';
    el.className = `live-presence-pill is-${partnerRole}`;
    el.addEventListener('click', () => {
      if (state.role === 'teacher') {
        state.followEnabled = true;
        state.followAutoPaused = false;
        if (state.sessionData?.route?.hash) applyRemoteRoute(state.sessionData.route);
        renderDock();
        ctx.showToast(`Following ${partnerName}`);
      } else {
        bringPartnerHere();
      }
    });
    if (typeof liveBtn.parentNode.insertBefore === 'function') {
      liveBtn.parentNode.insertBefore(el, liveBtn);
    } else {
      liveBtn.parentNode.appendChild(el);
    }
    presenceEl = el;
  }

  presenceEl.className = `live-presence-pill is-${partnerRole}${state.followAutoPaused ? ' is-paused' : ''}`;
  presenceEl.title = state.role === 'teacher'
    ? `Click to jump to ${partnerName} (${data.route?.label || 'Active page'})`
    : `${partnerName} is viewing with you — click to sync your view`;
  presenceEl.setAttribute('aria-label', presenceEl.title);
  presenceEl.innerHTML = `
    <span class="live-avatar-badge" aria-hidden="true">${ctx.esc(initials)}</span>
    <span class="live-presence-name">${ctx.esc(partnerName)}</span>
  `;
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
      comments: [],
      rtcOffer: null,
      rtcAnswer: null,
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
    state.activeTab = 'controls';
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
    state.activeTab = 'controls';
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
  closeP2P();
  unbindLiveDomListeners();
  clearLaserAndSpotlight();
  clearRemoteSelection();
  removeCommentFab();
  clearInlineComments();
  clearMirrorBadges();
  removeDock();

  state.active = false;
  state.role = null;
  state.sessionUid = null;
  state.sessionData = null;
  state.laserEnabled = false;
  state.followAutoPaused = false;
  state.remoteSelection = null;
  state.lastSentSelKey = '';
  state.p2pConnected = false;
  state.lastDockKey = '';
  document.body.classList.remove('live-laser-active');
  updateTopbarButton();

  if (!skipRemoteWrite && prevUid && isFirestoreReady()) {
    try {
      const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
      const ref = doc(ctx.fbDb, 'live_sessions', prevUid);
      if (prevRole === 'student') {
        await setDoc(ref, { status: 'ended', pointer: null, liveWork: null, rtcOffer: null, rtcAnswer: null, updatedAt: serverTimestamp() }, { merge: true });
      } else if (prevRole === 'teacher' && prevStatus === 'requested') {
        // Teacher cancelled a pending request — NEVER open the student's room without consent!
        await setDoc(ref, {
          status: 'ended',
          requestedBy: null,
          rtcOffer: null,
          rtcAnswer: null,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      } else if (prevRole === 'teacher' && prevStatus === 'active' && prevTeacherUid === ctx.currentUid) {
        await setDoc(ref, {
          status: 'open',
          teacherUid: null,
          teacherName: null,
          pointer: null,
          rtcOffer: null,
          rtcAnswer: null,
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
// WebRTC P2P DataChannel (~15-35ms Direct Sync, Graceful Firestore Fallback)
// ============================================================================

function isP2POpen() {
  return Boolean(rtc.dc && rtc.dc.readyState === 'open');
}

function closeP2P() {
  if (rtc.dc) {
    try { rtc.dc.onopen = rtc.dc.onclose = rtc.dc.onerror = rtc.dc.onmessage = null; rtc.dc.close(); } catch (e) {}
    rtc.dc = null;
  }
  if (rtc.pc) {
    try { rtc.pc.oniceconnectionstatechange = rtc.pc.ondatachannel = null; rtc.pc.close(); } catch (e) {}
    rtc.pc = null;
  }
  rtc.sid = null;
  rtc.answeredSid = null;
  rtc.appliedAnswerSid = null;
  if (state.p2pConnected) {
    state.p2pConnected = false;
    if (state.active) renderDock();
  }
}

// Wait until STUN public candidate (srflx) arrives (+120ms grace) or ICE completes, capped at 2.2s
function waitForIceGathering(pc, timeoutMs = 2200) {
  if (!pc || pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    let srflxTimer = null;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(maxTimer);
      if (srflxTimer) clearTimeout(srflxTimer);
      pc.removeEventListener?.('icegatheringstatechange', onState);
      pc.removeEventListener?.('icecandidate', onCand);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') done();
    };
    const onCand = (ev) => {
      if (!ev || !ev.candidate) {
        done();
        return;
      }
      const c = String(ev.candidate.candidate || '');
      if (c.includes('typ srflx') && !srflxTimer) {
        srflxTimer = setTimeout(done, 120);
      }
    };
    const maxTimer = setTimeout(done, timeoutMs);
    pc.addEventListener?.('icegatheringstatechange', onState);
    pc.addEventListener?.('icecandidate', onCand);
  });
}

function wireDataChannel(dc) {
  if (!dc) return;
  rtc.dc = dc;
  dc.onopen = () => {
    if (rtc.dc !== dc) return;
    state.p2pConnected = true;
    renderDock();
  };
  dc.onclose = () => {
    if (rtc.dc !== dc) return;
    state.p2pConnected = false;
    renderDock();
  };
  dc.onerror = () => {
    if (rtc.dc !== dc) return;
    state.p2pConnected = false;
    renderDock();
  };
  dc.onmessage = (ev) => {
    try {
      const pkt = JSON.parse(ev.data);
      if (pkt && pkt.t) handleP2PMessage(pkt);
    } catch (e) {}
  };
}

function sendP2P(t, d) {
  if (!isP2POpen()) return false;
  try {
    rtc.dc.send(JSON.stringify({ t, d }));
    return true;
  } catch (e) {
    return false;
  }
}

async function startP2POffer(sid) {
  if (typeof RTCPeerConnection !== 'function' || !isFirestoreReady()) return;
  closeP2P();
  rtc.sid = sid;
  let pc;
  try {
    pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    rtc.pc = pc;
    const dc = pc.createDataChannel('toeic-live', { ordered: true });
    wireDataChannel(dc);
    pc.oniceconnectionstatechange = () => {
      if (rtc.pc !== pc) return;
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
        state.p2pConnected = false;
        renderDock();
      }
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 2200);
    if (!state.active || rtc.sid !== sid || rtc.pc !== pc || !pc.localDescription?.sdp) return;
    const { doc, setDoc } = ctx.firestoreModules;
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      rtcOffer: { sid, sdp: pc.localDescription.sdp, ts: Date.now() },
      rtcAnswer: null,
    }, { merge: true });
  } catch (e) {
    // Graceful fallback to Firestore sync
  }
}

async function answerP2POffer(sid, offerSdp) {
  if (typeof RTCPeerConnection !== 'function' || !isFirestoreReady()) return;
  closeP2P();
  rtc.sid = sid;
  rtc.answeredSid = sid;
  let pc;
  try {
    pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    rtc.pc = pc;
    pc.ondatachannel = (ev) => wireDataChannel(ev.channel);
    pc.oniceconnectionstatechange = () => {
      if (rtc.pc !== pc) return;
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
        state.p2pConnected = false;
        renderDock();
      }
    };
    await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp });
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc, 2200);
    if (!state.active || rtc.sid !== sid || rtc.pc !== pc || !pc.localDescription?.sdp) return;
    const { doc, setDoc } = ctx.firestoreModules;
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      rtcAnswer: { sid, sdp: pc.localDescription.sdp, ts: Date.now() },
    }, { merge: true });
  } catch (e) {
    // Graceful fallback to Firestore sync
  }
}

function syncWebRTC(data) {
  if (typeof RTCPeerConnection !== 'function') return;
  if (!data || data.status !== 'active' || !data.teacherUid) {
    if (rtc.pc) closeP2P();
    return;
  }
  const sid = `${data.teacherUid}_${data.joinedAt || data.startedAt || 0}`;
  if (state.role === 'student') {
    if (rtc.sid !== sid) {
      startP2POffer(sid);
    } else if (
      data.rtcAnswer &&
      data.rtcAnswer.sid === sid &&
      data.rtcAnswer.sdp &&
      rtc.appliedAnswerSid !== sid &&
      rtc.pc &&
      rtc.pc.signalingState === 'have-local-offer'
    ) {
      rtc.appliedAnswerSid = sid;
      rtc.pc.setRemoteDescription({ type: 'answer', sdp: data.rtcAnswer.sdp }).catch(() => {});
    }
  } else if (state.role === 'teacher') {
    if (
      data.rtcOffer &&
      data.rtcOffer.sid === sid &&
      data.rtcOffer.sdp &&
      rtc.answeredSid !== sid
    ) {
      answerP2POffer(sid, data.rtcOffer.sdp);
    }
  }
}

function handleP2PMessage(pkt) {
  if (!state.active || !pkt || !pkt.d) return;
  const d = pkt.d;

  if (pkt.t === 'scroll') {
    if (d.ts && d.ts <= state.lastRouteTs) return;
    state.lastRouteTs = d.ts || Date.now();
    if (state.role === 'teacher' && state.followEnabled) {
      const targetHash = d.hash ? (d.hash.startsWith('#') ? d.hash : `#${d.hash}`) : '';
      if (!targetHash || location.hash === targetHash) {
        applyRemoteScrollOnly(d.scrollPct);
      } else {
        applyRemoteRoute({ hash: targetHash, label: d.label || '', scrollPct: d.scrollPct });
      }
    }
    return;
  }

  if (pkt.t === 'route') {
    if (d.ts && d.ts <= state.lastRouteTs) return;
    if (d.updatedBy === state.role) return;
    state.lastRouteTs = d.ts || Date.now();
    if (state.sessionData) state.sessionData.route = d;
    const shouldFollow = Boolean(d.forcePull) || (state.role === 'teacher' && state.followEnabled);
    if (shouldFollow) applyRemoteRoute(d);
    renderDock();
    return;
  }

  if (pkt.t === 'pointer') {
    if (d.by === state.role) return;
    if (d.ts && d.ts <= state.lastPointerTs) return;
    state.lastPointerTs = d.ts || Date.now();
    renderRemotePointer(d);
    return;
  }

  if (pkt.t === 'click') {
    if (d.by === state.role) return;
    renderRemoteClickRipple(d);
    return;
  }

  if (pkt.t === 'selection') {
    if (d.by === state.role) return;
    if (d.cleared) {
      clearRemoteSelection();
    } else {
      state.remoteSelection = d;
      renderRemoteSelection(d);
    }
    return;
  }

  if (pkt.t === 'comments') {
    if (!state.sessionData || !Array.isArray(d.comments)) return;
    state.sessionData.comments = d.comments;
    renderInlineComments();
    renderDock();
    return;
  }

  if (pkt.t === 'work') {
    if (state.role !== 'teacher') return;
    if (d.ts && d.ts <= state.lastWorkTs) return;
    state.lastWorkTs = d.ts || Date.now();
    if (state.sessionData) state.sessionData.liveWork = d;
    renderRemoteWorkMirror(d);
    if (!updateLiveWorkBoxInPlace(d)) renderDock();
    return;
  }

  if (pkt.t === 'chat') {
    if (!d.id || d.by === state.role) return;
    if (!state.sessionData) return;
    const msgs = Array.isArray(state.sessionData.messages) ? state.sessionData.messages : [];
    if (msgs.some(m => m && m.id === d.id)) return;
    state.sessionData.messages = [...msgs, d].slice(-40);
    if (state.activeTab !== 'chat' || state.dockMinimized) {
      state.unreadCount += 1;
    }
    state.lastSeenMsgId = d.id;
    state.lastSeenMsgTs = d.ts || Date.now();
    renderDock();
  }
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

    // 1b. WebRTC P2P Signaling Handshake (non-blocking) & Topbar Presence Avatar
    syncWebRTC(data);
    updatePresenceAvatar();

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
      updateLiveWorkBoxInPlace(data.liveWork);
    }

    // 5. Chat Messages & Unread Counter (accurate across multi-message bursts & P2P dedupe)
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

    // 6. Google Docs Inline Pinned Comments
    renderInlineComments();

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
  if (!state.active) return;
  clearRemoteSelection();
  removeCommentFab();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => renderInlineComments());
  } else {
    renderInlineComments();
  }
  if (!isFirestoreReady() || state.isApplyingRemoteNav) return;
  if (state.role !== 'student') return; // Student broadcasts automatically; Teacher uses "Bring Here"
  const routeInfo = ctx.getRouteSummary();
  const now = Date.now();
  state.lastRouteTs = now;
  const routePayload = {
    hash: routeInfo.hash || '#home',
    label: routeInfo.label || 'Home',
    scrollPct: getScrollPct(),
    updatedBy: 'student',
    forcePull: false,
    ts: now,
  };
  sendP2P('route', routePayload);
  const { doc, setDoc } = ctx.firestoreModules;
  setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
    route: routePayload,
    liveWork: null,
  }, { merge: true }).catch(() => {});
}

async function bringPartnerHere() {
  if (!state.active || !isFirestoreReady()) return;
  const routeInfo = ctx.getRouteSummary();
  const now = Date.now();
  state.lastRouteTs = now;
  const routePayload = {
    hash: routeInfo.hash || '#home',
    label: routeInfo.label || 'Home',
    scrollPct: getScrollPct(),
    updatedBy: state.role,
    forcePull: true,
    ts: now,
  };
  sendP2P('route', routePayload);
  const { doc, setDoc } = ctx.firestoreModules;
  try {
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      route: routePayload,
    }, { merge: true });
    ctx.showToast(state.role === 'teacher' ? 'Pulled student to your current page.' : 'Synced instructor to your current page.');
  } catch (err) {
    handleFirestoreError(err, 'sync page');
  }
}

function applyRemoteScrollOnly(scrollPct) {
  if (typeof scrollPct !== 'number') return;
  const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  if (max <= 40) return;
  const targetTop = Math.round(scrollPct * max);
  if (Math.abs((window.scrollY || 0) - targetTop) < 3) return;
  state.isApplyingRemoteNav = true;
  if (state.remoteNavTimer) clearTimeout(state.remoteNavTimer);
  window.scrollTo({ top: targetTop, behavior: 'auto' });
  state.remoteNavTimer = setTimeout(() => {
    state.isApplyingRemoteNav = false;
    state.remoteNavTimer = null;
  }, 90);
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

  // Fast path: already on the exact same page -> scroll immediately with zero flicker or delay!
  if (location.hash === targetHash) {
    applyRemoteScrollOnly(route.scrollPct);
    return;
  }

  clearMirrorBadges();
  state.isApplyingRemoteNav = true;
  if (state.remoteNavTimer) clearTimeout(state.remoteNavTimer);
  ctx.navigateHash(targetHash);
  if (typeof route.scrollPct === 'number') {
    setTimeout(() => {
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (max > 40) {
        window.scrollTo({ top: Math.round(route.scrollPct * max), behavior: 'auto' });
      }
    }, 120);
  }
  state.remoteNavTimer = setTimeout(() => {
    state.isApplyingRemoteNav = false;
    state.remoteNavTimer = null;
  }, 240);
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
  // Support exact input targeting inside a card: "<cardSel>::input:<N>"
  const inpMatch = sel.match(/^(.+)::input:(\d+)$/);
  if (inpMatch) {
    const base = resolveSemanticSelector(inpMatch[1]);
    if (!base) return null;
    try {
      const inputs = base.querySelectorAll('input:not([type="password"]):not([type="checkbox"]):not([type="radio"]), textarea');
      return inputs[Number(inpMatch[2])] || base;
    } catch (e) {
      return base;
    }
  }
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

function getInputSelector(inputEl) {
  const cardSel = getSemanticSelector(inputEl);
  if (!cardSel) return '';
  const card = resolveSemanticSelector(cardSel);
  if (!card || typeof card.querySelectorAll !== 'function') return cardSel;
  try {
    const inputs = Array.from(card.querySelectorAll('input:not([type="password"]):not([type="checkbox"]):not([type="radio"]), textarea'));
    const idx = inputs.indexOf(inputEl);
    if (idx >= 0) return `${cardSel}::input:${idx}`;
  } catch (e) {}
  return cardSel;
}

export async function sendLivePointer({ xPct = 0.5, yPct = 0.25, relX = null, relY = null, selector = '', text = '', type = 'spotlight' } = {}) {
  if (!state.active || !isFirestoreReady()) return;
  const now = Date.now();
  const minGap = type === 'move' ? 30 : 80;
  if (now - state.lastPointerTs < minGap) return;
  state.lastPointerTs = now;

  const ptr = {
    by: state.role,
    name: getDisplayName(),
    type,
    xPct: Math.max(0, Math.min(1, Number(xPct.toFixed(3)))),
    yPct: Math.max(0, Math.min(1, Number(yPct.toFixed(3)))),
    relX: typeof relX === 'number' ? Math.max(0, Math.min(1, Number(relX.toFixed(3)))) : null,
    relY: typeof relY === 'number' ? Math.max(0, Math.min(1, Number(relY.toFixed(3)))) : null,
    selector: String(selector || '').slice(0, 140),
    text: String(text || '').trim().slice(0, 180),
    hash: location.hash || '#home',
    ts: now,
  };

  const sentDirect = sendP2P('pointer', ptr);
  // Always-on cursor hover ONLY travels over P2P (zero Firestore cost); clicks/callouts fall back to Firestore if P2P isn't open
  if (type === 'move' || sentDirect) return;

  const { doc, setDoc } = ctx.firestoreModules;
  try {
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      pointer: ptr,
    }, { merge: true });
  } catch (e) {}
}

function computePointerViewportCoords(ptr) {
  const panel = document.getElementById('panel');
  const targetEl = ptr.selector ? resolveSemanticSelector(ptr.selector) : null;
  let vx = window.innerWidth * 0.5;
  let vy = window.innerHeight * 0.35;

  if (targetEl) {
    const r = targetEl.getBoundingClientRect();
    if (typeof ptr.relX === 'number' && typeof ptr.relY === 'number' && r.width > 0 && r.height > 0) {
      vx = Math.max(12, Math.min(window.innerWidth - 28, r.left + r.width * ptr.relX));
      vy = Math.max(58, Math.min(window.innerHeight - 28, r.top + r.height * ptr.relY));
    } else {
      vx = r.left + Math.min(r.width * 0.5, 180);
      vy = Math.max(70, Math.min(window.innerHeight - 80, r.top + 22));
    }
  } else if (panel) {
    const r = panel.getBoundingClientRect();
    vx = Math.max(24, Math.min(window.innerWidth - 40, r.left + r.width * (ptr.xPct || 0.5)));
    vy = Math.max(72, Math.min(window.innerHeight - 60, r.top + r.height * (ptr.yPct || 0.25)));
  }
  return { vx, vy, targetEl };
}

function renderRemoteClickRipple(clickData) {
  if (clickData.hash && location.hash && clickData.hash !== location.hash) return;
  const { vx, vy } = computePointerViewportCoords(clickData);
  const ripple = document.createElement('div');
  ripple.className = `live-click-ripple is-${clickData.by === 'teacher' ? 'teacher' : 'student'}`;
  ripple.style.transform = `translate3d(${Math.round(vx)}px, ${Math.round(vy)}px, 0)`;
  document.body.appendChild(ripple);
  setTimeout(() => ripple.remove(), 520);
}

function renderRemotePointer(ptr) {
  const isMove = ptr.type === 'move';
  const isSpotlight = !isMove;
  if (isMove && ptr.hash && location.hash && ptr.hash !== location.hash) return;

  const { vx, vy, targetEl } = computePointerViewportCoords(ptr);

  if (isSpotlight && targetEl) {
    if (spotlightTimer) { clearTimeout(spotlightTimer); spotlightTimer = null; }
    document.querySelectorAll('.live-spotlight-ring').forEach(el => el.classList.remove('live-spotlight-ring'));
    targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetEl.classList.add('live-spotlight-ring');
    spotlightTimer = setTimeout(() => targetEl.classList.remove('live-spotlight-ring'), 4200);
  }

  const roleCls = ptr.by === 'teacher' ? 'is-teacher' : 'is-student';
  // Reuse single GPU-composited Google Docs cursor arrow + collaborator name pill
  if (!laserEl) {
    const dot = document.createElement('div');
    dot.className = `live-laser-dot ${roleCls}`;
    dot.innerHTML = `<span class="live-cursor-svg">${SVG.cursorArrow}</span><span class="live-laser-tag">${ctx.esc(ptr.name || 'Partner')}</span>`;
    document.body.appendChild(dot);
    laserEl = dot;
  } else {
    laserEl.classList.toggle('is-teacher', ptr.by === 'teacher');
    laserEl.classList.toggle('is-student', ptr.by !== 'teacher');
    const tag = laserEl.querySelector('.live-laser-tag');
    if (tag && tag.textContent !== (ptr.name || 'Partner')) {
      tag.textContent = ptr.name || 'Partner';
    }
  }
  laserEl.style.transform = `translate3d(${Math.round(vx)}px, ${Math.round(vy)}px, 0)`;
  laserEl.classList.toggle('is-click-pulse', isSpotlight);

  if (isSpotlight) {
    renderRemoteClickRipple(ptr);
  }

  if (laserHideTimer) clearTimeout(laserHideTimer);
  laserHideTimer = setTimeout(() => {
    if (laserEl) { laserEl.remove(); laserEl = null; }
  }, isMove ? 3200 : 4500);

  // If partner highlighted/pointed a specific text phrase, show a clean top-center callout chip
  if (isSpotlight && ptr.text) {
    if (calloutTimer) { clearTimeout(calloutTimer); calloutTimer = null; }
    if (calloutEl) { calloutEl.remove(); calloutEl = null; }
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

// ============================================================================
// Google Docs Real-Time Text Selection Highlight Overlay (Zero DOM Mutation)
// ============================================================================

function getTextOffsetsInContainer(container, range) {
  if (!container || !range || typeof document.createTreeWalker !== 'function') return null;
  try {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let offset = 0;
    let startOffset = -1;
    let endOffset = -1;
    let node;
    while ((node = walker.nextNode())) {
      const len = node.nodeValue ? node.nodeValue.length : 0;
      if (node === range.startContainer) startOffset = offset + range.startOffset;
      if (node === range.endContainer) {
        endOffset = offset + range.endOffset;
        break;
      }
      offset += len;
    }
    if (startOffset >= 0 && endOffset > startOffset) return { startOffset, endOffset };
  } catch (e) {}
  return null;
}

function buildRangeFromOffsets(container, startOffset, endOffset, fallbackText) {
  if (!container || typeof document.createTreeWalker !== 'function' || typeof document.createRange !== 'function') return null;
  const resolveSpan = (sOff, eOff) => {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let offset = 0;
    let startNode = null, startLocal = 0;
    let endNode = null, endLocal = 0;
    let node;
    while ((node = walker.nextNode())) {
      const len = node.nodeValue ? node.nodeValue.length : 0;
      if (!startNode && sOff <= offset + len) {
        startNode = node;
        startLocal = Math.max(0, sOff - offset);
      }
      if (eOff <= offset + len) {
        endNode = node;
        endLocal = Math.max(0, eOff - offset);
        break;
      }
      offset += len;
    }
    if (!startNode || !endNode) return null;
    const r = document.createRange();
    r.setStart(startNode, startLocal);
    r.setEnd(endNode, endLocal);
    return r;
  };

  try {
    if (typeof startOffset === 'number' && typeof endOffset === 'number' && endOffset > startOffset) {
      const r = resolveSpan(startOffset, endOffset);
      if (r && (!fallbackText || r.toString().trim().slice(0, 24) === fallbackText.trim().slice(0, 24))) {
        return r;
      }
    }
    if (fallbackText) {
      const fullText = container.textContent || '';
      const idx = fullText.indexOf(fallbackText);
      if (idx >= 0) return resolveSpan(idx, idx + fallbackText.length);
    }
  } catch (e) {}
  return null;
}

function renderRemoteSelection(selData) {
  clearRemoteSelection();
  if (!selData || selData.cleared) return;
  if (selData.hash && location.hash && selData.hash !== location.hash) return;
  const container = resolveSemanticSelector(selData.selector);
  if (!container) return;
  const range = buildRangeFromOffsets(container, selData.startOffset, selData.endOffset, selData.text);
  if (!range || typeof range.getClientRects !== 'function') return;

  const rects = Array.from(range.getClientRects()).filter(r => r.width > 1 && r.height > 1);
  if (!rects.length) return;

  const sx = window.scrollX || 0;
  const sy = window.scrollY || 0;
  const overlay = document.createElement('div');
  overlay.className = `live-sel-overlay is-${selData.by === 'teacher' ? 'teacher' : 'student'}`;
  overlay.setAttribute('aria-hidden', 'true');

  rects.forEach((r, idx) => {
    const box = document.createElement('div');
    box.className = 'live-sel-rect';
    box.style.left = `${Math.round(r.left + sx)}px`;
    box.style.top = `${Math.round(r.top + sy)}px`;
    box.style.width = `${Math.round(r.width)}px`;
    box.style.height = `${Math.round(r.height)}px`;
    if (idx === 0) {
      const flag = document.createElement('span');
      flag.className = 'live-sel-flag';
      flag.textContent = selData.name || 'Partner';
      box.appendChild(flag);
    }
    overlay.appendChild(box);
  });

  document.body.appendChild(overlay);
  selOverlayEl = overlay;
}

function clearRemoteSelection() {
  if (selOverlayEl) {
    selOverlayEl.remove();
    selOverlayEl = null;
  }
}

function removeCommentFab() {
  if (commentFabEl) {
    commentFabEl.remove();
    commentFabEl = null;
  }
  pendingCommentTarget = null;
}

function showCommentFab(range, selector, text) {
  removeCommentFab();
  if (document.body.classList.contains('hl-mode-on')) return;
  if (!range || typeof range.getBoundingClientRect !== 'function') return;
  const r = range.getBoundingClientRect();
  if (!r || (r.width === 0 && r.height === 0)) return;

  pendingCommentTarget = { selector, text: text.slice(0, 140), hash: location.hash || '#home', label: ctx.getRouteSummary().label || 'Current Page' };
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'live-comment-fab';
  fab.id = 'live-comment-fab';
  fab.innerHTML = `${SVG.comment}<span>Add Comment</span>`;
  const top = Math.max(64, r.top - 38);
  const left = Math.max(16, Math.min(window.innerWidth - 150, r.left + r.width / 2 - 62));
  fab.style.top = `${Math.round(top)}px`;
  fab.style.left = `${Math.round(left)}px`;
  fab.addEventListener('mousedown', (e) => e.preventDefault());
  fab.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const target = pendingCommentTarget;
    removeCommentFab();
    if (target) openCommentComposer(target);
  });
  document.body.appendChild(fab);
  commentFabEl = fab;
}

function onLiveSelectionChange() {
  if (!state.active) return;
  if (state.selTimer) clearTimeout(state.selTimer);
  state.selTimer = setTimeout(() => {
    state.selTimer = null;
    if (!state.active) return;
    const sel = window.getSelection ? window.getSelection() : null;
    const panel = document.getElementById('panel');
    if (!sel || sel.isCollapsed || !panel) {
      removeCommentFab();
      if (state.lastSentSelKey) {
        state.lastSentSelKey = '';
        sendP2P('selection', { by: state.role, cleared: true, ts: Date.now() });
      }
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2 || text.length > 260) {
      removeCommentFab();
      return;
    }
    let range = null;
    try { range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null; } catch (e) {}
    if (!range) return;
    const anchorNode = range.commonAncestorContainer;
    const anchorEl = anchorNode && anchorNode.nodeType === 1 ? anchorNode : anchorNode?.parentElement;
    if (!anchorEl || !panel.contains(anchorEl)) {
      removeCommentFab();
      return;
    }

    const selector = getSemanticSelector(anchorEl);
    const container = selector ? resolveSemanticSelector(selector) : null;
    const offsets = container ? getTextOffsetsInContainer(container, range) : null;
    const key = `${selector}:${offsets?.startOffset ?? ''}:${offsets?.endOffset ?? ''}:${text.slice(0, 40)}`;
    if (key !== state.lastSentSelKey) {
      state.lastSentSelKey = key;
      sendP2P('selection', {
        by: state.role,
        name: getDisplayName(),
        selector,
        startOffset: offsets ? offsets.startOffset : null,
        endOffset: offsets ? offsets.endOffset : null,
        text: text.slice(0, 220),
        hash: location.hash || '#home',
        ts: Date.now(),
      });
    }
    if (selector) {
      showCommentFab(range, selector, text);
    }
  }, 65);
}

// ============================================================================
// Google Docs Inline Pinned Comments (Pin, Reply & Resolve)
// ============================================================================

async function persistComments(nextComments) {
  if (!state.active || !isFirestoreReady()) return;
  const trimmed = nextComments.slice(-30);
  if (state.sessionData) state.sessionData.comments = trimmed;
  sendP2P('comments', { comments: trimmed });
  renderInlineComments();
  renderDock();

  const { doc, setDoc } = ctx.firestoreModules;
  try {
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      comments: trimmed,
    }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, 'save comment');
  }
}

async function addInlineComment({ selector, quote, text, hash, label }) {
  const clean = String(text || '').trim();
  if (!clean || !state.active) return;
  const existing = Array.isArray(state.sessionData?.comments) ? state.sessionData.comments : [];
  const item = {
    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    selector: String(selector || '').slice(0, 140),
    quote: String(quote || '').trim().slice(0, 140),
    text: clean.slice(0, 320),
    by: state.role,
    name: getDisplayName(),
    hash: hash || location.hash || '#home',
    label: label || ctx.getRouteSummary().label || 'Current Page',
    ts: Date.now(),
    resolved: false,
    replies: [],
  };
  await persistComments([...existing, item]);
}

async function replyInlineComment(commentId, text) {
  const clean = String(text || '').trim();
  if (!clean || !state.active) return;
  const existing = Array.isArray(state.sessionData?.comments) ? state.sessionData.comments : [];
  const next = existing.map(c => {
    if (!c || c.id !== commentId) return c;
    const replies = Array.isArray(c.replies) ? c.replies : [];
    return {
      ...c,
      replies: [...replies, {
        id: `r-${Date.now()}`,
        by: state.role,
        name: getDisplayName(),
        text: clean.slice(0, 260),
        ts: Date.now(),
      }].slice(-12),
    };
  });
  await persistComments(next);
}

async function resolveInlineComment(commentId) {
  if (!state.active) return;
  const existing = Array.isArray(state.sessionData?.comments) ? state.sessionData.comments : [];
  const next = existing.map(c => (c && c.id === commentId ? { ...c, resolved: true } : c));
  await persistComments(next);
  ctx.showToast('Comment resolved.');
}

function openCommentComposer(target) {
  if (!state.active) return;
  const fallbackRoute = ctx.getRouteSummary();
  const info = target || {
    selector: '',
    text: '',
    hash: fallbackRoute.hash || '#home',
    label: fallbackRoute.label || 'Current Page',
  };
  if (typeof ctx.openModal === 'function') {
    const box = ctx.openModal(`
      <div class="modal-backdrop">
        <div class="modal-box" style="max-width:420px">
          <button type="button" class="modal-close" aria-label="Close">✕</button>
          <h3 style="margin:0 0 8px;font-size:17px;font-weight:800">Add Pinned Comment</h3>
          ${info.text ? `<div class="live-comment-quote-preview">"${ctx.esc(info.text)}"</div>` : `<p class="hint" style="margin:0 0 10px;font-size:12.5px">Pinned to ${ctx.esc(info.label)}</p>`}
          <form id="live-comment-modal-form" style="display:flex;flex-direction:column;gap:10px">
            <textarea id="live-comment-modal-text" class="form-input" rows="3" placeholder="Write a grammar tip, correction, or question..." required maxlength="320" style="resize:vertical"></textarea>
            <div class="row" style="justify-content:flex-end;gap:8px">
              <button type="button" class="btn ghost" id="live-comment-cancel">Cancel</button>
              <button type="submit" class="btn primary">Comment</button>
            </div>
          </form>
        </div>
      </div>
    `);
    if (box) {
      const ta = box.querySelector('#live-comment-modal-text');
      ta?.focus();
      box.querySelector('#live-comment-cancel')?.addEventListener('click', () => ctx.closeModal?.());
      box.querySelector('#live-comment-modal-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = ta ? ta.value.trim() : '';
        if (!val) return;
        ctx.closeModal?.();
        addInlineComment({ selector: info.selector, quote: info.text, text: val, hash: info.hash, label: info.label });
      });
    }
  }
}

function clearInlineComments() {
  document.querySelectorAll('.live-comment-thread').forEach(el => el.remove());
}

function renderInlineComments() {
  clearInlineComments();
  if (!state.active || !state.sessionData) return;
  const comments = Array.isArray(state.sessionData.comments) ? state.sessionData.comments : [];
  const curHash = location.hash || '#home';
  const activeOnPage = comments.filter(c => c && !c.resolved && c.selector && (!c.hash || c.hash === curHash));
  if (!activeOnPage.length) return;

  activeOnPage.forEach((c) => {
    const anchor = resolveSemanticSelector(c.selector);
    if (!anchor) return;
    const card = document.createElement('div');
    card.className = `live-comment-thread is-${c.by === 'teacher' ? 'teacher' : 'student'}`;
    card.dataset.commentId = c.id;
    const replies = Array.isArray(c.replies) ? c.replies : [];
    card.innerHTML = `
      <div class="live-comment-head">
        <div class="live-comment-author">
          <span class="live-comment-dot" aria-hidden="true"></span>
          <span>${ctx.esc(c.name || (c.by === 'teacher' ? 'Instructor' : 'Student'))}</span>
        </div>
        <button type="button" class="live-comment-resolve" data-resolve-comment="${ctx.esc(c.id)}" title="Resolve comment" aria-label="Resolve comment">${SVG.check}<span>Resolve</span></button>
      </div>
      ${c.quote ? `<div class="live-comment-quote">"${ctx.esc(c.quote)}"</div>` : ''}
      <div class="live-comment-body">${ctx.esc(c.text)}</div>
      ${replies.length ? `
        <div class="live-comment-replies">
          ${replies.map(r => `
            <div class="live-comment-reply">
              <strong>${ctx.esc(r.name || 'Partner')}:</strong> ${ctx.esc(r.text)}
            </div>
          `).join('')}
        </div>
      ` : ''}
      <form class="live-comment-reply-form" data-reply-form="${ctx.esc(c.id)}">
        <input type="text" class="live-comment-reply-input" placeholder="Reply..." autocomplete="off" maxlength="260" aria-label="Reply to comment" />
        <button type="submit" class="live-comment-reply-btn" aria-label="Send reply">${SVG.send}</button>
      </form>
    `;
    card.querySelector('[data-resolve-comment]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      resolveInlineComment(c.id);
    });
    card.querySelector('[data-reply-form]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const inp = card.querySelector('.live-comment-reply-input');
      const v = inp ? inp.value.trim() : '';
      if (!v) return;
      inp.value = '';
      replyInlineComment(c.id, v);
    });
    anchor.appendChild(card);
  });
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
  const work = {
    fieldKey: String(fieldKey || '').slice(0, 140),
    fieldType: fieldType || 'text',
    label: String(label || 'Current Answer').slice(0, 90),
    value: String(value || '').slice(0, 600),
    hash: location.hash || '#home',
    ts: now,
  };
  const sentDirect = sendP2P('work', work);
  // When P2P is connected, stream typing directly (~20ms) without hammering Firestore; persist choices or fallback to Firestore
  if (sentDirect && fieldType === 'text') return;

  const { doc, setDoc } = ctx.firestoreModules;
  setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
    liveWork: work,
  }, { merge: true }).catch(() => {});
}

function updateLiveWorkBoxInPlace(work) {
  if (!dockEl || state.dockMinimized || state.activeTab !== 'controls' || state.role !== 'teacher') return false;
  const head = dockEl.querySelector('.live-work-head');
  const val = dockEl.querySelector('.live-work-val');
  if (!head || !val || !work || !work.value) return false;
  head.textContent = `Live Answer · ${work.label || 'Input'}`;
  val.textContent = work.value;
  return true;
}

function renderRemoteWorkMirror(work) {
  if (!work || !work.fieldKey) {
    clearMirrorBadges();
    return;
  }
  const target = resolveSemanticSelector(work.fieldKey);
  if (!target) {
    clearMirrorBadges();
    return;
  }

  // Google Docs live input mirroring: stream typed text right inside the matching <input>/<textarea>
  const tag = (target.tagName || '').toUpperCase();
  if ((tag === 'INPUT' || tag === 'TEXTAREA') && work.fieldType === 'text') {
    if (document.activeElement !== target) {
      target.value = work.value || '';
    }
    const card = target.closest?.('[id^="qcard-"], [data-q-card], [data-q-row], [id^="ex-card-"], .vcard, .tcard, .gline') || target.parentNode;
    if (!target.classList.contains('live-input-mirror')) {
      clearMirrorBadges();
      target.classList.add('live-input-mirror');
    }
    if (card && typeof card.querySelector === 'function') {
      const existing = card.querySelector('.live-mirror-pill');
      if (existing) {
        const valNode = existing.querySelector('.live-mirror-val');
        if (valNode) { valNode.textContent = work.value ? 'typing live...' : '(cleared)'; return; }
      }
      card.classList.add('live-mirror-active');
      const badge = document.createElement('div');
      badge.className = 'live-mirror-pill';
      badge.innerHTML = `<span class="live-pulse-dot" aria-hidden="true"></span><span><strong>${ctx.esc(state.sessionData?.studentName || 'Student')}:</strong> <span class="live-mirror-val">${work.value ? 'typing live...' : '(cleared)'}</span></span>`;
      card.appendChild(badge);
    }
    return;
  }

  // In-place update if badge already exists on the same card (zero flicker during live typing!)
  const existing = target.querySelector('.live-mirror-pill');
  if (existing && target.classList.contains('live-mirror-active')) {
    const valNode = existing.querySelector('.live-mirror-val');
    if (valNode) {
      valNode.textContent = work.value || '(typing...)';
      return;
    }
  }
  clearMirrorBadges();
  target.classList.add('live-mirror-active');
  const badge = document.createElement('div');
  badge.className = 'live-mirror-pill';
  badge.innerHTML = `<span class="live-pulse-dot" aria-hidden="true"></span><span><strong>${ctx.esc(state.sessionData?.studentName || 'Student')}:</strong> <span class="live-mirror-val">${ctx.esc(work.value || '(typing...)')}</span></span>`;
  target.appendChild(badge);
}

function clearMirrorBadges() {
  document.querySelectorAll('.live-mirror-pill').forEach(el => el.remove());
  document.querySelectorAll('.live-mirror-active').forEach(el => el.classList.remove('live-mirror-active'));
  document.querySelectorAll('.live-input-mirror').forEach(el => el.classList.remove('live-input-mirror'));
}

// ============================================================================
// DOM Event Listeners (Always-On Cursors, Selection, Click Ripple, Typing, Scroll)
// ============================================================================

function computeEventPointerCoords(e, panel) {
  const r = panel.getBoundingClientRect();
  const xPct = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
  const yPct = r.height > 0 ? (e.clientY - r.top) / r.height : 0.25;
  const selector = getSemanticSelector(e.target);
  let relX = null;
  let relY = null;
  if (selector) {
    const anchor = resolveSemanticSelector(selector);
    if (anchor) {
      const ar = anchor.getBoundingClientRect();
      if (ar.width > 0 && ar.height > 0) {
        relX = Math.max(0, Math.min(1, (e.clientX - ar.left) / ar.width));
        relY = Math.max(0, Math.min(1, (e.clientY - ar.top) / ar.height));
      }
    }
  }
  return { xPct, yPct, selector, relX, relY };
}

function onPanelClick(e) {
  if (!state.active) return;
  const panel = document.getElementById('panel');
  if (!panel || !panel.contains(e.target)) return;

  // Ignore clicks inside our own inline comment thread UI
  if (e.target.closest && e.target.closest('.live-comment-thread')) return;

  const coords = computeEventPointerCoords(e, panel);

  // 1. Laser Spotlight Mode: intercept click to force spotlight ring + auto-scroll partner
  if (state.laserEnabled) {
    e.preventDefault();
    e.stopPropagation();
    const selText = (window.getSelection && window.getSelection().toString().trim()) || '';
    const snippet = selText || (e.target.textContent || '').trim().slice(0, 80);
    sendLivePointer({ ...coords, text: snippet, type: 'laser' });
    const anchor = resolveSemanticSelector(coords.selector);
    if (anchor) {
      anchor.classList.add('live-spotlight-ring');
      setTimeout(() => anchor.classList.remove('live-spotlight-ring'), 900);
    }
    return;
  }

  // 1b. Normal click while live: emit subtle Google Docs click ripple over P2P (zero interference with app!)
  sendP2P('click', {
    by: state.role,
    xPct: Number(coords.xPct.toFixed(3)),
    yPct: Number(coords.yPct.toFixed(3)),
    selector: coords.selector,
    relX: typeof coords.relX === 'number' ? Number(coords.relX.toFixed(3)) : null,
    relY: typeof coords.relY === 'number' ? Number(coords.relY.toFixed(3)) : null,
    hash: location.hash || '#home',
    ts: Date.now(),
  });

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
  if (e.key === 'Escape') {
    if (state.laserEnabled) {
      state.laserEnabled = false;
      document.body.classList.remove('live-laser-active');
      renderDock();
    }
    removeCommentFab();
  }
  // Google Docs shortcut: Ctrl+Alt+M opens Pinned Comment composer
  if ((e.ctrlKey || e.metaKey) && e.altKey && String(e.key || '').toLowerCase() === 'm') {
    e.preventDefault();
    const target = pendingCommentTarget;
    removeCommentFab();
    openCommentComposer(target);
  }
}

// Always-on Google Docs live collaborator cursor over P2P (zero toggle required!)
function onPanelPointerMove(e) {
  if (!state.active || !isP2POpen()) return;
  const now = Date.now();
  if (now - state.lastHoverEmitTs < 33) return;
  const panel = document.getElementById('panel');
  if (!panel || !panel.contains(e.target)) return;
  state.lastHoverEmitTs = now;
  const coords = computeEventPointerCoords(e, panel);
  sendLivePointer({ ...coords, type: 'move' });
}

// Smart auto-unfollow: if Instructor scrolls manually with wheel/touch, pause Follow gracefully instead of fighting scroll
function onUserManualScroll() {
  if (!state.active || state.role !== 'teacher' || !state.followEnabled || state.isApplyingRemoteNav) return;
  state.followEnabled = false;
  state.followAutoPaused = true;
  updatePresenceAvatar();
  renderDock();
}

function onWindowResize() {
  if (state.remoteSelection) renderRemoteSelection(state.remoteSelection);
}

function onPanelInput(e) {
  if (!state.active || state.role !== 'student') return;
  const panel = document.getElementById('panel');
  const t = e.target;
  if (!panel || !panel.contains(t)) return;
  if (t.closest && t.closest('.live-comment-thread')) return;
  const tag = (t.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return;
  if (t.type === 'password' || t.type === 'checkbox' || t.type === 'radio') return;

  const val = t.value || '';
  const selector = getInputSelector(t);
  const label = t.getAttribute('aria-label') || t.placeholder || 'Typing answer';
  const interval = isP2POpen() ? 35 : 140;
  const now = Date.now();
  const elapsed = now - state.lastWorkEmitTs;

  if (state.typingTimer) { clearTimeout(state.typingTimer); state.typingTimer = null; }
  if (elapsed >= interval) {
    state.lastWorkEmitTs = now;
    publishLiveWork({ fieldKey: selector, fieldType: 'text', label, value: val });
  } else {
    state.typingTimer = setTimeout(() => {
      state.typingTimer = null;
      state.lastWorkEmitTs = Date.now();
      publishLiveWork({ fieldKey: selector, fieldType: 'text', label, value: t.value || '' });
    }, interval - elapsed);
  }
}

function emitScrollSync() {
  if (!state.active || state.role !== 'student' || state.isApplyingRemoteNav) return;
  const routeInfo = ctx.getRouteSummary();
  const now = Date.now();
  const scrollPct = getScrollPct();
  state.lastRouteTs = now;

  if (sendP2P('scroll', { hash: routeInfo.hash || '#home', label: routeInfo.label || 'Home', scrollPct, ts: now })) {
    return; // Direct P2P: ~20ms latency, 0 Firestore writes!
  }
  if (!isFirestoreReady()) return;
  const { doc, setDoc } = ctx.firestoreModules;
  setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
    route: {
      hash: routeInfo.hash || '#home',
      label: routeInfo.label || 'Home',
      scrollPct,
      updatedBy: 'student',
      forcePull: false,
      ts: now,
    },
  }, { merge: true }).catch(() => {});
}

function onWindowScroll() {
  if (!state.active || state.role !== 'student' || state.isApplyingRemoteNav) return;
  const interval = isP2POpen() ? 35 : 150;
  const now = Date.now();
  const elapsed = now - state.lastScrollEmitTs;

  if (state.scrollTimer) { clearTimeout(state.scrollTimer); state.scrollTimer = null; }
  if (elapsed >= interval) {
    state.lastScrollEmitTs = now;
    emitScrollSync();
  } else {
    state.scrollTimer = setTimeout(() => {
      state.scrollTimer = null;
      state.lastScrollEmitTs = Date.now();
      emitScrollSync();
    }, interval - elapsed);
  }
}

function onBeforeUnload() {
  if (state.active && state.role === 'student' && isFirestoreReady()) {
    try {
      const { doc, setDoc, serverTimestamp } = ctx.firestoreModules;
      setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), { status: 'ended', rtcOffer: null, rtcAnswer: null, updatedAt: serverTimestamp() }, { merge: true });
    } catch (e) {}
  }
}

function bindLiveDomListeners() {
  if (state.listenersBound) return;
  state.listenersBound = true;
  document.addEventListener('click', onPanelClick, true);
  document.addEventListener('pointermove', onPanelPointerMove, { passive: true });
  document.addEventListener('selectionchange', onLiveSelectionChange);
  document.addEventListener('input', onPanelInput, true);
  document.addEventListener('keydown', onLiveKeydown);
  window.addEventListener('scroll', onWindowScroll, { passive: true });
  window.addEventListener('wheel', onUserManualScroll, { passive: true });
  window.addEventListener('touchmove', onUserManualScroll, { passive: true });
  window.addEventListener('resize', onWindowResize, { passive: true });
  window.addEventListener('beforeunload', onBeforeUnload);
}

function unbindLiveDomListeners() {
  if (!state.listenersBound) return;
  state.listenersBound = false;
  document.removeEventListener('click', onPanelClick, true);
  document.removeEventListener('pointermove', onPanelPointerMove);
  document.removeEventListener('selectionchange', onLiveSelectionChange);
  document.removeEventListener('input', onPanelInput, true);
  document.removeEventListener('keydown', onLiveKeydown);
  window.removeEventListener('scroll', onWindowScroll);
  window.removeEventListener('wheel', onUserManualScroll);
  window.removeEventListener('touchmove', onUserManualScroll);
  window.removeEventListener('resize', onWindowResize);
  window.removeEventListener('beforeunload', onBeforeUnload);
  if (state.typingTimer) { clearTimeout(state.typingTimer); state.typingTimer = null; }
  if (state.scrollTimer) { clearTimeout(state.scrollTimer); state.scrollTimer = null; }
  if (state.selTimer) { clearTimeout(state.selTimer); state.selTimer = null; }
  if (state.remoteNavTimer) { clearTimeout(state.remoteNavTimer); state.remoteNavTimer = null; }
  state.isApplyingRemoteNav = false;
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

  // 1. Instant delivery over P2P (~20ms) + immediate optimistic local render
  sendP2P('chat', msg);
  if (state.sessionData) {
    state.sessionData.messages = [...existing, msg].slice(-40);
    renderDock();
  }

  // 2. Persist to Firestore in background for history & reconnects
  const { doc, setDoc, arrayUnion } = ctx.firestoreModules;
  const useAtomicAppend = typeof arrayUnion === 'function' && existing.length < 40;
  try {
    await setDoc(doc(ctx.fbDb, 'live_sessions', state.sessionUid), {
      messages: useAtomicAppend ? arrayUnion(msg) : [...existing, msg].slice(-40),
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
  state.lastDockKey = '';
}

function renderDock(force = false) {
  if (!state.active) {
    removeDock();
    return;
  }
  const data = state.sessionData || {};
  const msgs = Array.isArray(data.messages) ? data.messages : [];
  const allComments = Array.isArray(data.comments) ? data.comments : [];
  const openComments = allComments.filter(c => c && !c.resolved);
  const lastMsgId = msgs.length ? (msgs[msgs.length - 1]?.id || '') : '';
  const commentKey = openComments.map(c => `${c.id}:${(c.replies || []).length}`).join(',');
  const workKey = state.role === 'teacher' && state.activeTab === 'controls' && !state.dockMinimized
    ? `${data.liveWork?.label || ''}:${data.liveWork?.value || ''}`
    : '';
  const dockKey = [
    state.dockMinimized ? '1' : '0',
    state.activeTab,
    state.laserEnabled ? '1' : '0',
    state.followEnabled ? '1' : '0',
    state.followAutoPaused ? '1' : '0',
    state.p2pConnected ? '1' : '0',
    data.status || '',
    data.teacherUid || '',
    data.teacherName || '',
    data.studentName || '',
    state.role === 'teacher' ? (data.route?.label || '') : '',
    workKey,
    msgs.length,
    lastMsgId,
    commentKey,
    state.unreadCount,
  ].join('|');

  // Skip full innerHTML rebuild on scroll/pointer snapshots where Dock UI has zero visible change!
  if (!force && dockEl && dockKey === state.lastDockKey) return;
  state.lastDockKey = dockKey;

  if (!dockEl) {
    dockEl = document.createElement('aside');
    dockEl.className = 'live-dock';
    dockEl.setAttribute('aria-label', 'Live Study Session');
    document.body.appendChild(dockEl);
  }

  const isWaiting = (state.role === 'student' && data.status === 'open') || (state.role === 'teacher' && data.status === 'requested');
  const partnerName = state.role === 'student'
    ? (data.teacherName || 'Waiting for instructor...')
    : (data.studentName || 'Student');
  const statusLabel = state.role === 'teacher' && data.status === 'requested'
    ? 'Pending acceptance'
    : (data.status === 'active' ? (state.p2pConnected ? 'Direct P2P' : 'Connected') : 'Room open');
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
      renderDock(true);
    });
    return;
  }

  dockEl.classList.remove('is-minimized');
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

    ${state.role === 'teacher' && state.followAutoPaused ? `
      <button type="button" class="live-resume-bar" id="live-btn-resume-follow">
        ${SVG.follow}<span>Follow paused — click to resume ${ctx.esc(partnerName)}</span>
      </button>
    ` : ''}

    <div class="live-dock-tabs" role="group" aria-label="Live panel views">
      <button type="button" class="live-tab-btn ${state.activeTab === 'controls' ? 'is-active' : ''}" data-live-tab="controls" aria-pressed="${state.activeTab === 'controls'}">
        ${SVG.pointer}<span>Tools</span>
      </button>
      <button type="button" class="live-tab-btn ${state.activeTab === 'notes' ? 'is-active' : ''}" data-live-tab="notes" aria-pressed="${state.activeTab === 'notes'}">
        ${SVG.comment}<span>Notes</span>${openComments.length > 0 ? `<span class="live-count-pill">${openComments.length}</span>` : ''}
      </button>
      <button type="button" class="live-tab-btn ${state.activeTab === 'chat' ? 'is-active' : ''}" data-live-tab="chat" aria-pressed="${state.activeTab === 'chat'}">
        ${SVG.chat}<span>Chat</span>${state.unreadCount > 0 ? `<span class="live-unread-badge">${state.unreadCount}</span>` : ''}
      </button>
    </div>

    ${state.activeTab === 'controls' ? `
      <div class="live-dock-body">
        <div class="live-tool-grid">
          <button type="button" class="live-tool-btn ${state.laserEnabled ? 'is-on' : ''}" id="live-btn-laser" aria-pressed="${state.laserEnabled}">
            ${SVG.pointer}<span>${state.laserEnabled ? 'Spotlight: ON' : 'Spotlight'}</span>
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
          <button type="button" class="live-tool-btn" id="live-btn-add-comment" title="Shortcut: Ctrl+Alt+M">
            ${SVG.comment}<span>Add Comment</span>
          </button>
        </div>

        ${state.laserEnabled ? `
          <div class="live-tip-box">Spotlight active — click any question or word to jump &amp; highlight it for your partner. Press Esc to exit.</div>
        ` : `
          <div class="live-presence-hint">Live cursors &amp; text selection sync automatically. Highlight any text to pin a comment.</div>
        `}

        ${state.role === 'teacher' && work && work.value ? `
          <div class="live-work-box">
            <div class="live-work-head">Live Answer · ${ctx.esc(work.label || 'Input')}</div>
            <div class="live-work-val">${ctx.esc(work.value)}</div>
          </div>
        ` : ''}
      </div>
    ` : state.activeTab === 'notes' ? `
      <div class="live-dock-body live-chat-body">
        <div class="live-notes-list">
          ${openComments.length === 0 ? `
            <div class="live-chat-empty">No pinned comments yet. Highlight any sentence on the page and click <strong>Add Comment</strong> (or press Ctrl+Alt+M).</div>
          ` : openComments.map(c => `
            <div class="live-note-item">
              <div class="live-note-top">
                <span class="live-note-who">${ctx.esc(c.name || (c.by === 'teacher' ? 'Instructor' : 'Student'))}</span>
                <button type="button" class="live-note-res" data-dock-resolve="${ctx.esc(c.id)}" title="Resolve">${SVG.check}<span>Resolve</span></button>
              </div>
              ${c.quote ? `<div class="live-note-quote">"${ctx.esc(c.quote)}"</div>` : ''}
              <div class="live-note-text">${ctx.esc(c.text)}</div>
              <div class="live-note-foot">
                <button type="button" class="live-msg-jump" data-jump-hash="${ctx.esc(c.hash || '#home')}" data-jump-sel="${ctx.esc(c.selector || '')}">Jump to: ${ctx.esc(c.label || c.hash || 'Page')}</button>
                ${(c.replies || []).length ? `<span class="live-note-rep-cnt">${c.replies.length} ${(c.replies || []).length === 1 ? 'reply' : 'replies'}</span>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
        <button type="button" class="btn primary" id="live-btn-new-note" style="width:100%;padding:7px 10px;font-size:12.5px">New Comment on Current Page</button>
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
  dockEl.querySelector('#live-btn-resume-follow')?.addEventListener('click', () => {
    state.followEnabled = true;
    state.followAutoPaused = false;
    updatePresenceAvatar();
    if (state.sessionData?.route?.hash) applyRemoteRoute(state.sessionData.route);
    renderDock();
  });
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
    state.followAutoPaused = false;
    updatePresenceAvatar();
    if (state.followEnabled && state.sessionData?.route?.hash) {
      applyRemoteRoute(state.sessionData.route);
    }
    renderDock();
  });
  dockEl.querySelector('#live-btn-copy')?.addEventListener('click', copyInviteLink);
  dockEl.querySelector('#live-btn-bring')?.addEventListener('click', bringPartnerHere);

  const addCommentBtn = dockEl.querySelector('#live-btn-add-comment');
  addCommentBtn?.addEventListener('mousedown', (e) => e.preventDefault());
  addCommentBtn?.addEventListener('click', () => {
    const sel = window.getSelection ? window.getSelection() : null;
    const text = sel ? sel.toString().trim() : '';
    const anchorEl = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : null;
    const selector = anchorEl ? getSemanticSelector(anchorEl) : '';
    const r = ctx.getRouteSummary();
    openCommentComposer({ selector, text: text.slice(0, 140), hash: r.hash || '#home', label: r.label || 'Current Page' });
  });
  dockEl.querySelector('#live-btn-new-note')?.addEventListener('click', () => {
    const r = ctx.getRouteSummary();
    openCommentComposer({ selector: '', text: '', hash: r.hash || '#home', label: r.label || 'Current Page' });
  });
  dockEl.querySelectorAll('[data-dock-resolve]').forEach(b => {
    b.addEventListener('click', () => resolveInlineComment(b.dataset.dockResolve));
  });

  const chatList = dockEl.querySelector('#live-chat-list');
  if (chatList) chatList.scrollTop = chatList.scrollHeight;

  dockEl.querySelectorAll('[data-jump-hash]').forEach(b => {
    b.addEventListener('click', () => {
      const h = b.dataset.jumpHash;
      const sel = b.dataset.jumpSel || '';
      if (!h || /^#?live\//i.test(h)) return;
      const inEtsExam = document.body.classList.contains('ets-focus-mode') || Boolean(document.querySelector('.cbt-room[open]'));
      if (inEtsExam && location.hash !== h) {
        ctx.showToast('Exit your active ETS exam first before jumping to a pinned link.');
        return;
      }
      ctx.navigateHash(h);
      if (sel) {
        setTimeout(() => {
          const el = resolveSemanticSelector(sel);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('live-spotlight-ring');
            setTimeout(() => el.classList.remove('live-spotlight-ring'), 2000);
          }
        }, 160);
      }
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
