const $=s=>document.querySelector(s);
const KEY='golub_v03_state';
const emojis=['😀','😃','😄','😁','😆','😂','🤣','😊','😍','🥰','😘','😎','🤔','🙃','😭','😡','👍','👎','❤️','🩷','🔥','✨','🎉','🐦','🕊️','⭐','🌸','🍀','🐱','🐶','💌','💯','🙏','🤝','💀','🥹'];
let state=load(),step=1,setup={username:'',avatar:'🐦',password:''},current='fav',tab='chats',mediaUrl=null,recorder=null,recordChunks=[];
function load(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch{return null}}
function save(){localStorage.setItem(KEY,JSON.stringify(state))}
function init(){
 if(!state||!state.profile){$('#onboarding').classList.remove('hidden');renderStep()}
 else showApp();
}
function renderStep(){
 $('#stepLabel').textContent=`Шаг ${step} из 3`;
 $('#backBtn').classList.toggle('hidden',step===1);
 const c=$('#stepContent');
 if(step===1){$('#stepTitle').textContent='Придумай юзернейм';$('#stepHint').textContent='По нему тебя смогут найти другие люди. Начни с буквы или цифры.';c.innerHTML=`<input id="usernameField" maxlength="24" placeholder="например, golub_2026" value="${esc(setup.username)}">`}
 if(step===2){$('#stepTitle').textContent='Выбери аватарку';$('#stepHint').textContent='Можно выбрать смайлик, загрузить фото или пока пропустить.';c.innerHTML=`<div class="avatar-choices">${['🐦','🕊️','⭐','🐱','🐶','🌸','🔥','👾','💙','🍀','🦊','🐼'].map(e=>`<button class="avatar-choice ${setup.avatar===e?'chosen':''}" data-emoji="${e}">${e}</button>`).join('')}</div><button class="upload-choice" id="uploadAvatar">＋ Загрузить из галереи</button><p id="avatarStatus" style="font-size:12px;margin-top:10px">${setup.avatar.startsWith('data:')?'Фото выбрано':setup.avatar}</p>`;c.querySelectorAll('[data-emoji]').forEach(b=>b.onclick=()=>{setup.avatar=b.dataset.emoji;renderStep()});$('#uploadAvatar').onclick=()=>$('#avatarFile').click()}
 if(step===3){$('#stepTitle').textContent='Придумай пароль';$('#stepHint').textContent='Для этой демоверсии пароль сохранится только в браузере. Не используй настоящий пароль от других аккаунтов.';c.innerHTML=`<input id="passwordField" type="password" minlength="4" placeholder="Не короче 4 символов"><p style="font-size:12px;margin-top:10px">Позже подключим настоящую регистрацию, чтобы можно было входить с других устройств.</p>`}
 $('#nextBtn').textContent=step===3?'Создать аккаунт':'Далее';
}
$('#nextBtn').onclick=()=>{
 if(step===1){const v=$('#usernameField').value.trim().replace(/^@/,'');if(!/^[a-zA-Z0-9_]{3,24}$/.test(v)){alert('Юзернейм: 3–24 символа, только латинские буквы, цифры и _.');return}setup.username=v;step=2;renderStep()}
 else if(step===2){step=3;renderStep()}
 else{const p=$('#passwordField').value;if(p.length<4){alert('Пароль должен быть не короче 4 символов.');return}setup.password=p;state={profile:{username:setup.username,displayName:setup.username,avatar:setup.avatar,bio:''},password:p,chats:{fav:[]},contacts:[],groups:[],stickers:[]};save();$('#onboarding').classList.add('hidden');showApp()}
};
$('#backBtn').onclick=()=>{if(step>1){step--;renderStep()}};
$('#avatarFile').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{setup.avatar=r.result;renderStep()};r.readAsDataURL(f)};
function showApp(){$('#app').classList.remove('hidden');$('#onboarding').classList.add('hidden');updateProfile();renderSidebar();openChat('fav')}
function updateProfile(){const p=state.profile;$('#miniName').textContent=p.displayName||p.username;$('#miniHandle').textContent='@'+p.username;setAvatar($('#miniAvatar'),p.avatar)}
function setAvatar(el,v){el.innerHTML='';if(v&&v.startsWith('data:')){const im=document.createElement('img');im.src=v;el.append(im)}else el.textContent=v||'🐦'}
function renderSidebar(){
 const box=$('#sidebarContent');box.innerHTML='';
 if(tab==='chats'){
  box.innerHTML='<div class="section-label">Личные чаты</div>';
  box.append(chatRow('fav','⭐','Избранное','Личные заметки'));
  const all=[...(state.contacts||[]),...(state.groups||[])];
  if(all.length){box.insertAdjacentHTML('beforeend','<div class="section-label">Недавние</div>');all.forEach(x=>box.append(chatRow(x.id,x.avatar||'👥',x.name,x.last||'Начать переписку')))}
 }else if(tab==='people'){
  box.innerHTML='<div class="section-label">Стая</div><p style="padding:8px 10px;color:var(--muted);font-size:13px">Здесь появятся настоящие пользователи, когда подключим сервер.</p><button class="btn secondary" id="demoPerson">＋ Добавить демо-контакт</button><div id="peopleList"></div>';
  $('#demoPerson').onclick=()=>{const name=prompt('Имя демо-пользователя');if(!name)return;const u=prompt('Юзернейм без @','friend_01');if(!u)return;const id='u_'+Date.now();state.contacts.push({id,name,username:u,avatar:'🙂',last:'Новый контакт'});state.chats[id]=[];save();renderSidebar()}
  const list=$('#peopleList');(state.contacts||[]).forEach(x=>list.append(chatRow(x.id,x.avatar||'🙂',x.name,'@'+x.username)))
 }else{
  box.innerHTML=`<div class="section-label">Мой голубь</div><div style="padding:10px"><div style="display:flex;align-items:center;gap:12px;margin-bottom:15px"><div class="avatar" id="settingsAvatar"></div><div><b>${esc(state.profile.displayName)}</b><small style="display:block;color:var(--muted)">@${esc(state.profile.username)}</small></div></div><label>Имя</label><input id="displayName" value="${esc(state.profile.displayName)}" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin:6px 0 12px"><label>О себе</label><textarea id="bioField" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin:6px 0 12px">${esc(state.profile.bio||'')}</textarea><label>Тема</label><select id="themeSelect" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:9px;margin:6px 0 14px"><option value="light">Светлая</option><option value="dark">Тёмная</option></select><button class="btn primary" id="saveProfile">Сохранить</button><p style="font-size:12px;margin-top:15px">Демо-аккаунт хранится на этом устройстве. Не используй настоящий пароль.</p></div>`;
  setAvatar($('#settingsAvatar'),state.profile.avatar);$('#themeSelect').value=document.body.classList.contains('dark')?'dark':'light';
  $('#saveProfile').onclick=()=>{state.profile.displayName=$('#displayName').value.trim()||state.profile.username;state.profile.bio=$('#bioField').value;document.body.classList.toggle('dark',$('#themeSelect').value==='dark');save();updateProfile();renderSidebar()}
 }
}
function chatRow(id,avatar,name,preview){const el=document.createElement('div');el.className='chat-item'+(current===id?' selected':'');const av=document.createElement('div');av.className='avatar';setAvatar(av,avatar);const cp=document.createElement('div');cp.className='item-copy';cp.innerHTML=`<b>${esc(name)}</b><small>${esc(preview)}</small>`;el.append(av,cp);el.onclick=()=>openChat(id);return el}
function openChat(id){
 current=id;const obj=findChat(id);$('#emptyState').classList.add('hidden');$('#chatPanel').classList.remove('hidden');$('#app').classList.add('chat-open');
 $('#chatTitle').textContent=obj.name;$('#chatSubtitle').textContent=id==='fav'?'Личные заметки':(obj.username?'@'+obj.username:'Группа');setAvatar($('#chatAvatar'),obj.avatar||'⭐');
 renderMessages();if(tab==='chats')renderSidebar();
}
function findChat(id){if(id==='fav')return{name:'Избранное',avatar:'⭐'};return [...(state.contacts||[]),...(state.groups||[])].find(x=>x.id===id)||{name:'Чат',avatar:'👥'}}
function renderMessages(){const box=$('#messages');box.innerHTML='';(state.chats[current]||[]).forEach(m=>{const el=document.createElement('div');el.className='message mine';if(m.type==='text')el.append(document.createTextNode(m.text));if(m.type==='image'){const im=document.createElement('img');im.src=m.data;el.append(im)}if(m.type==='video'){const v=document.createElement('video');v.src=m.data;v.controls=true;el.append(v)}if(m.type==='audio'){const a=document.createElement('audio');a.src=m.data;a.controls=true;el.append(a)}if(m.type==='sticker'){const im=document.createElement('img');im.src=m.data;el.append(im)}const time=document.createElement('small');time.textContent=m.time||'';el.append(time);box.append(el)});box.scrollTop=box.scrollHeight}
function addMessage(m){state.chats[current]??=[];state.chats[current].push({...m,time:new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})});save();renderMessages();renderSidebar()}
function sendText(){const v=$('#messageInput').value.trim();if(!v)return;addMessage({type:'text',text:v});$('#messageInput').value=''}
$('#sendBtn').onclick=sendText;$('#messageInput').onkeydown=e=>{if(e.key==='Enter')sendText()};
$('#emojiBtn').onclick=()=>$('#emojiPicker').classList.toggle('hidden');
$('#emojiPicker').innerHTML=emojis.map(e=>`<button>${e}</button>`).join('');$('#emojiPicker').querySelectorAll('button').forEach(b=>b.onclick=()=>{$('#messageInput').value+=b.textContent;$('#messageInput').focus()});
$('#attachBtn').onclick=()=>$('#mediaFile').click();
$('#mediaFile').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>addMessage({type:f.type.startsWith('video')?'video':'image',data:r.result});r.readAsDataURL(f);e.target.value=''};
$('#recordBtn').onclick=async()=>{
 if(recorder&&recorder.state==='recording'){recorder.stop();$('#recordBtn').textContent='🎙';return}
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){alert('Запись голоса недоступна. Открой приложение через HTTPS или localhost и разреши доступ к микрофону.');return}
 try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});recorder=new MediaRecorder(stream);recordChunks=[];recorder.ondataavailable=e=>{if(e.data.size)recordChunks.push(e.data)};recorder.onstop=()=>{const blob=new Blob(recordChunks,{type:recorder.mimeType||'audio/webm'});const reader=new FileReader();reader.onload=()=>addMessage({type:'audio',data:reader.result});reader.readAsDataURL(blob);stream.getTracks().forEach(t=>t.stop())};recorder.start();$('#recordBtn').textContent='⏹'}
 catch(err){alert('Не удалось включить микрофон. Проверь разрешение браузера и попробуй открыть через HTTPS.')}
};
$('#searchInput').oninput=()=>{const q=$('#searchInput').value.trim().toLowerCase();if(!q){tab='chats';document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));renderSidebar();return}tab='people';document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));const box=$('#sidebarContent');box.innerHTML='<div class="section-label">Результаты поиска</div>';const matches=[...(state.contacts||[]),...(state.groups||[])].filter(x=>(x.name+' '+x.username).toLowerCase().includes(q.replace('@','')));if(!matches.length)box.insertAdjacentHTML('beforeend','<p style="padding:10px;color:var(--muted)">Ничего не найдено. Пока поиск работает только по демо-контактам.</p>');matches.forEach(x=>box.append(chatRow(x.id,x.avatar||'👥',x.name,'@'+(x.username||''))))};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));renderSidebar()});
$('#profileBtn').onclick=()=>{tab='settings';document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab==='settings'));renderSidebar()};
$('#logoutBtn').onclick=()=>{if(!confirm('Выйти из демо-аккаунта? Данные останутся в этом браузере.'))return;$('#app').classList.add('hidden');$('#onboarding').classList.remove('hidden');step=1;setup={username:'',avatar:'🐦',password:''};renderStep()};
$('#chatMenuBtn').onclick=()=>{if(current==='fav'){if(confirm('Очистить Избранное?')){state.chats.fav=[];save();renderMessages()}}else alert('Меню чата добавим в следующей версии.')};
$('#modalClose').onclick=()=>$('#modal').classList.add('hidden');
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
init();