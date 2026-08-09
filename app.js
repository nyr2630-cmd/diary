// ============================================================
// 독서 다이어리 앱 로직
// 데이터는 브라우저 localStorage가 아니라 Firebase(Firestore/Storage)에
// 저장되어, 로그인만 하면 어떤 기기/브라우저에서든 접근할 수 있습니다.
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

// ----- 수정 모드 상태 (null이면 '새로 추가' 모드) -----
let editingBookId = null;
let editingDiaryId = null;
let editingIdeaId = null;
let editingDetailId = { quotes: null, apply: null, thoughts: null, questions: null };

const themeConfig = {
  blue:   { primary: '#378ADD', light: '#f5f8fc', border: '#d0d0d0', bg: 'white',    dark: '#333',    light2: '#888' },
  beige:  { primary: '#ba7517', light: '#f5ede4', border: '#dcc9b6', bg: '#fdfbf7',  dark: '#5d4e37', light2: '#8b6f47' },
  purple: { primary: '#7f77dd', light: '#ede8f5', border: '#d4c5e8', bg: '#faf9fc',  dark: '#534ab7', light2: '#9c92c7' },
  green:  { primary: '#639922', light: '#e8f5e8', border: '#b8e0b8', bg: '#fafff9',  dark: '#27500a', light2: '#5fa854' },
  dark:   { primary: '#daa520', light: '#2a2a2a', border: '#555',    bg: '#1a1a1a',  dark: '#daa520', light2: '#999' },
  floral: { primary: '#d4537e', light: 'linear-gradient(135deg, #fde8f5 0%, #f0e8f8 100%)', border: '#f0c6e0', bg: '#fefbfd', dark: '#d4537e', light2: '#b899c9' }
};

function applyTheme(themeName) {
  const theme = themeConfig[themeName] || themeConfig.blue;
  const styleEl = document.getElementById('theme-styles');
  styleEl.textContent = `
    :root {
      --primary-color: ${theme.primary};
      --primary-light: ${theme.light};
      --primary-border: ${theme.border};
      --bg-color: ${theme.bg};
      --text-dark: ${theme.dark};
      --text-light: ${theme.light2};
      --accent-color: ${theme.primary};
    }
  `;
  localStorage.setItem('appTheme', themeName);
  const radio = document.querySelector(`input[value="${themeName}"]`);
  if (radio) radio.checked = true;
}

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
    appRoot.style.display = 'block';
    document.getElementById('userEmailLabel').textContent = user.email;
    applyTheme(localStorage.getItem('appTheme') || 'blue');
    startListeners();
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
      renderBooks();
      updateAllDetailSelects();
      updateCategoryFilter();
    }, (err) => console.error('books listener error', err))
  );

  unsubscribers.push(
    db.collection('diaries').where('ownerUid', '==', uid).onSnapshot((snap) => {
      diaries = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderDiaries();
    }, (err) => console.error('diaries listener error', err))
  );

  unsubscribers.push(
    db.collection('ideas').where('ownerUid', '==', uid).onSnapshot((snap) => {
      ideas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderIdeas();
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
      updateAllDetailSelects();
      ['quotes', 'apply', 'thoughts'].forEach((type) => {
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
        preview.innerHTML = `<img src="${event.target.result}" style="width: 100%; max-width: 300px; border-radius: 8px; max-height: 300px; object-fit: cover;">`;
      };
      reader.readAsDataURL(file);
    }
  });
}

// ============================================================
// 설정 모달
// ============================================================
document.getElementById('settingsBtn').addEventListener('click', () => {
  document.getElementById('settingsModal').style.display = 'flex';
});
document.getElementById('closeSettingsBtn').addEventListener('click', () => {
  document.getElementById('settingsModal').style.display = 'none';
});
document.getElementById('settingsModal').addEventListener('click', (e) => {
  if (e.target.id === 'settingsModal') document.getElementById('settingsModal').style.display = 'none';
});
document.querySelectorAll('input[name="theme"]').forEach((radio) => {
  radio.addEventListener('change', (e) => applyTheme(e.target.value));
});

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
    document.getElementById('settingsModal').style.display = 'none';
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
});

