// ─── API & config ──────────────────────────────────────────────────────────
const API_BASE = '';

async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
  });
  const data = res.ok ? await res.json().catch(() => ({})) : null;
  if (!res.ok) throw new Error(data?.error || res.statusText);
  return data;
}

async function uploadAddressListFile(file) {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${API_BASE}/api/address-lists/upload`, { method: 'POST', body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

async function loadAddressLists() {
  const sel = document.getElementById('addressListSelect');
  if (!sel) return;
  try {
    const { files } = await api('/api/address-lists');
    const cur = sel.value;
    sel.innerHTML = '<option value="">— No file — use Option 2 and/or Guests tab</option>';
    (files || []).forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.filename;
      opt.textContent = `${f.filename} (${f.emailCount} addresses)`;
      sel.appendChild(opt);
    });
    if (cur && [...sel.options].some((o) => o.value === cur)) sel.value = cur;
  } catch (e) {
    console.warn('Could not load address lists', e);
  }
}

// ─── State ────────────────────────────────────────────────────────────────
/** Empty “new invitation” state — used when not editing an existing event (URL has no event id). */
function freshHostState() {
  return {
    eventTitle: '',
    hostName: '',
    location: '',
    notificationEmail: '',
    message: '',
    selectedBackground: 'confetti',
    selectedTemplate: 'birthday',
    sessions: [{ label: 'Session 1', datetime: '' }],
    guests: [],
    photos: [],
  };
}

const backgrounds = [
  { id: 'confetti', label: 'Confetti', gradient: 'linear-gradient(135deg, #667eea 0%, #f093fb 50%, #f5576c 100%)' },
  { id: 'balloons', label: 'Balloons', gradient: 'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)' },
  { id: 'stars', label: 'Stars', gradient: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)' },
  { id: 'bubbles', label: 'Bubbles', gradient: 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)' },
  { id: 'petals', label: 'Petals', gradient: 'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)' },
  { id: 'geometric', label: 'Geometric', gradient: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)' },
  { id: 'sunset', label: 'Sunset', gradient: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)' },
  { id: 'minimal', label: 'Minimal', gradient: 'linear-gradient(135deg, #e0c3fc 0%, #8ec5fc 100%)' },
  { id: 'darknight', label: 'Dark Night', gradient: 'linear-gradient(135deg, #0c0c1e 0%, #1a1a3e 100%)' },
];

const templates = [
  { id: 'birthday', title: 'Birthday bash', icon: '🎂', bg: '#e8d5f2', desc: "Join me for a night of music, cake, and laughter. It wouldn't be the same without you! Dress to impress..." },
  { id: 'garden', title: 'Garden party', icon: '🌿', bg: '#d4edda', desc: "You're invited to an afternoon in the garden. Think florals, lemonade, and sunshine..." },
  { id: 'summer', title: 'Summer vibes', icon: '☀️', bg: '#ffe4c4', desc: "Sun, cocktails, and great company. Come celebrate summer with us..." },
  { id: 'glamour', title: 'Glamour night', icon: '✨', bg: '#fce4ec', desc: "Get glam and join us for an unforgettable evening of music, dancing, and sparkle..." },
  { id: 'house', title: 'House party', icon: '🎵', bg: '#e3f2fd', desc: "Bring good energy. We've got the playlist, the drinks, and the vibes..." },
  { id: 'casual', title: 'Casual hangout', icon: '🍕', bg: '#fff8e1', desc: "No fuss, just fun. Come as you are — pizza, games, and your favorite people..." },
];

const templateMessages = {
  birthday: "Join me for a night of music, cake, and laughter. It wouldn't be the same without you! Dress to impress 🎉",
  garden: "You're invited to an afternoon in the garden. Think florals, lemonade, and sunshine. Can't wait to see you! 🌿",
  summer: "Sun, cocktails, and great company. Come celebrate summer with us — it's going to be a good time! ☀️",
  glamour: "Get glam and join us for an unforgettable evening of music, dancing, and sparkle. Dress code: fabulous ✨",
  house: "Bring good energy. We've got the playlist, the drinks, and the vibes. See you there! 🎵",
  casual: "No fuss, just fun. Come as you are — pizza, games, and your favorite people. Let's hang! 🍕",
};

let state = freshHostState();
let eventId = null;
/** When guest has no token, which RSVP option they chose before opening the email modal */
let guestPendingRsvpResponse = null;

function hideGuestEmailModal() {
  const el = document.getElementById('guestEmailModal');
  if (el) {
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
  }
}

function showGuestEmailModal() {
  const el = document.getElementById('guestEmailModal');
  if (el) {
    el.classList.remove('hidden');
    el.setAttribute('aria-hidden', 'false');
  }
}

function hideGuestThankYouModal() {
  const el = document.getElementById('guestThankYouModal');
  if (el) {
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
  }
}

function showGuestThankYouModal() {
  const el = document.getElementById('guestThankYouModal');
  if (el) {
    el.classList.remove('hidden');
    el.setAttribute('aria-hidden', 'false');
  }
}

function hideHostSuccessModal() {
  const el = document.getElementById('hostSuccessModal');
  if (el) {
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
  }
  document.removeEventListener('keydown', onHostSuccessModalKeydown);
}

function onHostSuccessModalKeydown(e) {
  if (e.key === 'Escape') hideHostSuccessModal();
}

function showHostSuccessModal(message) {
  const msgEl = document.getElementById('hostSuccessModalMessage');
  if (msgEl && message) msgEl.textContent = message;
  const el = document.getElementById('hostSuccessModal');
  if (el) {
    el.classList.remove('hidden');
    el.setAttribute('aria-hidden', 'false');
    document.getElementById('hostSuccessModalShareBtn')?.focus();
    document.addEventListener('keydown', onHostSuccessModalKeydown);
  }
}

async function finalizeGuestRsvpSuccess(gid, response) {
  guestPendingRsvpResponse = null;
  hideGuestEmailModal();
  if (response === 'yes') createConfetti();
  await initGuestView();
  showGuestThankYouModal();
}

// ─── Routing ──────────────────────────────────────────────────────────────
function getGuestEventId() {
  const m = window.location.pathname.match(/^\/e\/([a-zA-Z0-9-]+)/);
  if (m) return m[1];
  // Allow /events/:id?token=… or ?email=… if someone shares the wrong path
  const m2 = window.location.pathname.match(/^\/events\/([a-zA-Z0-9-]+)/);
  const q = new URLSearchParams(window.location.search);
  if (m2 && (q.get('token') || q.get('email'))) return m2[1];
  return null;
}

function getHostEventId() {
  const m = window.location.pathname.match(/^\/events\/([a-zA-Z0-9-]+)/);
  if (m) {
    const q = new URLSearchParams(window.location.search);
    if (q.get('token') || q.get('email')) return null;
    return m[1];
  }
  return new URLSearchParams(window.location.search).get('event') || null;
}

function isGuestView() {
  return !!getGuestEventId();
}

function getShareBaseUrl() {
  return `${window.location.origin}`;
}

// ─── Views ─────────────────────────────────────────────────────────────────
function showGuestView() {
  document.body.classList.add('guest-route');
  document.body.classList.remove('host-route');
  document.getElementById('guestView').classList.remove('hidden');
  document.getElementById('hostView').classList.add('hidden');
  initGuestView();
}

function showHostView() {
  document.body.classList.remove('guest-route');
  document.body.classList.add('host-route');
  document.getElementById('guestView').classList.add('hidden');
  document.getElementById('hostView').classList.remove('hidden');
  initHostView();
}

// ─── Guest view ────────────────────────────────────────────────────────────
async function initGuestView() {
  const gid = getGuestEventId();
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  const email = params.get('email');

  const loadingEl = document.getElementById('guestLoading');
  const errorEl = document.getElementById('guestError');
  const previewEl = document.getElementById('invitationPreview');

  loadingEl.classList.remove('hidden');
  errorEl.classList.add('hidden');
  previewEl.style.opacity = '0.5';

  try {
    const event = await api(`/api/events/${gid}`);
    Object.assign(state, event);
  } catch (err) {
    loadingEl.classList.add('hidden');
    errorEl.classList.remove('hidden');
    errorEl.textContent = err.message || 'Could not load invitation.';
    previewEl.style.opacity = '1';
    return;
  }

  loadingEl.classList.add('hidden');
  previewEl.style.opacity = '1';

  hideGuestEmailModal();

  // Apply event's chosen background so recipient sees full embedded invite
  const wrap = document.getElementById('guestInviteWrap');
  const bg = backgrounds.find((b) => b.id === (state.selectedBackground || 'confetti'));
  if (wrap && bg) {
    wrap.style.background = bg.gradient;
    wrap.style.backgroundAttachment = 'scroll';
  }

  document.getElementById('guestEventTitle').textContent = state.eventTitle;
  document.getElementById('guestMessage').textContent = state.message;

  const detailsEl = document.getElementById('guestDetails');
  const sessionRows = (state.sessions || [])
    .map((s) => `
      <div class="detail-row">
        <span class="detail-label">${s.label}</span>
        <span class="detail-value">${s.datetime}</span>
      </div>
    `)
    .join('');
  detailsEl.innerHTML =
    sessionRows +
    `
    <div class="detail-row">
      <span class="detail-label">Host</span>
      <span class="detail-value">${state.hostName}</span>
    </div>
    <div class="detail-row">
      <span class="detail-label">Where</span>
      <span class="detail-value">${state.location}</span>
    </div>
  `;

  const yesGuests = (state.guests || []).filter((g) => g.response === 'yes');
  const yesCount = yesGuests.length;
  const countRow = document.getElementById('guestCountRow');
  const countText = document.getElementById('guestCountText');
  const whosComingEl = document.getElementById('whos-coming');
  const whosComingList = document.getElementById('whosComingList');
  if (yesCount > 0) {
    countText.textContent = yesCount === 1 ? '1 guest attending.' : `${yesCount} guests attending.`;
    countRow.classList.remove('hidden');
    whosComingList.innerHTML = yesGuests
      .map((g) => `<li>${(g.name || '').trim() || g.email || 'A guest'}</li>`)
      .join('');
    whosComingEl.classList.remove('hidden');
  } else {
    countRow.classList.add('hidden');
    whosComingEl.classList.add('hidden');
  }

  const guests = state.guests || [];
  const me = token ? guests.find((g) => g.token === token) : email ? guests.find((g) => g.email === email) : null;

  const rsvpBtns = document.querySelectorAll('#guestView .rsvp-btn');
  const responseEl = document.getElementById('guestResponseMessage');
  const emojiEl = document.getElementById('guestResponseEmoji');
  const textEl = document.getElementById('guestResponseText');
  const changeHint = document.getElementById('guestRsvpChangeHint');

  const myResponse = me ? me.response : null;
  const canRsvp = !!me;

  if (changeHint) changeHint.classList.add('hidden');

  if (myResponse) {
    hideGuestEmailModal();
    document.getElementById('guestNameOptional').classList.add('hidden');
    if (changeHint) changeHint.classList.remove('hidden');
    responseEl.classList.remove('hidden');
    responseEl.classList.remove('decline', 'maybe');
    if (myResponse === 'yes') {
      emojiEl.textContent = '🎉';
      textEl.textContent = "Wonderful! We can't wait to see you.";
    } else if (myResponse === 'maybe') {
      responseEl.classList.add('maybe');
      emojiEl.textContent = '🤔';
      textEl.textContent = "No worries — we'll save you a spot!";
    } else {
      responseEl.classList.add('decline');
      emojiEl.textContent = '💐';
      textEl.textContent = "We'll miss you! Hope to see you next time.";
    }
    rsvpBtns.forEach((btn) => {
      btn.disabled = false;
      btn.onclick = async () => {
        hideGuestThankYouModal();
        const response = btn.dataset.response;
        try {
          await api(`/api/events/${gid}/rsvp`, {
            method: 'POST',
            body: JSON.stringify({ response, token, email, baseUrl: getShareBaseUrl() }),
          });
          await finalizeGuestRsvpSuccess(gid, response);
        } catch (err) {
          alert(err.message || 'RSVP failed. Please try again.');
        }
      };
    });
  } else if (canRsvp) {
    responseEl.classList.add('hidden');
    document.getElementById('guestNameOptional').classList.remove('hidden');
    rsvpBtns.forEach((btn) => {
      btn.disabled = false;
      btn.onclick = async () => {
        hideGuestThankYouModal();
        const response = btn.dataset.response;
        const nameEl = document.getElementById('guestRsvpNameOptional');
        const name = nameEl ? (nameEl.value || '').trim() : '';
        try {
          await api(`/api/events/${gid}/rsvp`, {
            method: 'POST',
            body: JSON.stringify({ response, token, email, name, baseUrl: getShareBaseUrl() }),
          });
          await finalizeGuestRsvpSuccess(gid, response);
        } catch (err) {
          alert(err.message || 'RSVP failed. Please try again.');
        }
      };
    });
  } else {
    responseEl.classList.add('hidden');
    document.getElementById('guestNameOptional').classList.add('hidden');
    const inputEl = document.getElementById('guestRsvpEmailInput');
    const confirmBtn = document.getElementById('guestRsvpConfirmBtn');
    const cancelBtn = document.getElementById('guestRsvpCancelBtn');

    const showCapture = () => {
      showGuestEmailModal();
      inputEl.value = email || inputEl.value || '';
      inputEl.focus();
    };

    const hideCapture = () => {
      hideGuestEmailModal();
      guestPendingRsvpResponse = null;
    };

    cancelBtn.onclick = () => hideCapture();

    rsvpBtns.forEach((btn) => {
      btn.disabled = false;
      btn.onclick = () => {
        hideGuestThankYouModal();
        guestPendingRsvpResponse = btn.dataset.response;
        showCapture();
      };
    });

    confirmBtn.onclick = async () => {
      const enteredEmail = (inputEl.value || '').trim().toLowerCase();
      const nameInput = document.getElementById('guestRsvpNameInput');
      const enteredName = nameInput ? (nameInput.value || '').trim() : '';
      if (!enteredEmail) {
        alert('Please enter your email to RSVP.');
        return;
      }
      if (!guestPendingRsvpResponse) {
        alert('Choose an RSVP option first.');
        return;
      }

      try {
        await api(`/api/events/${gid}/rsvp`, {
          method: 'POST',
          body: JSON.stringify({
            response: guestPendingRsvpResponse,
            token,
            email: enteredEmail,
            name: enteredName,
            baseUrl: getShareBaseUrl(),
          }),
        });
        await finalizeGuestRsvpSuccess(gid, guestPendingRsvpResponse);
      } catch (err) {
        alert(err.message || 'RSVP failed. Please check your email and try again.');
      }
    };
  }
}

// ─── Host view ─────────────────────────────────────────────────────────────
async function initHostView() {
  eventId = getHostEventId();

  if (eventId) {
    try {
      const event = await api(`/api/events/${eventId}`);
      Object.assign(state, event);
    } catch (err) {
      console.warn('Could not load event', err);
      eventId = null;
    }
  }

  if (!eventId) {
    state = freshHostState();
    const path = window.location.pathname;
    const qs = new URLSearchParams(window.location.search);
    if (path.startsWith('/events/') || qs.has('event')) {
      history.replaceState(null, '', '/');
    }
  }

  document.getElementById('createEventBtn').classList.toggle('hidden', !!eventId);
  document.getElementById('saveEventBtn').classList.toggle('hidden', !eventId);

  syncFormFromState();
  renderBackgrounds();
  renderTemplates();
  renderSessions();
  renderGuests();
  renderPhotos();
  setupShareLink();
  bindEvents();
}

function syncFormFromState() {
  document.getElementById('eventTitle').value = state.eventTitle ?? '';
  document.getElementById('hostName').value = state.hostName ?? '';
  document.getElementById('location').value = state.location ?? '';
  document.getElementById('notificationEmail').value = state.notificationEmail ?? '';
  document.getElementById('messageInput').value = state.message ?? '';
  document.getElementById('appEventTitle').textContent = eventId ? state.eventTitle || 'Untitled event' : 'Create your invitation';
}

async function syncStateFromForm() {
  state.eventTitle = document.getElementById('eventTitle').value.trim();
  state.hostName = document.getElementById('hostName').value.trim();
  state.location = document.getElementById('location').value.trim();
  state.notificationEmail = document.getElementById('notificationEmail').value.trim();
  state.message = document.getElementById('messageInput').value;
  document.getElementById('appEventTitle').textContent = eventId ? state.eventTitle || 'Untitled event' : 'Create your invitation';

  if (eventId) {
    try {
      await api(`/api/events/${eventId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          eventTitle: state.eventTitle,
          hostName: state.hostName,
          location: state.location,
          notificationEmail: state.notificationEmail,
          message: state.message,
          sessions: state.sessions,
        }),
      });
    } catch (err) {
      console.warn('Save failed', err);
    }
  }
}

