import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  onAuthStateChanged, signOut, deleteUser
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, collection, addDoc,
  query, where, getDocs, onSnapshot, runTransaction, serverTimestamp, deleteDoc,
  orderBy, limit
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCzMNMTdrUC-IGOgKgWQGOmUWwgRnOWJZ8',
  authDomain: 'golub-messenger-84ba4.firebaseapp.com',
  projectId: 'golub-messenger-84ba4',
  storageBucket: 'golub-messenger-84ba4.firebasestorage.app',
  messagingSenderId: '301282478962',
  appId: '1:301282478962:web:5924dafc70e47f845f2beb',
  measurementId: 'G-HXCWVGZEQX'
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const $ = (selector) => document.querySelector(selector);
const emojis = ['😀','😃','😄','😁','😆','😂','🤣','😊','😍','🥰','😘','😎','🤔','🙃','😭','😡','👍','👎','❤️','🩷','🔥','✨','🎉','🐦','🕊️','⭐','🌸','🍀','🐱','🐶','💌','💯','🙏','🤝','💀','🥹'];

let currentUser = null;
let creatingAccount = false;
let profile = null;
let chats = [];
let currentChatId = null;
let currentChat = null;
let activeTab = 'chats';
let registerStep = 1;
let registration = { username: '', avatar: '🐦' };
let stopChatsListener = null;
let stopMessagesListener = null;
let recorder = null;
let recordStream = null;
let audioChunks = [];
let searchTimer = null;
let replyTo = null;
let editing = null;
let shownMessages = [];
let markedId = null;
let seenIds = null;

function showError(message) {
  $('#authError').textContent = message || '';
}
function friendlyError(error) {
  const code = error?.code || '';
  const map = {
    'auth/email-already-in-use': 'Эта почта уже зарегистрирована. Попробуй войти.',
    'auth/invalid-email': 'Проверь адрес электронной почты.',
    'auth/weak-password': 'Пароль должен содержать минимум 6 символов.',
    'auth/invalid-credential': 'Неверная почта или пароль.',
    'auth/user-not-found': 'Аккаунт с такой почтой не найден.',
    'auth/wrong-password': 'Неверная почта или пароль.',
    'auth/too-many-requests': 'Слишком много попыток. Попробуй позже.',
    'permission-denied': 'Firebase запретил действие. Проверь опубликованные правила Firestore.',
    'unavailable': 'Нет соединения с Firebase. Проверь интернет.'
  };
  return map[code] || error?.message || 'Что-то пошло не так. Попробуй ещё раз.';
}
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function normalizeUsername(value) {
  return String(value || '').trim().replace(/^@/, '').toLowerCase();
}
function validUsername(value) {
  return /^[a-z0-9_]{3,24}$/.test(value);
}
function setAvatar(element, value) {
  if (!element) return;
  element.replaceChildren();
  if (typeof value === 'string' && value.startsWith('data:image/')) {
    const image = document.createElement('img');
    image.src = value;
    image.alt = 'Аватар';
    element.append(image);
  } else {
    element.textContent = value || '🐦';
  }
}
function setMode(mode) {
  const isRegister = mode === 'register';
  $('#registerPanel').classList.toggle('hidden', !isRegister);
  $('#loginPanel').classList.toggle('hidden', isRegister);
  $('#registerMode').classList.toggle('active', isRegister);
  $('#loginMode').classList.toggle('active', !isRegister);
  showError('');
}
$('#registerMode').addEventListener('click', () => setMode('register'));
$('#loginMode').addEventListener('click', () => setMode('login'));

