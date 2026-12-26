/* Developer control center. Every call is re-checked on the server. */
Object.assign(AR, { overview:'نظرة عامة', users:'المستخدمون', reports:'البلاغات', control:'التحكم', log:'السجل', total:'المستخدمون', today:'جدد اليوم', active:'نشطون هذا الأسبوع', posts:'المنشورات', commentsN:'التعليقات', reactions:'التفاعلات', msgs:'الرسائل', open:'بلاغات مفتوحة', suspended:'موقوفون', growth:'آخر 14 يوماً', newUsers:'مستخدمون جدد', newPosts:'منشورات', verifyU:'توثيق', unverify:'إلغاء التوثيق', ban:'إيقاف', unban:'رفع الإيقاف', delUser:'حذف نهائي', find:'ابحث بالاسم أو البريد…', remove:'حذف المنشور', dismiss:'تجاهل', announce:'إعلان يظهر للجميع', maintenance:'وضع الصيانة', signups:'فتح التسجيل', posting:'السماح بالنشر', publish:'تطبيق التغييرات', reportedBy:'أبلغ عنه' });
Object.assign(EN, { overview:'Overview', users:'Users', reports:'Reports', control:'Controls', log:'Audit log', total:'Users', today:'New today', active:'Active this week', posts:'Posts', commentsN:'Comments', reactions:'Reactions', msgs:'Messages', open:'Open reports', suspended:'Suspended', growth:'Last 14 days', newUsers:'New users', newPosts:'Posts', verifyU:'Verify', unverify:'Unverify', ban:'Suspend', unban:'Restore', delUser:'Delete', find:'Search name or email…', remove:'Remove post', dismiss:'Dismiss', announce:'Announcement for everyone', maintenance:'Maintenance mode', signups:'Allow sign-ups', posting:'Allow posting', publish:'Apply changes', reportedBy:'Reported by' });

const rpc = (fn, args) => run(sb.rpc(fn, args));
const chart = (days, key, color) => {
  const max = Math.max(1, ...days.map(d => d[key]));
  return `<div class="chart"><div class="row"><span class="grow">${t(key === 'users' ? 'newUsers' : 'newPosts')}</span><b>${days.reduce((a, d) => a + d[key], 0)}</b></div>
    <svg viewBox="0 0 280 70" preserveAspectRatio="none" style="stroke:none">${days.map((d, i) => `<rect x="${i * 20 + 4}" y="${68 - Math.max(2, d[key] / max * 64)}" width="12" height="${Math.max(2, d[key] / max * 64)}" rx="4" fill="${color}"><title>${d.d}: ${d[key]}</title></rect>`).join('')}</svg></div>`;
};
const userRow = u => `<div class="card user"><div class="row">${av(u)}<div class="grow">${who(u)}<small><bdi>${esc(u.email)}</bdi></small><small>${u.posts} ${t('posts')} · ${ago(u.last_seen || u.created_at)}</small></div>${u.banned ? `<em class="tag red">${t('suspended')}</em>` : u.role === 'developer' ? '<em class="tag">DEV</em>' : ''}</div>
  <div class="chips"><button data-a="uact" data-u="${u.id}" data-x="${u.verified ? 'unverify' : 'verify'}">${t(u.verified ? 'unverify' : 'verifyU')}</button>
  ${u.role === 'developer' ? '' : `<button data-a="uact" data-u="${u.id}" data-x="${u.banned ? 'unban' : 'ban'}">${t(u.banned ? 'unban' : 'ban')}</button><button class="danger" data-a="uact" data-u="${u.id}" data-x="delete">${t('delUser')}</button>`}</div></div>`;

