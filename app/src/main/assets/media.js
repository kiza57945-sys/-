/* Photo editor, video upload, reels and long videos. */
Object.assign(AR, { reels:'ريلز', videos:'فيديو', pinned:'مثبّت', photoT:'صورة', reelT:'ريلز', videoT:'فيديو طويل', caption:'اكتب وصفاً…', rotate:'تدوير', square:'مربع', uploading:'جارٍ الرفع', tooBig:'الحد الأقصى 50 ميجا', tooLong:'الريلز 90 ثانية كحد أقصى', original:'أصلي', bright:'ساطع', warm:'دافئ', mono:'أبيض وأسود', vivid:'حيوي' });
Object.assign(EN, { reels:'Reels', videos:'Videos', pinned:'Pinned', photoT:'Photo', reelT:'Reel', videoT:'Long video', caption:'Write a caption…', rotate:'Rotate', square:'Square', uploading:'Uploading', tooBig:'50 MB maximum', tooLong:'Reels are 90 seconds max', original:'Original', bright:'Bright', warm:'Warm', mono:'Mono', vivid:'Vivid' });
I.reel = ic('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M3 8h18M9 3l3 5M10 12l5 3-5 3z"/>');
I.video = ic('<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3"/>');

const FILTERS = { original:'none', bright:'brightness(1.12) contrast(1.05)', vivid:'saturate(1.45) contrast(1.08)', warm:'sepia(.3) saturate(1.3)', mono:'grayscale(1) contrast(1.1)' };
const pickFile = accept => new Promise(res => {
  const f = document.createElement('input');
  f.type = 'file'; f.accept = accept;
  f.onchange = () => res(f.files[0] || null);
  f.oncancel = () => res(null);
  f.click();
});

/* draws the photo with the chosen rotation, crop and filter, at most 1600px wide */
function render(canvas, img, o) {
  const turned = o.turn % 2, W = turned ? img.height : img.width, H = turned ? img.width : img.height;
  const cw = o.square ? Math.min(W, H) : W, ch = o.square ? Math.min(W, H) : H, k = Math.min(1, 1600 / Math.max(cw, ch));
  canvas.width = cw * k; canvas.height = ch * k;
  const x = canvas.getContext('2d');
  x.filter = FILTERS[o.filter];
  x.translate(canvas.width / 2, canvas.height / 2);
  x.rotate(o.turn * Math.PI / 2);
  x.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k);
}