// ============================================================
// 탭 전환
// ============================================================
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', function () {
    showTab(this.dataset.tab);
  });
});

// ============================================================
// 책 추가 / 책장
// ============================================================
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
      author: document.getElementById('author').value || '-',
      publisher: document.getElementById('publisher').value || '-',
      category: document.getElementById('category').value || '',
      status: document.getElementById('status').value,
      startDate: document.getElementById('startDate').value || '',
      endDate: document.getElementById('endDate').value || '',
      rating: document.getElementById('rating').value || '',
      memo: document.getElementById('memo').value || '',
      photo: photo
    };

    if (isEdit) {
      await db.collection('books').doc(editingBookId).update(payload);
      alert('책 정보가 수정되었습니다!');
    } else {
      await db.collection('books').add({ ownerUid: currentUser.uid, ...payload, createdAt: Date.now() });
      alert('책이 추가되었습니다!');
    }

    this.reset();
    document.getElementById('bookPhotoPreview').innerHTML = '';
    editingBookId = null;
    document.getElementById('cancelBookEdit').style.display = 'none';
    showTab('library');
    window.scrollTo(0, 0);
  } catch (err) {
    alert('저장 중 오류가 발생했습니다: ' + err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = editingBookId ? '수정 완료' : '책 추가하기';
  }
});

function editBook(id) {
  const book = books.find((b) => b.id === id);
  if (!book) return;
  editingBookId = id;
  document.getElementById('title').value = book.title || '';
  document.getElementById('author').value = book.author === '-' ? '' : (book.author || '');
  document.getElementById('publisher').value = book.publisher === '-' ? '' : (book.publisher || '');
  document.getElementById('category').value = book.category || '';
  document.getElementById('status').value = book.status || '대기중';
  document.getElementById('startDate').value = book.startDate || '';
  document.getElementById('endDate').value = book.endDate || '';
  document.getElementById('rating').value = book.rating || '';
  document.getElementById('memo').value = book.memo || '';
  document.getElementById('bookPhotoPreview').innerHTML = book.photo
    ? `<img src="${book.photo}" style="width: 100%; max-width: 300px; border-radius: 8px; max-height: 300px; object-fit: cover;">`
    : '';
  document.getElementById('bookSubmitBtn').textContent = '수정 완료';
  document.getElementById('cancelBookEdit').style.display = 'inline-block';
  showTab('books');
  window.scrollTo(0, 0);
}

function cancelBookEdit() {
  editingBookId = null;
  document.getElementById('bookForm').reset();
  document.getElementById('bookPhotoPreview').innerHTML = '';
  document.getElementById('bookSubmitBtn').textContent = '책 추가하기';
  document.getElementById('cancelBookEdit').style.display = 'none';
  showTab('library');
}
document.getElementById('cancelBookEdit').addEventListener('click', cancelBookEdit);

function showTab(tabName) {
  document.querySelectorAll('.tab-content').forEach((tab) => (tab.style.display = 'none'));
  document.getElementById('tab-' + tabName).style.display = 'block';
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
  const navBtn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
  if (navBtn) navBtn.classList.add('active');

  if (tabName === 'library') renderBooks();
  if (tabName === 'diary') renderDiaries();
  if (tabName === 'ideas') renderIdeas();
  if (['quotes', 'apply', 'thoughts', 'questions'].includes(tabName)) updateAllDetailSelects();
}

// '책 추가' 탭은 상단 메뉴에 없고, 내 책장의 [책 추가] 버튼으로만 들어갑니다.
document.getElementById('addBookBtn').addEventListener('click', () => {
  editingBookId = null;
  document.getElementById('bookForm').reset();
  document.getElementById('bookPhotoPreview').innerHTML = '';
  document.getElementById('bookSubmitBtn').textContent = '책 추가하기';
  document.getElementById('cancelBookEdit').style.display = 'none';
  showTab('books');
  window.scrollTo(0, 0);
});

