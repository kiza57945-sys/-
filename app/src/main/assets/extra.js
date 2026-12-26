const EMOJI = { like:'👍', love:'❤️', haha:'😂', wow:'😮', sad:'😢', angry:'😡' };
Object.assign(AR, { updating:'يتم تنزيل التحديث…', closed:'التسجيل مغلق حالياً', messages:'الرسائل', message:'مراسلة', noChats:'أضف أصدقاء لتبدأ المحادثة', msg:'اكتب رسالة…', savedPosts:'المحفوظات', savePost:'حفظ المنشور', unsave:'إزالة من المحفوظات', report:'إبلاغ', reason:'ما سبب الإبلاغ؟', reported:'وصل بلاغك', already:'أبلغت عن هذا المنشور من قبل', done:'تم', console:'مركز التحكم', banned:'تم إيقاف حسابك', maint:'التطبيق تحت الصيانة، عد قريباً', update:'يتوفر تحديث جديد', download:'تنزيل' });
Object.assign(EN, { updating:'Downloading update…', closed:'Sign-up is closed', messages:'Messages', message:'Message', noChats:'Add friends to start chatting', msg:'Write a message…', savedPosts:'Saved', savePost:'Save post', unsave:'Remove from saved', report:'Report', reason:'Why are you reporting this?', reported:'Report sent', already:'You already reported this', done:'Done', console:'Control Center', banned:'Your account is suspended', maint:'Under maintenance, check back soon', update:'A new version is available', download:'Download' });

let settings = {}, newBuild = null, live = null;
const BUILD = +new URLSearchParams(location.search).get('build') || 0;
const isDev = () => profile?.role === 'developer';

async function gate() {
  settings = (await sb.from('app_settings').select('*').single()).data || {};
  const block = profile.banned ? t('banned') : settings.maintenance && !isDev() ? t('maint') : '';
  if (block) {
    app.innerHTML = `<div class="blocked"><img src="logo.png" alt=""><h2>${block}</h2><button class="btn alt" data-a="logout">${t('logout')}</button></div>`;
    return false;
  }
  if (BUILD && newBuild === null) {
    newBuild = 0;
    fetch('https://api.github.com/repos/kiza57945-sys/-/releases/latest').then(r => r.json())
      .then(r => { const n = +String(r.tag_name).slice(1); if (n > BUILD) { newBuild = n; if (tab === 'home') go('home'); toast(t('updating')); location.href = apkUrl(n); } }).catch(() => {});
  }
  return true;
}
const apkUrl = n => `https://github.com/kiza57945-sys/-/releases/download/v${n}/Socialix.apk`;
const banner = () =>
  (settings.announcement ? `<div class="notice">📣 <span dir="auto">${esc(settings.announcement)}</span></div>` : '') +
  (newBuild ? `<div class="notice">✨ <span>${t('update')}</span><a class="btn" href="${apkUrl(newBuild)}">${t('download')}</a></div>` : '');

const profileExtras = (id, r, p) => id === me
  ? `<div class="extras"><button class="btn alt" data-a="saved">🔖 ${t('savedPosts')}</button>${isDev() ? `<button class="btn glow" data-a="console">⚡ ${t('console')}</button>` : ''}</div>`
  : r?.status === 'accepted' ? `<div class="extras"><button class="btn" data-a="chat" data-u="${id}" data-n="${esc(p.name)}">${t('message')}</button></div>` : '';

function page(id, title, body) {
  document.getElementById(id)?.remove();
  const s = document.createElement('section');
  s.className = 'page'; s.id = id;
  s.innerHTML = `<div class="bar"><button data-a="close" aria-label="${t('back')}">${lang === 'ar' ? '→' : '←'}</button><h2>${esc(title)}</h2></div><div class="body">${body}</div>`;
  app.append(s);
  return s;
}
function onClose() { if (!document.getElementById('chat') && live) { sb.removeChannel(live); live = null; } }

/* reactions: tap to like, hold for more */
async function react(el, reaction) {
  const post = +el.closest('article').dataset.id, had = el.classList.contains('liked'), n = el.querySelector('span');
  await run(!reaction ? sb.from('likes').delete().eq('post_id', post).eq('user_id', me)
    : had ? sb.from('likes').update({ reaction }).eq('post_id', post).eq('user_id', me)
    : sb.from('likes').insert({ post_id:post, reaction }));
  el.classList.toggle('liked', !!reaction);
  el.querySelector('i').innerHTML = reaction ? EMOJI[reaction] : I.heart;
  n.textContent = +n.textContent + (reaction ? (had ? 0 : 1) : -1);
}
let hold, held = false;
const stopHold = () => clearTimeout(hold);
app.addEventListener('pointerdown', e => {
  const el = e.target.closest('[data-a=like]');
  held = false;
  if (!el) return;
  hold = setTimeout(() => {
    held = true;
    document.querySelector('.picker')?.remove();
    const p = document.createElement('div');
    p.className = 'picker';
    p.innerHTML = Object.entries(EMOJI).map(([k, v]) => `<button data-r="${k}">${v}</button>`).join('');
    p.onclick = ev => { ev.stopPropagation(); const r = ev.target.dataset.r; if (r) { p.remove(); react(el, r).catch(() => {}); } };
    el.closest('article').append(p);
  }, 380);
});
['pointerup', 'pointercancel', 'pointermove'].forEach(ev => app.addEventListener(ev, e => { if (ev !== 'pointermove' || Math.abs(e.movementY) > 4) stopHold(); }));
app.addEventListener('contextmenu', e => { if (e.target.closest('[data-a=like]')) e.preventDefault(); });
// the click that ends a long press must not also toggle the like
app.addEventListener('click', e => { if (held && e.target.closest('[data-a=like]')) { e.stopPropagation(); held = false; } else if (!e.target.closest('.picker')) document.querySelector('.picker')?.remove(); }, true);

