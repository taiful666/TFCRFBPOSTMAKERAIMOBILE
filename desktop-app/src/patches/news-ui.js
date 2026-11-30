/* Desktop editor UI for TF News Studio (runs inside the video editor page, desktop version only).
   - left panel: small, clean buttons; no descriptions / sub-headings; status messages become short toasts
   - on the preview: "থাম্বনেইল" (edit the big story and the small stories right there: picture + text + which one is big)
     and "ছবি / ভিডিও" (several pictures and video clips for the news on screen)
   - news sent from the "খবর" panel bring every picture / video the user added there
   Heavy work (decoding, resizing) is done one file at a time off the drawing path, so nothing hangs. */
(function () {
  if (window.__tfUi) return; window.__tfUi = 1;
  const D = document, $ = (s) => D.querySelector(s);
  const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = (m, type) => { try { if (typeof toast === 'function') toast(m, type); } catch (e) {} };
  const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 120 }) : setTimeout(r, 16)));

  /* ---------- 1) clean, compact left panel ---------- */
  {
    const st = D.createElement('style'); st.id = 'tfUiCss';
    st.textContent = [
      // the pane title repeats the icon on the side bar; descriptions, hints and "i" buttons go
      'html body.pro #tfPanel .tfPane>.ph{display:none!important}',
      'html body.pro #tfPanel .hint,html body.pro #tfPanel .tf9i,html body.pro #tfPanel .wrstep small,html body.pro #tfPanel .sxh small,html body.pro #tfPanel .sxh p,html body.pro #tfPanel .sxb>p,html body.pro #thItems>div:first-child{display:none!important}',
      'html body.pro #aistatus,html body.pro #tfPanel .tfNote{display:none!important}',
      // sections: tighter
      'html body.pro #tfPanel .sx{margin-bottom:8px!important;border-radius:12px!important}',
      'html body.pro #tfPanel .sxh{min-height:38px!important;padding-top:6px!important;padding-bottom:6px!important}',
      'html body.pro #tfPanel .sxh h3{font-size:12.5px!important;letter-spacing:.2px}',
      'html body.pro #tfPanel .sxb{padding-top:4px!important;gap:8px!important}',
      'html body.pro #tfPanel label{font-size:12px!important}',
      // every button: small and quiet; the main action keeps its colour but not the size
      'html body.pro #tfPanel button{min-height:30px!important;font-size:12.5px!important;border-radius:8px!important}',
      'html body.pro #tfPanel button.pri,html body.pro #tfPanel button.wide,html body.pro #tfPanel .brow button,html body.pro #tfPanel .wrbtn{height:32px!important;min-height:32px!important;padding:0 14px!important;width:auto!important;box-shadow:none!important}',
      'html body.pro #tfPanel .brow{display:flex!important;flex-wrap:wrap!important;gap:6px!important}',
      'html body.pro #tfPanel .wrbtn,html body.pro #tfPanel button.pri,html body.pro #tfPanel button.wide{width:fit-content!important;max-width:100%!important;display:inline-flex!important;align-self:flex-start!important;border-radius:8px!important;min-height:32px!important;height:32px!important;font-size:12.5px!important;padding:0 14px!important}',
      'html body.pro #tfPanel button.tfNoPaper,html body.pro #tfPanel button.pri.tfNoPaper{display:none!important}',
      'html body.pro #wrMode{gap:6px!important}html body.pro #wrMode button{min-height:32px!important;height:32px!important;padding:0 10px!important;border-radius:8px!important}html body.pro #wrMode button>*:not(b){display:none!important}html body.pro #wrMode button b{font-size:12.5px!important}',
      'html body.pro #tfPanel .brow button{flex:0 0 auto!important}',
      'html body.pro #tfPanel .wrstep{padding:6px 0!important;gap:8px!important}html body.pro #tfPanel .wrstep b{font-size:12.5px!important}html body.pro #tfPanel .wrstep .n{width:20px!important;height:20px!important;font-size:11px!important}',
      'html body.pro .pfoot{padding:8px 12px!important;gap:6px!important}',
      'html body.pro .pfoot button{height:34px!important;min-height:34px!important;font-size:13px!important;border-radius:9px!important;box-shadow:none!important}',
      'html body.pro #tfPanel textarea{min-height:90px}',
      'html body.pro #tfPanel input,html body.pro #tfPanel select{min-height:32px!important;font-size:13px!important}',
      'html body.pro #tfPanel svg{max-width:16px;max-height:16px}',
      // preview: two small edit buttons on top of the picture
      '#tfPvBtns{position:absolute;top:10px;right:10px;display:flex;gap:6px;z-index:5;opacity:.0;transition:opacity .15s}',
      '#tfPrev .stage:hover #tfPvBtns,#tfPvBtns:focus-within{opacity:1}',
      '#tfPvBtns button{height:30px;padding:0 12px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(10,12,18,.82);color:#fff;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;backdrop-filter:blur(6px)}',
      '#tfPvBtns button:hover{background:#E5391B;border-color:#E5391B}',
      // dialogs
      '.tfDlg{position:fixed;inset:0;z-index:130;background:rgba(5,6,9,.74);display:flex;align-items:center;justify-content:center;animation:tfFade .15s ease}',
      '.tfDlg .bx{width:min(760px,95vw);max-height:90vh;overflow:auto;background:#14161C;border:1px solid #2A2F3A;border-radius:16px;padding:16px 18px;color:#E9ECF2;box-shadow:0 24px 60px rgba(0,0,0,.6)}',
      '.tfDlg .hd{display:flex;align-items:center;gap:10px;margin-bottom:12px}.tfDlg .hd b{font-size:16px;flex:1}',
      '.tfDlg .x{border:0;background:transparent;color:#8A92A3;font-size:22px;cursor:pointer;line-height:1}.tfDlg .x:hover{color:#fff}',
      '.tfDlg button.s{height:30px;padding:0 12px;border-radius:8px;border:1px solid #323845;background:#101217;color:#E9ECF2;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap}',
      '.tfDlg button.s:hover{border-color:#5A6273}.tfDlg button.s.p{background:#E5391B;border-color:#E5391B;color:#fff}.tfDlg button.s.on{background:#2A2F3A}',
      'html body .tfDlg input[type=text],html body .tfDlg select{height:34px!important;min-height:34px!important;border-radius:8px!important;border:1px solid #323845!important;background:#0C0E12!important;color:#E9ECF2!important;font:inherit!important;font-size:13px!important;padding:0 10px!important;outline:none!important;min-width:0;box-shadow:none!important}',
      'html body .tfDlg input[type=text]:focus{border-color:#E5391B!important}html body .tfDlg select option{background:#14161C;color:#E9ECF2}',
      '.tfThBig{display:grid;grid-template-columns:220px 1fr;gap:12px;align-items:start;padding:10px;border:1px solid #2A2F3A;border-radius:12px;margin-bottom:10px}',
      '.tfThBig canvas,.tfThRow canvas{width:100%;border-radius:8px;background:#0C0E12;display:block;cursor:pointer}',
      '.tfThBig .f{display:flex;flex-direction:column;gap:8px}.tfThBig .r,.tfThRow .r{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
      '.tfThRow{display:grid;grid-template-columns:120px 1fr;gap:10px;align-items:center;padding:8px 10px;border:1px solid #23272F;border-radius:12px;margin-bottom:8px}',
      '.tfThRow .f{display:flex;flex-direction:column;gap:6px}.tfThRow input[type=text],.tfThBig input[type=text]{width:100%}',
      '.tfMedGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin:10px 0}',
      '.tfMedGrid .m{position:relative;aspect-ratio:16/10;border-radius:9px;overflow:hidden;background:#0C0E12;border:1px solid #2A2F3A}',
      '.tfMedGrid .m img,.tfMedGrid .m video{width:100%;height:100%;object-fit:cover;display:block}',
      '.tfMedGrid .m .k{position:absolute;left:6px;bottom:6px;font-size:11px;font-weight:700;background:rgba(0,0,0,.65);padding:1px 7px;border-radius:6px}',
      '.tfMedGrid .m button{position:absolute;top:5px;right:5px;width:24px;height:24px;border-radius:50%;border:0;background:rgba(0,0,0,.7);color:#fff;cursor:pointer;font-size:14px;line-height:1}',
      '.tfMedGrid .m button:hover{background:#E5391B}',
      '.tfMedGrid .add{display:flex;align-items:center;justify-content:center;border:1px dashed #3A404D;border-radius:9px;aspect-ratio:16/10;color:#9AA3B5;font-weight:700;font-size:13px;cursor:pointer;background:transparent}',
      '.tfMedGrid .add:hover{border-color:#E5391B;color:#fff}',
      '.tfDrop{outline:2px dashed #E5391B;outline-offset:-6px}'
    ].join('');
    D.head.appendChild(st);
  }
  // status lines in the panel become a short toast at the corner
  try {
    const _sa = setAI;
    setAI = function (s, ok) {
      try { _sa.apply(this, arguments); } catch (e) {}
      const el = $('#aistatus'); if (el) el.classList.add('hidden');
      const m = String(s || '').trim(); if (m && !/…$/.test(m)) say(m, ok ? 'ok' : undefined);
    };
  } catch (e) {}

  /* ---------- helpers ---------- */
  // big photos are made smaller before they go in (fast to draw, never hangs the preview)
  async function shrinkImage(f) {
    try {
      if (!/^image\/(jpeg|png|webp|bmp)$/.test(f.type || '')) return f;
      const bm = await createImageBitmap(f); const m = Math.max(bm.width, bm.height);
      if (m <= 1920 && f.size < 2.5 * 1024 * 1024) { bm.close && bm.close(); return f; }
      const k = Math.min(1, 1920 / m), c = D.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); bm.close && bm.close();
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', .9));
      return b ? new File([b], String(f.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
    } catch (e) { return f; }
  }
  async function addMedia(files, group) {
    const list = [...files].filter((f) => /^(image|video)\//.test(f.type || '') || /\.(jpe?g|png|webp|mp4|webm|mov|m4v)$/i.test(f.name || ''));
    if (!list.length) return 0;
    let n = 0;
    for (const f of list) {
      say('যোগ হচ্ছে ' + bn(n + 1) + '/' + bn(list.length) + '…', 'info');
      const g = /^video\//.test(f.type || '') || /\.(mp4|webm|mov|m4v)$/i.test(f.name || '') ? f : await shrinkImage(f);
      const before = GALLERY.length;
      try { await addGalleryFiles([g], { group: group || '', query: '', credit: '' }); } catch (e) { console.error(e); }
      if (GALLERY.length > before) n++;
      await idle();
    }
    if (n && scenes.length && !LIVE) { try { build(true); } catch (e) {} }
    try { dirty = true; } catch (e) {}
    say(n ? '✔ ' + bn(n) + 'টি যোগ হয়েছে' : 'ফাইলটি খোলা যায়নি', n ? 'ok' : 'bad');
    return n;
  }
  const pickFiles = (accept, multi) => new Promise((res) => {
    const i = D.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multi; i.style.display = 'none';
    i.onchange = () => { res([...i.files]); i.remove(); }; D.body.appendChild(i); i.click();
    setTimeout(() => { if (D.body.contains(i)) { /* cancelled */ } }, 60000);
  });
  function dialog(id, title) {
    const old = D.getElementById(id); if (old) old.remove();
    const ov = D.createElement('div'); ov.id = id; ov.className = 'tfDlg';
    ov.innerHTML = '<div class="bx" role="dialog" aria-label="' + esc(title) + '"><div class="hd"><b>' + esc(title) + '</b><button class="x" data-a="close" aria-label="বন্ধ">×</button></div><div class="bd"></div></div>';
    const close = () => { ov.remove(); D.removeEventListener('keydown', k, true); };
    const k = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
    D.addEventListener('keydown', k, true);
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    ov.querySelector('[data-a=close]').onclick = close;
    D.body.appendChild(ov);
    return { ov, bd: ov.querySelector('.bd'), close };
  }
  function drawPic(c, im, w, h) {
    c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#1B2030'; g.fillRect(0, 0, w, h);
    if (!im) return; const iw = im.naturalWidth || im.videoWidth || im.width, ih = im.naturalHeight || im.videoHeight || im.height; if (!iw || !ih) return;
    const s = Math.max(w / iw, h / ih); g.drawImage(im, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
  }
  const refreshTh = () => { try { thDraw(); } catch (e) {} try { window.tfThItems && window.tfThItems(); } catch (e) {} try { dirty = true; } catch (e) {} try { save(); } catch (e) {} };

  /* ---------- 2) thumbnail: edit the big story and the small ones right on the preview ---------- */
  function thumbEditor() {
    if (!scenes.length) { say('আগে দৃশ্য বানান', 'warn'); return; }
    const { bd } = dialog('tfThEd', 'থাম্বনেইল');
    const paint = () => {
      const d = window.tfThData(), st = window.tfThStories(), TH = settings.th || {};
      const others = (d.order || []).map((n) => st.find((x) => x.n === n)).filter(Boolean).slice(0, 3);
      const opt = (sel) => st.map((x) => '<option value="' + x.n + '"' + (x.n === sel ? ' selected' : '') + '>' + bn(x.n) + '. ' + esc((x.line || x.text || '').slice(0, 50)) + '</option>').join('');
      bd.innerHTML = '<div class="tfThBig"><canvas data-pic="' + d.mainIdx + '" title="ছবি বদলান"></canvas><div class="f">'
        + '<div class="r"><select data-a="main" style="flex:1">' + opt(d.mainIdx) + '</select></div>'
        + '<input type="text" data-a="title" placeholder="বড় শিরোনাম" value="' + esc(TH.title || '') + '">'
        + '<div class="r"><button class="s p" data-a="pic" data-n="' + d.mainIdx + '">ছবি বদলান</button><button class="s" data-a="nopic" data-n="' + d.mainIdx + '">আগের ছবি</button><button class="s" data-a="see">দেখুন</button></div></div></div>'
        + others.map((x, i) => '<div class="tfThRow" data-n="' + x.n + '"><canvas data-pic="' + x.n + '" title="ছবি বদলান"></canvas><div class="f">'
          + '<input type="text" data-a="txt" data-n="' + x.n + '" placeholder="লেখা" value="' + esc(((TH.txt || {})[x.n]) || d.items[i] || '') + '">'
          + '<div class="r"><button class="s" data-a="pic" data-n="' + x.n + '">ছবি</button><button class="s" data-a="big" data-n="' + x.n + '">বড় করুন</button><button class="s" data-a="up" data-n="' + x.n + '">↑</button><button class="s" data-a="down" data-n="' + x.n + '">↓</button></div></div></div>').join('');
      const big = bd.querySelector('.tfThBig canvas'); drawPic(big, d.main, 440, 248);
      bd.querySelectorAll('.tfThRow canvas').forEach((c, i) => drawPic(c, d.itemPics[i], 240, 136));
    };
    const setOrder = (n, dir) => {
      const d = window.tfThData(); const ord = (d.order || []).slice(); const i = ord.indexOf(n); const j = i + dir;
      if (i < 0 || j < 0 || j >= ord.length) return; [ord[i], ord[j]] = [ord[j], ord[i]]; window.tfThSet('order', ord);
    };
    const changePic = async (n) => {
      const [f] = await pickFiles('image/*', false); if (!f) return;
      try { await thSetPic(n, await shrinkImage(f)); } catch (e) { say('ছবিটি খোলা যায়নি', 'bad'); return; }
      refreshTh(); paint(); say('✔ ছবি বদলেছে', 'ok');
    };
    bd.addEventListener('click', async (e) => {
      const c = e.target.closest('canvas[data-pic]'); if (c) return changePic(+c.dataset.pic);
      const b = e.target.closest('button[data-a]'); if (!b) return; const a = b.dataset.a, n = +b.dataset.n;
      if (a === 'pic') return changePic(n);
      if (a === 'nopic') { try { await thSetPic(n, null); } catch (x) {} refreshTh(); paint(); return; }
      if (a === 'big') { window.tfThSet('mainIdx', n); refreshTh(); paint(); return; }
      if (a === 'up' || a === 'down') { setOrder(n, a === 'up' ? -1 : 1); refreshTh(); paint(); return; }
      if (a === 'see') { try { pause(); T = 0; dirty = true; } catch (x) {} }
    });
    bd.addEventListener('change', (e) => { const s = e.target.closest('select[data-a=main]'); if (s) { window.tfThSet('mainIdx', +s.value); refreshTh(); paint(); } });
    let tmr = null;
    bd.addEventListener('input', (e) => {
      const i = e.target; if (!i.dataset) return;
      clearTimeout(tmr);
      tmr = setTimeout(() => {
        if (i.dataset.a === 'title') window.tfThSet('title', i.value);
        else if (i.dataset.a === 'txt') { const o = Object.assign({}, (settings.th && settings.th.txt) || {}); o[i.dataset.n] = i.value; window.tfThSet('txt', o); }
        refreshTh();
        const d = window.tfThData(), big = bd.querySelector('.tfThBig canvas'); if (big) drawPic(big, d.main, 440, 248);
      }, 220);
    });
    paint();
  }
  window.tfThumbEditor = thumbEditor;

  /* ---------- 3) pictures and video clips of one news ---------- */
  function newsList() {
    const G = settings.newsGroups || [];
    const ch = scenes.filter((s) => s.isChapter && !s.special && !(typeof isHeadSc === 'function' && isHeadSc(s)));
    if (!G.length) return [{ gid: '', title: (ch[0] && ch[0].text) || 'এই খবর' }];
    return G.map((gid, i) => ({ gid, title: String((ch[i] && ch[i].text) || ('খবর ' + bn(i + 1))).replace(/[*#]/g, '') }));
  }
  function currentNews() {
    try { const sc = scenes[sceneAt(T)]; if (!sc) return 0; if (typeof isHeadSc === 'function' && sc.headBlock && !sc.isChapter && sc.headIdx) return Math.max(0, sc.headIdx - 1); return Math.max(0, (sc.chIdx || 1) - 1); } catch (e) { return 0; }
  }
  function mediaEditor(idx) {
    const L = newsList(); let k = Math.min(L.length - 1, Math.max(0, idx == null ? currentNews() : idx));
    const { ov, bd } = dialog('tfMed', 'ছবি ও ভিডিও');
    const mine = () => GALLERY.map((g, i) => ({ g, i })).filter(({ g }) => (L[k].gid ? g.group === L[k].gid : !g.group || !(settings.newsGroups || []).includes(g.group)));
    const paint = () => {
      const M = mine();
      bd.innerHTML = (L.length > 1 ? '<div class="r" style="display:flex;gap:6px;margin-bottom:4px"><select data-a="news" style="flex:1">' + L.map((x, i) => '<option value="' + i + '"' + (i === k ? ' selected' : '') + '>' + bn(i + 1) + '. ' + esc(x.title.slice(0, 70)) + '</option>').join('') + '</select></div>' : '')
        + '<div class="tfMedGrid">' + M.map(({ g, i }) => '<div class="m" data-i="' + i + '">' + (g.kind === 'video' ? '<video muted preload="metadata" src="' + esc(g.img && g.img.src) + '"></video><span class="k">ভিডিও</span>' : '<img loading="lazy" src="' + esc(g.img && g.img.src) + '" alt="">') + '<button data-rm="' + i + '" title="সরান">×</button></div>').join('')
        + '<button class="add" data-a="add">+ ছবি / ভিডিও</button></div>';
    };
    bd.addEventListener('change', (e) => { const s = e.target.closest('select[data-a=news]'); if (s) { k = +s.value; paint(); } });
    bd.addEventListener('click', async (e) => {
      const rm = e.target.closest('[data-rm]');
      if (rm) { const i = +rm.dataset.rm; if (GALLERY[i]) { GALLERY.splice(i, 1); await saveGallery(); renderGallery(); if (scenes.length && !LIVE) { try { build(true); } catch (x) {} } paint(); } return; }
      if (e.target.closest('[data-a=add]')) { const fs = await pickFiles('image/*,video/*', true); if (fs.length) { await addMedia(fs, L[k].gid); paint(); } }
    });
    const box = ov.querySelector('.bx');
    box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('tfDrop'); });
    box.addEventListener('dragleave', () => box.classList.remove('tfDrop'));
    box.addEventListener('drop', async (e) => { e.preventDefault(); box.classList.remove('tfDrop'); if (e.dataTransfer && e.dataTransfer.files.length) { await addMedia(e.dataTransfer.files, L[k].gid); paint(); } });
    paint();
  }
  window.tfMediaEditor = mediaEditor;

  /* ---------- 4) buttons on the preview (and double-click on the picture) ---------- */
  function placePvBtns() {
    const stage = $('#tfPrev .stage') || (cv && cv.parentNode); if (!stage || $('#tfPvBtns')) return;
    if (getComputedStyle(stage).position === 'static') stage.style.position = 'relative';
    const b = D.createElement('div'); b.id = 'tfPvBtns';
    b.innerHTML = '<button type="button" data-a="th">থাম্বনেইল</button><button type="button" data-a="med">ছবি / ভিডিও</button>';
    b.onclick = (e) => { const x = e.target.closest('[data-a]'); if (!x) return; e.stopPropagation(); if (x.dataset.a === 'th') thumbEditor(); else mediaEditor(); };
    stage.appendChild(b);
    cv.addEventListener('dblclick', (e) => { e.preventDefault(); try { if (typeof inThumb === 'function' && inThumb(T)) return thumbEditor(); } catch (x) {} mediaEditor(); });
  }
  placePvBtns(); setTimeout(placePvBtns, 1200);
  // pictures in the library: a click on a thumbnail tile opens the same editor for its news
  try {
    const gal = $('#gallery');
    if (gal) gal.addEventListener('click', (e) => {
      const gi = e.target.closest('.gi'); if (!gi || e.target.closest('button')) return;
      const i = [...gal.querySelectorAll('.gi')].indexOf(gi), g = GALLERY[i]; if (!g) return;
      const k = Math.max(0, (settings.newsGroups || []).indexOf(g.group)); mediaEditor(k);
    });
  } catch (e) {}

  /* ---------- 5) pictures / videos added in the "খবর" panel come along with the news ---------- */
  try {
    const _nu = nwUse;
    nwUse = async function (list) {
      const extra = (Array.isArray(list) ? list : []).map((x) => (x && Array.isArray(x.media) ? x.media : []));
      const r = await _nu.apply(this, arguments);
      try {
        if (r === false || !extra.some((m) => m.length)) return r;
        const G = settings.newsGroups || [];
        for (let i = 0; i < list.length; i++) {
          if (!extra[i].length) continue;
          let gid = G.length === list.length ? G[i] : '';
          if (!gid) { const hit = GALLERY.find((g) => g.query && g.query === list[i].title && g.group); gid = hit ? hit.group : (G[i] || ''); }
          const files = [];
          for (const m of extra[i]) {
            try { const b = await (await fetch(m.url)).blob(); files.push(new File([b], (m.name || ('media-' + files.length)) , { type: b.type || (m.kind === 'video' ? 'video/mp4' : 'image/jpeg') })); } catch (e) { console.warn('media', e); }
            await idle();
          }
          if (files.length) {
            for (const f of files) { try { await addGalleryFiles([f], { group: gid, query: list[i].title || '', credit: list[i].srcName || '' }); } catch (e) {} await idle(); }
          }
        }
        if (scenes.length && !LIVE) { try { build(true); } catch (e) {} }
        try { window.tfShell && window.tfShell.mediaDone && window.tfShell.mediaDone(); } catch (e) {}
      } catch (e) { console.error('extra media', e); }
      return r;
    };
  } catch (e) {}
})();