function renderBackgrounds() {
  const grid = document.getElementById('backgroundGrid');
  grid.innerHTML = backgrounds
    .map(
      (bg) => `
    <div class="bg-option ${state.selectedBackground === bg.id ? 'selected' : ''}" 
         data-id="${bg.id}" 
         style="background: ${bg.gradient}">
      <span class="bg-label">${bg.label}</span>
    </div>
  `
    )
    .join('');

  grid.querySelectorAll('.bg-option').forEach((el) => {
    el.onclick = () => {
      state.selectedBackground = el.dataset.id;
      if (eventId) api(`/api/events/${eventId}`, { method: 'PATCH', body: JSON.stringify({ selectedBackground: state.selectedBackground }) }).catch(() => {});
      renderBackgrounds();
    };
  });
}

function renderTemplates() {
  const grid = document.getElementById('templateGrid');
  grid.innerHTML = templates
    .map(
      (t) => `
    <div class="template-card ${state.selectedTemplate === t.id ? 'selected' : ''}" 
         data-id="${t.id}" 
         style="background: ${t.bg}; color: #333;">
      <span class="template-icon">${t.icon}</span>
      <div class="template-title">${t.title}</div>
      <p class="template-desc">${t.desc}</p>
    </div>
  `
    )
    .join('');

  grid.querySelectorAll('.template-card').forEach((el) => {
    el.onclick = () => {
      state.selectedTemplate = el.dataset.id;
      state.message = templateMessages[el.dataset.id] || state.message;
      document.getElementById('messageInput').value = state.message;
      if (eventId) api(`/api/events/${eventId}`, { method: 'PATCH', body: JSON.stringify({ selectedTemplate: state.selectedTemplate, message: state.message }) }).catch(() => {});
      renderTemplates();
    };
  });
}