function renderBooks() {
  const statusFilter = document.getElementById('filterStatus')?.value || '';
  const categoryFilter = document.getElementById('filterCategory')?.value || '';
  const searchTerm = (document.getElementById('filterSearch')?.value || '').toLowerCase();

  const filtered = books.filter((book) => {
    const matchStatus = !statusFilter || book.status === statusFilter;
    const matchCategory = !categoryFilter || book.category === categoryFilter;
    const matchSearch = !searchTerm || book.title.toLowerCase().includes(searchTerm) || book.author.toLowerCase().includes(searchTerm);
    return matchStatus && matchCategory && matchSearch;
  });

  const listEl = document.getElementById('bookList');
  if (filtered.length === 0) {
    listEl.innerHTML = '<p style="color: var(--text-light); text-align: center; padding: 2rem 0;">조건에 맞는 책이 없습니다.</p>';
    updateStats();
    return;
  }

  listEl.innerHTML = filtered.map((book) => `
    <div style="background: var(--surface-2); border: 0.5px solid var(--primary-border); border-radius: 12px; padding: 1rem 1.25rem;">
      ${book.photo ? `<img src="${book.photo}" style="width: 100%; max-height: 250px; object-fit: cover; border-radius: 8px; margin-bottom: 1rem;">` : ''}
      <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 0.75rem;">
        <div style="flex: 1;">
          <h3 style="font-size: 15px; font-weight: 500; margin: 0 0 0.25rem; color: var(--text-dark);">${escapeHtml(book.title)}</h3>
          <p style="font-size: 13px; color: var(--text-light); margin: 0;">${escapeHtml(book.author)} | ${escapeHtml(book.publisher)}</p>
        </div>
        <div style="display: flex; gap: 6px;">
          <span style="font-size: 12px; background: var(--primary-light); color: var(--text-dark); padding: 4px 8px; border-radius: var(--radius);">${book.status}</span>
          ${book.rating ? `<span style="font-size: 12px; background: var(--primary-light); color: var(--text-dark); padding: 4px 8px; border-radius: var(--radius);">⭐ ${book.rating}</span>` : ''}
        </div>
      </div>

      <div style="font-size: 13px; color: var(--text-light); margin-bottom: 0.75rem;">
        ${book.category ? `📚 ${escapeHtml(book.category)} | ` : ''}
        ${book.startDate ? `시작: ${book.startDate}` : ''} ${book.endDate ? `| 완료: ${book.endDate}` : ''}
      </div>

      ${book.memo ? `<p style="font-size: 13px; color: var(--text-dark); margin: 0.5rem 0; padding: 8px; background: rgba(0,0,0,0.03); border-radius: 6px; border-left: 2px solid var(--primary-color);"><strong>감상평:</strong> ${escapeHtml(book.memo)}</p>` : ''}

      <div style="display: flex; gap: 8px; margin-top: 0.75rem; padding-top: 0.75rem; border-top: 0.5px solid var(--primary-border);">
        <select onchange="updateBook('${book.id}', 'status', this.value)" style="font-size: 12px; flex: 1;">
          <option value="대기중" ${book.status === '대기중' ? 'selected' : ''}>대기중</option>
          <option value="읽는중" ${book.status === '읽는중' ? 'selected' : ''}>읽는중</option>
          <option value="완료" ${book.status === '완료' ? 'selected' : ''}>완료</option>
        </select>
        <button onclick="editBook('${book.id}')" style="flex: 0 0 32px; padding: 6px; border: 0.5px solid var(--primary-color); background: var(--primary-light); color: var(--primary-color); border-radius: var(--radius); font-size: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center;"><i class="ti ti-edit"></i></button>
        <button onclick="deleteBook('${book.id}')" style="flex: 0 0 32px; padding: 6px; border: 0.5px solid #ff6b6b; background: #ffe0e0; color: #ff6b6b; border-radius: var(--radius); font-size: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center;"><i class="ti ti-trash"></i></button>
      </div>
    </div>
  `).join('');

  updateStats();
}