function renderRegisterStep() {
  $('#stepLabel').textContent = `Шаг ${registerStep} из 3`;
  $('#backBtn').classList.toggle('hidden', registerStep === 1);
  const content = $('#stepContent');
  if (registerStep === 1) {
    $('#stepTitle').textContent = 'Придумай юзернейм';
    $('#stepHint').textContent = 'По нему тебя смогут найти другие люди. От 3 до 24 символов.';
    content.innerHTML = `<input id="usernameField" maxlength="24" placeholder="например, golub_2026" value="${esc(registration.username)}" autocomplete="username">`;
  } else if (registerStep === 2) {
    $('#stepTitle').textContent = 'Выбери аватарку';
    $('#stepHint').textContent = 'Выбери смайлик или загрузи фото.';
    content.innerHTML = `<div class="avatar-choices">${['🐦','🕊️','⭐','🐱','🐶','🌸','🔥','👾','💙','🍀','🦊','🐼'].map(emoji => `<button class="avatar-choice ${registration.avatar === emoji ? 'chosen' : ''}" data-emoji="${emoji}" type="button">${emoji}</button>`).join('')}</div><button class="upload-choice" id="uploadAvatar" type="button">＋ Загрузить из галереи</button><p class="avatar-status">${registration.avatar.startsWith('data:') ? 'Фото выбрано' : esc(registration.avatar)}</p>`;
    content.querySelectorAll('[data-emoji]').forEach(button => button.addEventListener('click', () => {
      registration.avatar = button.dataset.emoji;
      renderRegisterStep();
    }));
    $('#uploadAvatar').addEventListener('click', () => $('#avatarFile').click());
  } else {
    $('#stepTitle').textContent = 'Создай аккаунт';
    $('#stepHint').textContent = 'Почта нужна для входа, а юзернейм увидят другие пользователи.';
    content.innerHTML = `<label for="registerEmail">Электронная почта</label><input id="registerEmail" type="email" autocomplete="email" placeholder="name@example.com"><label for="registerPassword">Пароль</label><input id="registerPassword" type="password" autocomplete="new-password" minlength="6" placeholder="Минимум 6 символов"><label for="displayNameField">Как тебя называть?</label><input id="displayNameField" maxlength="32" placeholder="Имя в профиле">`;
  }
  $('#nextBtn').textContent = registerStep === 3 ? 'Создать аккаунт' : 'Далее';
}
$('#nextBtn').addEventListener('click', async () => {
  showError('');
  if (registerStep === 1) {
    const username = normalizeUsername($('#usernameField').value);
    if (!validUsername(username)) {
      showError('Юзернейм: 3–24 символа, латинские буквы, цифры и _.');
      return;
    }
    registration.username = username;
    registerStep = 2;
    renderRegisterStep();
    return;
  }
  if (registerStep === 2) {
    registerStep = 3;
    renderRegisterStep();
    return;
  }
  const email = $('#registerEmail').value.trim();
  const password = $('#registerPassword').value;
  const displayName = $('#displayNameField').value.trim() || registration.username;
  if (!email || !$('#registerEmail').checkValidity()) {
    showError('Введи правильную электронную почту.');
    return;
  }
  if (password.length < 6) {
    showError('Пароль должен содержать минимум 6 символов.');
    return;
  }
  $('#nextBtn').disabled = true;
  $('#nextBtn').textContent = 'Создаём...';
  creatingAccount = true;
  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    const uid = credential.user.uid;
    const usernameRef = doc(db, 'usernames', registration.username);
    const userRef = doc(db, 'users', uid);
    const favoritesRef = doc(db, 'chats', `fav_${uid}`);
    try {
      await runTransaction(db, async transaction => {
        const existing = await transaction.get(usernameRef);
        if (existing.exists()) throw new Error('Этот юзернейм уже занят. Придумай другой.');
        transaction.set(usernameRef, { uid, username: registration.username });
        transaction.set(userRef, {
          uid,
          username: registration.username,
          displayName,
          avatar: registration.avatar,
          bio: '',
          createdAt: serverTimestamp()
        });
        transaction.set(favoritesRef, {
          members: [uid],
          type: 'favorites',
          title: 'Избранное',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      });
    } catch (error) {
      await deleteUser(credential.user).catch(() => {});
      throw error;
    }
    creatingAccount = false;
    await loadSignedInUser(credential.user);
  } catch (error) {
    creatingAccount = false;
    showError(friendlyError(error));
  } finally {
    $('#nextBtn').disabled = false;
    $('#nextBtn').textContent = 'Создать аккаунт';
  }
});
$('#backBtn').addEventListener('click', () => {
  if (registerStep > 1) {
    registerStep--;
    renderRegisterStep();
    showError('');
  }
});
$('#avatarFile').addEventListener('change', event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => { URL.revokeObjectURL(url); openCropper(image); };
  image.onerror = () => { URL.revokeObjectURL(url); showToast('Не получилось открыть эту картинку.'); };
  image.src = url;
});
function openCropper(image) {
  const size = 320;
  const box = $('#modalContent');
  box.innerHTML = `<h2>Новое фото</h2><canvas class="crop" width="${size}" height="${size}"></canvas><input class="zoom" type="range" min="1" max="4" step="0.01" value="1" aria-label="Масштаб"><button class="btn primary" type="button">Сохранить</button><button class="btn secondary" type="button">Отмена</button>`;
  const canvas = box.querySelector('canvas');
  const slider = box.querySelector('.zoom');
  const context = canvas.getContext('2d');
  const base = size / Math.min(image.width, image.height);
  let zoom = 1;
  let x = (size - image.width * base) / 2;
  let y = (size - image.height * base) / 2;
  const draw = () => {
    const w = image.width * base * zoom;
    const h = image.height * base * zoom;
    x = Math.min(0, Math.max(size - w, x));
    y = Math.min(0, Math.max(size - h, y));
    context.fillStyle = '#000';
    context.fillRect(0, 0, size, size);
    context.drawImage(image, x, y, w, h);
  };
  const setZoom = value => {
    const next = Math.min(4, Math.max(1, value));
    x = size / 2 - (size / 2 - x) * next / zoom;
    y = size / 2 - (size / 2 - y) * next / zoom;
    zoom = next;
    slider.value = next;
    draw();
  };
  const points = new Map();
  canvas.onpointerdown = event => { canvas.setPointerCapture(event.pointerId); points.set(event.pointerId, event); };
  canvas.onpointerup = canvas.onpointercancel = event => points.delete(event.pointerId);
  canvas.onpointermove = event => {
    const previous = points.get(event.pointerId);
    if (!previous) return;
    const other = [...points.values()].find(point => point.pointerId !== event.pointerId);
    points.set(event.pointerId, event);
    if (other) {
      const distance = point => Math.hypot(point.clientX - other.clientX, point.clientY - other.clientY);
      setZoom(zoom * distance(event) / (distance(previous) || 1));
    } else {
      const ratio = size / canvas.clientWidth;
      x += (event.clientX - previous.clientX) * ratio;
      y += (event.clientY - previous.clientY) * ratio;
      draw();
    }
  };
  canvas.onwheel = event => { event.preventDefault(); setZoom(zoom - event.deltaY / 500); };
  slider.oninput = () => setZoom(Number(slider.value));
  const [save, cancel] = box.querySelectorAll('button');
  const close = () => $('#modal').classList.add('hidden');
  cancel.onclick = close;
  save.onclick = async () => {
    const avatar = canvas.toDataURL('image/jpeg', 0.8);
    if (!currentUser || !profile) {
      registration.avatar = avatar;
      close();
      renderRegisterStep();
      return;
    }
    save.disabled = true;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), { avatar });
      profile = { ...profile, avatar };
      updateProfileBar();
      await syncParticipants();
      if (activeTab === 'settings') renderSidebar();
      close();
      showToast('Аватарка обновлена');
    } catch (error) {
      save.disabled = false;
      showToast(`Аватар не сохранён: ${error.code || error.message}`);
    }
  };
  draw();
  $('#modal').classList.remove('sheet', 'hidden');
}
$('#wallFile').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  try {
    localStorage.setItem('golub_wallimg', await imageToDataUrl(file, 2000, 0.85, 900000).catch(() => imageToDataUrl(file, 1400, 0.7, 900000)));
    localStorage.setItem('golub_wall', 'custom');
    applyTheme();
    if (activeTab === 'settings') renderSidebar();
  } catch (error) { showToast('Не удалось сохранить обои. Выбери фото поменьше.'); }
});