const panels = {
  async overview() {
    const o = await rpc('dev_overview');
    const num = n => Number(n).toLocaleString('en');
    const max = Math.max(1, ...o.days.map(d => d.users));
    const line = o.days.map((d, i) => `${i ? 'L' : 'M'}${i * 300 / 13} ${56 - d.users / max * 50}`).join('');
    const tile = ([l, k, e, c]) => `<div class="kpi" style="--c:${c}"><span>${e}</span><b>${num(o[k])}</b><small>${t(l)}</small></div>`;
    return `<div class="herocard"><small>${t('total')}</small><b>${num(o.users)}</b><em>+${num(o.new_today)} ${t('today')}</em>
      <svg viewBox="0 0 300 60" preserveAspectRatio="none" style="stroke:none"><path d="${line}L300 60L0 60Z" fill="#ffffff26"/><path d="${line}" fill="none" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/></svg></div>
      <div class="kpis">${[['active', 'active', '🟢', '#22c98a'], ['posts', 'posts', '📝', '#3b82f6'], ['commentsN', 'comments', '💬', '#8b5cf6'], ['reactions', 'likes', '❤️', '#f43f5e'], ['msgs', 'messages', '✉️', '#06b6d4'], ['open', 'reports', '🚩', '#f59e0b']].map(tile).join('')}</div>
      <h3>${t('growth')}</h3>${chart(o.days, 'users', '#3b82f6')}${chart(o.days, 'posts', '#22c98a')}`;
  },
  async users() { return `<input class="input" id="dq" placeholder="${t('find')}"><div id="dlist">${(await rpc('dev_users', { q:'' })).map(userRow).join('')}</div>`; },
  async reports() {
    const list = await rpc('dev_reports');
    return list.map(r => `<div class="card"><small>${t('reportedBy')} ${esc(r.reporter)} · ${ago(r.created_at)}</small><div class="text" dir="auto">🚩 ${esc(r.reason)}</div><div class="quote"><b>${esc(r.author)}</b><div dir="auto">${esc(r.body)}</div>${r.image_url ? `<img class="pimg" src="${esc(r.image_url)}" alt="">` : ''}</div>
      <div class="chips"><button class="danger" data-a="resolve" data-i="${r.id}" data-x="1">${t('remove')}</button><button data-a="resolve" data-i="${r.id}">${t('dismiss')}</button></div></div>`).join('') || `<div class="empty">🎉 ${t('empty')}</div>`;
  },
  async control() {
    const c = await run(sb.from('app_settings').select('*').single());
    const sw = (id, label, on) => `<label class="card row switch"><span class="grow">${t(label)}</span><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i></label>`;
    return `<h3>${t('announce')}</h3><textarea class="input" id="an" maxlength="500" dir="auto">${esc(c.announcement)}</textarea>${sw('mt', 'maintenance', c.maintenance)}${sw('su', 'signups', c.signup_open)}${sw('po', 'posting', c.posting_open)}<button class="primary" data-a="apply">${t('publish')}</button>`;
  },
  async log() {
    const list = await rpc('dev_log_list');
    return list.map(l => `<div class="card row"><span class="grow"><b>${esc(l.action)}</b><br><small><bdi>${esc(l.detail)}</bdi></small></span><small>${ago(l.created_at)}</small></div>`).join('') || `<div class="empty">${t('empty')}</div>`;
  }
};
let panel = 'overview';
async function showPanel(name) {
  panel = name;
  const box = document.querySelector('#console .body');
  if (!box) return;
  const tabs = `<div class="segments">${Object.keys(panels).map(k => `<button class="${k === name ? 'on' : ''}" data-a="panel" data-p="${k}">${t(k)}</button>`).join('')}</div>`;
  box.innerHTML = tabs + '<div class="empty"><span class="spin" style="display:inline-block;margin:0"></span></div>';
  const html = await panels[name]();
  if (panel === name) { box.innerHTML = tabs + html; box.querySelector('.segments .on').scrollIntoView({ inline:'center', block:'nearest' }); }
}
Object.assign(actions, {
  console() { page('console', t('console'), ''); return showPanel('overview'); },
  panel(el) { return showPanel(el.dataset.p); },
  async uact(el) {
    const { u, x } = el.dataset;
    if ((x === 'delete' || x === 'ban') && !confirm(t('sure'))) return;
    await rpc('dev_user_action', { target:u, act:x }); toast(t('done')); await showPanel('users');
  },
  async resolve(el) {
    if (el.dataset.x && !confirm(t('sure'))) return;
    await rpc('dev_resolve', { report:+el.dataset.i, remove:!!el.dataset.x }); toast(t('done')); await showPanel('reports');
  },
  async apply() {
    await rpc('dev_settings', { p_announcement:$('#an').value.trim(), p_maintenance:$('#mt').checked, p_signup:$('#su').checked, p_posting:$('#po').checked });
    settings = await run(sb.from('app_settings').select('*').single()); toast(t('done'));
  }
});
let dtimer;
app.addEventListener('input', e => {
  if (e.target.id !== 'dq') return;
  clearTimeout(dtimer);
  dtimer = setTimeout(async () => { const q = e.target.value.trim(), list = await rpc('dev_users', { q }); const box = $('#dlist'); if (box && e.target.value.trim() === q) box.innerHTML = list.map(userRow).join(''); }, 300);
});