async function updateBook(id, field, value) {
  try {
    await db.collection('books').doc(id).update({ [field]: value });
  } catch (err) {
    alert('업데이트 중 오류가 발생했습니다: ' + err.message);
  }
}

async function deleteBook(id) {
  if (!confirm('정말 삭제하시겠습니까?')) return;
  try {
    await db.collection('books').doc(id).delete();
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
}

function updateStats() {
  document.getElementById('totalBooks').textContent = books.length;
  document.getElementById('readingBooks').textContent = books.filter((b) => b.status === '읽는중').length;
  document.getElementById('completedBooks').textContent = books.filter((b) => b.status === '완료').length;
}

// ============================================================
// 일기
// ============================================================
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
      photo: photo
    };

    if (isEdit) {
      await db.collection('diaries').doc(editingDiaryId).update(payload);
      alert('일기가 수정되었습니다!');
    } else {
      await db.collection('diaries').add({
        ownerUid: currentUser.uid,
        ...payload,
        createdAt: Date.now(),
        createdAtLabel: new Date().toLocaleString('ko-KR')
      });
      alert('일기가 저장되었습니다!');
    }

    this.reset();
    document.getElementById('diaryPhotoPreview').innerHTML = '';
    editingDiaryId = null;
    document.getElementById('cancelDiaryEdit').style.display = 'none';
  } catch (err) {
    alert('저장 중 오류가 발생했습니다: ' + err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = editingDiaryId ? '수정 완료' : '저장하기';
  }
});

function editDiary(id) {
  const diary = diaries.find((d) => d.id === id);
  if (!diary) return;
  editingDiaryId = id;
  document.getElementById('diaryDate').value = diary.date || '';
  document.getElementById('diaryContent').value = diary.content || '';
  document.getElementById('diaryPhotoPreview').innerHTML = diary.photo
    ? `<img src="${diary.photo}" style="width: 100%; max-width: 300px; border-radius: 8px; max-height: 300px; object-fit: cover;">`
    : '';
  document.getElementById('diarySubmitBtn').textContent = '수정 완료';
  document.getElementById('cancelDiaryEdit').style.display = 'inline-block';
  window.scrollTo(0, 0);
}

function cancelDiaryEdit() {
  editingDiaryId = null;
  document.getElementById('diaryForm').reset();
  document.getElementById('diaryPhotoPreview').innerHTML = '';
  document.getElementById('diarySubmitBtn').textContent = '저장하기';
  document.getElementById('cancelDiaryEdit').style.display = 'none';
}
document.getElementById('cancelDiaryEdit').addEventListener('click', cancelDiaryEdit);