$('#loginBtn').addEventListener('click', async () => {
  showError('');
  const email = $('#loginEmail').value.trim();
  const password = $('#loginPassword').value;
  if (!email || !password) {
    showError('Введи почту и пароль.');
    return;
  }
  $('#loginBtn').disabled = true;
  $('#loginBtn').textContent = 'Входим...';
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    showError(friendlyError(error));
  } finally {
    $('#loginBtn').disabled = false;
    $('#loginBtn').textContent = 'Войти';
  }
});
$('#loginPassword').addEventListener('keydown', event => {
  if (event.key === 'Enter') $('#loginBtn').click();
});

async function loadSignedInUser(user) {
  currentUser = user;
  try {
    const userSnap = await getDoc(doc(db, 'users', user.uid));
    if (!userSnap.exists()) {
      showError('Профиль не найден в базе. Напиши мне — проверим регистрацию.');
      await signOut(auth);
      return;
    }
    profile = userSnap.data();
    showApp();
  } catch (error) {
    showError(friendlyError(error));
  }
}
onAuthStateChanged(auth, async user => {
  if (creatingAccount) return;
  currentUser = user;
  if (!user) {
    cleanupListeners();
    profile = null;
    chats = [];
    currentChat = null;
    currentChatId = null;
    $('#app').classList.add('hidden');
    $('#onboarding').classList.remove('hidden');
    return;
  }
  await loadSignedInUser(user);
});

