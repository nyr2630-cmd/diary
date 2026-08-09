// ============================================================
// 독서 다이어리 앱 로직
// 데이터는 브라우저 localStorage가 아니라 Firebase(Firestore/Storage)에
// 저장되어, 로그인만 하면 어떤 기기/브라우저에서든 접근할 수 있습니다.
// (view mode / accent color 같은 화면 설정만 localStorage에 저장됩니다)
// ============================================================

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

// ----- 전역 상태 -----
let currentUser = null;
let unsubscribers = [];
let books = [];
let diaries = [];
let ideas = [];
let details = { quotes: [], apply: [], thoughts: [], questions: [] };

let currentScreen = 'home';
let currentFilter = 'all';
let currentAddMode = 'book';
let currentBookStatus = '읽는중';
let currentBookTags = [];
let currentQuoteSource = 'book';
let viewMode = 'list';
let colorTheme = 'red';

// ----- 수정 모드 상태 (null이면 '새로 추가' 모드) -----
let editingBookId = null;
let editingDiaryId = null;
let editingIdeaId = null;
let editingDetailId = { quotes: null, apply: null, thoughts: null, questions: null };

const GOAL_TARGET = 40;

const ACCENT_THEMES = {
  red:    { name: '레드',     base: '#ec3013', mid: '#d12a10', dark: '#b8230a' },
  blue:   { name: '블루',     base: '#2f5fda', mid: '#274ec2', dark: '#1f3fa0' },
  green:  { name: '그린',     base: '#1f7a4d', mid: '#1a6841', dark: '#145333' },
  purple: { name: '퍼플',     base: '#6b3fa0', mid: '#5c3488', dark: '#4a2a6e' },
  amber:  { name: '앰버',     base: '#c97a1f', mid: '#b06b1a', dark: '#8f5714' },
  slate:  { name: '슬레이트', base: '#3a3a38', mid: '#2c2c2a', dark: '#202020' },
};

const REF_META = {
  movie:   { label: '영화 제목',        placeholder: '영화 제목을 입력하세요' },
  article: { label: '기사 제목 · 출처', placeholder: '기사 제목이나 출처를 입력하세요' },
  quote:   { label: '말한 사람',        placeholder: '예: 아인슈타인' },
  other:   { label: '출처',             placeholder: '출처를 입력하세요' },
};

const ICON_EDIT = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--color-neutral-700)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"></path><path d="m15 5 4 4"></path></svg>';
const ICON_TRASH = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--color-danger)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>';

// ============================================================
// 화면 전환
// ============================================================
const SCREEN_NAMES = ['home', 'add', 'diaryList', 'quotesList', 'profile', 'settings', 'ideas', 'apply', 'thoughts', 'questions'];

function goToScreen(name) {
  SCREEN_NAMES.forEach((s) => {
    const el = document.getElementById('screen-' + s);
    if (el) el.style.display = s === name ? 'block' : 'none';
  });
  currentScreen = name;
  const navKey = ['home', 'diaryList', 'add', 'quotesList', 'profile'].includes(name) ? name : 'profile';
  document.querySelectorAll('.nav-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.navkey === navKey));
  const container = document.getElementById('screenContainer');
  if (container) container.scrollTop = 0;

  if (name === 'home') renderBooks();
  if (name === 'diaryList') renderDiaryListScreen();
  if (name === 'quotesList') renderQuotesListScreen();
  if (name === 'profile') renderProfile();
  if (name === 'ideas') renderIdeas();
  if (name === 'apply' || name === 'thoughts' || name === 'questions') updateAllDetailSelects();
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2600);
}

// ============================================================
// 디자인 설정 (강조 색상 / 서재 보기 방식)
// ============================================================
function applyColorTheme(key) {
  const t = ACCENT_THEMES[key] || ACCENT_THEMES.red;
  document.documentElement.style.setProperty('--color-accent', t.base);
  document.documentElement.style.setProperty('--color-accent-600', t.mid);
  document.documentElement.style.setProperty('--color-accent-700', t.dark);
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.setAttribute('content', t.base);
  colorTheme = key;
  localStorage.setItem('accentTheme', key);
  document.querySelectorAll('#colorThemeOptions .color-swatch-btn').forEach((btn) => {
    const active = btn.dataset.theme === key;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-secondary', !active);
  });
  renderBooks();
}

function applyViewMode(key) {
  viewMode = key;
  localStorage.setItem('libraryViewMode', key);
  document.querySelectorAll('#viewModeOptions .view-option-btn').forEach((btn) => {
    const active = btn.dataset.view === key;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-secondary', !active);
  });
  renderBooks();
}

document.querySelectorAll('#colorThemeOptions .color-swatch-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyColorTheme(btn.dataset.theme));
});
document.querySelectorAll('#viewModeOptions .view-option-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyViewMode(btn.dataset.view));
});

// ============================================================
// 인증 (로그인 / 회원가입 / 로그아웃)
// ============================================================
const authScreen = document.getElementById('authScreen');
const appRoot = document.getElementById('app-root');

document.getElementById('showSignup').addEventListener('click', (e) => {
  e.preventDefault();
  document.getElementById('loginPane').style.display = 'none';
  document.getElementById('signupPane').style.display = 'block';
});
document.getElementById('showLogin').addEventListener('click', (e) => {
  e.preventDefault();
  document.getElementById('signupPane').style.display = 'none';
  document.getElementById('loginPane').style.display = 'block';
});

function translateAuthError(err) {
  const map = {
    'auth/invalid-email': '이메일 형식이 올바르지 않습니다.',
    'auth/user-not-found': '등록되지 않은 이메일입니다.',
    'auth/wrong-password': '비밀번호가 일치하지 않습니다.',
    'auth/invalid-credential': '이메일 또는 비밀번호가 올바르지 않습니다.',
    'auth/email-already-in-use': '이미 사용 중인 이메일입니다.',
    'auth/weak-password': '비밀번호는 6자 이상이어야 합니다.',
    'auth/configuration-not-found': 'Firebase 콘솔에서 이메일/비밀번호 로그인을 활성화해주세요.'
  };
  return map[err.code] || ('오류: ' + err.message);
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('authError');
  errEl.textContent = '';
  try {
    await auth.signInWithEmailAndPassword(email, password);
  } catch (err) {
    errEl.textContent = translateAuthError(err);
  }
});

