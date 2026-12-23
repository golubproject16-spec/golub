import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, deleteUser } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, runTransaction, collection, query, where, onSnapshot, addDoc, orderBy, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCzMNMTdrUC-IGOgKgWQGOmUWwgRnOWJZ8',
  authDomain: 'golub-messenger-84ba4.firebaseapp.com',
  projectId: 'golub-messenger-84ba4',
  storageBucket: 'golub-messenger-84ba4.firebasestorage.app',
  messagingSenderId: '301282478962',
  appId: '1:301282478962:web:5924dafc70e47f845f2beb',
  measurementId: 'G-HXCWVGZEQX'
};
const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = getFirestore(fb);
const $ = s => document.querySelector(s);
const emojis = ['😀','😃','😄','😁','😆','😂','🤣','😊','😍','🥰','😘','😎','🤔','🙃','😭','😡','👍','👎','❤️','🩷','🔥','✨','🎉','🐦','🕊️','⭐','🌸','🍀','🐱','🐶','💌','💯','🙏','🤝','💀','🥹'];
let profile = null, current = 'fav', tab = 'chats', authMode = 'register', selectedAvatar = '🐦';
let stopChats = null, stopMessages = null, currentChat = null, recorder = null, recordChunks = [], creatingAccount = false;

function esc(s){return String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function showError(err){console.error(err);let msg='Что-то пошло не так. Попробуй ещё раз.';if(err?.code==='auth/email-already-in-use')msg='Эта почта уже зарегистрирована. Войди в аккаунт.';else if(err?.code==='auth/invalid-email')msg='Проверь адрес электронной почты.';else if(err?.code==='auth/weak-password')msg='Пароль должен содержать минимум 6 символов.';else if(err?.code==='auth/invalid-credential')msg='Неверная почта или пароль.';else if(err?.code==='permission-denied')msg='Firebase запретил доступ. Проверь опубликованные правила Firestore.';else if(err?.message)msg=err.message;alert(msg);}
function setAvatar(el,v){el.innerHTML='';if(v?.startsWith('data:')){const im=document.createElement('img');im.src=v;el.append(im);}else el.textContent=v||'🐦';}
function showAuth(){ $('#app').classList.add('hidden');$('#onboarding').classList.remove('hidden');renderAuth(); }
function renderAuth(){
 $('#stepLabel').textContent=authMode==='register'?'Создание аккаунта':'Вход в аккаунт';
 $('#stepTitle').textContent=authMode==='register'?'Добро пожаловать в Голубь':'С возвращением!';
 $('#stepHint').textContent=authMode==='register'?'Создай аккаунт, чтобы переписываться с другими людьми.':'Введи почту и пароль от своего аккаунта.';
 $('#stepContent').innerHTML=authMode==='register'?`<label>Юзернейм</label><input id="usernameField" maxlength="24" placeholder="например, golub_2026"><label style="display:block;margin-top:12px">Электронная почта</label><input id="emailField" type="email" autocomplete="email" placeholder="name@example.com"><label style="display:block;margin-top:12px">Пароль</label><input id="passwordField" type="password" autocomplete="new-password" placeholder="Минимум 6 символов"><div class="avatar-choices" style="margin-top:16px">${['🐦','🕊️','⭐','🐱','🐶','🌸','🔥','👾','💙','🍀','🦊','🐼'].map(e=>`<button class="avatar-choice ${selectedAvatar===e?'chosen':''}" data-emoji="${e}">${e}</button>`).join('')}</div><small style="color:var(--muted)">Выбери аватарку</small>`:`<label>Электронная почта</label><input id="emailField" type="email" autocomplete="email" placeholder="name@example.com"><label style="display:block;margin-top:12px">Пароль</label><input id="passwordField" type="password" autocomplete="current-password" placeholder="Твой пароль">`;
 $('#stepContent').querySelectorAll('[data-emoji]').forEach(b=>b.onclick=()=>{selectedAvatar=b.dataset.emoji;renderAuth();});
 $('#backBtn').classList.add('hidden');$('#nextBtn').textContent=authMode==='register'?'Создать аккаунт':'Войти';
 $('#authSwitch')?.remove();const sw=document.createElement('button');sw.id='authSwitch';sw.className='upload-choice';sw.style.marginTop='14px';sw.textContent=authMode==='register'?'Уже есть аккаунт? Войти':'Нет аккаунта? Зарегистрироваться';sw.onclick=()=>{authMode=authMode==='register'?'login':'register';renderAuth();};$('#stepContent').append(sw);
}
$('#nextBtn').onclick=async()=>{
 const email=$('#emailField')?.value.trim(),password=$('#passwordField')?.value;
 if(!email||!password){alert('Заполни почту и пароль.');return;}
 $('#nextBtn').disabled=true;$('#nextBtn').textContent='Подожди…';
 try{
  if(authMode==='login'){await signInWithEmailAndPassword(auth,email,password);}
  else{
   const username=$('#usernameField').value.trim().replace(/^@/,'').toLowerCase();
   if(!/^[a-z0-9_]{3,24}$/.test(username)){alert('Юзернейм: 3–24 символа, латинские буквы, цифры и _.');return;}
   if(password.length<6){alert('Пароль должен быть не короче 6 символов.');return;}
   creatingAccount=true;const credential=await createUserWithEmailAndPassword(auth,email,password);const uid=credential.user.uid;
   try{
    await runTransaction(db,async tx=>{const nameRef=doc(db,'usernames',username);const nameSnap=await tx.get(nameRef);if(nameSnap.exists())throw new Error('Этот юзернейм уже занят. Придумай другой.');tx.set(nameRef,{uid});tx.set(doc(db,'users',uid),{username,displayName:username,avatar:selectedAvatar,bio:'',createdAt:serverTimestamp()});});
   }catch(e){try{await deleteUser(credential.user);}catch{}creatingAccount=false;throw e;}
   creatingAccount=false;const fresh=await getDoc(doc(db,'users',uid));profile={uid,...fresh.data()};showApp();
  }
 }catch(e){showError(e);}finally{$('#nextBtn').disabled=false;$('#nextBtn').textContent=authMode==='register'?'Создать аккаунт':'Войти';}
};
$('#backBtn').onclick=()=>{};

onAuthStateChanged(auth,async user=>{
 if(creatingAccount)return;
 if(!user){profile=null;cleanupListeners();showAuth();return;}
 try{const snap=await getDoc(doc(db,'users',user.uid));if(!snap.exists()){alert('Профиль не найден. Напиши мне — поправим.');await signOut(auth);return;}profile={uid:user.uid,...snap.data()};showApp();}
 catch(e){showError(e);}
});
function cleanupListeners(){if(stopChats)stopChats();if(stopMessages)stopMessages();stopChats=stopMessages=null;}
async function showApp(){ $('#onboarding').classList.add('hidden');$('#app').classList.remove('hidden');updateProfile();try{await setDoc(doc(db,'chats','fav_'+profile.uid),{members:[profile.uid],memberProfiles:{[profile.uid]:{username:profile.username,displayName:profile.displayName||profile.username,avatar:profile.avatar}},favorite:true},{merge:true});}catch(e){showError(e);}renderSidebar();listenChats();openChat('fav'); }
function updateProfile(){const p=profile;$('#miniName').textContent=p.displayName||p.username;$('#miniHandle').textContent='@'+p.username;setAvatar($('#miniAvatar'),p.avatar);}
function renderSidebar(){
 const box=$('#sidebarContent');box.innerHTML='';
 if(tab==='chats'){box.innerHTML='<div class="section-label">Личные чаты</div>';box.append(chatRow('fav','⭐','Избранное','Личные заметки'));const chats=(window.golubChats||[]).filter(c=>!c.favorite);chats.forEach(c=>{const other=(c.members||[]).find(x=>x!==profile.uid);const p=(c.memberProfiles||{})[other]||{};box.append(chatRow(c.id,p.avatar||'🙂',p.displayName||p.username||'Пользователь','Открыть переписку'));});}
 else if(tab==='people'){box.innerHTML='<div class="section-label">Стая</div><p style="padding:8px 10px;color:var(--muted);font-size:13px">Найди человека по точному юзернейму.</p><div id="peopleResults"></div>';const q=$('#searchInput').value.trim().replace(/^@/,'').toLowerCase();if(q)searchPeople(q);}
 else{box.innerHTML=`<div class="section-label">Мой голубь</div><div style="padding:10px"><div style="display:flex;align-items:center;gap:12px;margin-bottom:15px"><div class="avatar" id="settingsAvatar"></div><div><b>${esc(profile.displayName||profile.username)}</b><small style="display:block;color:var(--muted)">@${esc(profile.username)}</small></div></div><label>Имя</label><input id="displayName" value="${esc(profile.displayName||profile.username)}" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin:6px 0 12px"><label>О себе</label><textarea id="bioField" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin:6px 0 12px">${esc(profile.bio||'')}</textarea><label>Тема</label><select id="themeSelect" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin:6px 0 14px"><option value="light">Светлая</option><option value="dark">Тёмная</option></select><button class="btn primary" id="saveProfile">Сохранить</button><button class="btn secondary" id="logoutAccount" style="margin-left:7px">Выйти</button><p style="font-size:12px;margin-top:15px">Аккаунт хранится в Firebase. Почта нужна для входа и восстановления доступа.</p></div>`;setAvatar($('#settingsAvatar'),profile.avatar);$('#themeSelect').value=document.body.classList.contains('dark')?'dark':'light';$('#saveProfile').onclick=async()=>{const patch={displayName:$('#displayName').value.trim()||profile.username,bio:$('#bioField').value.trim()};try{await setDoc(doc(db,'users',profile.uid),patch,{merge:true});profile={...profile,...patch};updateProfile();renderSidebar();}catch(e){showError(e);}};$('#logoutAccount').onclick=()=>signOut(auth);}
}
function chatRow(id,avatar,name,preview){const el=document.createElement('div');el.className='chat-item'+(current===id?' selected':'');const av=document.createElement('div');av.className='avatar';setAvatar(av,avatar);const cp=document.createElement('div');cp.className='item-copy';cp.innerHTML=`<b>${esc(name)}</b><small>${esc(preview)}</small>`;el.append(av,cp);el.onclick=()=>openChat(id);return el;}
function listenChats(){if(stopChats)stopChats();const q=query(collection(db,'chats'),where('members','array-contains',profile.uid));stopChats=onSnapshot(q,snap=>{window.golubChats=snap.docs.map(d=>({id:d.id,...d.data()}));if(tab==='chats')renderSidebar();},showError);}
async function openChat(id){current=id;if(stopMessages){stopMessages();stopMessages=null;}$('#emptyState').classList.add('hidden');$('#chatPanel').classList.remove('hidden');$('#app').classList.add('chat-open');if(id==='fav'){$('#chatTitle').textContent='Избранное';$('#chatSubtitle').textContent='Личные заметки';setAvatar($('#chatAvatar'),'⭐');listenMessages('fav');return;}const chat=(window.golubChats||[]).find(c=>c.id===id);const other=(chat?.members||[]).find(x=>x!==profile.uid);const p=chat?.memberProfiles?.[other]||{};$('#chatTitle').textContent=p.displayName||p.username||'Чат';$('#chatSubtitle').textContent=p.username?'@'+p.username:'Личная переписка';setAvatar($('#chatAvatar'),p.avatar||'🙂');listenMessages(id);}
function listenMessages(chatId){const realChatId=chatId==='fav'?'fav_'+profile.uid:chatId;const ref=collection(db,'chats',realChatId,'messages');const q=query(ref,orderBy('createdAt'));stopMessages=onSnapshot(q,snap=>{const box=$('#messages');box.innerHTML='';snap.docs.forEach(d=>{const m=d.data();const el=document.createElement('div');el.className='message '+(m.authorUid===profile.uid?'mine':'');if(m.type==='text')el.append(document.createTextNode(m.text||''));if(m.type==='image'||m.type==='sticker'){const im=document.createElement('img');im.src=m.data;el.append(im);}if(m.type==='video'){const v=document.createElement('video');v.src=m.data;v.controls=true;el.append(v);}if(m.type==='audio'){const a=document.createElement('audio');a.src=m.data;a.controls=true;el.append(a);}const time=document.createElement('small');time.textContent=m.createdAt?.toDate?m.createdAt.toDate().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):'';el.append(time);box.append(el);});box.scrollTop=box.scrollHeight;},showError);}
async function addMessage(m){try{const realChatId=current==='fav'?'fav_'+profile.uid:current;const path=collection(db,'chats',realChatId,'messages');await addDoc(path,{...m,authorUid:profile.uid,createdAt:serverTimestamp()});}catch(e){showError(e);}}
async function sendText(){const v=$('#messageInput').value.trim();if(!v)return;$('#messageInput').value='';await addMessage({type:'text',text:v});}
$('#sendBtn').onclick=sendText;$('#messageInput').onkeydown=e=>{if(e.key==='Enter')sendText();};
$('#emojiBtn').onclick=()=>$('#emojiPicker').classList.toggle('hidden');$('#emojiPicker').innerHTML=emojis.map(e=>`<button>${e}</button>`).join('');$('#emojiPicker').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('#messageInput').value+=b.textContent;$('#messageInput').focus();});
$('#attachBtn').onclick=()=>$('#mediaFile').click();
$('#mediaFile').onchange=e=>{const f=e.target.files[0];if(!f)return;alert('Вложения подключим после настройки Firebase Storage. Сейчас отправляются текстовые сообщения.');e.target.value='';};
$('#recordBtn').onclick=()=>alert('Голосовые сообщения подключим следующим этапом через Firebase Storage.');
async function searchPeople(username){const box=$('#peopleResults');box.innerHTML='';if(username===profile.username){box.innerHTML='<p style="padding:10px">Это ты 🙂</p>';return;}try{const s=await getDoc(doc(db,'usernames',username));if(!s.exists()){box.innerHTML='<p style="padding:10px;color:var(--muted)">Пользователь не найден.</p>';return;}const u=await getDoc(doc(db,'users',s.data().uid));if(!u.exists())return;const p=u.data();const row=chatRow('user:'+s.data().uid,p.avatar||'🙂',p.displayName||p.username,'@'+p.username);row.onclick=()=>startChat(s.data().uid,p);box.append(row);}catch(e){showError(e);}}
async function startChat(otherUid,other){try{const members=[profile.uid,otherUid].sort();const chatId=members.join('_');const ref=doc(db,'chats',chatId);await setDoc(ref,{members,memberProfiles:{[profile.uid]:{username:profile.username,displayName:profile.displayName||profile.username,avatar:profile.avatar},[otherUid]:{username:other.username,displayName:other.displayName||other.username,avatar:other.avatar}},createdAt:serverTimestamp()},{merge:true});tab='chats';document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));renderSidebar();openChat(chatId);}catch(e){showError(e);}}
$('#searchInput').oninput=()=>{const q=$('#searchInput').value.trim();if(!q){tab='chats';document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));renderSidebar();return;}tab='people';document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));renderSidebar();};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));renderSidebar();});
$('#profileBtn').onclick=()=>{tab='settings';document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab==='settings'));renderSidebar();};
$('#logoutBtn').onclick=()=>signOut(auth);$('#chatMenuBtn').onclick=()=>alert('Меню чата добавим позже.');$('#modalClose').onclick=()=>$('#modal').classList.add('hidden');
const backToListBtn = document.createElement('button');
backToListBtn.className = 'icon-btn';
backToListBtn.textContent = '←';
backToListBtn.title = 'Назад к разделам';
backToListBtn.style.fontSize = '25px';

document.querySelector('.chat-header').prepend(backToListBtn);

backToListBtn.onclick = () => {
  $('#app').classList.remove('chat-open');
  $('#chatPanel').classList.add('hidden');
  $('#emptyState').classList.remove('hidden');
};