function cleanupListeners() {
  if (stopChatsListener) stopChatsListener();
  if (stopMessagesListener) stopMessagesListener();
  stopChatsListener = null;
  stopMessagesListener = null;
}
function showApp() {
  $('#onboarding').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#app').classList.remove('chat-open');
  applyTheme();
  updateProfileBar();
  currentChat = currentChatId = null;
  activeTab = 'chats';
  markTab();
  $('#searchInput').value = '';
  $('#messages').replaceChildren();
  $('#chatPanel').classList.add('hidden');
  $('#emptyState').classList.remove('hidden');
  $('#modal').classList.add('hidden');
  listenForChats();
  if (matchMedia('(min-width: 701px)').matches) openFavorites();
}
function updateProfileBar() {
  $('#miniName').textContent = profile?.displayName || profile?.username || 'Мой профиль';
  $('#miniHandle').textContent = '@' + (profile?.username || 'username');
  setAvatar($('#miniAvatar'), profile?.avatar || '🐦');
}
function pref(key, fallback) {
  return localStorage.getItem(key) || fallback;
}
function applyTheme() {
  document.body.classList.toggle('light', pref('golub_theme', 'dark') === 'light');
  document.body.dataset.accent = pref('golub_accent', 'violet');
  document.body.dataset.wall = pref('golub_wall', 'plain');
  const style = document.body.style;
  style.setProperty('--wallimg', `url("${pref('golub_wallimg', '')}")`);
  style.setProperty('--fs', pref('golub_font', '15') + 'px');
  style.setProperty('--r', pref('golub_radius', '20') + 'px');
  style.setProperty('--dim', pref('golub_dim', '25') / 100);
  const bubble = pref('golub_bubble', '');
  if (bubble) style.setProperty('--mine', bubble);
  else style.removeProperty('--mine');
}
function markTab() {
  requestAnimationFrame(syncNav);
  document.querySelectorAll('.tab').forEach(button => button.classList.toggle('active', button.dataset.tab === activeTab));
}
function listenForChats() {
  if (stopChatsListener) stopChatsListener();
  const chatsQuery = query(collection(db, 'chats'), where('members', 'array-contains', currentUser.uid));
  stopChatsListener = onSnapshot(chatsQuery, snapshot => {
    chats = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    chats.sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
    // не стирать открытые настройки при обновлении списка
    if (activeTab !== 'settings') renderSidebar();
    if (currentChatId) {
      const refreshed = chats.find(chat => chat.id === currentChatId);
      if (refreshed) {
        currentChat = refreshed;
        if (shownMessages.length) renderMessages(shownMessages);
      }
    }
  }, error => showToast(friendlyError(error)));
}
function openFavorites() {
  const favorite = chats.find(chat => chat.type === 'favorites') || { id: `fav_${currentUser.uid}`, type: 'favorites', title: 'Избранное', members: [currentUser.uid] };
  openChat(favorite);
}
function otherParticipant(chat) {
  const otherUid = (chat.members || []).find(uid => uid !== currentUser.uid);
  return (chat.participants && otherUid && chat.participants[otherUid]) || {};
}
function chatTitle(chat) {
  if (chat.type === 'favorites') return 'Избранное';
  if (chat.type === 'group') return chat.title || 'Группа';
  const other = otherParticipant(chat);
  return other.displayName || other.username || chat.title || 'Личный чат';
}
function chatSubtitle(chat) {
  if (chat.type === 'favorites') return 'Личные заметки';
  if (chat.type === 'group') return 'Группа';
  const other = otherParticipant(chat);
  return other.username ? '@' + other.username : 'Личный чат';
}
function chatAvatar(chat) {
  if (chat.type === 'favorites') return '⭐';
  return otherParticipant(chat).avatar || (chat.type === 'group' ? '👥' : '🐦');
}
function renderSidebar() {
  const box = $('#sidebarContent');
  if (activeTab === 'people' && $('#searchInput').value.trim()) return;
  box.replaceChildren();
  if (activeTab === 'chats') {
    appendSectionLabel(box, 'Чаты');
    const favorites = chats.find(chat => chat.type === 'favorites');
    box.append(createChatRow(favorites || { id: `fav_${currentUser.uid}`, type: 'favorites', title: 'Избранное' }));
    chats.filter(chat => chat.type !== 'favorites').forEach(chat => box.append(createChatRow(chat)));
  } else if (activeTab === 'people') {
    appendSectionLabel(box, 'Контакты');
    const hint = document.createElement('p');
    hint.className = 'sidebar-hint';
    hint.textContent = 'Найди человека по его точному юзернейму через поиск сверху.';
    box.append(hint);
    chats.filter(chat => chat.type === 'direct').forEach(chat => box.append(createChatRow(chat)));
  } else {
    renderSettings(box);
  }
}
function appendSectionLabel(parent, text) {
  const label = document.createElement('div');
  label.className = 'section-label';
  label.textContent = text;
  parent.append(label);
}
function createChatRow(chat) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'chat-item' + (currentChatId === chat.id ? ' selected' : '');
  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  setAvatar(avatar, chatAvatar(chat));
  avatar.style.setProperty('--hue', [...chatTitle(chat)].reduce((sum, char) => sum + char.charCodeAt(0) * 37, 0) % 360);
  const copy = document.createElement('div');
  copy.className = 'item-copy';
  const name = document.createElement('b');
  name.textContent = chatTitle(chat);
  const preview = document.createElement('small');
  preview.textContent = chat.type === 'favorites' ? 'Личные заметки' : (activeTab === 'people' ? chatSubtitle(chat) : chat.lastMessage || chatSubtitle(chat));
  copy.append(name, preview);
  row.append(avatar, copy);
  const meta = document.createElement('div');
  meta.className = 'meta';
  const at = chat.updatedAt?.toDate?.();
  if (at && chat.lastMessage) {
    const today = at.toDateString() === new Date().toDateString();
    meta.textContent = at.toLocaleString('ru-RU', today ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit' });
  }
  if (chat.lastSender && chat.lastSender !== currentUser.uid && (chat.updatedAt?.seconds || 0) > (chat.lastRead?.[currentUser.uid]?.seconds || 0)) {
    meta.append(Object.assign(document.createElement('i'), { title: 'Есть непрочитанные' }));
  }
  row.append(meta);
  avatar.addEventListener('click', event => {
    if (chat.type !== 'direct') return;
    event.stopPropagation();
    showUser(chat.members.find(id => id !== currentUser.uid));
  });
  row.addEventListener('click', () => {
    if (activeTab === 'people' && chat.type === 'direct') showUser(chat.members.find(id => id !== currentUser.uid));
    else openChat(chat);
  });
  return row;
}
function renderSettings(box) {
  appendSectionLabel(box, 'Мой голубь');
  const wrap = document.createElement('div');
  wrap.className = 'settings-wrap';
  wrap.innerHTML = `<div class="settings-profile"><div class="avatar" id="settingsAvatar"></div><div><b id="settingsDisplayName"></b><small id="settingsUsername"></small></div></div><label for="displayName">Имя</label><input id="displayName" maxlength="32"><label for="bioField">О себе</label><textarea id="bioField" rows="3" maxlength="160"></textarea><label>Юзернейм</label><input id="usernameEdit" maxlength="25" autocapitalize="none" autocomplete="off" value="${esc(profile.username)}"><label for="themeSelect">Тема</label><select id="themeSelect"><option value="dark">Тёмная</option><option value="light">Светлая</option></select><label for="wallSelect">Обои чата</label><select id="wallSelect"><option value="plain">Свечение</option><option value="dots">Точки</option><option value="aurora">Северное сияние</option><option value="sunset">Закат</option><option value="ocean">Океан</option><option value="night">Ночное небо</option><option value="lines">Минимализм</option><option value="custom">Своё фото</option></select><label>Цвет интерфейса</label><div class="swatches"></div><button class="btn primary" id="saveProfile" type="button">Сохранить</button><button class="btn secondary" id="changeAvatar" type="button">Изменить аватарку</button>`;
  box.append(wrap);
  setAvatar($('#settingsAvatar'), profile.avatar || '🐦');
  $('#settingsDisplayName').textContent = profile.displayName || profile.username;
  $('#settingsUsername').textContent = '@' + profile.username;
  $('#displayName').value = profile.displayName || '';
  $('#bioField').value = profile.bio || '';
  $('#themeSelect').value = pref('golub_theme', 'dark');
  $('#wallSelect').value = pref('golub_wall', 'plain');
  for (const [id, key] of [['#themeSelect', 'golub_theme'], ['#wallSelect', 'golub_wall']]) {
    $(id).addEventListener('change', event => { localStorage.setItem(key, event.target.value); applyTheme(); });
  }
  [['violet', '#7c6cff', 'Фиолетовый'], ['blue', '#3b82f6', 'Синий'], ['pink', '#c455e8', 'Сиреневый'], ['teal', '#0f9f95', 'Бирюзовый']].forEach(([name, color, title]) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.title = title;
    swatch.setAttribute('aria-label', title);
    swatch.style.background = color;
    swatch.classList.toggle('chosen', pref('golub_accent', 'violet') === name);
    swatch.addEventListener('click', () => {
      localStorage.setItem('golub_accent', name);
      applyTheme();
      wrap.querySelectorAll('.swatches button').forEach(item => item.classList.toggle('chosen', item === swatch));
    });
    wrap.querySelector('.swatches').append(swatch);
  });
  wrap.querySelector('.swatches').insertAdjacentHTML('afterend', `<label for="bubbleSelect">Цвет моих сообщений</label><select id="bubbleSelect"><option value="">Как акцент</option><option value="#1f7a5c">Изумрудный</option><option value="#a23f6d">Ягодный</option><option value="#454b6b">Графитовый</option></select><label for="fontRange">Размер текста</label><input type="range" id="fontRange" min="13" max="21"><label for="radiusRange">Скругление сообщений</label><input type="range" id="radiusRange" min="8" max="24"><label for="dimRange">Затемнение своих обоев</label><input type="range" id="dimRange" min="0" max="70"><div class="preview"><div class="message">Так выглядит входящее</div><div class="message mine">А так моё</div></div><button class="btn secondary" type="button" id="wallUpload">Загрузить свои обои</button><button class="btn secondary" type="button" id="wallReset">Стандартный фон</button>`);
  for (const [id, key, fallback] of [['#bubbleSelect', 'golub_bubble', ''], ['#fontRange', 'golub_font', '15'], ['#radiusRange', 'golub_radius', '20'], ['#dimRange', 'golub_dim', '25']]) {
    $(id).value = pref(key, fallback);
    $(id).addEventListener('input', event => { localStorage.setItem(key, event.target.value); applyTheme(); });
  }
  $('#wallUpload').addEventListener('click', () => $('#wallFile').click());
  $('#wallReset').addEventListener('click', () => {
    localStorage.removeItem('golub_wallimg');
    localStorage.setItem('golub_wall', 'plain');
    applyTheme();
    $('#wallSelect').value = 'plain';
  });
  $('#wallSelect').addEventListener('change', () => {
    if ($('#wallSelect').value === 'custom' && !pref('golub_wallimg', '')) $('#wallFile').click();
  });
  $('#saveProfile').addEventListener('click', async () => {
    const displayName = $('#displayName').value.trim() || profile.username;
    const bio = $('#bioField').value.trim();
    const username = normalizeUsername($('#usernameEdit').value);
    if (!validUsername(username)) return showToast('Юзернейм: 3–24 символа, латиница, цифры и _');
    try {
      const uid = currentUser.uid;
      const old = profile.username;
      await runTransaction(db, async transaction => {
        if (username !== old) {
          const nextRef = doc(db, 'usernames', username);
          const oldRef = doc(db, 'usernames', old);
          const next = await transaction.get(nextRef);
          const previous = await transaction.get(oldRef);
          if (next.exists() && next.data().uid !== uid) throw new Error('Этот юзернейм уже занят.');
          if (!next.exists()) transaction.set(nextRef, { uid, username });
          if (previous.exists() && previous.data().uid === uid) transaction.delete(oldRef);
        }
        transaction.update(doc(db, 'users', uid), { username, displayName, bio });
      });
      profile = { ...profile, username, displayName, bio };
      await syncParticipants();
      updateProfileBar();
      renderSidebar();
      showToast('Профиль сохранён');
    } catch (error) {
      showToast(friendlyError(error));
    }
  });
  $('#changeAvatar').addEventListener('click', () => $('#avatarFile').click());
}
function imageToDataUrl(file, maxSide = 1200, quality = 0.72, maxBytes = 500000) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Not an image'));
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const image = new Image();
      image.onerror = reject;
      image.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let result = canvas.toDataURL('image/jpeg', quality);
        if (result.length > maxBytes * 1.4) result = canvas.toDataURL('image/jpeg', 0.48);
        if (result.length > maxBytes * 1.4) return reject(new Error('Image too large'));
        resolve(result);
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function openChat(chat) {
  currentChat = chat;
  currentChatId = chat.id;
  if (editing) $('#messageInput').value = '';
  setReply(null);
  seenIds = null;
  shownMessages = [];
  markedId = null;
  $('#messages').replaceChildren();
  $('#emptyState').classList.add('hidden');
  $('#chatPanel').classList.remove('hidden');
  $('#app').classList.add('chat-open');
  $('#chatTitle').textContent = chatTitle(chat);
  $('#chatSubtitle').textContent = chatSubtitle(chat);
  setAvatar($('#chatAvatar'), chatAvatar(chat));
  renderSidebar();
  if (stopMessagesListener) stopMessagesListener();
  const messagesQuery = query(collection(db, 'chats', chat.id, 'messages'), orderBy('createdAt', 'asc'), limit(150));
  stopMessagesListener = onSnapshot(messagesQuery, snapshot => {
    renderMessages(snapshot.docs.map(item => ({ id: item.id, ...item.data() })));
  }, error => showToast(friendlyError(error)));
}
function renderMessages(messages) {
  const box = $('#messages');
  const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  const top = box.scrollTop;
  shownMessages = messages;
  let lastDay = '';
  box.replaceChildren();
  const known = seenIds;
  seenIds = new Set(messages.map(item => item.id));
  messages.forEach(message => {
    const bubble = document.createElement('div');
    bubble.className = 'message' + (message.authorUid === currentUser.uid ? ' mine' : '');
    if (known && !known.has(message.id)) bubble.classList.add('fresh');
    bubble.tabIndex = 0;
    attachMenu(bubble, message);
    if (message.replyTo) {
      const quote = document.createElement('div');
      quote.className = 'quote';
      quote.textContent = `${message.replyTo.author}: ${message.replyTo.text}`;
      bubble.append(quote);
    }
    if (message.type === 'text') bubble.append(message.text || '');
    else if (message.type === 'image' || message.type === 'sticker') {
      const image = document.createElement('img');
      image.src = message.data;
      image.alt = message.type === 'sticker' ? 'Стикер' : 'Фото';
      bubble.append(image);
    } else if (message.type === 'audio') {
      const audio = document.createElement('audio');
      audio.src = message.data;
      audio.controls = true;
      bubble.append(audio);
    }
    const time = document.createElement('small');
    const date = message.createdAt?.toDate ? message.createdAt.toDate() : new Date();
    time.textContent = (message.editedAt ? 'изменено ' : '') + date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    if (message.authorUid === currentUser.uid && currentChat.type === 'direct') {
      const other = currentChat.members.find(id => id !== currentUser.uid);
      const read = currentChat.lastRead?.[other];
      time.textContent += !message.createdAt ? ' 🕓' : (read && read.toMillis() >= message.createdAt.toMillis() ? ' ✓✓' : ' ✓');
    }
    const day = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    if (day !== lastDay) {
      lastDay = day;
      box.append(Object.assign(document.createElement('div'), { className: 'day', textContent: day }));
    }
    bubble.append(time);
    box.append(bubble);
  });
  box.scrollTop = stick || messages.at(-1)?.authorUid === currentUser.uid && !known?.has(messages.at(-1).id) ? box.scrollHeight : top;
  markRead();
}
async function markRead() {
  if (currentChat?.type !== 'direct' || document.visibilityState !== 'visible') return;
  if (innerWidth <= 700 && !$('#app').classList.contains('chat-open')) return;
  const last = shownMessages.findLast(item => item.authorUid !== currentUser.uid);
  if (!last?.createdAt || markedId === last.id) return;
  const read = currentChat.lastRead?.[currentUser.uid];
  if (read && read.toMillis() >= last.createdAt.toMillis()) return;
  markedId = last.id;
  try {
    await updateDoc(doc(db, 'chats', currentChat.id), { [`lastRead.${currentUser.uid}`]: serverTimestamp() });
  } catch (error) { markedId = null; }
}
document.addEventListener('visibilitychange', () => { if (currentUser) markRead(); });
async function sendMessage(message) {
  if (!currentChat || !currentUser) return;
  try {
    await addDoc(collection(db, 'chats', currentChat.id, 'messages'), {
      ...message,
      authorUid: currentUser.uid,
      createdAt: serverTimestamp()
    });
    await updateDoc(doc(db, 'chats', currentChat.id), { updatedAt: serverTimestamp(), lastSender: currentUser.uid, lastMessage: message.type === 'text' ? message.text.slice(0, 80) : (message.type === 'audio' ? 'Голосовое сообщение' : 'Фото') });
  } catch (error) {
    showToast(friendlyError(error));
  }
}
function sendText() {
  const input = $('#messageInput');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  input.style.height = '';
  if (editing) {
    const target = editing;
    setReply(null);
    changeMessage(target, text);
    return;
  }
  sendMessage(replyTo ? { type: 'text', text, replyTo } : { type: 'text', text });
  setReply(null);
}
$('#sendBtn').addEventListener('click', sendText);
$('#messageInput').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendText();
  }
});
$('#emojiPicker').innerHTML = emojis.map(emoji => `<button type="button">${emoji}</button>`).join('');
$('#emojiBtn').addEventListener('click', () => $('#emojiPicker').classList.toggle('hidden'));
$('#emojiPicker').querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
  $('#messageInput').value += button.textContent;
  $('#messageInput').focus();
}));
$('#attachBtn').addEventListener('click', () => $('#mediaFile').click());
$('#mediaFile').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const data = await imageToDataUrl(file, 1200, 0.68, 650000);
    await sendMessage({ type: 'image', data });
  } catch (error) {
    showToast('Фото слишком большое или не поддерживается. Попробуй другое изображение.');
  }
  event.target.value = '';
});
$('#recordBtn').addEventListener('click', async () => {
  if (recorder?.state === 'recording') {
    recorder.stop();
    $('#recordBtn').classList.remove('recording');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showToast('Запись голосовых доступна только через HTTPS.');
    return;
  }
  try {
    recordStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(recordStream);
    audioChunks = [];
    recorder.ondataavailable = event => { if (event.data.size) audioChunks.push(event.data); };
    recorder.onstop = async () => {
      const blob = new Blob(audioChunks, { type: recorder.mimeType || 'audio/webm' });
      recordStream?.getTracks().forEach(track => track.stop());
      recordStream = null;
      if (blob.size > 360000) {
        showToast('Голосовое получилось слишком длинным. Запиши покороче.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => sendMessage({ type: 'audio', data: reader.result });
      reader.readAsDataURL(blob);
    };
    recorder.start();
    $('#recordBtn').classList.add('recording');
  } catch (error) {
    showToast('Не удалось включить микрофон. Разреши доступ в браузере.');
  }
});

async function searchUsers(term) {
  const username = normalizeUsername(term);
  const box = $('#sidebarContent');
  box.replaceChildren();
  const needle = term.trim().toLowerCase();
  const matches = chats.filter(chat => `${chatTitle(chat)} ${chatSubtitle(chat)}`.toLowerCase().includes(needle.replace(/^@/, '')));
  if (matches.length) {
    appendSectionLabel(box, 'Мои чаты');
    matches.forEach(chat => box.append(createChatRow(chat)));
  }
  appendSectionLabel(box, 'Люди');
  if (username.length < 2) {
    const note = document.createElement('p');
    note.className = 'sidebar-hint';
    note.textContent = 'Введи минимум 2 символа юзернейма.';
    box.append(note);
    return;
  }
  try {
    const usersQuery = query(collection(db, 'users'), where('username', '>=', username), where('username', '<=', username + '\uf8ff'), limit(20));
    const result = await getDocs(usersQuery);
    if ($('#searchInput').value.trim() !== term) return;
    const found = result.docs.map(item => ({ uid: item.id, ...item.data() })).filter(user => user.uid !== currentUser.uid);
    if (!found.length) {
      const note = document.createElement('p');
      note.className = 'sidebar-hint';
      note.textContent = 'Никого не нашёл. Проверь юзернейм.';
      box.append(note);
      return;
    }
    found.forEach(user => box.append(createUserRow(user)));
  } catch (error) {
    showToast(friendlyError(error));
  }
}
function createUserRow(user) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'chat-item';
  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  setAvatar(avatar, user.avatar || '🐦');
  const copy = document.createElement('div');
  copy.className = 'item-copy';
  const name = document.createElement('b');
  name.textContent = user.displayName || user.username;
  const username = document.createElement('small');
  username.textContent = '@' + user.username;
  copy.append(name, username);
  row.append(avatar, copy);
  row.addEventListener('click', () => openProfile(user, false));
  return row;
}
async function startDirectChat(otherUser) {
  const members = [currentUser.uid, otherUser.uid].sort();
  const chatId = 'dm_' + members.join('_');
  const chatRef = doc(db, 'chats', chatId);
  try {
    const snapshot = await getDoc(chatRef);
    if (!snapshot.exists()) {
      await setDoc(chatRef, {
        members,
        type: 'direct',
        title: otherUser.displayName || otherUser.username,
        participants: {
          [currentUser.uid]: { uid: currentUser.uid, username: profile.username, displayName: profile.displayName || profile.username, avatar: profile.avatar || '🐦' },
          [otherUser.uid]: { uid: otherUser.uid, username: otherUser.username, displayName: otherUser.displayName || otherUser.username, avatar: otherUser.avatar || '🐦' }
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    const chat = { id: chatId, ...(snapshot.exists() ? snapshot.data() : {
      members,
      type: 'direct',
      title: otherUser.displayName || otherUser.username,
      participants: {
        [currentUser.uid]: { uid: currentUser.uid, username: profile.username, displayName: profile.displayName || profile.username, avatar: profile.avatar || '🐦' },
        [otherUser.uid]: { uid: otherUser.uid, username: otherUser.username, displayName: otherUser.displayName || otherUser.username, avatar: otherUser.avatar || '🐦' }
      }
    }) };
    activeTab = 'chats';
    markTab();
    $('#searchInput').value = '';
    openChat(chat);
  } catch (error) {
    showToast(friendlyError(error));
  }
}
$('#searchInput').addEventListener('input', () => {
  clearTimeout(searchTimer);
  const value = $('#searchInput').value.trim();
  if (!value) {
    activeTab = 'chats';
    markTab();
    renderSidebar();
    return;
  }
  activeTab = 'people';
  markTab();
  searchTimer = setTimeout(() => searchUsers(value), 350);
});
document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
  activeTab = button.dataset.tab;
  $('#searchInput').value = '';
  document.querySelectorAll('.tab').forEach(item => item.classList.toggle('active', item === button));
  renderSidebar();
}));
$('#profileBtn').addEventListener('click', () => openProfile(profile, true));
async function showUser(uid) {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) openProfile(snap.data(), false);
    else showToast('Профиль не найден');
  } catch (error) { showToast(friendlyError(error)); }
}
$('#peerBtn').addEventListener('click', async () => {
  if (currentChat?.type === 'favorites') return openProfile(profile, true);
  if (currentChat?.type !== 'direct') return;
  showUser(currentChat.members.find(id => id !== currentUser.uid));
});
function openProfile(user, own) {
  const box = $('#modalContent');
  box.innerHTML = `<div class="hero"><div class="avatar big"></div><h2>${esc(user.displayName || user.username)}</h2></div><div class="actions"></div><div class="card"><small>Имя пользователя</small><p>@${esc(user.username)}</p>${user.bio ? `<small>О себе</small><p>${esc(user.bio)}</p>` : ''}</div>`;
  setAvatar(box.querySelector('.avatar'), user.avatar);
  const actions = box.querySelector('.actions');
  const action = (label, run) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    button.addEventListener('click', run);
    actions.append(button);
  };
  const close = () => $('#modal').classList.add('hidden');
  if (own) action('Изменить профиль', () => {
    close();
    $('#app').classList.remove('chat-open');
    $('#searchInput').value = '';
    document.querySelector('.tab[data-tab="settings"]').click();
  });
  else action('Написать', () => { close(); startDirectChat(user); });
  action('Копировать @', () => navigator.clipboard.writeText('@' + user.username).then(() => showToast('Скопировано'), () => showToast('Не удалось скопировать')));
  if (!own) showMedia(box, user.uid);
  $('#modal').classList.add('sheet');
  $('#modal').classList.remove('hidden');
}
async function showMedia(box, uid) {
  const id = 'dm_' + [currentUser.uid, uid].sort().join('_');
  if (!chats.some(chat => chat.id === id)) return;
  const section = document.createElement('div');
  section.innerHTML = '<div class="segments"><button type="button" class="on">Медиа</button><button type="button">Голосовые</button></div><div class="media">Загрузка…</div>';
  box.append(section);
  const grid = section.querySelector('.media');
  try {
    const result = await getDocs(query(collection(db, 'chats', id, 'messages'), orderBy('createdAt', 'desc'), limit(150)));
    const items = result.docs.map(item => item.data());
    const buttons = section.querySelectorAll('button');
    const show = index => {
      buttons.forEach((button, i) => button.classList.toggle('on', i === index));
      const found = items.filter(item => index ? item.type === 'audio' : item.type === 'image' || item.type === 'sticker');
      grid.className = index ? 'media voices' : 'media';
      grid.replaceChildren(...found.map(item => Object.assign(document.createElement(index ? 'audio' : 'img'), index ? { src: item.data, controls: true } : { src: item.data, alt: 'Фото' })));
      if (!found.length) grid.textContent = index ? 'Голосовых пока нет' : 'Фото пока нет';
    };
    buttons.forEach((button, i) => button.addEventListener('click', () => show(i)));
    show(0);
  } catch (error) { grid.textContent = friendlyError(error); }
}
async function syncParticipants() {
  const uid = currentUser.uid;
  const me = { uid, username: profile.username, displayName: profile.displayName || profile.username, avatar: profile.avatar || '🐦' };
  const results = await Promise.allSettled(chats.filter(chat => chat.type === 'direct')
    .map(chat => updateDoc(doc(db, 'chats', chat.id), { [`participants.${uid}`]: me })));
  if (results.some(result => result.status === 'rejected')) showToast('Профиль сохранён, но обновился не во всех чатах');
}
async function changeMessage(message, text) {
  const chatId = currentChat.id;
  const isLast = shownMessages.at(-1)?.id === message.id;
  const previous = shownMessages.at(-2);
  const preview = item => !item ? '' : item.type === 'text' ? item.text.slice(0, 80) : item.type === 'audio' ? 'Голосовое сообщение' : 'Фото';
  try {
    const ref = doc(db, 'chats', chatId, 'messages', message.id);
    if (text === null) await deleteDoc(ref);
    else await updateDoc(ref, { text, editedAt: serverTimestamp() });
    if (isLast) await updateDoc(doc(db, 'chats', chatId), { lastMessage: text === null ? preview(previous) : text.slice(0, 80) });
  } catch (error) { showToast(friendlyError(error)); }
}
function setReply(value) {
  editing = null;
  replyTo = value;
  $('#replyBar').classList.toggle('hidden', !value);
  $('#replyText').textContent = value ? `${value.author}: ${value.text}` : '';
}
$('#replyCancel').addEventListener('click', () => {
  if (editing) $('#messageInput').value = '';
  setReply(null);
});
$('#messageInput').addEventListener('input', event => {
  event.target.style.height = 'auto';
  event.target.style.height = Math.min(event.target.scrollHeight + 2, 130) + 'px';
});
function closeMenu() {
  document.querySelector('.menu')?.remove();
}
function openMenu(message, x, y) {
  closeMenu();
  const text = message.type === 'text' ? message.text : (message.type === 'audio' ? 'Голосовое сообщение' : 'Фото');
  const author = message.authorUid === currentUser.uid ? (profile.displayName || profile.username) : chatTitle(currentChat);
  const actions = [['Ответить', () => { setReply({ author, text: text.slice(0, 120) }); $('#messageInput').focus(); }]];
  if (message.type === 'text') actions.push(['Копировать', () => navigator.clipboard.writeText(message.text).then(() => showToast('Скопировано'), () => showToast('Не удалось скопировать'))]);
  else actions.push(['Скачать', () => {
    const link = document.createElement('a');
    link.href = message.data;
    link.download = message.type === 'audio' ? 'golub-voice' : 'golub-photo.jpg';
    link.click();
  }]);
  if (message.authorUid === currentUser.uid) {
    if (message.type === 'text') actions.push(['Изменить', () => {
      setReply(null);
      editing = message;
      $('#replyBar').classList.remove('hidden');
      $('#replyText').textContent = 'Изменение: ' + message.text;
      $('#messageInput').value = message.text;
      $('#messageInput').focus();
    }]);
    actions.push(['Удалить у всех', () => { if (confirm('Удалить сообщение у всех?')) changeMessage(message, null); }]);
  }
  if (currentChat.type !== 'favorites') actions.push(['Сохранить в Избранное', async () => {
    const id = `fav_${currentUser.uid}`;
    const { id: _, authorUid, createdAt, replyTo: __, editedAt, ...copy } = message;
    try {
      await addDoc(collection(db, 'chats', id, 'messages'), { ...copy, authorUid: currentUser.uid, createdAt: serverTimestamp() });
      await updateDoc(doc(db, 'chats', id), { updatedAt: serverTimestamp(), lastMessage: text.slice(0, 80) });
      showToast('Сохранено в Избранное');
    } catch (error) { showToast(friendlyError(error)); }
  }]);
  const menu = document.createElement('div');
  menu.className = 'menu';
  actions.forEach(([label, run]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => { closeMenu(); run(); });
    menu.append(button);
  });
  document.body.append(menu);
  menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
}
function attachMenu(bubble, message) {
  let timer;
  let held = false;
  const stop = () => clearTimeout(timer);
  bubble.addEventListener('contextmenu', event => {
    event.preventDefault();
    stop();
    const rect = bubble.getBoundingClientRect();
    openMenu(message, event.clientX || rect.left, event.clientY || rect.bottom);
  });
  // долгое нажатие: Safari на iPhone не присылает contextmenu
  bubble.addEventListener('touchstart', event => {
    const { clientX, clientY } = event.touches[0];
    held = false;
    timer = setTimeout(() => { held = true; openMenu(message, clientX, clientY); }, 480);
  }, { passive: true });
  // после долгого нажатия отпускание пальца не должно нажимать пункт меню
  bubble.addEventListener('touchend', event => { stop(); if (held) event.preventDefault(); });
  ['touchmove', 'touchcancel'].forEach(name => bubble.addEventListener(name, stop, { passive: true }));
}
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.menu')) closeMenu();
  if (!event.target.closest('#emojiPicker, #emojiBtn')) $('#emojiPicker').classList.add('hidden');
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { closeMenu(); $('#modal').classList.add('hidden'); }
});
$('#logoutBtn').addEventListener('click', async () => {
  if (!confirm('Выйти из аккаунта? Переписки останутся в облаке.')) return;
  try { await signOut(auth); } catch (error) { showToast(friendlyError(error)); }
});
$('#backToListBtn').addEventListener('click', () => $('#app').classList.remove('chat-open'));
$('#modalClose').addEventListener('click', () => $('#modal').classList.add('hidden'));