function renderSessions() {
  const container = document.getElementById('sessionsContainer');
  const sessions = state.sessions || [{ label: 'Session 1', datetime: '' }];
  container.innerHTML = sessions
    .map(
      (s, i) => `
    <div class="session-row" data-idx="${i}">
      <input type="text" class="session-label" placeholder="Label" value="${(s.label || '').replace(/"/g, '&quot;')}">
      <input type="text" class="session-date" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="dd/mm/yyyy" title="Date only: dd/mm/yyyy" aria-label="Date dd/mm/yyyy" value="${(s.datetime || '').replace(/"/g, '&quot;')}">
      ${sessions.length > 1 ? `<button type="button" class="btn-remove-session" data-idx="${i}" aria-label="Remove">×</button>` : ''}
    </div>
  `
    )
    .join('');

  container.querySelectorAll('.session-row').forEach((row) => {
    const idx = parseInt(row.dataset.idx, 10);
    const labelIn = row.querySelector('.session-label');
    const dateIn = row.querySelector('.session-date');

    const persist = debounce(() => {
      state.sessions = state.sessions || [];
      const inputs = row.querySelectorAll('input');
      state.sessions[idx] = {
        label: inputs[0].value.trim() || `Session ${idx + 1}`,
        datetime: inputs[1].value.trim(),
      };
      if (eventId) api(`/api/events/${eventId}`, { method: 'PATCH', body: JSON.stringify({ sessions: state.sessions }) }).catch(() => {});
    }, 300);

    labelIn.oninput = () => persist();

    dateIn.oninput = () => {
      dateIn.setCustomValidity('');
      const next = formatDdMmYyyyInput(dateIn.value);
      if (next !== dateIn.value) dateIn.value = next;
      persist();
    };

    dateIn.onblur = () => {
      const v = dateIn.value.trim();
      if (!v) {
        dateIn.setCustomValidity('');
        return;
      }
      dateIn.setCustomValidity(isValidDdMmYyyy(v) ? '' : 'Enter a valid date as dd/mm/yyyy');
      dateIn.reportValidity();
    };
  });

  container.querySelectorAll('.btn-remove-session').forEach((btn) => {
    btn.onclick = () => {
      const idx = parseInt(btn.dataset.idx, 10);
      if (state.sessions.length > 1) {
        state.sessions.splice(idx, 1);
        if (eventId) api(`/api/events/${eventId}`, { method: 'PATCH', body: JSON.stringify({ sessions: state.sessions }) }).catch(() => {});
        renderSessions();
      }
    };
  });
}