document.getElementById('signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('signupEmail').value;
  const password = document.getElementById('signupPassword').value;
  const errEl = document.getElementById('signupError');
  errEl.textContent = '';
  try {
    await auth.createUserWithEmailAndPassword(email, password);
  } catch (err) {
    errEl.textContent = translateAuthError(err);
  }
});

document.getElementById('logoutBtn').addEventListener('click', () => auth.signOut());

auth.onAuthStateChanged((user) => {
  if (user) {
    currentUser = user;
    authScreen.style.display = 'none';
    appRoot.style.display = 'flex';
    document.getElementById('userEmailLabel').textContent = user.email;
    applyColorTheme(localStorage.getItem('accentTheme') || 'red');
    applyViewMode(localStorage.getItem('libraryViewMode') || 'list');
    startListeners();
    goToScreen('home');
  } else {
    currentUser = null;
    authScreen.style.display = 'flex';
    appRoot.style.display = 'none';
    stopListeners();
  }
});

function stopListeners() {
  unsubscribers.forEach((u) => u());
  unsubscribers = [];
  books = [];
  diaries = [];
  ideas = [];
  details = { quotes: [], apply: [], thoughts: [], questions: [] };
}

function startListeners() {
  stopListeners();
  const uid = currentUser.uid;

  unsubscribers.push(
    db.collection('books').where('ownerUid', '==', uid).onSnapshot((snap) => {
      books = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      if (currentScreen === 'home') renderBooks();
      if (currentScreen === 'profile') renderProfile();
      updateAllDetailSelects();
    }, (err) => console.error('books listener error', err))
  );

  unsubscribers.push(
    db.collection('diaries').where('ownerUid', '==', uid).onSnapshot((snap) => {
      diaries = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (currentScreen === 'diaryList') renderDiaryListScreen();
    }, (err) => console.error('diaries listener error', err))
  );

  unsubscribers.push(
    db.collection('ideas').where('ownerUid', '==', uid).onSnapshot((snap) => {
      ideas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (currentScreen === 'ideas') renderIdeas();
      refreshQuestionsTargetSelect();
    }, (err) => console.error('ideas listener error', err))
  );

  unsubscribers.push(
    db.collection('details').where('ownerUid', '==', uid).onSnapshot((snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      details = { quotes: [], apply: [], thoughts: [], questions: [] };
      all.forEach((entry) => {
        if (details[entry.type]) details[entry.type].push(entry);
      });
      if (currentScreen === 'quotesList') renderQuotesListScreen();
      if (currentScreen === 'home') renderBooks();
      updateAllDetailSelects();
      ['apply', 'thoughts'].forEach((type) => {
        const select = document.getElementById('select-' + type);
        if (select && select.value) renderDetailList(type, select.value);
      });
      const qSourceSelect = document.getElementById('select-questions-source');
      const qTargetSelect = document.getElementById('select-questions');
      if (qSourceSelect?.value && qTargetSelect?.value) {
        renderDetailList('questions', qTargetSelect.value, qSourceSelect.value);
      }
    }, (err) => console.error('details listener error', err))
  );
}

// ============================================================
// 사진 업로드 (Firebase Storage)
// ============================================================
async function uploadPhoto(file, folder) {
  if (!file) return null;
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `users/${currentUser.uid}/${folder}/${Date.now()}_${safeName}`;
  const ref = storage.ref(path);
  await ref.put(file);
  return await ref.getDownloadURL();
}

function setupPhotoPreview(fileInputId, previewId) {
  const input = document.getElementById(fileInputId);
  if (!input) return;
  input.addEventListener('change', (e) => {
    const preview = document.getElementById(previewId);
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        preview.innerHTML = `<img src="${event.target.result}">`;
      };
      reader.readAsDataURL(file);
    }
  });
}

function bookCoverEl(book, cls, placeholder) {
  if (book.photo) return `<div class="${cls}"><img src="${escapeHtml(book.photo)}" alt=""></div>`;
  return `<div class="${cls}">${placeholder || '표지'}</div>`;
}

// ============================================================
// 화면 이동 배선 (data-goto / 하단 탭바)
// ============================================================
document.querySelectorAll('[data-goto]').forEach((el) => {
  if (el.dataset.navkey === 'add') return; // 별도 처리
  el.addEventListener('click', () => goToScreen(el.dataset.goto));
});
document.querySelector('.nav-btn[data-navkey="add"]').addEventListener('click', () => startAddFlow('book'));

document.getElementById('addCloseBtn').addEventListener('click', cancelAddFlow);
document.getElementById('cancelBookEdit').addEventListener('click', cancelAddFlow);
document.getElementById('cancelQuoteEdit').addEventListener('click', cancelAddFlow);
document.getElementById('cancelDiaryEdit').addEventListener('click', cancelAddFlow);
document.getElementById('diaryAddBtn').addEventListener('click', () => startAddFlow('diary'));
document.getElementById('quoteAddBtn').addEventListener('click', () => startAddFlow('quote'));

function cancelAddFlow() {
  editingBookId = null;
  editingDiaryId = null;
  editingDetailId.quotes = null;
  resetBookForm();
  resetQuoteForm();
  resetDiaryForm();
  goToScreen('home');
}

function startAddFlow(mode) {
  editingBookId = null;
  editingDiaryId = null;
  editingDetailId.quotes = null;
  resetBookForm();
  resetQuoteForm();
  resetDiaryForm();
  document.getElementById('addScreenTitle').textContent = '새 기록';
  document.getElementById('addModeToggle').style.display = 'flex';
  setAddMode(mode);
  goToScreen('add');
}

function setAddMode(mode) {
  currentAddMode = mode;
  document.getElementById('bookForm').style.display = mode === 'book' ? 'flex' : 'none';
  document.getElementById('quoteForm').style.display = mode === 'quote' ? 'flex' : 'none';
  document.getElementById('diaryForm').style.display = mode === 'diary' ? 'flex' : 'none';
  document.querySelectorAll('#addModeToggle .btn').forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-secondary', !active);
  });
}
document.querySelectorAll('#addModeToggle .btn').forEach((btn) => {
  btn.addEventListener('click', () => setAddMode(btn.dataset.mode));
});