function renderDiaries() {
  const sorted = [...diaries].sort((a, b) => new Date(b.date) - new Date(a.date));
  const listEl = document.getElementById('diaryList');
  if (sorted.length === 0) {
    listEl.innerHTML = '<p style="color: var(--text-light); text-align: center; padding: 2rem 0;">아직 작성한 일기가 없습니다.</p>';
    return;
  }

  listEl.innerHTML = sorted.map((diary) => `
    <div style="background: var(--surface-2); border: 0.5px solid var(--primary-border); border-radius: 12px; padding: 1rem 1.25rem;">
      <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 0.75rem;">
        <h3 style="font-size: 14px; font-weight: 500; margin: 0; color: var(--text-dark);">${diary.date}</h3>
        <div style="display: flex; gap: 6px;">
          <button onclick="editDiary('${diary.id}')" style="flex: 0 0 28px; padding: 4px; border: 0.5px solid var(--primary-color); background: var(--primary-light); color: var(--primary-color); border-radius: 4px; font-size: 11px; cursor: pointer;"><i class="ti ti-edit"></i></button>
          <button onclick="deleteDiary('${diary.id}')" style="flex: 0 0 28px; padding: 4px; border: 0.5px solid #ff6b6b; background: #ffe0e0; color: #ff6b6b; border-radius: 4px; font-size: 11px; cursor: pointer;"><i class="ti ti-trash"></i></button>
        </div>
      </div>
      ${diary.photo ? `<img src="${diary.photo}" style="width: 100%; max-height: 250px; object-fit: cover; border-radius: 8px; margin-bottom: 0.75rem;">` : ''}
      <p style="font-size: 13px; color: var(--text-dark); margin: 0; white-space: pre-wrap; line-height: 1.6;">${escapeHtml(diary.content)}</p>
      <p style="font-size: 11px; color: var(--text-light); margin: 0.75rem 0 0; text-align: right;">${diary.createdAtLabel || ''}</p>
    </div>
  `).join('');
}

async function deleteDiary(id) {
  if (!confirm('정말 삭제하시겠습니까?')) return;
  try {
    await db.collection('diaries').doc(id).delete();
  } catch (err) {
    alert('삭제 중 오류가 발생했습니다: ' + err.message);
  }
}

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
      photo: photo
    };

    if (isEdit) {
      await db.collection('ideas').doc(editingIdeaId).update(payload);
      alert('아이디어가 수정되었습니다!');
    } else {
      await db.collection('ideas').add({
        ownerUid: currentUser.uid,
        ...payload,
        createdAt: Date.now(),
        createdAtLabel: new Date().toLocaleString('ko-KR')
      });
      alert('아이디어가 저장되었습니다!');
    }

    this.reset();
    document.getElementById('ideaPhotoPreview').innerHTML = '';
    editingIdeaId = null;
    document.getElementById('cancelIdeaEdit').style.display = 'none';
  } catch (err) {
    alert('저장 중 오류가 발생했습니다: ' + err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = editingIdeaId ? '수정 완료' : '저장하기';
  }
});