async function send(blob, onProgress) {
  const ext = blob.type.split('/')[1].replace('jpeg', 'jpg').replace('quicktime', 'mov').replace('3gpp', '3gp');
  const path = `${me}/${crypto.randomUUID()}.${ext}`;
  const { data:{ session } } = await sb.auth.getSession();
  await new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${URL_}/storage/v1/object/media/${path}`);
    x.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    x.setRequestHeader('apikey', KEY);
    x.setRequestHeader('Content-Type', blob.type);
    x.upload.onprogress = e => e.lengthComputable && onProgress?.(Math.round(e.loaded / e.total * 100));
    x.onload = () => x.status < 300 ? ok() : no(new Error(x.responseText));
    x.onerror = no;
    x.send(blob);
  });
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
}
const loadImage = file => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); });
const jpeg = canvas => new Promise(ok => canvas.toBlob(ok, 'image/jpeg', .86));

function studio() {
  let kind = 'post', file = null, img = null;
  const o = { filter:'original', turn:0, square:false };
  const s = page('studio', t('newPost'), `<textarea class="input" maxlength="5000" placeholder="${t('caption')}" dir="auto"></textarea>
    <div class="kinds"><button data-k="post">${I.image}${t('photoT')}</button><button data-k="reel">${I.reel}${t('reelT')}</button><button data-k="video">${I.video}${t('videoT')}</button></div>
    <div id="stage"></div><div class="progress" hidden><i></i><span></span></div><button class="primary" id="pub">${t('post')}</button>`);
  const stage = s.querySelector('#stage');
  const draw = () => render(stage.querySelector('canvas'), img, o);
  s.querySelector('.kinds').onclick = async e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (!k) return;
    const f = await pickFile(k === 'post' ? 'image/*' : 'video/*');
    if (!f) return;
    if (f.size > 52428800) return toast(t('tooBig'));
    kind = k; file = f; img = null;
    if (k !== 'post') {
      stage.innerHTML = `<video class="pvid" src="${URL.createObjectURL(f)}" controls playsinline></video>`;
      stage.querySelector('video').onloadedmetadata = ev => { if (k === 'reel' && ev.target.duration > 90.5) { file = null; stage.innerHTML = ''; toast(t('tooLong')); } };
      return;
    }
    if (f.type === 'image/gif') { stage.innerHTML = `<img class="pimg" src="${URL.createObjectURL(f)}" alt="">`; return; }
    img = await loadImage(f);
    Object.assign(o, { filter:'original', turn:0, square:false });
    stage.innerHTML = `<canvas></canvas><div class="chips"><button data-e="turn">⟳ ${t('rotate')}</button><button data-e="square">${t('square')}</button></div><div class="chips">${Object.keys(FILTERS).map(n => `<button data-f="${n}" class="${n === 'original' ? 'on' : ''}">${t(n)}</button>`).join('')}</div>`;
    draw();
  };
  stage.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.f) { o.filter = b.dataset.f; stage.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b)); }
    else if (b.dataset.e === 'turn') o.turn = (o.turn + 1) % 4;
    else { o.square = !o.square; b.classList.toggle('on', o.square); }
    draw();
  };
  s.querySelector('#pub').onclick = async e => {
    const body = s.querySelector('textarea').value.trim(), btn = e.target;
    if (!body && !file) return;
    btn.disabled = true;
    const bar = s.querySelector('.progress');
    try {
      let url = null;
      if (file) {
        bar.hidden = false;
        url = await send(img ? await jpeg(stage.querySelector('canvas')) : file, p => { bar.querySelector('i').style.width = p + '%'; bar.querySelector('span').textContent = `${t('uploading')} ${p}%`; });
      }
      await run(sb.from('posts').insert({ body, kind: file ? kind : 'post', image_url: kind === 'post' ? url : null, video_url: kind === 'post' ? null : url }));
      s.remove(); go('home');
    } catch (err) { console.error(err); toast(t('err')); btn.disabled = false; bar.hidden = true; }
  };
}

views.videos = async () => feed(await run(sb.from('posts').select(POST).eq('kind', 'video').order('created_at', { ascending:false }).limit(30)));

Object.assign(actions, {
  compose: studio,
  async addstory() {
    const f = await pickFile('image/*');
    if (!f) return;
    const c = document.createElement('canvas');
    render(c, await loadImage(f), { filter:'original', turn:0, square:false });
    toast(t('uploading'));
    await run(sb.from('stories').insert({ image_url: await send(await jpeg(c)) }));
    go('home');
  },
  async reels() {
    const list = await run(sb.from('posts').select(POST).eq('kind', 'reel').order('created_at', { ascending:false }).limit(30));
    const s = page('reels', t('reels'), list.map(p => `<article class="reel" data-id="${p.id}"><video src="${esc(p.video_url)}" loop playsinline preload="metadata"></video>
      <div class="side"><button data-a="like" class="${p.likes.some(l => l.user_id === me) ? 'liked' : ''}"><i>${p.likes.some(l => l.user_id === me) ? '❤️' : I.heart}</i><span>${p.likes.length}</span></button><button data-a="comments">${I.chat}<span>${p.comments[0]?.count || 0}</span></button></div>
      <div class="info">${who(p.author)}<div dir="auto">${esc(p.body)}</div></div></article>`).join('') || `<div class="empty">${t('empty')}</div>`);
    const seen = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), { threshold:.6 });
    s.querySelectorAll('video').forEach(v => { seen.observe(v); v.onclick = () => v.paused ? v.play() : v.pause(); });
  }
});