function renderGuests() {
  const filter = document.getElementById('guestFilter').value;
  const guests = state.guests || [];
  let list = [...guests];
  if (filter !== 'all') list = list.filter((g) => (g.response || 'pending') === filter);

  const stats = {
    yes: guests.filter((g) => g.response === 'yes').length,
    maybe: guests.filter((g) => g.response === 'maybe').length,
    no: guests.filter((g) => g.response === 'no').length,
    pending: guests.filter((g) => !g.response || g.response === 'pending').length,
  };

  document.getElementById('guestStats').innerHTML = `
    <div class="guest-stat"><span class="stat-number">${stats.yes}</span> Attending</div>
    <div class="guest-stat"><span class="stat-number">${stats.maybe}</span> Maybe</div>
    <div class="guest-stat"><span class="stat-number">${stats.no}</span> Declined</div>
    <div class="guest-stat"><span class="stat-number">${stats.pending}</span> Pending</div>
  `;

  document.getElementById('guestList').innerHTML =
    list.length === 0
      ? '<li class="guest-item" style="color: var(--color-text-muted);">No guests yet. Add someone above!</li>'
      : list
          .map(
            (g) => `
    <li class="guest-item">
      <span class="guest-email">${g.email}</span>
      <span class="guest-status ${g.response || 'pending'}">${(g.response || 'Pending').charAt(0).toUpperCase() + (g.response || 'pending').slice(1)}</span>
    </li>
  `
          )
          .join('');
}