function editIdea(id) {
  const idea = ideas.find((i) => i.id === id);
  if (!idea) return;
  editingIdeaId = id;
  document.getElementById('ideaTitle').value = idea.title || '';
  document.getElementById('ideaContent').value = idea.content || '';
  document.getElementById('ideaCategory').value = idea.category || '';
  document.getElementById('ideaPhotoPreview').innerHTML = idea.photo
    ? `<img src="${idea.photo}" style="width: 100%; max-width: 300px; border-radius: 8px; max-height: 300px; object-fit: cover;">`
    : '';
  document.getElementById('ideaSubmitBtn').textContent = '수정 완료';
  document.getElementById('cancelIdeaEdit').style.display = 'inline-block';
  window.scrollTo(0, 0);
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
    listEl.innerHTML = '<p style="color: var(--text-light); text-align: center; padding: 2rem 0;">아직 저장한 아이디어가 없습니다.</p>';
    return;
  }

  listEl.innerHTML = sorted.map((idea) => `
    <div style="background: var(--surface-2); border: 0.5px solid var(--primary-border); border-radius: 12px; padding: 1rem 1.25rem;">
      ${idea.photo ? `<img src="${idea.photo}" style="width: 100%; max-height: 250px; object-fit: cover; border-radius: 8px; margin-bottom: 0.75rem;">` : ''}
      <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 0.75rem;">
        <div style="flex: 1;">
          <h3 style="font-size: 15px; font-weight: 500; margin: 0 0 0.25rem; color: var(--text-dark);">${escapeHtml(idea.title)}</h3>
          <span style="font-size: 12px; background: var(--primary-light); color: var(--text-dark); padding: 2px 8px; border-radius: 4px;">${idea.category}</span>
        </div>
        <div style="display: flex; gap: 6px;">
          <button onclick="editIdea('${idea.id}')" style="flex: 0 0 28px; padding: 4px; border: 0.5px solid var(--primary-color); background: var(--primary-light); color: var(--primary-color); border-radius: 4px; font-size: 11px; cursor: pointer;"><i class="ti ti-edit"></i></button>
          <button onclick="deleteIdea('${idea.id}')" style="flex: 0 0 28px; padding: 4px; border: 0.5px solid #ff6b6b; background: #ffe0e0; color: #ff6b6b; border-radius: 4px; font-size: 11px; cursor: pointer;"><i class="ti ti-trash"></i></button>
        </div>
      </div>
      <p style="font-size: 13px; color: var(--text-dark); margin: 0.75rem 0 0; white-space: pre-wrap; line-height: 1.6;">${escapeHtml(idea.content)}</p>
      <p style="font-size: 11px; color: var(--text-light); margin: 0.75rem 0 0; text-align: right;">${idea.createdAtLabel || ''}</p>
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
// 좋은 문구 / 적용할 점 / 생각해볼 점 / 질문들
// - 좋은 문구, 질문들: 책과 연결
// - 적용할 점, 생각해볼 점: 좋은 문구와 연결
// ============================================================

// 좋은 문구 한 줄 요약 (선택 목록에 표시용)
function quoteLabel(q) {
  let source;
  if (q.sourceType === 'book') {
    const book = books.find((b) => b.id === q.bookId);
    source = book ? book.title : '(삭제된 책)';
  } else {
    const names = { quote: '💬 명언', article: '📰 기사', movie: '🎬 영화', other: '📝 기타' };
    source = names[q.sourceType] || '📝 기타';
    if (q.sourceType === 'movie' && q.movieTitle) source += ` · ${q.movieTitle}`;
    if (q.author) source += ` · ${q.author}`;
  }
  const preview = (q.text || '').length > 24 ? q.text.slice(0, 24) + '…' : (q.text || '');
  return `[${source}] ${preview}`;
}

// 질문들이 연결될 수 있는 4가지 종류의 항목 목록/표시 이름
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

// 질문들의 [항목 선택] 드롭다운을 현재 선택된 종류(select-questions-source)에 맞게 새로고침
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
  // 좋은 문구(책 출처 선택 시) -> 책 목록에서 선택
  const quotesBookSelect = document.getElementById('select-quotes');
  if (quotesBookSelect) {
    const current = quotesBookSelect.value;
    quotesBookSelect.innerHTML = '<option value="">-- 책을 선택해주세요 --</option>' +
      books.map((b) => `<option value="${b.id}">${escapeHtml(b.title)}</option>`).join('');
    quotesBookSelect.value = current;
  }

  // 적용할 점, 생각해볼 점 -> 저장된 좋은 문구 목록에서 선택
  ['apply', 'thoughts'].forEach((type) => {
    const select = document.getElementById('select-' + type);
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">-- 문구를 선택해주세요 --</option>' +
      details.quotes.map((q) => `<option value="${q.id}">${escapeHtml(quoteLabel(q))}</option>`).join('');
    select.value = current;
  });

  // 질문들 -> 좋은 문구/아이디어/적용할 점/생각해볼 점 중 선택된 종류의 목록 새로고침
  refreshQuestionsTargetSelect();
}

document.getElementById('select-quotes-source').addEventListener('change', function () {
  const bookSection = document.getElementById('quotes-book-section');
  const quoteSection = document.getElementById('quotes-quote-section');
  const movieTitleSection = document.getElementById('quotes-movie-title-section');
  const contentDiv = document.getElementById('quotes-content');

  if (this.value === 'book') {
    bookSection.style.display = 'block';
    quoteSection.style.display = 'none';
    movieTitleSection.style.display = 'none';
    contentDiv.style.display = 'none';
  } else if (this.value === '') {
    bookSection.style.display = 'none';
    quoteSection.style.display = 'none';
    movieTitleSection.style.display = 'none';
    contentDiv.style.display = 'none';
  } else {
    bookSection.style.display = 'none';
    quoteSection.style.display = 'block';
    movieTitleSection.style.display = this.value === 'movie' ? 'block' : 'none';
    document.getElementById('quotes-info').textContent = this.options[this.selectedIndex].text;
    contentDiv.style.display = 'block';
    renderDetailList('quotes', null);
  }
});

document.getElementById('select-quotes').addEventListener('change', function () {
  const bookId = this.value;
  const contentDiv = document.getElementById('quotes-content');
  if (bookId) {
    const book = books.find((b) => b.id === bookId);
    document.getElementById('quotes-info').textContent = `${book.title} - ${book.author}`;
    document.getElementById('quotes-text').value = '';
    contentDiv.style.display = 'block';
    renderDetailList('quotes', bookId);
  } else {
    contentDiv.style.display = 'none';
  }
});

// 질문들: 좋은 문구 / 아이디어 / 적용할 점 / 생각해볼 점 중에서 연결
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

// 적용할 점 / 생각해볼 점: 좋은 문구와 연결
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

// 타입별로 무엇에 연결되는지: quotes/questions -> 책(bookId), apply/thoughts -> 좋은 문구(quoteId)
function detailLinkKey(type) {
  return (type === 'apply' || type === 'thoughts') ? 'quoteId' : 'bookId';
}

document.querySelectorAll('.detail-save-btn').forEach((btn) => {
  btn.addEventListener('click', async function () {
    const detailDiv = this.closest('.detail-tab');
    const type = detailDiv.dataset.type;
    const isEdit = !!editingDetailId[type];

    let bookId = null;
    let quoteId = null;
    let linkType = null;
    let linkId = null;
    let sourceType = null;
    let text;

    if (type === 'quotes') {
      sourceType = document.getElementById('select-quotes-source').value;
      if (sourceType === 'book') {
        bookId = document.getElementById('select-quotes').value;
      }
      text = document.getElementById('quotes-text').value;
    } else if (type === 'apply' || type === 'thoughts') {
      quoteId = document.getElementById('select-' + type).value;
      text = document.getElementById(type + '-text').value;
    } else if (type === 'questions') {
      linkType = document.getElementById('select-questions-source').value;
      linkId = document.getElementById('select-questions').value;
      text = document.getElementById('questions-text').value;
    }

    if (!text.trim()) {
      alert('내용을 입력해주세요.');
      return;
    }

    const payload = {
      type,
      bookId: bookId || null,
      quoteId: quoteId || null,
      linkType: linkType || null,
      linkId: linkId || null,
      sourceType: sourceType || null,
      author: (type === 'quotes' && sourceType && sourceType !== 'book') ? (document.getElementById('quotes-author')?.value || '') : null,
      movieTitle: (type === 'quotes' && sourceType === 'movie') ? (document.getElementById('quotes-movie-title')?.value || '') : null,
      text
    };

    this.disabled = true;
    try {
      if (isEdit) {
        await db.collection('details').doc(editingDetailId[type]).update(payload);
        alert('수정되었습니다!');
      } else {
        await db.collection('details').add({
          ownerUid: currentUser.uid,
          ...payload,
          createdAt: Date.now(),
          createdAtLabel: new Date().toLocaleString('ko-KR')
        });
        alert('저장되었습니다!');
      }
      document.getElementById(type + '-text').value = '';
      if (type === 'quotes' && sourceType !== 'book') {
        const authorInput = document.getElementById('quotes-author');
        if (authorInput) authorInput.value = '';
        const movieTitleInput = document.getElementById('quotes-movie-title');
        if (movieTitleInput) movieTitleInput.value = '';
      }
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
  if (type === 'quotes' && entry.sourceType && entry.sourceType !== 'book') {
    const authorInput = document.getElementById('quotes-author');
    if (authorInput) authorInput.value = entry.author || '';
    if (entry.sourceType === 'movie') {
      const movieTitleInput = document.getElementById('quotes-movie-title');
      if (movieTitleInput) movieTitleInput.value = entry.movieTitle || '';
    }
  }
  const detailDiv = document.querySelector(`.detail-tab[data-type="${type}"]`);
  detailDiv.querySelector('.detail-save-btn').textContent = '수정 완료';
  const cancelBtn = detailDiv.querySelector('.detail-cancel-btn');
  if (cancelBtn) cancelBtn.style.display = 'inline-block';
  window.scrollTo(0, 0);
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
    listDiv.innerHTML = '<p style="color: var(--text-light); text-align: center; padding: 1rem;">아직 저장된 기록이 없습니다.</p>';
    return;
  }

  const sorted = [...entries].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  listDiv.innerHTML = '<h3 style="font-size: 14px; font-weight: 500; color: var(--text-dark); margin: 0 0 0.75rem;">저장된 기록</h3>' +
    sorted.map((entry) => `
      <div style="background: var(--primary-light); padding: 0.75rem; border-radius: 8px; margin-bottom: 0.75rem; border-left: 3px solid var(--primary-color);">
        <p style="font-size: 13px; color: var(--text-dark); margin: 0 0 0.5rem; white-space: pre-wrap;">${escapeHtml(entry.text)}</p>
        ${entry.movieTitle ? `<p style="font-size: 12px; color: var(--text-light); margin: 0 0 0.5rem;">🎬 ${escapeHtml(entry.movieTitle)}</p>` : ''}
        ${entry.author ? `<p style="font-size: 12px; color: var(--text-light); margin: 0 0 0.5rem;">- ${escapeHtml(entry.author)}</p>` : ''}
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 11px; color: var(--text-light);">${entry.createdAtLabel || ''}</span>
          <div style="display:flex; gap:6px;">
            <button onclick="editDetail('${type}', '${entry.id}')" style="padding: 4px 8px; border: 0.5px solid var(--primary-color); background: var(--bg-color); color: var(--primary-color); border-radius: 4px; font-size: 11px; cursor: pointer;">수정</button>
            <button onclick="deleteDetail('${type}', '${entry.id}')" style="padding: 4px 8px; border: 0.5px solid #ff6b6b; background: #ffe0e0; color: #ff6b6b; border-radius: 4px; font-size: 11px; cursor: pointer;">삭제</button>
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
// 필터 / 카테고리
// ============================================================
document.getElementById('filterBtn')?.addEventListener('click', function () {
  const options = document.getElementById('filterOptions');
  options.style.display = options.style.display === 'none' ? 'grid' : 'none';
});

document.getElementById('filterStatus')?.addEventListener('change', renderBooks);
document.getElementById('filterCategory')?.addEventListener('change', renderBooks);
document.getElementById('filterSearch')?.addEventListener('input', renderBooks);

function updateCategoryFilter() {
  const categories = [...new Set(books.map((b) => b.category).filter(Boolean))];
  const select = document.getElementById('filterCategory');
  if (select) {
    const current = select.value;
    select.innerHTML = '<option value="">모든 카테고리</option>' +
      categories.map((c) => `<option value="${c}">${escapeHtml(c)}</option>`).join('');
    select.value = current;
  }
}

// ============================================================
// 엑셀 내보내기
// ============================================================
document.getElementById('exportBtn')?.addEventListener('click', function () {
  const data = books.map((book) => ({
    '제목': book.title,
    '저자': book.author,
    '출판사': book.publisher,
    '카테고리': book.category,
    '상태': book.status,
    '시작 날짜': book.startDate,
    '완료 날짜': book.endDate,
    '별점': book.rating,
    '감상평': book.memo
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '독서 기록');
  XLSX.writeFile(wb, `독서기록_${new Date().toISOString().split('T')[0]}.xlsx`);
});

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

// 홈 화면 설치(PWA)를 위한 서비스워커 등록
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