// ============================================================
// 서재 (Home) — 필터 / 검색 / 보기 방식
// ============================================================
document.querySelectorAll('#filterChipRow .tag').forEach((btn) => {
  btn.addEventListener('click', () => setLibraryFilter(btn.dataset.filter));
});
function setLibraryFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll('#filterChipRow .tag').forEach((btn) => {
    const active = btn.dataset.filter === filter;
    btn.classList.toggle('tag-accent', active);
    btn.classList.toggle('tag-outline', !active);
  });
  renderBooks();
}
document.getElementById('librarySearch').addEventListener('input', renderBooks);

const STATUS_LABEL = { '읽는중': '읽는 중', '완료': '완독', '대기중': '읽고 싶은 책' };

function renderBooks() {
  const search = document.getElementById('librarySearch').value.trim().toLowerCase();
  const filtered = books.filter((b) => {
    if (currentFilter !== 'all' && b.status !== currentFilter) return false;
    if (!search) return true;
    return (b.title || '').toLowerCase().includes(search) || (b.author || '').toLowerCase().includes(search);
  });

  const listEl = document.getElementById('bookList');

  if (filtered.length === 0) {
    listEl.className = '';
    listEl.innerHTML = '<p class="empty-state">조건에 맞는 책이 없습니다.</p>';
  } else if (viewMode === 'grid') {
    listEl.className = 'book-grid';
    listEl.innerHTML = filtered.map((book) => `
      <div class="book-grid-item">
        <button class="btn-icon book-grid-edit" onclick="editBook('${book.id}')">${ICON_EDIT}</button>
        ${bookCoverEl(book, 'book-grid-cover')}
        <div class="book-title" style="font-size:13px;margin-top:8px;">${escapeHtml(book.title)}</div>
        <div class="book-author" style="font-size:11px;">${escapeHtml(book.author)}</div>
        <div class="star-row" style="margin-top:5px;">${starsSvg(book.rating, 10)}</div>
      </div>
    `).join('');
  } else if (viewMode === 'compact') {
    listEl.className = 'book-compact-col';
    listEl.innerHTML = filtered.map((book) => `
      <div class="book-compact-row">
        ${bookCoverEl(book, 'book-compact-cover')}
        <div style="flex:1;min-width:0;">
          <div class="book-compact-title">${escapeHtml(book.title)}</div>
          <div class="book-compact-author">${escapeHtml(book.author)}</div>
        </div>
        <span class="tag tag-neutral" style="font-size:9px;">${STATUS_LABEL[book.status] || book.status}</span>
        <button class="btn-icon entry-edit-btn" onclick="editBook('${book.id}')">${ICON_EDIT}</button>
      </div>
    `).join('');
  } else {
    listEl.className = 'book-list-col';
    listEl.innerHTML = filtered.map((book) => {
      const linkedQuotes = details.quotes.filter((q) => q.sourceType === 'book' && String(q.bookId) === String(book.id));
      const tagList = (book.tags || []).map((t) => `<span class="tag tag-outline" style="font-size:10px;">${escapeHtml(t)}</span>`).join('');
      const quotesHtml = linkedQuotes.length ? `
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:10px;">
          ${linkedQuotes.map((q) => `<div class="book-quote"><div class="book-quote-text">"${escapeHtml(q.text)}"</div></div>`).join('')}
        </div>` : '';
      return `
        <div class="book-row">
          <button class="btn-icon book-row-edit" onclick="editBook('${book.id}')">${ICON_EDIT}</button>
          ${bookCoverEl(book, 'book-cover')}
          <div style="flex:1;min-width:0;padding-right:22px;">
            <div class="book-title">${escapeHtml(book.title)}</div>
            <div class="book-author">${escapeHtml(book.author)}</div>
            <div class="star-row" style="margin-top:6px;">${starsSvg(book.rating, 12)}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
              <span class="tag tag-neutral" style="font-size:10px;">${STATUS_LABEL[book.status] || book.status}</span>
              ${tagList}
            </div>
            ${quotesHtml}
          </div>
        </div>
      `;
    }).join('');
  }

  updateHomeGoal();
}

function starsSvg(rating, size) {
  const n = Number(rating) || 0;
  let html = '';
  for (let i = 1; i <= 5; i++) {
    const fill = i <= n ? 'var(--color-accent)' : '#dcd9d5';
    html += `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" style="fill:${fill};"></polygon></svg>`;
  }
  return html;
}

function updateHomeGoal() {
  const year = new Date().getFullYear();
  const doneCount = books.filter((b) => b.status === '완료').length;
  const pct = Math.min(100, Math.round((doneCount / GOAL_TARGET) * 100));
  document.getElementById('homeGoalYear').textContent = `${year}년 목표`;
  document.getElementById('homeGoalDone').textContent = doneCount;
  document.getElementById('homeGoalTarget').textContent = GOAL_TARGET;
  document.getElementById('homeGoalBar').style.width = pct + '%';
}

// ============================================================
// 책 (기록 추가 > 책)
// ============================================================
function resetBookForm() {
  document.getElementById('bookForm').reset();
  document.getElementById('bookPhotoPreview').innerHTML = '';
  currentBookTags = [];
  renderTagChips();
  setBookStatus('읽는중');
  setBookRating(0);
  editingBookId = null;
  document.getElementById('bookSubmitBtn').textContent = '기록 저장하기';
  document.getElementById('cancelBookEdit').style.display = 'none';
}

document.querySelectorAll('#statusToggle .btn').forEach((btn) => {
  btn.addEventListener('click', () => setBookStatus(btn.dataset.status));
});
function setBookStatus(status) {
  currentBookStatus = status;
  document.querySelectorAll('#statusToggle .btn').forEach((btn) => {
    const active = btn.dataset.status === status;
    btn.classList.toggle('btn-primary', active);
    btn.classList.toggle('btn-secondary', !active);
  });
}