function showToast(message) {
  let toast = $('#toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('visible'), 3500);
}

renderRegisterStep();

const nav = $('.tabs');
const tabButtons = [...nav.querySelectorAll('.tab')];
let shownTab = 1;
let drag = null;
function syncNav() {
  const index = tabButtons.findIndex(button => button.dataset.tab === activeTab);
  nav.style.setProperty('--i', index);
  $('#pageTitle').textContent = tabButtons[index].textContent;
  if (index !== shownTab && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('#sidebarContent').animate([{ opacity: 0, transform: `translateX(${index > shownTab ? 36 : -36}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  shownTab = index;
}
const position = x => {
  const rect = nav.getBoundingClientRect();
  return Math.min(2, Math.max(0, (x - rect.left - 6) / ((rect.width - 12) / 3) - .5));
};
tabButtons.forEach(button => button.addEventListener('click', syncNav));
nav.addEventListener('pointerdown', event => { drag = { x: event.clientX, moved: false }; });
nav.addEventListener('pointermove', event => {
  if (!drag) return;
  if (!drag.moved) {
    if (Math.abs(event.clientX - drag.x) < 6) return;
    drag.moved = true;
    nav.setPointerCapture(event.pointerId);
    nav.classList.add('dragging');
  }
  nav.style.setProperty('--i', position(event.clientX));
});
function endDrag(event) {
  if (drag?.moved) {
    nav.classList.remove('dragging');
    if (event.type === 'pointerup') tabButtons[Math.round(position(event.clientX))].click();
    else syncNav();
  }
  drag = null;
}
nav.addEventListener('pointerup', endDrag);
nav.addEventListener('pointercancel', endDrag);
