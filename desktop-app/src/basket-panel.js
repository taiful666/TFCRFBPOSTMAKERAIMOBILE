/* The picked-news panel on the right (home screen and the "খবর" tab share it).
   Every news shows its picture. A click on the picture opens a strip with all its pictures and videos:
   pick the big picture, remove one, or add more pictures / video clips (button or drag and drop).
   Whatever is set here goes with the news into the video. The page gives: window.__bp = { items, remove(link), card(link)? }. */
(function () {
  if (window.TFBP) { window.TFBP.render(); return; }
  const D = document, open = new Set(), busy = new Set();
  const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const src = (u) => (!u ? '' : /^https?:/.test(u) ? 'tfimg://i/?u=' + encodeURIComponent(u) : u);
  const st = D.createElement('style');
  st.textContent = '#bl .bi{display:block!important;padding:0!important;background:var(--card,#14264f)!important;border:1px solid rgba(255,255,255,.07)!important;border-radius:12px!important;margin-bottom:8px!important;overflow:hidden;animation:bpIn .18s ease}'
    + '@keyframes bpIn{from{opacity:0;transform:translateX(8px)}to{opacity:1;transform:none}}'
    + '#bl .bi .r1{display:flex;gap:10px;align-items:center;padding:8px}'
    + '#bl .bi .pic{position:relative;width:72px;height:50px;border-radius:8px;flex:none;border:0;padding:0;cursor:pointer;background:#0a1330 center/cover no-repeat;outline:2px solid transparent;transition:outline-color .15s}'
    + '#bl .bi .pic:hover,#bl .bi.op .pic{outline-color:#f5bd3c}'
    + '#bl .bi .pic .n{position:absolute;right:3px;bottom:3px;background:rgba(0,0,0,.72);color:#fff;font-size:10.5px;font-weight:800;border-radius:6px;padding:0 5px;line-height:16px}'
    + '#bl .bi .pic .pl{position:absolute;inset:0;display:grid;place-items:center;color:#93a5d1;font-size:20px}'
    + '#bl .bi .t{flex:1;min-width:0}#bl .bi .t b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;line-height:1.4;font-weight:600}'
    + '#bl .bi .t small{display:block;color:var(--mute,#93a5d1);font-size:11px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bl .bi .ib{border:0;background:rgba(255,255,255,.08);color:var(--ink,#eaf0ff);width:26px;height:26px;border-radius:50%;cursor:pointer;font-size:14px;flex:none;line-height:1}'
    + '#bl .bi .ib:hover{background:#b3261e}#bl .bi .cd{border:1px solid rgba(255,255,255,.1);background:transparent;color:var(--mute,#93a5d1);font-size:11.5px;border-radius:7px;padding:3px 8px;cursor:pointer;flex:none}#bl .bi .cd:hover{color:#fff;background:rgba(255,255,255,.1)}'
    + '#bl .bi .md{display:none;grid-template-columns:repeat(3,1fr);gap:6px;padding:0 8px 8px}#bl .bi.op .md{display:grid}'
    + '#bl .bi .tl{position:relative;aspect-ratio:16/10;border-radius:7px;overflow:hidden;background:#0a1330 center/cover no-repeat;cursor:pointer;border:2px solid transparent}'
    + '#bl .bi .tl.mn{border-color:#f5bd3c}#bl .bi .tl .k{position:absolute;left:3px;bottom:3px;font-size:10px;font-weight:800;background:rgba(0,0,0,.7);color:#fff;border-radius:5px;padding:0 5px}'
    + '#bl .bi .tl .rm{position:absolute;top:2px;right:2px;width:20px;height:20px;border-radius:50%;border:0;background:rgba(0,0,0,.72);color:#fff;font-size:12px;cursor:pointer;line-height:1;opacity:0;transition:opacity .12s}'
    + '#bl .bi .tl:hover .rm{opacity:1}#bl .bi .tl .rm:hover{background:#b3261e}'
    + '#bl .bi .add{aspect-ratio:16/10;border-radius:7px;border:1px dashed rgba(255,255,255,.22);background:transparent;color:var(--mute,#93a5d1);font:inherit;font-size:12px;font-weight:700;cursor:pointer}'
    + '#bl .bi .add:hover{border-color:#f5bd3c;color:#fff}#bl .bi.busy .add{opacity:.5;pointer-events:none}'
    + '#bl .bi.drop{outline:2px dashed #f5bd3c;outline-offset:-3px}';
  D.head.appendChild(st);
  const P = () => window.__bp || { items: [] };
  // what a news has, in the order it is shown: its own photo first (unless removed), then what the user added
  function tiles(x) {
    const out = [];
    if (x.img && !x.noImg) out.push({ id: 'orig', kind: 'image', thumb: src(x.img) });
    (x.media || []).forEach((m) => out.push({ id: m.id, kind: m.kind, thumb: m.thumb }));
    const mainId = x.mainId && out.some((t) => t.id === x.mainId && t.kind === 'image') ? x.mainId : ((out.find((t) => t.kind === 'image') || {}).id || '');
    out.forEach((t) => { t.main = t.id === mainId; });
    return out;
  }
  function render() {
    const el = D.getElementById('bl'); if (!el) return;
    const B = P().items || [];
    if (!B.length) { el.innerHTML = '<div class="be" style="color:var(--mute,#93a5d1);font-size:13px;text-align:center;padding:26px 10px">খবর বেছে নিন</div>'; return; }
    const card = typeof P().card === 'function';
    el.innerHTML = B.map((x) => {
      const T = tiles(x), m = T.find((t) => t.main) || T[0], op = open.has(x.link);
      return '<div class="bi' + (op ? ' op' : '') + (busy.has(x.link) ? ' busy' : '') + '" data-l="' + esc(x.link) + '"><div class="r1">'
        + '<button class="pic" data-a="open" title="ছবি / ভিডিও" style="' + (m && m.thumb ? 'background-image:url(\'' + esc(m.thumb) + '\')' : '') + '">' + (m && m.thumb ? '' : '<span class="pl">＋</span>') + (T.length > 1 ? '<span class="n">' + bn(T.length) + '</span>' : '') + '</button>'
        + '<div class="t"><b>' + esc(x.title) + '</b>' + (x.srcName ? '<small>' + esc(x.srcName) + '</small>' : '') + '</div>'
        + (card ? '<button class="cd" data-a="card" title="শুধু এই খবরের পোস্ট কার্ড">কার্ড</button>' : '')
        + '<button class="ib" data-a="rm" title="সরান">×</button></div>'
        + '<div class="md">' + T.map((t) => '<div class="tl' + (t.main ? ' mn' : '') + '" data-id="' + esc(t.id) + '" title="' + (t.kind === 'video' ? 'ভিডিও' : 'বড় ছবি করুন') + '" style="' + (t.thumb ? 'background-image:url(\'' + esc(t.thumb) + '\')' : '') + '">' + (t.kind === 'video' ? '<span class="k">▶ ভিডিও</span>' : t.main ? '<span class="k">মূল</span>' : '') + '<button class="rm" data-rm="' + esc(t.id) + '" title="সরান">×</button></div>').join('')
        + '<button class="add" data-a="add">+ ছবি / ভিডিও</button></div></div>';
    }).join('');
  }
  // pictures are made smaller here (fast everywhere after this); videos keep their file and get a picture of one frame
  const thumbOf = (drawable, w, h) => { const k = Math.min(1, 320 / w), c = D.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(drawable, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .78); };
  async function prepImage(f) {
    const bm = await createImageBitmap(f); const k = Math.min(1, 1920 / Math.max(bm.width, bm.height));
    const c = D.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    const thumb = thumbOf(bm, bm.width, bm.height); bm.close && bm.close();
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', .9));
    return { kind: 'image', type: 'image/jpeg', data: new Uint8Array(await b.arrayBuffer()), thumb, name: String(f.name || '').replace(/\.[^.]+$/, '') };
  }
  function prepVideo(f) {
    return new Promise((res) => {
      const v = D.createElement('video'), u = URL.createObjectURL(f); v.muted = true; v.preload = 'auto'; let done = false;
      const fin = (thumb) => { if (done) return; done = true; URL.revokeObjectURL(u); v.removeAttribute('src'); v.load(); res(thumb || ''); };
      v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) * .1); } catch (e) { fin(''); } };
      v.onseeked = () => { try { fin(thumbOf(v, v.videoWidth, v.videoHeight)); } catch (e) { fin(''); } };
      v.onerror = () => fin(''); setTimeout(() => fin(''), 8000); v.src = u;
    }).then(async (thumb) => {
      const p = window.tfBasket.pathOf(f);
      if (p) return { kind: 'video', path: p, thumb, name: f.name };
      if (f.size > 80 * 1024 * 1024) return null;
      return { kind: 'video', type: f.type || 'video/mp4', data: new Uint8Array(await f.arrayBuffer()), thumb, name: f.name };
    });
  }
  async function addFiles(link, files) {
    const L = [...files].filter((f) => /^(image|video)\//.test(f.type || '') || /\.(jpe?g|png|webp|mp4|webm|mov|m4v)$/i.test(f.name || ''));
    if (!L.length || busy.has(link)) return;
    busy.add(link); render();
    let ok = 0;
    try {
      for (const f of L) {   // one at a time, so the screen never freezes
        let m = null;
        try { m = /^video\//.test(f.type || '') || /\.(mp4|webm|mov|m4v)$/i.test(f.name || '') ? await prepVideo(f) : await prepImage(f); } catch (e) { m = null; }
        if (m) { const r = await window.tfBasket.add(link, [m]); if (r && r.ok) ok++; }
        await new Promise((r) => setTimeout(r, 0));
      }
    } finally { busy.delete(link); open.add(link); render(); }
    if (typeof window.__bpToast === 'function') window.__bpToast(ok ? '✔ ' + bn(ok) + 'টি যোগ হয়েছে' : 'ফাইলটি যোগ করা যায়নি');
  }
  const pick = (link) => { const i = D.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'image/*,video/*'; i.style.display = 'none'; i.onchange = () => { addFiles(link, i.files); i.remove(); }; D.body.appendChild(i); i.click(); };
  function wire() {
    const el = D.getElementById('bl'); if (!el || el.__bp) return; el.__bp = 1;
    el.addEventListener('click', async (e) => {
      const row = e.target.closest('.bi'); if (!row) return; const link = row.dataset.l; e.stopPropagation();
      const rm = e.target.closest('[data-rm]'); if (rm) { await window.tfBasket.remove(link, rm.dataset.rm); return; }
      const a = e.target.closest('[data-a]');
      if (a) {
        const k = a.dataset.a;
        if (k === 'open') { open.has(link) ? open.delete(link) : open.add(link); render(); }
        else if (k === 'add') pick(link);
        else if (k === 'rm') { open.delete(link); P().remove && P().remove(link); }
        else if (k === 'card') P().card && P().card(link);
        return;
      }
      const tl = e.target.closest('.tl'); if (tl && !tl.classList.contains('mn')) await window.tfBasket.main(link, tl.dataset.id);
    }, true);
    el.addEventListener('dragover', (e) => { const row = e.target.closest('.bi'); if (!row) return; e.preventDefault(); el.querySelectorAll('.drop').forEach((x) => x !== row && x.classList.remove('drop')); row.classList.add('drop'); });
    el.addEventListener('dragleave', (e) => { const row = e.target.closest('.bi'); if (row && !row.contains(e.relatedTarget)) row.classList.remove('drop'); });
    el.addEventListener('drop', (e) => { const row = e.target.closest('.bi'); if (!row) return; e.preventDefault(); row.classList.remove('drop'); if (e.dataTransfer && e.dataTransfer.files.length) addFiles(row.dataset.l, e.dataTransfer.files); });
  }
  window.TFBP = { render: () => { wire(); render(); } };
  window.TFBP.render();
})();