const chatBubble = m => `<p class="bubble ${m.sender === me ? 'mine' : ''}" data-m="${m.id}" dir="auto">${esc(m.body)}<small>${ago(m.created_at)}</small></p>`;
async function openChat(other, name) {
  const s = page('chat', name, `<div class="thread"></div><form class="composer"><input class="input" maxlength="2000" placeholder="${t('msg')}" dir="auto"><button class="btn">${t('send')}</button></form>`);
  const box = s.querySelector('.thread');
  const add = m => { if (!box.querySelector(`[data-m="${m.id}"]`)) { box.insertAdjacentHTML('beforeend', chatBubble(m)); box.scrollTop = box.scrollHeight; } };
  const read = () => sb.from('messages').update({ read:true }).eq('sender', other).eq('recipient', me).eq('read', false).then(() => {});
  if (live) sb.removeChannel(live);
  live = sb.channel('dm-' + other).on('postgres_changes', { event:'INSERT', schema:'public', table:'messages', filter:`recipient=eq.${me}` }, x => { if (x.new.sender === other) { add(x.new); read(); } }).subscribe();
  const list = await run(sb.from('messages').select('*').or(`and(sender.eq.${me},recipient.eq.${other}),and(sender.eq.${other},recipient.eq.${me})`).order('id', { ascending:false }).limit(100));
  list.reverse().forEach(add); read();
  s.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const input = e.target.querySelector('input'), body = input.value.trim();
    if (!body) return;
    input.value = '';
    try { add(await run(sb.from('messages').insert({ recipient:other, body }).select().single())); } catch { input.value = body; }
  };
}

Object.assign(actions, {
  close(el) { el.closest('.page').remove(); onClose(); },
  async inbox() {
    const [rel, unreadMsgs] = await Promise.all([relations(), run(sb.from('messages').select('sender').eq('recipient', me).eq('read', false))]);
    const friends = [...rel.values()].filter(r => r.status === 'accepted');
    page('inbox', t('messages'), friends.map(r => { const n = unreadMsgs.filter(m => m.sender === r.other.id).length; return `<button class="card row" style="width:100%" data-a="chat" data-u="${r.other.id}" data-n="${esc(r.other.name)}">${av(r.other)}<span class="grow">${who(r.other)}</span>${n ? `<b class="pill">${n}</b>` : ''}</button>`; }).join('') || `<div class="empty">${t('noChats')}</div>`);
  },
  chat(el) { return openChat(el.dataset.u, el.dataset.n); },
  async saved() {
    const rows = await run(sb.from('saved').select(`created_at, post:posts(${POST})`).order('created_at', { ascending:false }).limit(50));
    app.querySelector('main').innerHTML = `<button class="btn alt" data-a="go" data-to="profile">${t('back')}</button>${feed(rows.map(r => r.post).filter(Boolean))}`;
  },
  menu(el) {
    const card = el.closest('article'), id = +card.dataset.id, own = el.dataset.u === me, kept = !!el.dataset.saved;
    const s = sheet(`<button class="opt" id="sv">🔖 ${t(kept ? 'unsave' : 'savePost')}</button>${own ? '' : `<button class="opt" id="rp">🚩 ${t('report')}</button>`}${own || isDev() ? `<button class="opt danger" id="dl">🗑️ ${t('del')}</button>` : ''}`);
    s.querySelector('#sv').onclick = async () => {
      await run(kept ? sb.from('saved').delete().eq('post_id', id).eq('user_id', me) : sb.from('saved').insert({ post_id:id }));
      el.dataset.saved = kept ? '' : 1; s.remove(); toast(t('done'));
    };
    s.querySelector('#rp')?.addEventListener('click', () => {
      const f = sheet(`<h3>${t('reason')}</h3><textarea class="input" maxlength="300" dir="auto"></textarea><button class="primary">${t('report')}</button>`);
      f.querySelector('.primary').onclick = async () => {
        const reason = f.querySelector('textarea').value.trim();
        if (!reason) return;
        const { error } = await sb.from('reports').insert({ post_id:id, reason });
        f.remove(); toast(t(!error ? 'reported' : error.code === '23505' ? 'already' : 'err'));
      };
    });
    s.querySelector('#dl')?.addEventListener('click', async () => { if (!confirm(t('sure'))) return; await run(sb.from('posts').delete().eq('id', id)); card.remove(); s.remove(); });
  }
});