document.querySelectorAll('#ratingStars .star-btn').forEach((btn) => {
  btn.addEventListener('click', () => setBookRating(Number(btn.dataset.star)));
});
function setBookRating(n) {
  document.getElementById('rating').value = n;
  document.querySelectorAll('#ratingStars .star-btn').forEach((btn, i) => {
    btn.querySelector('polygon').style.fill = (i < n) ? 'var(--color-accent)' : '#dcd9d5';
  });
}

document.getElementById('addTagBtn').addEventListener('click', () => {
  const input = document.getElementById('tagInput');
  const v = input.value.trim();
  if (!v) return;
  currentBookTags.push(v);
  input.value = '';
  renderTagChips();
});
function renderTagChips() {
  document.getElementById('tagChips').innerHTML = currentBookTags.map((t, i) => `
    <span class="tag tag-outline" style="display:flex;align-items:center;gap:4px;">${escapeHtml(t)}
      <button type="button" onclick="removeBookTag(${i})" style="background:none;border:none;padding:0;cursor:pointer;display:flex;color:inherit;">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18"></path><path d="M6 6 12 12"></path></svg>
      </button>
    </span>
  `).join('');
}
function removeBookTag(i) {
  currentBookTags.splice(i, 1);
  renderTagChips();
}

document.getElementById('bookForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const submitBtn = document.getElementById('bookSubmitBtn');
  const fileInput = document.getElementById('bookPhoto');
  const isEdit = !!editingBookId;
  submitBtn.disabled = true;
  submitBtn.textContent = isEdit ? '수정 중...' : '저장 중...';
  try {
    let photo = isEdit ? (books.find((b) => b.id === editingBookId)?.photo || null) : null;
    if (fileInput.files[0]) {
      photo = await uploadPhoto(fileInput.files[0], 'books');
    }
    const payload = {
      title: document.getElementById('title').value,
      author: document.getElementById('author').value || '저자 미상',
      publisher: document.getElementById('publisher').value || '-',
      category: document.getElementById('category').value || '',
      status: currentBookStatus,
      startDate: document.getElementById('startDate').value || '',
      endDate: document.getElementById('endDate').value || '',
      rating: document.getElementById('rating').value || '0',
      tags: currentBookTags.slice(),
      memo: document.getElementById('memo').value || '',
      photo
    };

    if (isEdit) {
      await db.collection('books').doc(editingBookId).update(payload);
      showToast('기록을 수정했습니다.');
    } else {
      await db.collection('books').add({ ownerUid: currentUser.uid, ...payload, createdAt: Date.now() });
      showToast('서재에 새 기록을 더했습니다.');
    }
    resetBookForm();
    goToScreen('home');
  } catch (err) {
    alert('저장 중 오류가 발생했습니다: ' + err.message);
  } finally {
    submitBtn.disabled = false;
  }
});

function editBook(id) {
  const book = books.find((b) => b.id === id);
  if (!book) return;
  resetBookForm();
  editingBookId = id;
  document.getElementById('title').value = book.title || '';
  document.getElementById('author').value = book.author === '저자 미상' ? '' : (book.author || '');
  document.getElementById('publisher').value = book.publisher === '-' ? '' : (book.publisher || '');
  document.getElementById('category').value = book.category || '';
  document.getElementById('startDate').value = book.startDate || '';
  document.getElementById('endDate').value = book.endDate || '';
  document.getElementById('memo').value = book.memo || '';
  setBookStatus(book.status || '읽는중');
  setBookRating(Number(book.rating) || 0);
  currentBookTags = [...(book.tags || [])];
  renderTagChips();
  document.getElementById('bookPhotoPreview').innerHTML = book.photo ? `<img src="${book.photo}">` : '';
  document.getElementById('bookSubmitBtn').textContent = '수정 완료';
  document.getElementById('cancelBookEdit').style.display = 'inline-block';

  document.getElementById('addScreenTitle').textContent = '기록 수정';
  document.getElementById('addModeToggle').style.display = 'none';
  setAddMode('book');
  goToScreen('add');
}

