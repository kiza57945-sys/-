/* The developer controls everything in place. Every call is re-checked on the server. */
Object.assign(AR, { bots:'البوتات', people:'مستخدم', today:'اليوم', posts:'منشور', announce:'إعلان للجميع', maintenance:'صيانة', signups:'التسجيل', posting:'النشر', verifyU:'توثيق', unverify:'إلغاء التوثيق', ban:'إيقاف', unban:'رفع الإيقاف', delUser:'حذف الحساب', editU:'تعديل الحساب', editP:'تعديل النص', pin:'تثبيت', unpin:'إلغاء التثبيت', banAuthor:'إيقاف صاحب المنشور', noPhoto:'إزالة صورته', remove:'حذف المنشور', dismiss:'تجاهل', reportsT:'بلاغات' });
Object.assign(EN, { bots:'Bots', people:'users', today:'today', posts:'posts', announce:'Announcement for everyone', maintenance:'Maintenance', signups:'Sign-ups', posting:'Posting', verifyU:'Verify', unverify:'Unverify', ban:'Suspend', unban:'Restore', delUser:'Delete account', editU:'Edit account', editP:'Edit text', pin:'Pin', unpin:'Unpin', banAuthor:'Suspend author', noPhoto:'Remove photo', remove:'Remove post', dismiss:'Dismiss', reportsT:'Reports' });
const rpc = (fn, args) => run(sb.rpc(fn, args));

async function devStrip() {
  const [o, reports, c] = await Promise.all([rpc('dev_overview'), rpc('dev_reports'), run(sb.from('app_settings').select('*').single())]);
  const sw = (k, label, on) => `<label class="switch"><span>${t(label)}</span><input type="checkbox" data-set="${k}" ${on ? 'checked' : ''}><i></i></label>`;
  return `<div class="card owner"><small>${o.users} ${t('people')} · +${o.new_today} ${t('today')} · ${o.posts} ${t('posts')}</small>
    <input class="input" data-set="announcement" maxlength="500" placeholder="${t('announce')}" value="${esc(c.announcement)}" dir="auto">
    <div class="switches">${sw('maintenance', 'maintenance', c.maintenance)}${sw('signup_open', 'signups', c.signup_open)}${sw('posting_open', 'posting', c.posting_open)}${sw('bots_enabled', 'bots', c.bots_enabled)}</div></div>
    ${reports.length ? `<h3>${t('reportsT')} (${reports.length})</h3>` : ''}${reports.map(r => `<div class="card"><small>${esc(r.reporter)} → ${esc(r.author)}</small><div class="text" dir="auto">${esc(r.reason)}</div><div class="mute" dir="auto">${esc(r.body)}</div>
      <div class="chips"><button class="danger" data-a="resolve" data-i="${r.id}" data-x="1">${t('remove')}</button><button data-a="resolve" data-i="${r.id}">${t('dismiss')}</button></div></div>`).join('')}`;
}
const home = views.home;
views.home = async () => (isDev() ? await devStrip() : '') + await home();

app.addEventListener('change', async e => {
  if (!e.target.dataset.set) return;
  try {
    if (e.target.dataset.set === 'bots_enabled') { await rpc('dev_bots', { enabled:e.target.checked }); return toast(t('done')); }
    const c = await run(sb.from('app_settings').select('*').single());
    c[e.target.dataset.set] = e.target.type === 'checkbox' ? e.target.checked : e.target.value.trim();
    await rpc('dev_settings', { p_announcement:c.announcement, p_maintenance:c.maintenance, p_signup:c.signup_open, p_posting:c.posting_open });
    settings = c; toast(t('done'));
  } catch {}
});

const devProfile = p => `<div class="chips owner-row">
  <button data-a="uact" data-u="${p.id}" data-x="${p.verified ? 'unverify' : 'verify'}">${t(p.verified ? 'unverify' : 'verifyU')}</button>
  <button data-a="uedit" data-u="${p.id}">${t('editU')}</button>
  ${p.role === 'developer' ? '' : `<button data-a="uact" data-u="${p.id}" data-x="${p.banned ? 'unban' : 'ban'}">${t(p.banned ? 'unban' : 'ban')}</button><button class="danger" data-a="uact" data-u="${p.id}" data-x="delete">${t('delUser')}</button>`}</div>`;

/* extra rows in every post's menu */
function devMenu(s, card, author) {
  const id = +card.dataset.id, pinned = !!card.dataset.pinned, box = s.firstElementChild;
  const add = (label, fn) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = t(label); b.onclick = () => fn().catch(() => {}); box.append(b); };
  add(pinned ? 'unpin' : 'pin', async () => { await rpc('dev_post', { target:id, p_body:null, p_pinned:!pinned }); s.remove(); go('home'); });
  add('editP', async () => {
    const f = sheet(`<h3>${t('editP')}</h3><textarea class="input" maxlength="5000" dir="auto">${esc(card.querySelector('.text')?.textContent)}</textarea><button class="primary">${t('save')}</button>`);
    f.querySelector('.primary').onclick = async () => { await rpc('dev_post', { target:id, p_body:f.querySelector('textarea').value.trim(), p_pinned:null }); f.remove(); go('home'); };
  });
  if (author !== me) add('banAuthor', async () => { if (!confirm(t('sure'))) return; await rpc('dev_user_action', { target:author, act:'ban' }); s.remove(); toast(t('done')); });
}

Object.assign(actions, {
  async uact(el) {
    const { u, x } = el.dataset;
    if ((x === 'delete' || x === 'ban') && !confirm(t('sure'))) return;
    await rpc('dev_user_action', { target:u, act:x }); toast(t('done'));
    await go(x === 'delete' ? 'home' : 'profile', x === 'delete' ? undefined : u);
  },
  async uedit(el) {
    const u = el.dataset.u, p = await run(sb.from('profiles').select('*').eq('id', u).single());
    const s = sheet(`<h3>${t('editU')}</h3><input class="input" maxlength="60" value="${esc(p.name)}"><textarea class="input" maxlength="300" dir="auto">${esc(p.bio)}</textarea><label class="row" style="margin-top:10px"><input type="checkbox">${t('noPhoto')}</label><button class="primary">${t('save')}</button>`);
    s.querySelector('.primary').onclick = async () => {
      const name = s.querySelector('input').value.trim();
      if (!name) return toast(t('needName'));
      await rpc('dev_profile', { target:u, p_name:name, p_bio:s.querySelector('textarea').value.trim(), p_clear_avatar:s.querySelector('[type=checkbox]').checked });
      s.remove(); go('profile', u);
    };
  },
  async resolve(el) {
    if (el.dataset.x && !confirm(t('sure'))) return;
    await rpc('dev_resolve', { report:+el.dataset.i, remove:!!el.dataset.x }); toast(t('done')); await go('home');
  },
  async delcomment(el) {
    if (!confirm(t('sure'))) return;
    await run(sb.from('comments').delete().eq('id', el.dataset.i)); el.closest('.card').remove();
  }
});