function renderPhotos() {
  const grid = document.getElementById('photoGrid');
  const photos = state.photos || [];
  grid.innerHTML = photos
    .map(
      (src, i) => `
    <div class="photo-item">
      <img src="${src}" alt="Photo ${i + 1}">
    </div>
  `
    )
    .join('');
}

function setupShareLink() {
  const base = getShareBaseUrl();
  const generalUrl = eventId ? `${base}/e/${eventId}` : `${base}/e/your-event-id`;
  document.getElementById('shareLinkInput').value = generalUrl;
}

function bindEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`panel-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'preview') {
        renderPreview();
        setupPreviewActions();
      }
      if (btn.dataset.tab === 'share') {
        loadAddressLists();
      }
    };
  });

  ['eventTitle', 'hostName', 'location', 'notificationEmail', 'messageInput'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.oninput = debounce(syncStateFromForm, 300);
  });

  document.getElementById('addSessionBtn').onclick = () => {
    state.sessions = state.sessions || [];
    state.sessions.push({ label: `Session ${state.sessions.length + 1}`, datetime: '' });
    if (eventId) api(`/api/events/${eventId}`, { method: 'PATCH', body: JSON.stringify({ sessions: state.sessions }) }).catch(() => {});
    renderSessions();
  };

  document.getElementById('previewInvitationBtn').onclick = () => {
    syncStateFromForm();
    document.querySelector('.tab-btn[data-tab="preview"]').click();
  };

  document.getElementById('closePreviewBtn').onclick = () => {
    document.querySelector('.tab-btn[data-tab="design"]')?.click();
  };

  document.getElementById('createEventBtn').onclick = createEvent;
  document.getElementById('saveEventBtn').onclick = syncStateFromForm;

  document.getElementById('addGuestBtn').onclick = addGuest;
  document.getElementById('guestEmailInput').onkeypress = (e) => {
    if (e.key === 'Enter') addGuest();
  };
  document.getElementById('guestFilter').onchange = renderGuests;

  const zone = document.getElementById('photoUploadZone');
  const input = document.getElementById('photoInput');
  zone.onclick = () => input.click();
  zone.ondragover = (e) => { e.preventDefault(); zone.classList.add('drag-over'); };
  zone.ondragleave = () => zone.classList.remove('drag-over');
  zone.ondrop = (e) => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    handlePhotos(e.dataTransfer.files);
  };
  input.onchange = () => handlePhotos(input.files);

  document.getElementById('copyLinkBtn').onclick = () => {
    const inp = document.getElementById('shareLinkInput');
    inp.select();
    document.execCommand('copy');
    inp.blur();
    const btn = document.getElementById('copyLinkBtn');
    btn.textContent = 'Copied!';
    setTimeout(() => (btn.textContent = 'Copy link'), 2000);
  };

  document.getElementById('sendInvitesBtn').onclick = sendInvites;

  document.getElementById('addressListUploadBtn').onclick = async () => {
    const input = document.getElementById('addressListFileInput');
    const statusEl = document.getElementById('addressListUploadStatus');
    const file = input.files && input.files[0];
    if (!file) {
      alert('Choose a .txt, .csv, or .tsv file first.');
      return;
    }
    statusEl.classList.remove('hidden', 'success', 'failure');
    statusEl.textContent = 'Uploading…';
    try {
      const r = await uploadAddressListFile(file);
      statusEl.classList.add(r.parseError ? 'failure' : 'success');
      statusEl.textContent = r.parseError
        ? `Saved as ${r.filename}, but ${r.parseError}`
        : `Saved ${r.filename} — ${r.emailCount} address(es) found.`;
      input.value = '';
      await loadAddressLists();
      const sel = document.getElementById('addressListSelect');
      if (r.filename) sel.value = r.filename;
    } catch (err) {
      statusEl.classList.add('failure');
      statusEl.textContent = err.message || 'Upload failed';
    }
  };

  document.getElementById('addressListDeleteBtn').onclick = async () => {
    const sel = document.getElementById('addressListSelect');
    const name = sel.value;
    if (!name) {
      alert('Select a list to delete.');
      return;
    }
    if (!confirm(`Delete ${name} from the server?`)) return;
    try {
      await api(`/api/address-lists/${encodeURIComponent(name)}`, { method: 'DELETE' });
      await loadAddressLists();
      document.getElementById('addressListUploadStatus').classList.add('hidden');
    } catch (err) {
      alert(err.message || 'Could not delete file');
    }
  };

  document.querySelectorAll('.btn-social').forEach((btn) => {
    btn.onclick = () => {
      const url = encodeURIComponent(document.getElementById('shareLinkInput').value);
      const text = encodeURIComponent(`You're invited to ${state.eventTitle}!`);
      const platforms = {
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
        twitter: `https://twitter.com/intent/tweet?url=${url}&text=${text}`,
        whatsapp: `https://wa.me/?text=${text}%20${url}`,
        imessage: `sms:?body=${text}%20${url}`,
      };
      window.open(platforms[btn.dataset.platform] || '#', '_blank');
    };
  });

  document.getElementById('headerShareBtn').onclick = () => {
    document.querySelector('.tab-btn[data-tab="share"]').click();
  };
}