async function deleteBook(id) {
  if (!confirm('정말 삭제하시겠습니까?')) return;
  try {
    await db.collection('books').doc(id).delete();
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
}

// ============================================================
// 일기 (기록 추가 > 일기 / 일기장)
// ============================================================
function resetDiaryForm() {
  document.getElementById('diaryForm').reset();
  document.getElementById('diaryDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('diaryPhotoPreview').innerHTML = '';
  editingDiaryId = null;
  document.getElementById('diarySubmitBtn').textContent = '일기 저장하기';
  document.getElementById('cancelDiaryEdit').style.display = 'none';
}

document.getElementById('diaryForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const submitBtn = document.getElementById('diarySubmitBtn');
  const fileInput = document.getElementById('diaryPhoto');
  const isEdit = !!editingDiaryId;
  submitBtn.disabled = true;
  submitBtn.textContent = isEdit ? '수정 중...' : '저장 중...';
  try {
    let photo = isEdit ? (diaries.find((d) => d.id === editingDiaryId)?.photo || null) : null;
    if (fileInput.files[0]) {
      photo = await uploadPhoto(fileInput.files[0], 'diaries');
    }
    const payload = {
      date: document.getElementById('diaryDate').value || new Date().toISOString().split('T')[0],
      content: document.getElementById('diaryContent').value,
      photo
    };

    if (isEdit) {
      await db.collection('diaries').doc(editingDiaryId).update(payload);
      showToast('일기를 수정했습니다.');
    } else {
      await db.collection('diaries').add({
        ownerUid: currentUser.uid,
        ...payload,
        createdAt: Date.now(),
        createdAtLabel: new Date().toLocaleString('ko-KR')
      });
      showToast('일기를 저장했습니다.');
    }
    resetDiaryForm();
    goToScreen('home');
  } catch (err) {
    alert('저장 중 오류가 발생했습니다: ' + err.message);
  } finally {
    submitBtn.disabled = false;
  }
});

function editDiary(id) {
  const diary = diaries.find((d) => d.id === id);
  if (!diary) return;
  resetDiaryForm();
  editingDiaryId = id;
  document.getElementById('diaryDate').value = diary.date || '';
  document.getElementById('diaryContent').value = diary.content || '';
  document.getElementById('diaryPhotoPreview').innerHTML = diary.photo ? `<img src="${diary.photo}">` : '';
  document.getElementById('diarySubmitBtn').textContent = '수정 완료';
  document.getElementById('cancelDiaryEdit').style.display = 'inline-block';

  document.getElementById('addScreenTitle').textContent = '기록 수정';
  document.getElementById('addModeToggle').style.display = 'none';
  setAddMode('diary');
  goToScreen('add');
}

async function deleteDiary(id) {
  if (!confirm('정말 삭제하시겠습니까?')) return;
  try {
    await db.collection('diaries').doc(id).delete();
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
}

function renderDiaryListScreen() {
  const sorted = [...diaries].sort((a, b) => new Date(b.date) - new Date(a.date));
  const listEl = document.getElementById('diaryListContainer');
  if (sorted.length === 0) {
    listEl.innerHTML = '<p class="empty-state">아직 쓴 일기가 없습니다.</p>';
    return;
  }
  listEl.innerHTML = sorted.map((diary) => `
    <div class="diary-entry">
      <button class="btn-icon entry-edit-btn" onclick="editDiary('${diary.id}')">${ICON_EDIT}</button>
      <div class="diary-date">${diary.date}</div>
      ${diary.photo ? `<img src="${diary.photo}" style="width:100%;max-height:220px;object-fit:cover;margin-bottom:8px;">` : ''}
      <div class="diary-content">${escapeHtml(diary.content)}</div>
      <div style="display:flex;justify-content:flex-end;margin-top:8px;">
        <button onclick="deleteDiary('${diary.id}')" style="background:none;border:none;cursor:pointer;padding:2px;">${ICON_TRASH}</button>
      </div>
    </div>
  `).join('');
}

// ============================================================
// 수집 문장 (기록 추가 > 수집 문장 / 수집 문장 목록)
// ============================================================
function resetQuoteForm() {
  document.getElementById('quoteForm').reset();
  editingDetailId.quotes = null;
  setQuoteSource('book');
  document.getElementById('quoteSubmitBtn').textContent = '문장 저장하기';
  document.getElementById('cancelQuoteEdit').style.display = 'none';
}

document.querySelectorAll('#quoteSourceToggle .tag').forEach((btn) => {
  btn.addEventListener('click', () => setQuoteSource(btn.dataset.source));
});
function setQuoteSource(source) {
  currentQuoteSource = source;
  document.querySelectorAll('#quoteSourceToggle .tag').forEach((btn) => {
    const active = btn.dataset.source === source;
    btn.classList.toggle('tag-accent', active);
    btn.classList.toggle('tag-outline', !active);
  });
  const bookField = document.getElementById('quoteBookField');
  const refField = document.getElementById('quoteRefField');
  if (source === 'book') {
    bookField.style.display = 'block';
    refField.style.display = 'none';
  } else {
    bookField.style.display = 'none';
    refField.style.display = 'block';
    const meta = REF_META[source] || REF_META.other;
    document.getElementById('quoteRefLabel').textContent = meta.label;
    document.getElementById('quoteRefInput').placeholder = meta.placeholder;
  }
}

document.getElementById('quoteForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const submitBtn = document.getElementById('quoteSubmitBtn');
  const text = document.getElementById('quoteText').value.trim();
  const bookId = document.getElementById('quoteBookSelect').value;
  const refValue = document.getElementById('quoteRefInput').value.trim();

  if (!text) { alert('문장을 입력해주세요.'); return; }
  if (currentQuoteSource === 'book' && !bookId) { alert('책을 선택해주세요.'); return; }

  const isEdit = !!editingDetailId.quotes;
  submitBtn.disabled = true;
  submitBtn.textContent = isEdit ? '수정 중...' : '저장 중...';
  try {
    const payload = {
      type: 'quotes',
      sourceType: currentQuoteSource,
      bookId: currentQuoteSource === 'book' ? bookId : null,
      quoteId: null, linkType: null, linkId: null,
      movieTitle: currentQuoteSource === 'movie' ? refValue : null,
      author: (currentQuoteSource !== 'book' && currentQuoteSource !== 'movie') ? refValue : null,
      text
    };
    if (isEdit) {
      await db.collection('details').doc(editingDetailId.quotes).update(payload);
      showToast('문장을 수정했습니다.');
    } else {
      await db.collection('details').add({
        ownerUid: currentUser.uid, ...payload,
        createdAt: Date.now(), createdAtLabel: new Date().toLocaleString('ko-KR')
      });
      showToast('문장을 저장했습니다.');
    }
    resetQuoteForm();
    goToScreen('home');
  } catch (err) {
    alert('저장 중 오류가 발생했습니다: ' + err.message);
  } finally {
    submitBtn.disabled = false;
  }
});

function editQuote(id) {
  const q = details.quotes.find((e) => e.id === id);
  if (!q) return;
  resetQuoteForm();
  editingDetailId.quotes = id;
  setQuoteSource(q.sourceType || 'book');
  document.getElementById('quoteBookSelect').value = q.bookId || '';
  document.getElementById('quoteRefInput').value = q.sourceType === 'movie' ? (q.movieTitle || '') : (q.author || '');
  document.getElementById('quoteText').value = q.text || '';
  document.getElementById('quoteSubmitBtn').textContent = '수정 완료';
  document.getElementById('cancelQuoteEdit').style.display = 'inline-block';

  document.getElementById('addScreenTitle').textContent = '기록 수정';
  document.getElementById('addModeToggle').style.display = 'none';
  setAddMode('quote');
  goToScreen('add');
}

async function deleteQuote(id) {
  if (!confirm('정말 삭제하시겠습니까?')) return;
  try {
    await db.collection('details').doc(id).delete();
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
}

const QUOTE_SOURCE_LABEL = { book: '책', movie: '영화', article: '기사', quote: '명언', other: '기타' };

function quoteRefDisplay(q) {
  if (q.sourceType === 'book') {
    const book = books.find((b) => b.id === q.bookId);
    return book ? `${book.title} · ${book.author}` : '연결된 책 없음';
  }
  const name = q.sourceType === 'movie' ? q.movieTitle : q.author;
  return name || QUOTE_SOURCE_LABEL[q.sourceType] || '기타';
}

function renderQuotesListScreen() {
  const sorted = [...details.quotes].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const listEl = document.getElementById('quotesListContainer');
  if (sorted.length === 0) {
    listEl.innerHTML = '<p class="empty-state">아직 저장한 문장이 없습니다.</p>';
    return;
  }
  listEl.innerHTML = sorted.map((q) => {
    const book = q.sourceType === 'book' ? books.find((b) => b.id === q.bookId) : null;
    const linkBtn = (q.sourceType === 'book' && book)
      ? `<button class="quote-card-link" onclick="viewBookFromQuote('${escapeHtml(book.title).replace(/'/g, "\\'")}')">서재에서 보기</button>`
      : '';
    return `
      <div class="quote-card">
        <button class="btn-icon entry-edit-btn" onclick="editQuote('${q.id}')">${ICON_EDIT}</button>
        <div class="quote-card-text">"${escapeHtml(q.text)}"</div>
        <div class="quote-card-meta">${QUOTE_SOURCE_LABEL[q.sourceType] || q.sourceType} · ${escapeHtml(quoteRefDisplay(q))}</div>
        ${linkBtn}
        <div style="display:flex;justify-content:flex-end;margin-top:4px;">
          <button onclick="deleteQuote('${q.id}')" style="background:none;border:none;cursor:pointer;padding:2px;">${ICON_TRASH}</button>
        </div>
      </div>
    `;
  }).join('');
}

function viewBookFromQuote(title) {
  currentFilter = 'all';
  document.querySelectorAll('#filterChipRow .tag').forEach((btn) => {
    const active = btn.dataset.filter === 'all';
    btn.classList.toggle('tag-accent', active);
    btn.classList.toggle('tag-outline', !active);
  });
  document.getElementById('librarySearch').value = title;
  goToScreen('home');
}

// ============================================================
// 프로필
// ============================================================
function renderProfile() {
  document.getElementById('profileName').textContent = currentUser.email;
  const created = currentUser.metadata && currentUser.metadata.creationTime ? new Date(currentUser.metadata.creationTime) : null;
  document.getElementById('profileCaption').textContent = created ? `${created.getFullYear()}년부터 기록 중` : '';

  const total = books.length;
  const done = books.filter((b) => b.status === '완료').length;
  const reading = books.filter((b) => b.status === '읽는중').length;
  document.getElementById('statTotal').textContent = total;
  document.getElementById('statDone').textContent = done;
  document.getElementById('statReading').textContent = reading;

  const year = new Date().getFullYear();
  const pct = Math.min(100, Math.round((done / GOAL_TARGET) * 100));
  document.getElementById('profileGoalYear').textContent = `${year}년 목표`;
  document.getElementById('profileGoalDone').textContent = done;
  document.getElementById('profileGoalTarget').textContent = GOAL_TARGET;
  document.getElementById('profileGoalBar').style.width = pct + '%';

  const counts = {};
  books.forEach((b) => { if (b.category) counts[b.category] = (counts[b.category] || 0) + 1; });
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const container = document.getElementById('genreStatsContainer');
  if (entries.length === 0) {
    container.innerHTML = '<p class="empty-state" style="padding:8px 0;">아직 장르 정보가 없습니다.</p>';
  } else {
    const max = Math.max(1, ...entries.map((e) => e[1]));
    container.innerHTML = entries.map(([genre, count]) => `
      <div>
        <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--color-text);margin-bottom:4px;">
          <span>${escapeHtml(genre)}</span><span>${count}</span>
        </div>
        <div class="progress-track sm"><div class="progress-bar" style="width:${Math.round((count / max) * 100)}%;"></div></div>
      </div>
    `).join('');
  }
}

document.getElementById('resetDataBtn').addEventListener('click', async () => {
  if (!confirm('내 계정에 저장된 모든 데이터를 정말 삭제하시겠습니까? 되돌릴 수 없습니다.')) return;
  const uid = currentUser.uid;
  const collections = ['books', 'diaries', 'ideas', 'details'];
  try {
    for (const col of collections) {
      const snap = await db.collection(col).where('ownerUid', '==', uid).get();
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    alert('모든 데이터가 삭제되었습니다.');
    goToScreen('profile');
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
});

document.getElementById('exportBtn').addEventListener('click', () => {
  const data = books.map((book) => ({
    '제목': book.title,
    '저자': book.author,
    '출판사': book.publisher,
    '카테고리': book.category,
    '상태': STATUS_LABEL[book.status] || book.status,
    '시작 날짜': book.startDate,
    '완료 날짜': book.endDate,
    '별점': book.rating,
    '태그': (book.tags || []).join(', '),
    '감상평': book.memo
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '독서 기록');
  XLSX.writeFile(wb, `독서기록_${new Date().toISOString().split('T')[0]}.xlsx`);
});

// ============================================================
// 아이디어
// ============================================================
document.getElementById('ideaForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const submitBtn = document.getElementById('ideaSubmitBtn');
  const fileInput = document.getElementById('ideaPhoto');
  const isEdit = !!editingIdeaId;
  submitBtn.disabled = true;
  submitBtn.textContent = isEdit ? '수정 중...' : '저장 중...';
  try {
    let photo = isEdit ? (ideas.find((i) => i.id === editingIdeaId)?.photo || null) : null;
    if (fileInput.files[0]) {
      photo = await uploadPhoto(fileInput.files[0], 'ideas');
    }
    const payload = {
      title: document.getElementById('ideaTitle').value,
      content: document.getElementById('ideaContent').value,
      category: document.getElementById('ideaCategory').value || '기타',
      photo
    };

    if (isEdit) {
      await db.collection('ideas').doc(editingIdeaId).update(payload);
      showToast('아이디어를 수정했습니다.');
    } else {
      await db.collection('ideas').add({
        ownerUid: currentUser.uid, ...payload,
        createdAt: Date.now(), createdAtLabel: new Date().toLocaleString('ko-KR')
      });
      showToast('아이디어를 저장했습니다.');
    }

    this.reset();
    document.getElementById('ideaPhotoPreview').innerHTML = '';
    editingIdeaId = null;
    document.getElementById('ideaSubmitBtn').textContent = '저장하기';
    document.getElementById('cancelIdeaEdit').style.display = 'none';
  } catch (err) {
    alert('저장 중 오류가 발생했습니다: ' + err.message);
  } finally {
    submitBtn.disabled = false;
  }
});

function editIdea(id) {
  const idea = ideas.find((i) => i.id === id);
  if (!idea) return;
  editingIdeaId = id;
  document.getElementById('ideaTitle').value = idea.title || '';
  document.getElementById('ideaContent').value = idea.content || '';
  document.getElementById('ideaCategory').value = idea.category || '';
  document.getElementById('ideaPhotoPreview').innerHTML = idea.photo ? `<img src="${idea.photo}">` : '';
  document.getElementById('ideaSubmitBtn').textContent = '수정 완료';
  document.getElementById('cancelIdeaEdit').style.display = 'inline-block';
  goToScreen('ideas');
  document.getElementById('screenContainer').scrollTop = 0;
}

function cancelIdeaEdit() {
  editingIdeaId = null;
  document.getElementById('ideaForm').reset();
  document.getElementById('ideaPhotoPreview').innerHTML = '';
  document.getElementById('ideaSubmitBtn').textContent = '저장하기';
  document.getElementById('cancelIdeaEdit').style.display = 'none';
}
document.getElementById('cancelIdeaEdit').addEventListener('click', cancelIdeaEdit);

function renderIdeas() {
  const sorted = [...ideas].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const listEl = document.getElementById('ideaList');
  if (sorted.length === 0) {
    listEl.innerHTML = '<p class="empty-state">아직 저장한 아이디어가 없습니다.</p>';
    return;
  }
  listEl.innerHTML = sorted.map((idea) => `
    <div class="record-card">
      <button class="btn-icon entry-edit-btn" onclick="editIdea('${idea.id}')">${ICON_EDIT}</button>
      ${idea.photo ? `<img src="${idea.photo}" style="width:100%;max-height:200px;object-fit:cover;margin-bottom:8px;">` : ''}
      <div class="record-card-title">${escapeHtml(idea.title)}</div>
      <span class="tag tag-outline" style="font-size:10px;">${escapeHtml(idea.category)}</span>
      <p class="record-card-text">${escapeHtml(idea.content)}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;">
        <span class="record-card-meta">${idea.createdAtLabel || ''}</span>
        <button onclick="deleteIdea('${idea.id}')" style="background:none;border:none;cursor:pointer;padding:2px;">${ICON_TRASH}</button>
      </div>
    </div>
  `).join('');
}

async function deleteIdea(id) {
  if (!confirm('정말 삭제하시겠습니까?')) return;
  try {
    await db.collection('ideas').doc(id).delete();
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
}

// ============================================================
// 적용할 점 / 생각해볼 점 / 질문들
// - 적용할 점, 생각해볼 점: 수집 문장과 연결
// - 질문들: 수집 문장/아이디어/적용할 점/생각해볼 점 중에서 연결
// ============================================================
function questionsSourceItems(sourceType) {
  if (sourceType === 'quotes') return details.quotes;
  if (sourceType === 'ideas') return ideas;
  if (sourceType === 'apply') return details.apply;
  if (sourceType === 'thoughts') return details.thoughts;
  return [];
}

function questionsTargetLabel(sourceType, item) {
  if (sourceType === 'quotes') return quoteLabel(item);
  if (sourceType === 'ideas') return `💡 ${item.title}`;
  const icon = sourceType === 'apply' ? '💭' : '🤔';
  const text = item.text || '';
  const preview = text.length > 24 ? text.slice(0, 24) + '…' : text;
  return `${icon} ${preview}`;
}

function quoteLabel(q) {
  const preview = (q.text || '').length > 24 ? q.text.slice(0, 24) + '…' : (q.text || '');
  return `[${QUOTE_SOURCE_LABEL[q.sourceType] || '기타'} · ${quoteRefDisplay(q)}] ${preview}`;
}

function refreshQuestionsTargetSelect() {
  const sourceSelect = document.getElementById('select-questions-source');
  const targetSelect = document.getElementById('select-questions');
  if (!sourceSelect || !targetSelect) return;
  const sourceType = sourceSelect.value;
  if (!sourceType) return;
  const current = targetSelect.value;
  const items = questionsSourceItems(sourceType);
  targetSelect.innerHTML = '<option value="">-- 선택해주세요 --</option>' +
    items.map((it) => `<option value="${it.id}">${escapeHtml(questionsTargetLabel(sourceType, it))}</option>`).join('');
  targetSelect.value = current;
}

function updateAllDetailSelects() {
  const quoteBookSelect = document.getElementById('quoteBookSelect');
  if (quoteBookSelect) {
    const current = quoteBookSelect.value;
    quoteBookSelect.innerHTML = '<option value="">-- 책을 선택해주세요 --</option>' +
      books.map((b) => `<option value="${b.id}">${escapeHtml(b.title)}</option>`).join('');
    quoteBookSelect.value = current;
  }

  ['apply', 'thoughts'].forEach((type) => {
    const select = document.getElementById('select-' + type);
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">-- 문구를 선택해주세요 --</option>' +
      details.quotes.map((q) => `<option value="${q.id}">${escapeHtml(quoteLabel(q))}</option>`).join('');
    select.value = current;
  });

  refreshQuestionsTargetSelect();
}

// 질문들: 수집 문장 / 아이디어 / 적용할 점 / 생각해볼 점 중에서 연결
document.getElementById('select-questions-source').addEventListener('change', function () {
  const sourceType = this.value;
  const targetSection = document.getElementById('questions-target-section');
  const contentDiv = document.getElementById('questions-content');
  const targetSelect = document.getElementById('select-questions');

  contentDiv.style.display = 'none';
  targetSelect.value = '';

  if (!sourceType) {
    targetSection.style.display = 'none';
    targetSelect.innerHTML = '<option value="">-- 선택해주세요 --</option>';
    return;
  }
  targetSection.style.display = 'block';
  refreshQuestionsTargetSelect();
});

document.getElementById('select-questions').addEventListener('change', function () {
  const targetId = this.value;
  const sourceType = document.getElementById('select-questions-source').value;
  const contentDiv = document.getElementById('questions-content');
  if (targetId && sourceType) {
    const item = questionsSourceItems(sourceType).find((it) => it.id === targetId);
    document.getElementById('questions-book-info').textContent = item ? questionsTargetLabel(sourceType, item) : '';
    document.getElementById('questions-text').value = '';
    contentDiv.style.display = 'block';
    renderDetailList('questions', targetId, sourceType);
  } else {
    contentDiv.style.display = 'none';
  }
});

// 적용할 점 / 생각해볼 점: 수집 문장과 연결
['apply', 'thoughts'].forEach((type) => {
  document.getElementById('select-' + type).addEventListener('change', function () {
    const quoteId = this.value;
    const contentDiv = document.getElementById(type + '-content');
    if (quoteId) {
      const quote = details.quotes.find((q) => q.id === quoteId);
      document.getElementById(type + '-book-info').textContent = quote ? `${quoteLabel(quote)} — "${quote.text}"` : '';
      document.getElementById(type + '-text').value = '';
      contentDiv.style.display = 'block';
      renderDetailList(type, quoteId);
    } else {
      contentDiv.style.display = 'none';
    }
  });
});

function detailLinkKey(type) {
  return (type === 'apply' || type === 'thoughts') ? 'quoteId' : 'bookId';
}

document.querySelectorAll('.detail-save-btn').forEach((btn) => {
  btn.addEventListener('click', async function () {
    const detailDiv = this.closest('.detail-tab');
    const type = detailDiv.dataset.type;
    const isEdit = !!editingDetailId[type];

    let quoteId = null, linkType = null, linkId = null, text;

    if (type === 'apply' || type === 'thoughts') {
      quoteId = document.getElementById('select-' + type).value;
      text = document.getElementById(type + '-text').value;
    } else if (type === 'questions') {
      linkType = document.getElementById('select-questions-source').value;
      linkId = document.getElementById('select-questions').value;
      text = document.getElementById('questions-text').value;
    }

    if (!text || !text.trim()) {
      alert('내용을 입력해주세요.');
      return;
    }

    const payload = {
      type, bookId: null, quoteId: quoteId || null,
      linkType: linkType || null, linkId: linkId || null,
      sourceType: null, author: null, movieTitle: null,
      text
    };

    this.disabled = true;
    try {
      if (isEdit) {
        await db.collection('details').doc(editingDetailId[type]).update(payload);
        showToast('수정되었습니다.');
      } else {
        await db.collection('details').add({
          ownerUid: currentUser.uid, ...payload,
          createdAt: Date.now(), createdAtLabel: new Date().toLocaleString('ko-KR')
        });
        showToast('저장되었습니다.');
      }
      document.getElementById(type + '-text').value = '';
      cancelDetailEdit(type);
    } catch (err) {
      alert('저장 중 오류가 발생했습니다: ' + err.message);
    } finally {
      this.disabled = false;
    }
  });
});

document.querySelectorAll('.detail-cancel-btn').forEach((btn) => {
  btn.addEventListener('click', function () {
    const type = this.closest('.detail-tab').dataset.type;
    cancelDetailEdit(type);
  });
});

function editDetail(type, id) {
  const entry = details[type].find((e) => e.id === id);
  if (!entry) return;
  editingDetailId[type] = id;
  document.getElementById(type + '-text').value = entry.text || '';
  const detailDiv = document.querySelector(`.detail-tab[data-type="${type}"]`);
  detailDiv.querySelector('.detail-save-btn').textContent = '수정 완료';
  const cancelBtn = detailDiv.querySelector('.detail-cancel-btn');
  if (cancelBtn) cancelBtn.style.display = 'inline-block';
  goToScreen(type);
  document.getElementById('screenContainer').scrollTop = 0;
}

function cancelDetailEdit(type) {
  editingDetailId[type] = null;
  const detailDiv = document.querySelector(`.detail-tab[data-type="${type}"]`);
  if (!detailDiv) return;
  detailDiv.querySelector('.detail-save-btn').textContent = '저장하기';
  const cancelBtn = detailDiv.querySelector('.detail-cancel-btn');
  if (cancelBtn) cancelBtn.style.display = 'none';
}

function renderDetailList(type, linkId, questionsSourceType) {
  const listDiv = document.getElementById(type + '-list');
  let entries;
  if (type === 'questions') {
    entries = details.questions.filter((e) =>
      linkId ? (e.linkId === linkId && e.linkType === questionsSourceType) : !e.linkId
    );
  } else {
    const key = detailLinkKey(type);
    entries = details[type].filter((e) => (linkId ? e[key] === linkId : !e[key]));
  }

  if (entries.length === 0) {
    listDiv.innerHTML = '<p class="empty-state" style="padding:1rem 0;">아직 저장된 기록이 없습니다.</p>';
    return;
  }

  const sorted = [...entries].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  listDiv.innerHTML = '<div style="font-size:13px;font-weight:600;color:var(--color-text);margin:0 0 0.75rem;">저장된 기록</div>' +
    sorted.map((entry) => `
      <div class="record-card" style="padding-right:0;">
        <p class="record-card-text" style="margin:0 0 0.5rem;">${escapeHtml(entry.text)}</p>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="record-card-meta">${entry.createdAtLabel || ''}</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-secondary" style="font-size:11px;padding:4px 8px;" onclick="editDetail('${type}', '${entry.id}')">수정</button>
            <button class="btn" style="font-size:11px;padding:4px 8px;border-color:var(--color-danger);color:var(--color-danger);" onclick="deleteDetail('${type}', '${entry.id}')">삭제</button>
          </div>
        </div>
      </div>
    `).join('');
}

async function deleteDetail(type, entryId) {
  if (!confirm('정말 삭제하시겠습니까?')) return;
  try {
    await db.collection('details').doc(entryId).delete();
    if (editingDetailId[type] === entryId) cancelDetailEdit(type);
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
}

// ============================================================
// 유틸
// ============================================================
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ============================================================
// 초기화
// ============================================================
setupPhotoPreview('bookPhoto', 'bookPhotoPreview');
setupPhotoPreview('diaryPhoto', 'diaryPhotoPreview');
setupPhotoPreview('ideaPhoto', 'ideaPhotoPreview');
resetQuoteForm();
document.getElementById('diaryDate').value = new Date().toISOString().slice(0, 10);

// 홈 화면 설치(PWA)를 위한 서비스워커 등록
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