async function createEvent() {
  syncStateFromForm();
  try {
    const event = await api('/api/events', {
      method: 'POST',
      body: JSON.stringify(state),
    });
    eventId = event.id;
    state = event;
    history.replaceState(null, '', `/events/${eventId}`);
    document.getElementById('createEventBtn').classList.add('hidden');
    document.getElementById('saveEventBtn').classList.remove('hidden');
    document.getElementById('appEventTitle').textContent = state.eventTitle;
    setupShareLink();
    showHostSuccessModal('Share your link or send invites via email.');
  } catch (err) {
    alert(err.message || 'Could not create event.');
  }
}

async function addGuest() {
  if (!eventId) {
    alert('Create your event first.');
    return;
  }
  const input = document.getElementById('guestEmailInput');
  const email = input.value.trim();
  if (!email) return;
  try {
    const event = await api(`/api/events/${eventId}/guests`, {
      method: 'POST',
      body: JSON.stringify({ emails: [email] }),
    });
    state.guests = event.guests;
    input.value = '';
    renderGuests();
  } catch (err) {
    alert(err.message || 'Could not add guest.');
  }
}

/** Parse comma / newline / semicolon separated addresses from the share textarea. */
function parseShareEmailInput(text) {
  return String(text || '')
    .split(/[\n,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}

async function sendInvites() {
  if (!eventId) {
    alert('Create your event first.');
    return;
  }
  const input = document.getElementById('shareEmailInput');
  const listSelect = document.getElementById('addressListSelect');
  const addressList = listSelect && listSelect.value ? listSelect.value : '';
  const typed = parseShareEmailInput(input.value);
  const guestEmails = (state.guests || []).map((g) => g.email);

  if (!addressList && !typed.length && !guestEmails.length) {
    alert('Use Option 1 (upload a list and select it), Option 2 (type or paste emails), or add guests on the Guests tab.');
    return;
  }

  const toSend = typed.length ? typed : addressList ? [] : guestEmails;
  const btn = document.getElementById('sendInvitesBtn');
  const emailResults = document.getElementById('emailResults');
  btn.disabled = true;
  const prevBtnText = btn.textContent;
  btn.textContent = 'Sending...';
  emailResults.classList.add('hidden');
  try {
    await addGuestsIfNeeded(toSend);
    const payload = { emails: toSend, baseUrl: getShareBaseUrl() };
    if (addressList) payload.addressList = addressList;
    const { sent } = await api(`/api/events/${eventId}/send-invites`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    input.value = '';
    const refreshed = await api(`/api/events/${eventId}`);
    Object.assign(state, refreshed);
    renderGuests();
    const ok = sent.filter((s) => s.success).length;
    emailResults.classList.remove('hidden');
    emailResults.innerHTML = sent
      .map((s) => {
        if (s.success) {
          const preview = s.previewUrl
            ? `<a class="email-url" href="${s.previewUrl}" target="_blank" rel="noreferrer">Preview link</a>`
            : 'Email sent. Check your inbox.';
          return `<div class="email-result success">
            <div><strong>${s.email}</strong></div>
            <div>${preview}</div>
          </div>`;
        }
        return `<div class="email-result failure">
          <div><strong>${s.email}</strong></div>
          <div>${s.error || 'Failed to send'}</div>
        </div>`;
      })
      .join('');
    alert(`Invitations sent to ${ok} guest(s). Check the results panel for preview links (Ethereal) or inbox status (Gmail).`);
  } catch (err) {
    alert(err.message || 'Could not send invites.');
    emailResults.classList.remove('hidden');
    emailResults.innerHTML = `<div class="email-result failure">${escapeHtml(err.message || 'Could not send invites.')}</div>`;
  }
  btn.disabled = false;
  btn.textContent = prevBtnText;
}

async function addGuestsIfNeeded(emails) {
  const existing = (state.guests || []).map((g) => g.email);
  const newEmails = emails.filter((e) => !existing.includes(e));
  if (newEmails.length && eventId) {
    try {
      const event = await api(`/api/events/${eventId}/guests`, {
        method: 'POST',
        body: JSON.stringify({ emails: newEmails }),
      });
      state.guests = event.guests;
    } catch (e) {}
  }
}

function handlePhotos(files) {
  if (!files.length) return;
  state.photos = state.photos || [];
  Array.from(files).forEach((file) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = async () => {
      state.photos.push(reader.result);
      if (eventId) {
        try {
          await api(`/api/events/${eventId}`, { method: 'PATCH', body: JSON.stringify({ photos: state.photos }) });
        } catch (e) {}
      }
      renderPhotos();
    };
    reader.readAsDataURL(file);
  });
}

function setupPreviewActions() {
  const btn = document.getElementById('openAsGuestBtn');
  if (!eventId) {
    btn.disabled = true;
    btn.title = 'Create your event first';
    btn.textContent = 'Create event to open guest view';
    return;
  }
  btn.disabled = false;
  btn.title = 'Open the invitation in a new tab as a guest would see it';
  btn.textContent = 'Open as guest in new tab';
  btn.onclick = async () => {
    await syncStateFromForm();
    window.open(`${getShareBaseUrl()}/e/${eventId}`, '_blank');
  };
}

function renderPreview() {
  syncStateFromForm();
  const frame = document.getElementById('previewFrame');
  const sessions = state.sessions || [];
  const guestUrl = eventId ? `${getShareBaseUrl()}/e/${eventId}` : null;
  frame.innerHTML = `
    <div class="invitation-preview">
      <header class="invitation-header">
        <span class="invitation-label">You're Invited</span>
        <h1 class="event-title">${escapeHtml(state.eventTitle)}</h1>
        <p class="event-tagline">${escapeHtml(state.message)}</p>
      </header>
      <section class="event-details-compact">
        ${sessions.map((s) => `
          <div class="detail-row"><span class="detail-label">${escapeHtml(s.label)}</span><span class="detail-value">${escapeHtml(s.datetime)}</span></div>
        `).join('')}
        <div class="detail-row"><span class="detail-label">Host</span><span class="detail-value">${escapeHtml(state.hostName)}</span></div>
        <div class="detail-row"><span class="detail-label">Where</span><span class="detail-value">${escapeHtml(state.location)}</span></div>
      </section>
      <section class="rsvp-section">
        <h2 class="rsvp-heading">Will you join us?</h2>
        <div class="rsvp-buttons">
          <button class="rsvp-btn rsvp-yes">✨ Yes, I'll be there!</button>
          <button class="rsvp-btn rsvp-maybe">🤔 Maybe</button>
          <button class="rsvp-btn rsvp-no">😢 Regretfully decline</button>
        </div>
        ${guestUrl ? `<p class="preview-hint">Use "Open as guest" above to test RSVP in a new tab.</p>` : '<p class="preview-hint">Create your event to get a shareable link and test the full guest experience.</p>'}
      </section>
    </div>
  `;
}

function createConfetti() {
  const container = document.querySelector('.confetti-container');
  if (!container) return;
  const colors = ['#e8c547', '#3d9970', '#b5546d', '#6b9bd1'];
  for (let i = 0; i < 40; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    el.style.left = `${Math.random() * 100}%`;
    el.style.animationDelay = `${Math.random() * 0.5}s`;
    el.style.animationDuration = `${2 + Math.random() * 2}s`;
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    el.style.borderRadius = Math.random() > 0.5 ? '50%' : '0';
    el.style.width = `${6 + Math.random() * 8}px`;
    el.style.height = `${6 + Math.random() * 8}px`;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s || '';
  return div.innerHTML;
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** Build dd/mm/yyyy from digits only (max 8 digits) for session date input */
function formatDdMmYyyyInput(value) {
  const d = String(value || '')
    .replace(/\D/g, '')
    .slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

function isValidDdMmYyyy(s) {
  const m = String(s)
    .trim()
    .match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return false;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const year = parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(year, month - 1, day);
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
}

// ─── Guest modal chrome (Safari / Chrome) ──────────────────────────────────
document.getElementById('guestThankYouOkBtn')?.addEventListener('click', () => hideGuestThankYouModal());

document.getElementById('guestEmailModal')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    guestPendingRsvpResponse = null;
    hideGuestEmailModal();
  }
});

document.getElementById('hostSuccessModal')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) hideHostSuccessModal();
});

document.getElementById('hostSuccessModalDoneBtn')?.addEventListener('click', () => hideHostSuccessModal());

document.getElementById('hostSuccessModalShareBtn')?.addEventListener('click', () => {
  hideHostSuccessModal();
  document.querySelector('.tab-btn[data-tab="share"]')?.click();
});

// ─── Init ─────────────────────────────────────────────────────────────────
if (isGuestView()) {
  showGuestView();
} else {
  showHostView();
}
