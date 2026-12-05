'use strict';
/* TF News Studio (was TF Media Studio) — main process.
   One window, three places:  খবর (mother place: live headlines + newspaper browser + basket),
   ভিডিও (TF News Studio) and পোস্ট ও রিল (TF FB Reels & Post Maker).
   Security: contextIsolation + sandbox on, no node in pages, apps served only from the bundled folder (tfapp://),
   pages cannot open other windows, permissions denied except what the apps need, cookies are never sent from app pages. */

const { app, BaseWindow, WebContentsView, session, protocol, net, ipcMain, shell, Menu, nativeImage, safeStorage, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { extract, cleanUrl } = require('./extract');

const SELFTEST = !app.isPackaged && process.env.TF_SELFTEST === '1'; // build checks only, never in the installed app
const APP_NAME = 'TF News Studio';
const OUT_DIR_NAME = 'TF News Studio';
// The app was renamed from "TF Media Studio": keep using the SAME data folder so projects, keys and settings stay.
if (!(SELFTEST && process.env.TF_TEST_PROFILE)) { try { app.setPath('userData', path.join(app.getPath('appData'), 'TF Media Studio')); } catch (e) {} }
const APPS_DIR = path.join(__dirname, '..', 'apps');
const BAR_H = 56;
const HUB_TOP_LIVE = 52, HUB_TOP_PAPER = 100, BASKET_W = 340;
const MAX_IMG = 30 * 1024 * 1024;
const TABS = ['home', 'hub', 'news', 'post'];
const PARTS = { home: 'tf-home', bar: 'tf-bar', hub: 'tf-hub', news: 'persist:tf-news', post: 'persist:tf-post', paper: 'persist:tf-paper' };
const INPUT_ID = { post: 'cardFile', news: 'galFiles' };
const NW_FEED = (!require('electron').app.isPackaged && process.env.TF_SELFTEST === '1' && process.env.TF_TEST_FEED) || 'https://raw.githubusercontent.com/taiful666/TFCRFBPOSTMAKERAIMOBILE/live-news/news.json';   // test feed only in build checks
const NW_SRC = { prothomalo: 'প্রথম আলো', jamuna: 'যমুনা টিভি', kalbela: 'কালবেলা', bdnews24: 'বিডিনিউজ২৪', jugantor: 'যুগান্তর', kalerkantho: 'কালের কণ্ঠ', samakal: 'সমকাল', somoy: 'সময় টিভি', jagonews: 'জাগো নিউজ', dailystarbn: 'ডেইলি স্টার বাংলা', ittefaq: 'ইত্তেফাক', bdpratidin: 'বাংলাদেশ প্রতিদিন', rtv: 'আরটিভি', channel24: 'চ্যানেল ২৪', ekattor: 'একাত্তর টিভি', ntv: 'এনটিভি', channeli: 'চ্যানেল আই', dhakapost: 'ঢাকা পোস্ট', banglatribune: 'বাংলা ট্রিবিউন', banglanews24: 'বাংলানিউজ২৪', risingbd: 'রাইজিংবিডি', ajkerpatrika: 'আজকের পত্রিকা', deshrupantor: 'দেশ রূপান্তর', nayadiganta: 'নয়া দিগন্ত', manabzamin: 'মানবজমিন', inqilab: 'ইনকিলাব', bbcbangla: 'বিবিসি বাংলা', dailystar: 'দ্য ডেইলি স্টার', google: 'গুগল নিউজ' };
const PAPERS = [
  ['প্রথম আলো', 'https://www.prothomalo.com/'], ['কালবেলা', 'https://www.kalbela.com/'],
  ['যুগান্তর', 'https://www.jugantor.com/'], ['কালের কণ্ঠ', 'https://www.kalerkantho.com/'],
  ['সমকাল', 'https://samakal.com/'], ['ইত্তেফাক', 'https://www.ittefaq.com.bd/'],
  ['বাংলাদেশ প্রতিদিন', 'https://www.bd-pratidin.com/'], ['নয়া দিগন্ত', 'https://www.dailynayadiganta.com/'],
  ['আজকের পত্রিকা', 'https://www.ajkerpatrika.com/'], ['দেশ রূপান্তর', 'https://www.deshrupantor.com/'],
  ['বিডিনিউজ২৪', 'https://bangla.bdnews24.com/'], ['ঢাকা পোস্ট', 'https://www.dhakapost.com/'],
  ['জাগো নিউজ', 'https://www.jagonews24.com/'], ['বাংলানিউজ২৪', 'https://www.banglanews24.com/'],
  ['রাইজিংবিডি', 'https://www.risingbd.com/'], ['বাংলা ট্রিবিউন', 'https://www.banglatribune.com/'],
  ['যমুনা টিভি', 'https://jamuna.tv/'], ['সময় টিভি', 'https://www.somoynews.tv/'],
  ['আরটিভি', 'https://www.rtvonline.com/'], ['এনটিভি', 'https://www.ntvbd.com/'],
  ['চ্যানেল ২৪', 'https://www.channel24bd.tv/'], ['একাত্তর টিভি', 'https://ekattor.tv/'],
  ['ডেইলি স্টার', 'https://www.thedailystar.net/'], ['প্রথম আলো (ইংরেজি)', 'https://en.prothomalo.com/']
];

let win = null;
const views = {};
let activeTab = 'home';
let returnTab = 'home';
let hubSub = 'live';
let picking = false;
let adblock = true;
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let expCfg = { res: 1080, fps: 30, dir: '' };   // export choices, remembered
function loadSettings() { try { const j = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); if (typeof j.adblock === 'boolean') adblock = j.adblock; if (j.exp && typeof j.exp === 'object') expCfg = cleanExp(j.exp); } catch (e) {} }
function cleanExp(o) { const res = [720, 1080].includes(+o.res) ? +o.res : 1080; const fps = [24, 25, 30, 60].includes(+o.fps) ? +o.fps : 30; let dir = typeof o.dir === 'string' ? o.dir.slice(0, 500) : ''; if (dir && !path.isAbsolute(dir)) dir = ''; return { res, fps, dir }; }
function defaultOutDir() { return path.join(app.getPath('downloads'), OUT_DIR_NAME); }
function outDir() { const d = expCfg.dir; if (d) { try { fs.mkdirSync(d, { recursive: true }); fs.accessSync(d, fs.constants.W_OK); return d; } catch (e) {} } const x = defaultOutDir(); fs.mkdirSync(x, { recursive: true }); return x; }
function saveSettings() { try { fs.writeFileSync(settingsFile(), JSON.stringify({ adblock, exp: expCfg })); } catch (e) {} }
const AD_HOSTS = ['doubleclick.net','googlesyndication.com','googleadservices.com','adservice.google.com','pagead2.googlesyndication.com','googletagservices.com','google-analytics.com','googletagmanager.com','adnxs.com','taboola.com','outbrain.com','criteo.com','criteo.net','pubmatic.com','rubiconproject.com','openx.net','adsrvr.org','amazon-adsystem.com','moatads.com','scorecardresearch.com','quantserve.com','facebook.net','connect.facebook.net','hotjar.com','clarity.ms','mgid.com','revcontent.com','popads.net','propellerads.com','adsterra.com','exoclick.com','onesignal.com','zedo.com','smartadserver.com','teads.tv','adform.net','yieldmo.com','sharethrough.com','media.net','casalemedia.com','indexww.com','lijit.com','sovrn.com','2mdn.net','serving-sys.com','adroll.com','chartbeat.com','chartbeat.net','ads-twitter.com','analytics.tiktok.com','ads.pubmatic.com','bidswitch.net','contextweb.com','gumgum.com','inmobi.com','adcolony.com','vdo.ai','vidazoo.com','dable.io','adskeeper.com','ad.gt','richaudience.com','tynt.com','sitescout.com','yandex.ru','mc.yandex.ru'];
function isAdUrl(u) {
  try { const x = new URL(u); const h = x.hostname.toLowerCase();
    if (AD_HOSTS.some((d) => h === d || h.endsWith('.' + d))) return true;
    return /^(ads?|adserver|adservice|banner|banners|track|tracking|stats)\./.test(h) || /\/(ads?|adserve|banners?)\/.*\.(js|gif|png|jpg)(\?|$)/i.test(x.pathname);
  } catch (e) { return false; }
}
let basket = [];
const loaded = {};
let liveCache = { at: 0, data: null };

/* ---------- helpers ---------- */
const keyOf = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^www\d?\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase(); } catch (e) { return String(u || ''); } };
function isHttpUrl(u) { try { const p = new URL(u); return p.protocol === 'http:' || p.protocol === 'https:'; } catch (e) { return false; } }
function isBlockedHost(host) {
  host = String(host || '').toLowerCase();
  if (SELFTEST && host === '127.0.0.1') return false; // build checks only
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (host === '[::1]' || host.startsWith('[fe80') || host.startsWith('[fc') || host.startsWith('[fd')) return true;
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) { const a = +m[1], b = +m[2]; if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return true; }
  return false;
}
const alive = (v) => v && !v.webContents.isDestroyed();
function srcNameOf(link, site) {
  let h = ''; try { h = new URL(link).hostname.replace(/^www\d?\./, ''); } catch (e) {}
  const map = { 'prothomalo.com': 'প্রথম আলো', 'kalbela.com': 'কালবেলা', 'jugantor.com': 'যুগান্তর', 'kalerkantho.com': 'কালের কণ্ঠ', 'samakal.com': 'সমকাল', 'ittefaq.com.bd': 'ইত্তেফাক', 'bd-pratidin.com': 'বাংলাদেশ প্রতিদিন', 'dailynayadiganta.com': 'নয়া দিগন্ত', 'ajkerpatrika.com': 'আজকের পত্রিকা', 'deshrupantor.com': 'দেশ রূপান্তর', 'bdnews24.com': 'বিডিনিউজ২৪', 'dhakapost.com': 'ঢাকা পোস্ট', 'jagonews24.com': 'জাগো নিউজ', 'banglanews24.com': 'বাংলানিউজ২৪', 'risingbd.com': 'রাইজিংবিডি', 'banglatribune.com': 'বাংলা ট্রিবিউন', 'jamuna.tv': 'যমুনা টিভি', 'somoynews.tv': 'সময় টিভি', 'rtvonline.com': 'আরটিভি', 'ntvbd.com': 'এনটিভি', 'channel24bd.tv': 'চ্যানেল ২৪', 'ekattor.tv': 'একাত্তর টিভি', 'thedailystar.net': 'দ্য ডেইলি স্টার' };
  for (const k of Object.keys(map)) if (h === k || h.endsWith('.' + k)) return map[k];
  return site || h;
}

/* ---------- state → bar & hub ---------- */
function hubState() {
  const pv = alive(views.paper) ? views.paper.webContents : null;
  return {
    sub: hubSub, picking, adblock, basket: basketForHome(), toProject: returnTab === 'news', back: returnTab === 'news' ? 'প্রজেক্টে ফিরুন' : returnTab === 'post' ? 'পোস্ট ও রিলে ফিরুন' : 'হোমে ফিরুন', papers: PAPERS,
    url: pv ? pv.getURL() : '',
    canBack: !!(pv && pv.navigationHistory.canGoBack()),
    canFwd: !!(pv && pv.navigationHistory.canGoForward())
  };
}
const tinyCache = new Map();   // the user's own picture is shown in the panels as a small copy (fast to send)
function tinyThumb(d) {
  if (!/^data:image\//.test(d || '')) return d || '';
  const k = d.length + ':' + d.slice(-64); if (tinyCache.has(k)) return tinyCache.get(k);
  let out = '';
  try { const ni = nativeImage.createFromDataURL(d); if (!ni.isEmpty()) out = 'data:image/jpeg;base64,' + ni.resize({ width: 240 }).toJPEG(80).toString('base64'); } catch (e) {}
  if (tinyCache.size > 100) tinyCache.delete(tinyCache.keys().next().value);
  tinyCache.set(k, out); return out;
}
const mediaView = (b) => (Array.isArray(b.media) ? b.media : []).map((m) => ({ id: m.id, kind: m.kind, thumb: m.thumb || '' }));
function basketForHome() { return basket.map((b) => ({ title: b.title, link: b.link, img: /^https?:/.test(b.img) ? b.img : tinyThumb(b.img), hasImg: !!b.img, srcName: b.own ? 'নিজের লেখা' : b.srcName, own: !!b.own, ready: !!(b.text && b.text.length > 80), media: mediaView(b), noImg: !!b.noImg, mainId: b.mainId || '' })); }
function pushState() {
  try { if (alive(views.home)) views.home.webContents.send('home:basket', basketForHome()); } catch (e) {}
  if (alive(views.bar)) views.bar.webContents.send('tf:state', { tab: activeTab, count: basket.length });
  if (alive(views.hub)) views.hub.webContents.send('hub:state', hubState());
}
function say(msg, extra) {
  if (alive(views.bar)) views.bar.webContents.send('tf:toast', Object.assign({ msg }, extra || {}));
}
function hubSay(msg, ms) { if (alive(views.hub)) views.hub.webContents.send('hub:toast', { msg, ms }); }
function layout() {
  if (!win) return;
  const [w, h] = win.getContentSize();
  const bodyH = Math.max(0, h - BAR_H);
  views.bar.setBounds({ x: 0, y: 0, width: w, height: BAR_H });
  for (const t of TABS) views[t].setBounds({ x: 0, y: BAR_H, width: w, height: bodyH });
  const top = hubSub === 'paper' ? HUB_TOP_PAPER : HUB_TOP_LIVE;
  views.paper.setBounds({ x: 0, y: BAR_H + top, width: Math.max(0, w - BASKET_W), height: Math.max(0, bodyH - top) });
}
function applyVisibility() {
  for (const t of TABS) views[t].setVisible(t === activeTab);
  views.paper.setVisible(activeTab === 'hub' && hubSub === 'paper');
}
function loadApp(tab) {
  if (loaded[tab]) return;
  loaded[tab] = true;
  views[tab].webContents.loadURL('tfapp://' + tab + '/index.html');
}
function showTab(tab) {
  if (!TABS.includes(tab)) return;
  if (tab === 'hub' && activeTab !== 'hub') returnTab = activeTab;
  if (activeTab === 'news' && tab !== 'news') autosaveNews().catch(() => {});
  activeTab = tab;
  if (tab === 'home') pushHome();
  if (tab === 'hub') { if (hubSub === 'paper' && !loaded.paper) { loaded.paper = true; views.paper.webContents.loadURL(PAPERS[0][1]); } }
  else if (tab !== 'home') loadApp(tab);
  applyVisibility(); layout();
  (tab === 'hub' && hubSub === 'paper' ? views.paper : views[tab]).webContents.focus();
  if (tab !== 'hub' && picking) setPicking(false);
  if (tab === 'hub' && hubSub === 'paper' && !picking) setPicking(true);
  pushState();
}
function setSub(sub) {
  if (!['live', 'paper'].includes(sub)) return;
  hubSub = sub;
  if (sub === 'paper' && !loaded.paper) { loaded.paper = true; views.paper.webContents.loadURL(PAPERS[0][1]); }
  if (sub !== 'paper' && picking) setPicking(false);
  if (sub === 'paper' && !picking) setPicking(true);
  applyVisibility(); layout(); pushState();
}
function setAdblock(on) {
  adblock = !!on; saveSettings();
  if (alive(views.paper)) { views.paper.webContents.send('tf:adblock', adblock); views.paper.webContents.reload(); }
  pushState();
}
function setPicking(on) {
  picking = !!on;
  if (alive(views.paper)) views.paper.webContents.send('tf:pick-mode', picking);
  pushState();
}

/* ---------- basket ---------- */
const basketFile = () => path.join(app.getPath('userData'), 'basket.json');
function loadBasket() { try { const j = JSON.parse(fs.readFileSync(basketFile(), 'utf8')); if (Array.isArray(j)) basket = j.filter((x) => x && isHttpUrl(x.link)).slice(0, 60); } catch (e) {} }
function saveBasket() { try { fs.writeFileSync(basketFile(), JSON.stringify(basket)); } catch (e) {} }
function normItem(x) {
  if (!x || typeof x !== 'object' || !isHttpUrl(x.link) || typeof x.title !== 'string') return null;
  const t = (v, n) => String(v == null ? '' : v).slice(0, n);
  const own = !!x.own && /^https:\/\/tf\.local\/own\//.test(x.link);   // the user's own writing (no web page behind it)
  const ownImg = own && typeof x.img === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(x.img) && x.img.length < 11 * 1024 * 1024 ? x.img : '';
  const date = typeof x.date === 'number' ? x.date : (x.date ? Date.parse(x.date) || 0 : 0);
  return {
    title: t(x.title, 300).replace(/\s+/g, ' ').trim(), link: t(x.link, 2000),
    img: ownImg || (isHttpUrl(x.img) ? t(x.img, 2000) : ''), desc: t(x.desc, 600), text: t(x.text, 20000),
    srcName: t(x.srcName, 80), src: t(x.src, 40), date, own
  };
}
function addToBasket(raw) {
  const it = normItem(raw);
  if (!it || !it.title) return { ok: false, msg: 'এই খবরটি যোগ করা যায়নি' };
  const k = keyOf(it.link);
  const ex = basket.find((b) => keyOf(b.link) === k);
  if (ex) {
    if (it.text && !ex.text) { Object.assign(ex, { text: it.text, img: it.img || ex.img, desc: it.desc || ex.desc }); saveBasket(); pushState(); }
    return { ok: true, msg: 'এই খবর আগেই যোগ করা আছে' };
  }
  if (basket.length >= 60) return { ok: false, msg: 'সর্বোচ্চ ৬০টি খবর রাখা যায়' };
  basket.push(it); saveBasket(); pushState(); enrich(it);
  return { ok: true, msg: 'খবর যোগ হয়েছে ✓' };
}
/* A headline picked from the live list has no full text yet: it is read in the background right away (hidden window,
   works for sites that build the page with JavaScript), so "ভিডিও বানান" later is quick and never depends on a proxy. */
const reading = new Map(); let readActive = 0; const readQueue = [];
function enrich(it) {
  if (!it || it.own || (it.text && it.text.length > 250)) return Promise.resolve();
  const k = keyOf(it.link); if (reading.has(k)) return reading.get(k);
  const p = new Promise((res) => { readQueue.push({ it, res }); pumpRead(); });
  reading.set(k, p); p.finally(() => reading.delete(k));
  return p;
}
function pumpRead() {
  while (readActive < 3 && readQueue.length) {
    const { it, res } = readQueue.shift(); readActive++;
    extract(it.link, { title: it.title, img: it.img }).then((a) => {
      const b = basket.find((x) => keyOf(x.link) === keyOf(it.link));
      if (b && a && a.text && a.text.length > (b.text || '').length) { b.text = a.text.slice(0, 20000); if (!b.img && isHttpUrl(a.img)) b.img = a.img; if (!b.desc) b.desc = String(a.desc || '').slice(0, 600); saveBasket(); }
    }).catch(() => {}).finally(() => { readActive--; res(); pumpRead(); });
  }
}

/* ---------- pictures and videos the user adds to a picked news (right-hand panel) ----------
   Files live in userData/basket-media. Videos are copied straight from disk (never through memory), pictures arrive
   already made smaller by the panel. Each news keeps: media[] {id, kind, file, thumb}, mainId (the big picture),
   noImg (the news' own photo was removed). */
const bmDir = () => { const d = path.join(app.getPath('userData'), 'basket-media'); fs.mkdirSync(d, { recursive: true }); return d; };
const BM_TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4' };
const BM_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/x-m4v': 'm4v' };
const BM_OK = /^[a-z0-9]{6,40}\.(jpg|png|webp|mp4|webm|mov|m4v)$/;
const findItem = (link) => { const k = keyOf(link); return basket.find((b) => keyOf(b.link) === k); };
function dropMedia(items) { for (const it of items || []) for (const m of (it && it.media) || []) { if (BM_OK.test(m.file)) fs.promises.rm(path.join(bmDir(), m.file), { force: true }).catch(() => {}); } }
function cleanOrphanMedia() {
  try { const keep = new Set(); basket.forEach((b) => (b.media || []).forEach((m) => keep.add(m.file)));
    for (const f of fs.readdirSync(bmDir())) if (!keep.has(f)) fs.rmSync(path.join(bmDir(), f), { force: true }); } catch (e) {}
}
async function bmAdd(link, list) {
  const it = findItem(link); if (!it) return { ok: false, msg: 'খবরটি পাওয়া যায়নি' };
  it.media = Array.isArray(it.media) ? it.media : [];
  let n = 0;
  for (const m of (Array.isArray(list) ? list : []).slice(0, 30)) {
    if (!m || typeof m !== 'object' || it.media.length >= 30) continue;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    let ext = '';
    try {
      if (typeof m.path === 'string' && m.path && path.isAbsolute(m.path)) {          // a file on this PC: copied as it is
        ext = path.extname(m.path).slice(1).toLowerCase().replace('jpeg', 'jpg'); if (!BM_TYPE[ext]) continue;
        const st = await fs.promises.stat(m.path); if (!st.isFile() || st.size > 4 * 1024 * 1024 * 1024) continue;
        await fs.promises.copyFile(m.path, path.join(bmDir(), id + '.' + ext));
      } else if (m.data && BM_EXT[m.type]) {                                            // a picture made smaller by the panel
        ext = BM_EXT[m.type]; const buf = Buffer.from(m.data); if (!buf.length || buf.length > 80 * 1024 * 1024) continue;
        await fs.promises.writeFile(path.join(bmDir(), id + '.' + ext), buf);
      } else continue;
    } catch (e) { continue; }
    const thumb = typeof m.thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(m.thumb) && m.thumb.length < 600000 ? m.thumb : '';
    it.media.push({ id, kind: BM_TYPE[ext].startsWith('video') ? 'video' : 'image', file: id + '.' + ext, thumb, name: String(m.name || '').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80) });
    n++;
  }
  if (n) { saveBasket(); pushState(); }
  return { ok: n > 0, msg: n ? '✔ ' + String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) + 'টি যোগ হয়েছে' : 'ফাইলটি যোগ করা যায়নি' };
}
function bmRemove(link, id) {
  const it = findItem(link); if (!it) return false;
  if (id === 'orig') { it.noImg = true; if (it.mainId === 'orig') it.mainId = ''; }
  else { const m = (it.media || []).find((x) => x.id === id); if (!m) return false; it.media = it.media.filter((x) => x !== m); dropMedia([{ media: [m] }]); if (it.mainId === id) it.mainId = ''; }
  saveBasket(); pushState(); return true;
}
function bmMain(link, id) {
  const it = findItem(link); if (!it) return false;
  if (id === 'orig') { if (!it.img) return false; it.noImg = false; } else if (!(it.media || []).some((x) => x.id === id && x.kind === 'image')) return false;
  it.mainId = id; saveBasket(); pushState(); return true;
}
const bmData = async (m) => 'data:' + BM_TYPE[m.file.split('.').pop()] + ';base64,' + (await fs.promises.readFile(path.join(bmDir(), m.file))).toString('base64');
// the big picture of a news + every other picture / video, in the order the user chose
async function mediaForSend(b) {
  const ms = Array.isArray(b.media) ? b.media.filter((m) => BM_OK.test(m.file) && fs.existsSync(path.join(bmDir(), m.file))) : [];
  const hasOrig = !!b.img && !b.noImg;
  let img = '', used = '';
  try {
    const want = b.mainId && b.mainId !== 'orig' ? ms.find((m) => m.id === b.mainId && m.kind === 'image') : null;
    if (want) { img = await bmData(want); used = want.id; }
    else if (hasOrig) { img = await imageForApp(b); used = 'orig'; }
    else { const m = ms.find((x) => x.kind === 'image'); if (m) { img = await bmData(m); used = m.id; } }
  } catch (e) {}
  const extra = ms.filter((m) => m.id !== used).map((m) => ({ kind: m.kind, url: 'tfapp://news/__bm/' + m.file, name: m.name || m.file }));
  if (hasOrig && used !== 'orig') { try { const o = await imageForApp(b); if (o) extra.unshift({ kind: 'image', url: o, name: 'news-photo' }); } catch (e) {} }
  return { img, extra };
}

/* ---------- live feed ---------- */
/* Live news order = the same rules as the web/mobile app (TFRank inside the post maker):
   international politics first, then Bangladesh politics, then only the big domestic stories.
   Stories that pass get focus:true (shown by default in the "খবর" tab); the rest stay for search and topics. */
async function rankLive(items) {
  try {
    const wc = views.post && views.post.webContents; if (!wc) return items;
    if (!loaded.post) loadApp('post');
    await waitLoaded(wc);
    let r = null;
    for (let i = 0; i < 40 && !r; i++) {
      r = await wc.executeJavaScript('(()=>{try{return typeof window.TFRank==="function"?window.TFRank(' + JSON.stringify(items.map((x) => ({ title: x.title, link: x.link, desc: x.desc, img: x.img, date: x.date, src: x.src, gsrc: x.src === 'google' ? x.srcName : '' }))) + '):null}catch(e){return null}})()', true).catch(() => null);
      if (!r) await new Promise((res) => setTimeout(res, 250));
    }
    if (!r || !Array.isArray(r.order) || !r.order.length) return items;
    const used = new Set(), out = [];
    for (const i of r.order) { const it = items[i]; if (it && !used.has(i)) { used.add(i); out.push(Object.assign(it, { focus: true, sec: (r.sec && r.sec[i]) || '' })); } }
    items.forEach((it, i) => { if (!used.has(i)) out.push(Object.assign(it, { focus: false, sec: '' })); });
    return out;
  } catch (e) { return items; }
}
async function fetchLive(force) {
  if (!force && liveCache.data && Date.now() - liveCache.at < 4 * 60 * 1000) return liveCache.data;
  const r = await net.fetch(NW_FEED + '?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const seen = new Set(), items = [];
  Object.entries(j.sources || {}).forEach(([id, s]) => (s.items || []).forEach((it) => {
    if (!it || !it.title || !isHttpUrl(it.link)) return;
    const k = keyOf(it.link); if (seen.has(k)) return; seen.add(k);
    const d = it.date ? Date.parse(it.date) : 0;
    items.push({
      title: String(it.title).replace(/\s+/g, ' ').trim(), link: it.link,
      img: isHttpUrl(it.img) ? String(it.img).replace('//images.prothomalo.com/', '//media.prothomalo.com/') : '',
      desc: String(it.desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600),
      date: isNaN(d) ? 0 : d, src: id, srcName: id === 'google' && it.gsrc ? String(it.gsrc) : (NW_SRC[id] || id)
    });
  }));
  items.sort((a, b) => (b.date || 0) - (a.date || 0));
  // ranked with the post maker's own rules; when that page is not open yet, the list shows at once and is re-ordered a moment later
  const ready = SELFTEST || (loaded.post && views.post && !views.post.webContents.isLoading());
  const ranked = ready ? await rankLive(items) : items;
  liveCache = { at: Date.now(), data: { items: ranked, names: NW_SRC, updated: j.updated ? Date.parse(j.updated) : Date.now() } };
  if (!ready) {
    const mine = liveCache, copy = items.map((x) => Object.assign({}, x));
    rankLive(copy).then((r) => {
      if (liveCache !== mine || r === copy) return;
      mine.data = Object.assign({}, mine.data, { items: r });
      if (alive(views.hub)) views.hub.webContents.send('hub:ranked');
    }).catch(() => {});
  }
  return liveCache.data;
}

/* ---------- version + one-click update ----------
   Every build on GitHub gets a version (1.7.<build number>) and publishes TF-News-Studio-Setup.exe + version.json
   (version, sha256, notes) on the Releases page (tag windows-latest). The app checks at start and every 2 hours,
   shows a small banner in the top bar, and on one click downloads, checks the SHA-256 and installs silently, then reopens.
   Projects, keys and settings live in the user's data folder and are not touched by an update. */
const REL_API = (SELFTEST && process.env.TF_TEST_RELEASE) || 'https://api.github.com/repos/taiful666/TFCRFBPOSTMAKERAIMOBILE/releases/tags/windows-latest';   // test release only in build checks
let upd = { state: 'idle', version: '', notes: '', pct: 0, msg: '' }, updInfo = null;
function verNum(v) { return String(v || '0').split(/[.-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0); }
function newer(a, b) { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] > y[i]; } return false; }
function pushUpd() { if (alive(views.bar)) views.bar.webContents.send('tf:update', Object.assign({ current: app.getVersion() }, upd)); }
async function checkUpdate() {
  if (upd.state === 'downloading' || upd.state === 'installing') return;
  const r = await net.fetch(REL_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
  if (!r.ok) return;
  const j = await r.json(); const assets = j.assets || [];
  const vj = assets.find((a) => a.name === 'version.json'); const exe = assets.find((a) => /^TF-News-Studio-Setup\.exe$/i.test(a.name));
  if (!vj || !exe) return;
  const info = await (await net.fetch(vj.browser_download_url, { cache: 'no-store' })).json();
  if (!info || !info.version || !/^[0-9a-f]{64}$/i.test(String(info.sha256 || ''))) return;
  if (!newer(info.version, app.getVersion())) { if (upd.state !== 'error') { upd = { state: 'idle', version: '', notes: '', pct: 0, msg: '' }; pushUpd(); } return; }
  updInfo = { version: String(info.version), sha256: String(info.sha256).toLowerCase(), url: exe.browser_download_url, size: exe.size || 0, notes: String(info.notes || '').slice(0, 400) };
  upd = { state: 'available', version: updInfo.version, notes: updInfo.notes, pct: 0, msg: '' }; pushUpd();
}
const withTimeout = (p, ms, dflt) => Promise.race([p, new Promise((r) => setTimeout(() => r(dflt), ms))]);
async function isExporting() {
  try { if (!alive(views.news) || !views.news.webContents.getURL() || views.news.webContents.isLoading()) return false;
    return !!(await withTimeout(views.news.webContents.executeJavaScript("!!(typeof exporting!=='undefined'&&exporting)", true), 2000, false)); } catch (e) { return false; } }
async function installUpdate() {
  if (!updInfo || upd.state === 'downloading' || upd.state === 'installing') return false;
  if (job || await isExporting()) { upd.msg = 'ভিডিও এক্সপোর্ট চলছে — শেষ হলে আপডেট করুন'; pushUpd(); return false; }
  const crypto = require('node:crypto');
  const dest = path.join(app.getPath('temp'), 'TF-News-Studio-Setup-' + updInfo.version + '.exe');
  upd = Object.assign({}, upd, { state: 'downloading', pct: 0, msg: '' }); pushUpd();
  try {
    const r = await net.fetch(updInfo.url, { cache: 'no-store' }); if (!r.ok || !r.body) throw new Error('download ' + r.status);
    const total = +r.headers.get('content-length') || updInfo.size || 0; const h = crypto.createHash('sha256'); const out = fs.createWriteStream(dest);
    let got = 0, last = 0; const rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; const b = Buffer.from(value); h.update(b); got += b.length;
      if (!out.write(b)) await new Promise((res) => out.once('drain', res));
      const pct = total ? Math.floor(got / total * 100) : 0; if (pct !== last) { last = pct; upd.pct = pct; pushUpd(); } }
    await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
    if (h.digest('hex') !== updInfo.sha256) { try { fs.rmSync(dest, { force: true }); } catch (e) {} throw new Error('sha'); }
    upd = Object.assign({}, upd, { state: 'installing', pct: 100 }); pushUpd();
    try { await withTimeout(autosaveNews(), 8000, null); } catch (e) {}
    if (SELFTEST) { upd.msg = 'TEST: verified ' + path.basename(dest); pushUpd(); return true; }   // build checks: never run an installer
    const p = spawn(dest, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }); p.unref();
    setTimeout(() => app.quit(), 600);
    return true;
  } catch (e) {
    console.error('update failed:', e && e.message);
    upd = Object.assign({}, upd, { state: 'available', pct: 0, msg: e && e.message === 'sha' ? 'ডাউনলোড করা ফাইল যাচাইয়ে মেলেনি — আবার চেষ্টা করুন' : 'ডাউনলোড হয়নি — ইন্টারনেট দেখে আবার চেষ্টা করুন' }); pushUpd(); return false;
  }
}
ipcMain.handle('upd:state', (e) => (from(e, 'bar') ? Object.assign({ current: app.getVersion() }, upd) : null));
ipcMain.handle('upd:install', (e) => (from(e, 'bar') ? installUpdate().catch((err) => { console.error('update error:', err && err.message); return false; }) : false));
ipcMain.handle('upd:check', async (e) => { if (!from(e, 'bar')) return null; try { await checkUpdate(); } catch (err) {} return Object.assign({ current: app.getVersion() }, upd); });

/* ---------- sessions (network rules) ---------- */
const CHROME = process.versions.chrome;
const UA = () => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + CHROME + ' Safari/537.36';
function setupAppSession(ses) {
  ses.setUserAgent(UA());
  const filter = { urls: ['http://*/*', 'https://*/*'] };
  // The apps are our own bundled code: they may read any news site directly (no slow public proxies), but no cookies are ever sent.
  ses.webRequest.onBeforeSendHeaders(filter, (d, cb) => {
    const h = d.requestHeaders;
    try {
      const o = new URL(d.url).origin;
      delete h.Cookie; delete h.cookie;
      h.Referer = o + '/'; if (h.Origin) h.Origin = o;
      delete h['Sec-Fetch-Site']; delete h['Sec-Fetch-Mode']; delete h['Sec-Fetch-Dest'];
    } catch (e) {}
    cb({ requestHeaders: h });
  });
  ses.webRequest.onHeadersReceived(filter, (d, cb) => {
    const h = d.responseHeaders || {};
    for (const k of Object.keys(h)) { const lk = k.toLowerCase(); if (lk.startsWith('access-control-') || lk === 'set-cookie' || lk === 'cross-origin-resource-policy') delete h[k]; }
    h['Access-Control-Allow-Origin'] = ['*']; h['Access-Control-Allow-Methods'] = ['GET, POST, PUT, DELETE, OPTIONS']; h['Access-Control-Allow-Headers'] = ['*'];
    cb({ responseHeaders: h, statusLine: d.method === 'OPTIONS' ? 'HTTP/1.1 200 OK' : d.statusLine });
  });
  const allowed = new Set(['media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'audioCapture', 'videoCapture']);
  ses.setPermissionRequestHandler((wc, perm, cb, det) => { let ok = false; try { ok = allowed.has(perm) && new URL(det.requestingUrl || wc.getURL()).protocol === 'tfapp:'; } catch (e) {} cb(ok); });
  ses.setPermissionCheckHandler((wc, perm, origin) => allowed.has(perm) && String(origin).startsWith('tfapp:'));
  ses.on('will-download', (e, item) => handleDownload(item));
}
function setupPaperSession(ses) {
  ses.setUserAgent(UA());
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    if (adblock && d.resourceType !== 'mainFrame' && isAdUrl(d.url)) return cb({ cancel: true });
    cb({});
  });
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  ses.on('will-download', (e) => e.preventDefault());
}
function uniquePath(dir, name) {
  name = String(name || 'file').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120) || 'file';
  const ext = path.extname(name), base = path.basename(name, ext);
  let p = path.join(dir, name), i = 1;
  while (fs.existsSync(p)) p = path.join(dir, base + ' (' + (i++) + ')' + ext);
  return p;
}
function handleDownload(item) {
  try {
    const dir = outDir();
    const p = uniquePath(dir, item.getFilename());
    item.setSavePath(p);
    item.once('done', (e, state) => { if (state === 'completed') say('সেভ হয়েছে: ' + path.basename(p), { folder: p }); else say('সেভ করা যায়নি'); });
  } catch (e) { item.cancel(); say('সেভ করা যায়নি'); }
}

/* ---------- serving the bundled apps and safe thumbnails ---------- */
const CSP_APP = "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src * data: blob:; media-src * data: blob:; connect-src * data: blob:; font-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'none'";
function registerAppProtocol(ses) {
  ses.protocol.handle('tfapp', async (req) => {
    try {
      const u = new URL(req.url);
      if (!['post', 'news'].includes(u.hostname)) return new Response('Not found', { status: 404 });
      const root = path.join(APPS_DIR, u.hostname);
      let rel = decodeURIComponent(u.pathname); if (rel === '/' || rel === '') rel = '/index.html';
      const bm = /^\/__bm\/([^/]+)$/.exec(rel);
      if (bm) {   // a picture / video the user added to a picked news (only for the video editor)
        if (u.hostname !== 'news' || !BM_OK.test(bm[1])) return new Response('Not found', { status: 404 });
        const fp = path.join(bmDir(), bm[1]); if (!fs.existsSync(fp)) return new Response('Not found', { status: 404 });
        const r = await net.fetch(pathToFileURL(fp).toString());
        const h = new Headers(r.headers); h.set('Content-Type', BM_TYPE[bm[1].split('.').pop()]); h.set('X-Content-Type-Options', 'nosniff');
        return new Response(r.body, { status: r.status, headers: h });
      }
      const file = path.normalize(path.join(root, rel));
      if (!file.startsWith(root + path.sep)) return new Response('Forbidden', { status: 403 });
      const r = await net.fetch(pathToFileURL(file).toString());
      const h = new Headers(r.headers); h.set('Content-Security-Policy', CSP_APP); h.set('X-Content-Type-Options', 'nosniff');
      return new Response(r.body, { status: r.status, headers: h });
    } catch (e) { return new Response('Not found', { status: 404 }); }
  });
}
const thumbCache = new Map();
function registerThumbProtocol(ses) {
  ses.protocol.handle('tfimg', async (req) => {
    try {
      const u = new URL(req.url).searchParams.get('u');
      if (!isHttpUrl(u) || isBlockedHost(new URL(u).hostname)) return new Response('', { status: 400 });
      if (thumbCache.has(u)) { const c = thumbCache.get(u); return new Response(c.buf, { headers: { 'Content-Type': c.type, 'Cache-Control': 'max-age=3600' } }); }
      const { buf, mime } = await fetchImage(u, new URL(u).origin + '/');
      if (thumbCache.size > 200) thumbCache.delete(thumbCache.keys().next().value);
      thumbCache.set(u, { buf, type: mime });
      return new Response(buf, { headers: { 'Content-Type': mime, 'Cache-Control': 'max-age=3600' } });
    } catch (e) { return new Response('', { status: 404 }); }
  });
}

/* ---------- pictures ---------- */
async function fetchImage(imgUrl, pageUrl) {
  if (!isHttpUrl(imgUrl)) throw new Error('bad url');
  if (isBlockedHost(new URL(imgUrl).hostname)) throw new Error('blocked host');
  const ses = session.fromPartition(PARTS.paper);
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await ses.fetch(imgUrl, { headers: { Referer: isHttpUrl(pageUrl) ? pageUrl : new URL(imgUrl).origin + '/', Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' }, signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (Number(r.headers.get('content-length') || 0) > MAX_IMG) throw new Error('too big');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_IMG || buf.length < 200) throw new Error('bad size');
    const sig = buf.subarray(0, 16); let mime = '';
    if (sig[0] === 0x89 && sig[1] === 0x50) mime = 'image/png';
    else if (sig[0] === 0xff && sig[1] === 0xd8) mime = 'image/jpeg';
    else if (sig.toString('ascii', 0, 4) === 'RIFF' && sig.toString('ascii', 8, 12) === 'WEBP') mime = 'image/webp';
    else if (sig.toString('ascii', 0, 3) === 'GIF') mime = 'image/gif';
    else if (sig.toString('ascii', 4, 12).startsWith('ftypavif')) mime = 'image/avif';
    if (!mime) throw new Error('not an image');
    return { buf, mime };
  } finally { clearTimeout(timer); }
}
// a picture the apps can always use: JPEG/PNG up to 1600 px as data (no hotlink problems); other formats keep their link
async function imageForApp(item) {
  if (!item.img) return '';
  if (/^data:image\//.test(item.img)) return item.img;
  try {
    const { buf, mime } = await fetchImage(item.img, item.link);
    if (mime !== 'image/jpeg' && mime !== 'image/png') return item.img;
    let ni = nativeImage.createFromBuffer(buf);
    if (ni.isEmpty()) return item.img;
    const s = ni.getSize();
    if (Math.max(s.width, s.height) > 1600) ni = ni.resize(s.width >= s.height ? { width: 1600 } : { height: 1600 });
    const out = ni.toJPEG(88);
    if (out.length > 3.5 * 1024 * 1024) return item.img;
    return 'data:image/jpeg;base64,' + out.toString('base64');
  } catch (e) { return item.img; }
}
function safeName(imgUrl, mime) {
  let base = 'news-photo';
  try { base = decodeURIComponent(path.basename(new URL(imgUrl).pathname)).replace(/\.[a-z0-9]{2,5}$/i, ''); } catch (e) {}
  base = base.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 50) || 'news-photo';
  return base + '.' + ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' }[mime] || 'jpg');
}
async function sendImageToApp(target, imgUrl, pageUrl) {
  if (!INPUT_ID[target]) throw new Error('bad target');
  const { buf, mime } = await fetchImage(imgUrl, pageUrl);
  const wc = views[target].webContents;
  if (!loaded[target]) { loadApp(target); await waitLoaded(wc); }
  const code = '(async()=>{try{const inp=document.getElementById(' + JSON.stringify(INPUT_ID[target]) + ');if(!inp)return "noinput";' +
    'let blob=await (await fetch("data:' + mime + ';base64,' + buf.toString('base64') + '")).blob();let name=' + JSON.stringify(safeName(imgUrl, mime)) + ';' +
    'if(!/^image\\/(png|jpeg|webp|gif)$/.test(blob.type)){const bm=await createImageBitmap(blob);const c=document.createElement("canvas");c.width=bm.width;c.height=bm.height;c.getContext("2d").drawImage(bm,0,0);blob=await new Promise(r=>c.toBlob(r,"image/png"));name=name.replace(/\\.[a-z0-9]+$/i,".png");}' +
    'const f=new File([blob],name,{type:blob.type});const dt=new DataTransfer();dt.items.add(f);inp.files=dt.files;inp.dispatchEvent(new Event("change",{bubbles:true}));return "ok";}catch(e){return "err"}})()';
  if ((await wc.executeJavaScript(code, true)) !== 'ok') throw new Error('inject');
}
function waitLoaded(wc) {
  return new Promise((res) => { if (!wc.isLoading() && wc.getURL()) return res(); wc.once('did-finish-load', () => setTimeout(res, 600)); setTimeout(res, 20000); });
}

/* ---------- patches that run inside the two apps (desktop version only) ---------- */
const patchSrc = {};
let panelSrc = ''; try { panelSrc = fs.readFileSync(path.join(__dirname, 'basket-panel.js'), 'utf8'); } catch (e) {}
const PATCH_FILES = { news: ['news.js', 'news-render.js', 'news-ui.js', 'news-video.js'], post: ['post.js'] };
for (const n of ['news', 'post']) {
  patchSrc[n] = PATCH_FILES[n].map((f) => { try { return fs.readFileSync(path.join(__dirname, 'patches', f), 'utf8'); } catch (e) { return ''; } }).filter(Boolean);
}

/* ---------- send the basket to an app ---------- */
let sendingNow = false;
async function sendFromBasket(kind, onlyLink) {
  if (sendingNow || switching) return false;
  sendingNow = true;
  try { return await sendFromBasketNow(kind, onlyLink); } finally { sendingNow = false; }
}
let sendAspect = '';
async function sendFromBasketNow(kind, onlyLink) {
  let list = onlyLink ? basket.filter((b) => keyOf(b.link) === keyOf(onlyLink)) : basket.slice();
  if (!list.length) { hubSay('আগে খবর বেছে নিন'); return; }
  const target = kind === 'video' ? 'news' : 'post';
  hubSay('খবর পড়া হচ্ছে…', 30000);
  await Promise.race([Promise.all(list.map((b) => enrich(b))), new Promise((r) => setTimeout(r, 45000))]);
  list = list.map((b) => basket.find((x) => keyOf(x.link) === keyOf(b.link)) || b);
  hubSay('প্রস্তুত করা হচ্ছে…', 8000);
  const out = []; let idx = 0;
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, async () => {
    while (idx < list.length) { const i = idx++; const md = await mediaForSend(list[i]); out[i] = Object.assign({}, list[i], { img: md.img, media: kind === 'video' ? md.extra : [] }); }
  }));
  const wc = views[target].webContents;
  if (kind === 'video') {
    // picked while working on a project → the news go into that project; picked from the home screen → a new project
    // (the project that was open is saved to the home list first, never overwritten)
    if (returnTab === 'news' && loaded.news && !switching) { if (wc.isLoading()) await waitLoaded(wc); }
    else await newProject(sendAspect || '', { chooser: false });
  } else if (!loaded[target]) { loadApp(target); await waitLoaded(wc); }
  for (let i = 0; i < 50; i++) { try { if (await wc.executeJavaScript('!!window.__tfDesk')) break; } catch (e) {} await new Promise((r) => setTimeout(r, 100)); }
  const payload = JSON.stringify(out.map((x) => ({ title: x.title, link: x.link, img: x.img, desc: x.desc, text: x.text, srcName: x.srcName, date: x.date || 0, media: x.media || [] })));
  let code;
  if (kind === 'video') {
    code = '(()=>{const L=' + payload + '.map(x=>Object.assign(x,{date:x.date||0}));if(typeof nwUse!=="function")return "missing";nwUse(L);return "ok"})()';
  } else if (kind === 'reel') {
    code = '(()=>{const L=' + payload + '.map(x=>TFPapers.itemObj(Object.assign({},x,{date:x.date?new Date(x.date).toISOString():""})));if(!window.TFReel)return "missing";return window.TFReel.open(L)?"ok":"empty"})()';
  } else {
    code = '(()=>{const x=' + payload + '[0];if(!window.TFCR||!TFCR.nwPick||!window.TFPapers)return "missing";TFCR.nwPick(TFPapers.itemObj(Object.assign({},x,{date:x.date?new Date(x.date).toISOString():""})));return "ok"})()';
  }
  showTab(target);
  try {
    const r = await wc.executeJavaScript(code, true);
    if (r !== 'ok') { say('এই অংশটি এখন চালু করা যায়নি'); return false; }
  } catch (e) { say('এই অংশটি এখন চালু করা যায়নি'); return false; }
  // the picked news now live in the project / reel → the basket starts empty for the next one
  if (kind !== 'card') {
    const sent = new Set(list.map((b) => keyOf(b.link))), gone = basket.filter((b) => sent.has(keyOf(b.link)));
    basket = basket.filter((b) => !sent.has(keyOf(b.link))); saveBasket(); pushState();
    setTimeout(() => dropMedia(gone), 10 * 60 * 1000);   // the editor has copied them by then
  }
  return true;
}

/* ---------- collecting a story clicked in the newspaper browser ---------- */
const collecting = new Set();
async function collectStory(href, hintTitle, hintImg) {
  if (!isHttpUrl(href) || isBlockedHost(new URL(href).hostname)) return { ok: false, msg: 'এই লিংক নেওয়া যায়নি' };
  const k = keyOf(href);
  if (basket.some((b) => keyOf(b.link) === k)) return { ok: true, msg: 'এই খবর আগেই যোগ করা আছে' };
  if (collecting.has(k)) return { ok: true, msg: 'খবর আনা হচ্ছে…' };
  collecting.add(k);
  try {
    const a = await extract(href, { title: hintTitle, img: isHttpUrl(hintImg) ? hintImg : '' });
    if (!a.title && !a.text) return { ok: false, msg: 'এই পাতা থেকে খবর পড়া যায়নি' };
    const r = addToBasket({ title: a.title, link: a.link, img: a.img, desc: a.desc, text: a.text, srcName: srcNameOf(a.link, a.site), date: a.date });
    return { ok: r.ok, msg: r.ok ? (r.msg === 'খবর যোগ হয়েছে ✓' ? 'যোগ হয়েছে ✓ ' + (a.img ? '(ছবিসহ)' : '(ছবি পাওয়া যায়নি)') : r.msg) : r.msg };
  } catch (e) { return { ok: false, msg: 'এই খবর আনা যায়নি' }; }
  finally { collecting.delete(k); }
}

/* ---------- window ---------- */
function makeView(name, preload, extra) {
  const v = new WebContentsView({
    webPreferences: Object.assign({
      partition: PARTS[name], contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true,
      allowRunningInsecureContent: false, spellcheck: false, preload: preload ? path.join(__dirname, preload) : undefined
    }, extra || {})
  });
  views[name] = v;
  win.contentView.addChildView(v);
  const wc = v.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (name === 'paper' && isHttpUrl(url)) setImmediate(() => wc.loadURL(url));
    else if (isHttpUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (name === 'paper') { if (!isHttpUrl(url)) e.preventDefault(); }
    else if (name === 'bar' || name === 'hub') e.preventDefault();
    else if (!url.startsWith('tfapp://' + name + '/')) { e.preventDefault(); if (isHttpUrl(url)) shell.openExternal(url); }
  });
  wc.on('will-attach-webview', (e) => e.preventDefault());
  return v;
}

function createWindow() {
  win = new BaseWindow({ width: 1366, height: 820, minWidth: 1040, minHeight: 620, title: APP_NAME, icon: path.join(__dirname, 'logo.png'), backgroundColor: '#0a1330', show: false });
  makeView('bar', 'bar-preload.js', { backgroundThrottling: false });
  makeView('home', 'home-preload.js', { backgroundThrottling: false });
  makeView('news', 'app-preload.js', { backgroundThrottling: false });
  makeView('post', 'app-preload.js', { backgroundThrottling: false });
  makeView('hub', 'hub-preload.js', { backgroundThrottling: false });
  makeView('paper', 'paper-preload.js', { backgroundThrottling: true });
  applyVisibility();
  views.bar.webContents.loadFile(path.join(__dirname, 'bar.html'));
  views.hub.webContents.loadFile(path.join(__dirname, 'hub.html'));
  views.home.webContents.loadFile(path.join(__dirname, 'home.html'));
  win.on('resize', layout);
  win.on('closed', () => { win = null; });
  let closing = false;   // save the open video project before the window goes away
  win.on('close', (e) => {
    if (closing || !loaded.news) return;
    e.preventDefault(); closing = true;
    Promise.race([autosaveNews(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {}).finally(() => { if (win) win.close(); });
  });
  setInterval(() => { if (activeTab === 'news') autosaveNews().catch(() => {}); }, 60000);

  // each patch file runs on its own, so a problem in one never stops the others
  for (const n of ['home', 'hub']) views[n].webContents.on('did-finish-load', () => { if (panelSrc) views[n].webContents.executeJavaScript(panelSrc).catch((e) => console.error('panel', e && e.message)); });
  for (const n of ['news', 'post']) views[n].webContents.on('did-finish-load', async () => { for (const src of patchSrc[n]) { try { await views[n].webContents.executeJavaScript(src); } catch (e) { console.error('patch', n, e && e.message); } } });

  const pw = views.paper.webContents;
  for (const ev of ['did-navigate', 'did-navigate-in-page', 'did-stop-loading']) pw.on(ev, pushState);
  pw.on('did-finish-load', () => { if (picking) pw.send('tf:pick-mode', true); pw.send('tf:adblock', adblock); });
  pw.on('context-menu', (e, p) => {
    if (p.mediaType === 'image' && isHttpUrl(p.srcURL)) {
      Menu.buildFromTemplate([
        { label: 'এই ছবি পোস্ট ও রিল মেকারে পাঠান', click: () => sendImageToApp('post', p.srcURL, pw.getURL()).then(() => hubSay('ছবি চলে গেছে ✓')).catch(() => hubSay('ছবিটি আনা যায়নি')) },
        { label: 'এই ছবি ভিডিওর ছবি-লাইব্রেরিতে পাঠান', click: () => sendImageToApp('news', p.srcURL, pw.getURL()).then(() => hubSay('ছবি চলে গেছে ✓')).catch(() => hubSay('ছবিটি আনা যায়নি')) }
      ]).popup();
    } else if (p.linkURL && isHttpUrl(p.linkURL)) {
      Menu.buildFromTemplate([{ label: 'এই লিংক খুলুন', click: () => pw.loadURL(p.linkURL) }]).popup();
    }
  });

  let ready = 0;   // every start opens on the clean home screen
  const go = () => { if (++ready === 3) { layout(); showTab('home'); win.show(); } };
  views.bar.webContents.once('did-finish-load', go);
  views.hub.webContents.once('did-finish-load', go);
  views.home.webContents.once('did-finish-load', go);
  layout();
  if (SELFTEST && process.env.TF_TEST_SCRIPT) setTimeout(() => require(process.env.TF_TEST_SCRIPT)({ app, win, views, autosaveNews, listProjects, showTab, setSub, setPicking, addToBasket, collectStory, sendFromBasket, sendImageToApp, projDir, get basket() { return basket; }, get activeTab() { return activeTab; }, get switching() { return switching; }, state: hubState }), 2500);
}

/* ---------- IPC (only from our own views) ---------- */
const from = (e, name) => views[name] && e.sender === views[name].webContents;
ipcMain.on('tf:switch', (e, tab) => {
  tab = String(tab);
  if (from(e, 'bar') || ((tab === 'hub' || tab === 'home') && (from(e, 'news') || from(e, 'post')))) showTab(tab);
});
ipcMain.on('hub:back', (e) => { if (from(e, 'hub')) showTab(TABS.includes(returnTab) && returnTab !== 'hub' ? returnTab : 'home'); });
ipcMain.on('tf:show-file', (e, p) => { if (from(e, 'bar') && typeof p === 'string') shell.showItemInFolder(p); });
ipcMain.handle('hub:state', (e) => (from(e, 'hub') ? hubState() : null));
ipcMain.handle('hub:live', async (e, force) => { if (!from(e, 'hub')) return null; try { return await fetchLive(force); } catch (err) { return null; } });
ipcMain.on('hub:sub', (e, s) => { if (from(e, 'hub')) setSub(String(s)); });
ipcMain.on('hub:adblock', (e, on) => { if (from(e, 'hub')) setAdblock(!!on); });
ipcMain.on('hub:pick', (e, on) => { if (from(e, 'hub')) setPicking(!!on); });
ipcMain.on('hub:paper-go', (e, url) => {
  if (!from(e, 'hub')) return;
  let u = String(url || '').trim(); if (!u) return;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
  if (isHttpUrl(u)) views.paper.webContents.loadURL(u);
});
ipcMain.on('hub:paper-cmd', (e, cmd) => {
  if (!from(e, 'hub')) return;
  const pw = views.paper.webContents;
  if (cmd === 'back' && pw.navigationHistory.canGoBack()) pw.navigationHistory.goBack();
  else if (cmd === 'forward' && pw.navigationHistory.canGoForward()) pw.navigationHistory.goForward();
  else if (cmd === 'reload') pw.reload();
});
ipcMain.handle('hub:add', (e, item) => (from(e, 'hub') ? addToBasket(item) : null));
function removeFromBasket(link) { const k = keyOf(link); dropMedia(basket.filter((b) => keyOf(b.link) === k)); basket = basket.filter((b) => keyOf(b.link) !== k); saveBasket(); pushState(); return true; }
function clearBasket() { dropMedia(basket); basket = []; saveBasket(); pushState(); return true; }
ipcMain.handle('hub:remove', (e, link) => (from(e, 'hub') ? removeFromBasket(String(link)) : null));
ipcMain.handle('hub:clear', (e) => (from(e, 'hub') ? clearBasket() : null));
const homeOrHub = (e) => from(e, 'home') || from(e, 'hub');
ipcMain.handle('bm:add', (e, link, list) => (homeOrHub(e) ? bmAdd(String(link), list) : null));
ipcMain.handle('bm:remove', (e, link, id) => (homeOrHub(e) ? bmRemove(String(link), String(id)) : false));
ipcMain.handle('bm:main', (e, link, id) => (homeOrHub(e) ? bmMain(String(link), String(id)) : false));
ipcMain.handle('hub:send', async (e, kind, link) => {
  if (!from(e, 'hub') || !['video', 'reel', 'card'].includes(kind)) return null;
  await sendFromBasket(kind, link || ''); return true;
});
ipcMain.on('tf:collect', async (e, d) => {
  if (!from(e, 'paper') || !d || typeof d.href !== 'string') return;
  const r = await collectStory(d.href, String(d.title || ''), String(d.img || ''));
  if (alive(views.paper)) views.paper.webContents.send('tf:collect-result', r);
  hubSay(r.msg);
});
ipcMain.on('tf:pick-exit', (e) => { if (from(e, 'paper')) setPicking(false); });



/* ---------- projects (video projects, saved on this PC) ---------- */
const projDir = () => { const d = path.join(app.getPath('userData'), 'projects'); fs.mkdirSync(d, { recursive: true }); return d; };
const validPid = (id) => typeof id === 'string' && /^[a-z0-9]{6,32}$/.test(id);
const newPid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function listProjects() {
  const out = [];
  try {
    for (const f of fs.readdirSync(projDir())) {
      if (!/\.json$/.test(f)) continue;
      try {
        const j = JSON.parse(fs.readFileSync(path.join(projDir(), f), 'utf8'));
        if (!validPid(j.id)) continue;
        let thumb = '';
        try { thumb = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(projDir(), j.id + '.jpg')).toString('base64'); } catch (e) {}
        out.push({ id: j.id, name: j.name, aspect: j.aspect, updated: j.updated, scenes: j.scenes || 0, voice: fs.existsSync(path.join(projDir(), j.id + '.voice')), thumb });
      } catch (e) {}
    }
  } catch (e) {}
  return out.sort((a, b) => b.updated - a.updated).slice(0, 200);
}
function pushHome() { if (alive(views.home)) views.home.webContents.send('home:state', { projects: listProjects(), basket: basket.length }); }

/* A video project = everything the editor holds for one video: script, raw news text, the Gemini answer, scene edits,
   settings, the photo library, the thumbnail background and the voice. Text parts are read every save; the heavy parts
   (photos, thumbnail background, voice) are only copied when they have changed (cheap signature first). */
const SNAP_JS = `(async()=>{if(window.__tfSwitching)return null;try{save()}catch(e){}
  const v=id=>((document.getElementById(id)||{}).value||'');let th='';
  try{if(typeof scenes!=='undefined'&&scenes.length){let src=cv;if(typeof window.tfThDraw==='function'){const f=document.createElement('canvas');f.width=cv.width;f.height=cv.height;window.tfThDraw(f.getContext('2d'),f.width,f.height);src=f;}const c=document.createElement('canvas');const w=360;c.width=w;c.height=Math.max(1,Math.round(w*cv.height/cv.width));c.getContext('2d').drawImage(src,0,0,c.width,c.height);th=c.toDataURL('image/jpeg',.78)}}catch(e){}
  const G=(typeof GALLERY!=='undefined'?GALLERY:[]);let bg=null;try{bg=await IDB.get('thBg')}catch(e){}
  const galSig=G.map(x=>[x.name,x.kind,x.blob&&x.blob.size,x.group||''].join(':')).join('|')+'#'+(bg&&bg.size||0);
  const voiceSig=(typeof hasAudio!=='undefined'&&hasAudio&&audioEl.src)?audioEl.src:'';
  return {pid:localStorage.getItem('tfms_pid')||'',script:v('script'),raw:v('rawText'),ans:v('wrAns'),set:localStorage.getItem('tfx_set')||'',ovr:localStorage.getItem('tfx_ovr')||'',
    aspect:(typeof settings!=='undefined'&&settings.aspect)||'16:9',thumb:th,scenes:(typeof scenes!=='undefined'?scenes.length:0),photos:G.length,galSig,voiceSig};})()`;
const HEAVY_JS = (wantGal, wantVoice) => `(async()=>{const out={gal:null,bg:null,voice:null};
  if(${wantGal}){out.gal=[];for(const x of (typeof GALLERY!=='undefined'?GALLERY:[])){try{if(!x.blob||x.blob.size>300*1024*1024)continue;
      out.gal.push({name:String(x.name||''),kind:x.kind||'image',query:x.query||'',credit:x.credit||'',group:x.group||'',type:x.blob.type||'',data:new Uint8Array(await x.blob.arrayBuffer())})}catch(e){}}
    try{const b=await IDB.get('thBg');if(b&&b.size&&b.size<40*1024*1024)out.bg={type:b.type||'image/jpeg',data:new Uint8Array(await b.arrayBuffer())}}catch(e){}}
  if(${wantVoice}){try{if(hasAudio&&audioEl.src){const b=await (await fetch(audioEl.src)).blob();if(b.size<300*1024*1024)out.voice={type:b.type||'audio/wav',data:new Uint8Array(await b.arrayBuffer())}}}catch(e){}}
  return out;})()`;
const mediaDir = (id) => path.join(projDir(), id + '.media');
const MIME_OK = /^(image|video|audio)\/[\w.+-]+$/;
function writeMedia(id, gal, bg) {
  const dir = mediaDir(id), tmp = dir + '.tmp';
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  const man = { gallery: [], bg: null };
  let total = 0;
  (gal || []).forEach((g, i) => {
    const data = Buffer.from(g.data || []); if (!data.length || total + data.length > 1500 * 1024 * 1024) return;
    total += data.length; const f = 'g' + i + '.bin'; fs.writeFileSync(path.join(tmp, f), data);
    man.gallery.push({ f, name: String(g.name).slice(0, 200), kind: g.kind === 'video' ? 'video' : 'image', query: String(g.query || '').slice(0, 300), credit: String(g.credit || '').slice(0, 120), group: String(g.group || '').slice(0, 40), type: MIME_OK.test(g.type) ? g.type : '' });
  });
  if (bg && bg.data && bg.data.length) { fs.writeFileSync(path.join(tmp, 'bg.bin'), Buffer.from(bg.data)); man.bg = { f: 'bg.bin', type: MIME_OK.test(bg.type) ? bg.type : 'image/jpeg' }; }
  fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(man));
  fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
}
function readMedia(id) {
  try {
    const dir = mediaDir(id), man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const ok = (f) => typeof f === 'string' && /^[a-z0-9]+\.bin$/.test(f);
    const gallery = (man.gallery || []).filter((g) => ok(g.f)).map((g) => { try { return Object.assign({}, g, { data: fs.readFileSync(path.join(dir, g.f)) }); } catch (e) { return null; } }).filter(Boolean);
    let bg = null; if (man.bg && ok(man.bg.f)) { try { bg = { type: man.bg.type, data: fs.readFileSync(path.join(dir, man.bg.f)) }; } catch (e) {} }
    return { gallery, bg };
  } catch (e) { return { gallery: [], bg: null }; }
}
let saving = null, switching = false;
async function autosaveNews() {
  if (switching || !loaded.news || !alive(views.news) || views.news.webContents.isLoading()) return null;
  if (saving) return saving;
  saving = (async () => {
    const wc = views.news.webContents;
    const d = await wc.executeJavaScript(SNAP_JS);
    if (!d || typeof d.script !== 'string') return null;
    if (!d.script.trim() && !String(d.raw || '').trim() && !String(d.ans || '').trim() && !d.photos) return null;   // an empty new project is not kept
    let id = validPid(d.pid) ? d.pid : newPid();
    if (id !== d.pid) await wc.executeJavaScript(`localStorage.setItem('tfms_pid',${JSON.stringify(id)})`);
    const f = path.join(projDir(), id + '.json');
    let old = null; try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {}
    const firstLine = (t) => (String(t || '').split('\n').find((l) => l.trim() && !/^\s*(নিচের|খবর\s*[০-৯\d]+\s*:?\s*$)/.test(l)) || '');
    const head = (d.script.split('\n').find((l) => /^\s*#/.test(l) && !/শিরোনাম\s*$/.test(l)) || firstLine(d.script) || firstLine(String(d.raw).replace(/^নিচের[^\n]*\n+/, '').replace(/^খবর\s*[০-৯\d]+\s*:\s*/m, '')) || '').replace(/^[\s#]+/, '').trim();
    const name = old && old.renamed ? old.name : (head || 'নতুন প্রজেক্ট').slice(0, 90);
    const set = (() => { try { const o = JSON.parse(d.set || '{}'); delete o.pexelsKey; delete o.ckey; return o; } catch (e) { return {}; } })();
    const rec = { id, name, renamed: !!(old && old.renamed), aspect: String(d.aspect || '16:9').slice(0, 8), updated: Date.now(), scenes: +d.scenes || 0, photos: +d.photos || 0,
      script: d.script, raw: String(d.raw || ''), ans: String(d.ans || ''), set, ovr: String(d.ovr || ''),
      galSig: old && old.galSig, voiceSig: old && old.voiceSig };
    const wantGal = !old || old.galSig !== d.galSig || !fs.existsSync(mediaDir(id)), wantVoice = !old || old.voiceSig !== d.voiceSig;
    if (wantGal || wantVoice) {
      const h = await wc.executeJavaScript(HEAVY_JS(wantGal, wantVoice));
      if (wantGal && h && h.gal) { writeMedia(id, h.gal, h.bg); rec.galSig = d.galSig; }
      if (wantVoice) {
        const vp = path.join(projDir(), id + '.voice');
        if (h && h.voice && h.voice.data) fs.writeFileSync(vp, Buffer.concat([Buffer.from(JSON.stringify({ type: String(h.voice.type).slice(0, 40) }) + '\n'), Buffer.from(h.voice.data)]));
        else if (!d.voiceSig) { try { fs.rmSync(vp, { force: true }); } catch (e) {} }
        rec.voiceSig = d.voiceSig;
      }
    }
    fs.writeFileSync(f + '.tmp', JSON.stringify(rec)); fs.renameSync(f + '.tmp', f);
    const m = /^data:image\/jpeg;base64,(.+)$/.exec(d.thumb || ''); if (m) fs.writeFileSync(path.join(projDir(), id + '.jpg'), Buffer.from(m[1], 'base64'));
    return id;
  })().catch((e) => { console.error('autosave', e); return null; }).finally(() => { saving = null; pushHome(); });
  return saving;
}
function newsReady() {
  return new Promise((res) => {
    if (!loaded.news) { loadApp('news'); }
    const wc = views.news.webContents;
    if (!wc.isLoading() && wc.getURL().startsWith('tfapp://news')) return setTimeout(res, 50);
    wc.once('did-finish-load', () => setTimeout(res, 400));
  });
}
let pendingVoice = null, pendingMedia = null;
/* Opens a project in the editor (or a clean new one). The project that was open is saved first, then the page is
   reloaded with only this project's data, so nothing from the previous project can stay behind. */
async function startNewsWith(state) {   // state: {script,raw,ans,set,ovr,pid,aspect,fresh}
  await newsReady();
  try { await autosaveNews(); } catch (e) {}
  if (saving) { try { await saving; } catch (e) {} }
  switching = true;
  try {
    const wc = views.news.webContents;
    pendingMedia = state.pid ? readMedia(state.pid) : { gallery: [], bg: null };
    if (!state.pid || !fs.existsSync(path.join(projDir(), state.pid + '.voice'))) pendingVoice = null;
    const reloaded = new Promise((r) => { wc.once('did-finish-load', () => setTimeout(r, 300)); setTimeout(r, 25000); });
    const A = { script: String(state.script || ''), raw: String(state.raw || ''), ans: String(state.ans || ''), set: state.set || null, ovr: String(state.ovr || ''),
      pid: state.pid || '', aspect: state.aspect || '', fresh: !!state.fresh, chooser: !!(state.fresh && state.chooser !== false) };
    await wc.executeJavaScript(`(async()=>{const A=${JSON.stringify(A)};window.__tfSwitching=1;
      try{save=function(){}}catch(e){}try{if(typeof pause==='function')pause()}catch(e){}
      const put=(id,v)=>{const e=document.getElementById(id);if(e)e.value=v};put('script',A.script);put('rawText',A.raw);put('wrAns',A.ans);
      let cur={};try{cur=JSON.parse(localStorage.getItem('tfx_set')||'{}')}catch(e){}
      let st;
      if(A.set)st=Object.assign({},A.set);
      else{st=Object.assign({},cur);st.newsGroups=[];delete st.tl;delete st.bandVid;st.netFor='';
        if(st.th&&typeof st.th==='object'){st.th=Object.assign({},st.th,{title:'',sub:'',ai:null,bg:'auto',bgFor:''});}}
      ['pexelsKey','ckey'].forEach(k=>{if(cur[k]!=null)st[k]=cur[k];});
      if(A.aspect)st.aspect=A.aspect;
      localStorage.setItem('tfx_set',JSON.stringify(st));localStorage.setItem('tfx_script',A.script);
      localStorage.setItem('tfx_raw',A.raw);localStorage.setItem('tfx_wrans',A.ans);
      if(A.ovr)localStorage.setItem('tfx_ovr',A.ovr);else localStorage.removeItem('tfx_ovr');
      localStorage.setItem('tfms_pid',A.pid);localStorage.setItem('tfx_pane',A.fresh||!A.script.trim()?'news':'script');localStorage.removeItem('tfx_screen');
      try{const n=JSON.parse(localStorage.getItem('tfx_news')||'{}');n.basket=[];localStorage.setItem('tfx_news',JSON.stringify(n))}catch(e){}
      try{const m=await window.tfShell.takeMedia();const gal=(m&&m.gallery||[]).map(g=>({name:g.name,kind:g.kind,query:g.query,credit:g.credit,group:g.group,blob:new Blob([g.data],{type:g.type||(g.kind==='video'?'video/mp4':'image/jpeg')})}));
        await IDB.set('gallery',gal);await IDB.set('thBg',m&&m.bg?new Blob([m.bg.data],{type:m.bg.type}):null);}catch(e){console.error('media',e)}
      sessionStorage.setItem('tf13asked','1');if(A.chooser)sessionStorage.setItem('tfms_start','1');else sessionStorage.removeItem('tfms_start');
      setTimeout(()=>location.reload(),20);return 1;})()`, true);
    await reloaded;
  } finally { switching = false; pendingMedia = null; }
}
async function newProject(aspect, o) {
  if (!['16:9', '9:16', '1:1'].includes(aspect)) aspect = '';
  if (activeTab !== 'news') showTab('news');
  await startNewsWith({ script: '', pid: '', aspect, fresh: true, chooser: !(o && o.chooser === false) });
}
function voiceFor(id) {
  try {
    const buf = fs.readFileSync(path.join(projDir(), id + '.voice'));
    const nl = buf.indexOf(10); const meta = JSON.parse(buf.subarray(0, nl).toString());
    return { type: /^audio\/[\w.+-]+$/.test(meta.type) ? meta.type : 'audio/wav', data: buf.subarray(nl + 1) };
  } catch (e) { return null; }
}
ipcMain.handle('home:state', (e) => (from(e, 'home') ? { projects: listProjects(), basket: basket.length } : null));
ipcMain.handle('home:new', async (e, kind) => {
  if (!from(e, 'home')) return false;
  kind = String(kind);
  if (kind === 'video' || kind === 'short') {
    const asp = kind === 'short' ? '9:16' : '16:9';
    if (basket.length) { returnTab = 'home'; sendAspect = asp; try { await sendFromBasket('video'); } finally { sendAspect = ''; } return true; }   // the picked news go into the new project
    await newProject(asp); return true;
  }
  if (kind === 'bandvideo') {             // 🎬 a video in the middle of a new shorts (the picked news, if any, go in too)
    let file = '';
    if (SELFTEST && process.env.TF_TEST_BANDVID) file = process.env.TF_TEST_BANDVID;
    else {
      const r = await dialog.showOpenDialog(win, { title: 'শর্টসের মাঝখানের ভিডিও', properties: ['openFile'], filters: [{ name: 'ভিডিও', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', '3gp'] }] });
      if (r.canceled || !r.filePaths[0]) return false; file = r.filePaths[0];
    }
    try { const st = fs.statSync(file); if (!st.isFile() || st.size > 1600 * 1024 * 1024) return false; } catch (err) { return false; }
    pendingBandVid = file;
    if (basket.length) { returnTab = 'home'; sendAspect = '9:16'; try { await sendFromBasket('video'); } finally { sendAspect = ''; } }
    else await newProject('9:16', { chooser: false });   // the video editor comes first; the news choice follows it
    try { const wc = views.news.webContents; await waitLoaded(wc); await wc.executeJavaScript('window.tfBandVideoTake&&window.tfBandVideoTake()', true); } catch (err) {}
    return true;
  }
  if (kind === 'card') { showTab('post'); return true; }
  if (kind === 'viral') {               // 🎥 ভাইরাল ভিডিও কার্ড: the post maker opens straight on it
    showTab('post'); const wc = views.post.webContents; await waitLoaded(wc);
    for (let i = 0; i < 60; i++) { try { if (await wc.executeJavaScript('!!(window.TFViralVideo&&window.__tfDesk)')) break; } catch (e) {} await new Promise((r) => setTimeout(r, 150)); }
    try { await wc.executeJavaScript('window.TFViralVideo&&window.TFViralVideo.open()', true); } catch (e) {}
    return true;
  }
  if (kind === 'live' || kind === 'reel') { setSub('live'); showTab('hub'); return true; }
  if (kind === 'paper') { setSub('paper'); showTab('hub'); return true; }
  return false;
});
ipcMain.handle('home:basket', (e) => (from(e, 'home') ? basketForHome() : null));
ipcMain.handle('home:basket-remove', (e, link) => (from(e, 'home') ? removeFromBasket(String(link)) : null));
ipcMain.handle('home:basket-clear', (e) => (from(e, 'home') ? clearBasket() : null));
ipcMain.handle('home:add-link', async (e, url) => { if (!from(e, 'home')) return null; url = String(url || '').trim(); if (!isHttpUrl(url)) return { ok: false, msg: 'ঠিক লিংক দিন (https://… দিয়ে শুরু)' }; return collectStory(url); });
ipcMain.handle('home:add-own', (e, o) => {
  if (!from(e, 'home') || !o || typeof o !== 'object') return null;
  const text = String(o.text || '').trim(); if (text.length < 20) return { ok: false, msg: 'খবরের লেখা দিন (অন্তত এক-দুই লাইন)' };
  const title = String(o.title || '').trim() || text.split(/[।\n!?]/)[0].slice(0, 120);
  return addToBasket({ own: true, link: 'https://tf.local/own/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title, text, desc: text.slice(0, 300), img: String(o.img || ''), srcName: 'নিজের লেখা', date: Date.now() });
});
ipcMain.handle('home:open', async (e, id) => {
  if (!from(e, 'home') || !validPid(id)) return false;
  let j; try { j = JSON.parse(fs.readFileSync(path.join(projDir(), id + '.json'), 'utf8')); } catch (err) { return false; }
  showTab('news');
  const cur = await currentPid();
  if (cur === id) return true;                    // already open → just show it
  pendingVoice = voiceFor(id);
  await startNewsWith({ script: String(j.script || ''), raw: String(j.raw || ''), ans: String(j.ans || ''), set: j.set && typeof j.set === 'object' ? j.set : null, ovr: String(j.ovr || ''), pid: id, aspect: j.aspect });
  return true;
});
async function currentPid() {
  if (!loaded.news || !alive(views.news) || views.news.webContents.isLoading()) return '';
  try { return String(await views.news.webContents.executeJavaScript("localStorage.getItem('tfms_pid')||''")); } catch (e) { return ''; }
}
ipcMain.handle('home:remove', async (e, id) => {
  if (!from(e, 'home') || !validPid(id)) return false;
  for (const ext of ['.json', '.jpg', '.voice', '.media']) { try { fs.rmSync(path.join(projDir(), id + ext), { recursive: true, force: true }); } catch (err) {} }
  if (loaded.news && alive(views.news)) {   // the project open in the editor is the one removed → editor starts clean next time
    try { const cur = await views.news.webContents.executeJavaScript("localStorage.getItem('tfms_pid')||''"); if (cur === id) await views.news.webContents.executeJavaScript("localStorage.setItem('tfms_pid','')"); } catch (err) {}
  }
  pushHome(); return true;
});
ipcMain.handle('home:rename', (e, id, name) => {
  if (!from(e, 'home') || !validPid(id)) return false;
  name = String(name || '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 90); if (!name) return false;
  const f = path.join(projDir(), id + '.json');
  try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); j.name = name; j.renamed = true; fs.writeFileSync(f, JSON.stringify(j)); } catch (err) { return false; }
  pushHome(); return true;
});
ipcMain.handle('home:import', async (e) => {
  if (!from(e, 'home')) return false;
  const r = await dialog.showOpenDialog(win, { title: 'প্রজেক্ট ফাইল খুলুন', properties: ['openFile'], filters: [{ name: 'TF প্রজেক্ট', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return false;
  try {
    const st = fs.statSync(r.filePaths[0]); if (st.size > 30 * 1024 * 1024) return false;
    const d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    if (d.app !== 'tf-explainer-studio' || typeof d.script !== 'string') return false;
    const set = d.settings && typeof d.settings === 'object' ? d.settings : null; if (set) { delete set.pexelsKey; delete set.ckey; }
    showTab('news'); pendingVoice = null;
    await startNewsWith({ script: d.script, set, ovr: d.overrides && typeof d.overrides === 'object' ? JSON.stringify(d.overrides) : '', pid: newPid(), aspect: set && set.aspect });
    return true;
  } catch (err) { return false; }
});
// voice of an opened project goes back into the editor once the page has loaded
ipcMain.handle('news:save', async (e) => { if (!from(e, 'news')) return null; try { return await autosaveNews(); } catch (err) { return null; } });
ipcMain.handle('news:pending-voice', (e) => { if (!from(e, 'news')) return null; const v = pendingVoice; pendingVoice = null; return v; });
let pendingBandVid = '';
ipcMain.handle('news:take-bandvid', (e) => {
  if (!from(e, 'news') || !pendingBandVid) return null;
  const f = pendingBandVid; pendingBandVid = '';
  try { const ext = path.extname(f).toLowerCase(); const type = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo', '.3gp': 'video/3gpp' }[ext] || 'video/mp4';
    const st = fs.statSync(f); return { name: path.basename(f), type, mtime: st.mtimeMs, data: fs.readFileSync(f) }; } catch (err) { return null; }
});
ipcMain.handle('news:take-media', (e) => (from(e, 'news') && switching ? pendingMedia : null));
ipcMain.handle('news:new', async (e, aspect) => { if (!from(e, 'news') || switching) return false; await newProject(String(aspect || '')); return true; });
ipcMain.handle('news:pick', (e) => { if (!from(e, 'news')) return false; setSub('live'); showTab('hub'); return true; });

/* ---------- API keys: one encrypted store for both apps ---------- */
// Keys stay on this PC only, encrypted with Windows (DPAPI) via safeStorage. Both apps read the same keys.
const KEY_NAMES = ['gemini', 'claude', 'cartesia'];
const vaultFile = () => path.join(app.getPath('userData'), 'keys.bin');
function readVault() {
  try {
    const b = fs.readFileSync(vaultFile());
    const txt = safeStorage.isEncryptionAvailable() && b[0] !== 123 ? safeStorage.decryptString(b) : b.toString('utf8');
    const j = JSON.parse(txt); return { v: j.v || {}, seen: j.seen || {} };
  } catch (e) { return { v: {}, seen: {} }; }
}
function writeVault(o) {
  const txt = JSON.stringify(o);
  try { fs.writeFileSync(vaultFile(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(txt) : Buffer.from(txt), { mode: 0o600 }); } catch (e) {}
}
ipcMain.on('keys:get', (e) => { e.returnValue = fromApp(e) ? readVault() : { v: {}, seen: {} }; });
ipcMain.on('keys:set', (e, name, value) => {
  if (!fromApp(e) || !KEY_NAMES.includes(name)) return;
  value = String(value || '').trim(); if (value.length > 400 || /\s/.test(value)) return;
  const o = readVault(); if (value) o.v[name] = value; else delete o.v[name]; o.seen[name] = true; writeVault(o);
  const other = from(e, 'news') ? 'post' : 'news';   // keep the other app's copy in step
  if (loaded[other] && alive(views[other])) views[other].webContents.send('keys:changed', name, value);
});

// the home screen's settings: one place for every API key (the key itself never goes back to the page, only a masked hint)
ipcMain.handle('home:keys', (e) => { if (!from(e, 'home')) return null; const v = readVault().v; const o = {}; for (const n of KEY_NAMES) o[n] = v[n] ? '••••' + String(v[n]).slice(-4) : ''; return o; });
ipcMain.handle('home:key-set', (e, name, value) => {
  if (!from(e, 'home') || !KEY_NAMES.includes(name)) return false;
  value = String(value || '').trim(); if (value.length > 400 || /\s/.test(value)) return false;
  const o = readVault(); if (value) o.v[name] = value; else delete o.v[name]; o.seen[name] = true; writeVault(o);
  for (const a of ['news', 'post']) if (loaded[a] && alive(views[a])) views[a].webContents.send('keys:changed', name, value);
  return true;
});
// names and logos of each part, set from the home screen (written straight into that part's own storage)
async function appReady(n) { if (!loaded[n]) loadApp(n); const wc = views[n].webContents; if (wc.isLoading()) await waitLoaded(wc); for (let i = 0; i < 60; i++) { try { if (await wc.executeJavaScript('document.readyState==="complete"&&!!window.__tfDesk')) break; } catch (e) {} await new Promise((r) => setTimeout(r, 150)); } return wc; }
ipcMain.handle('home:brand', async (e, o) => {
  if (!from(e, 'home')) return null;
  try {
    const nw = await appReady('news'), pw = await appReady('post');
    if (o && typeof o === 'object') {
      if (typeof o.news === 'string') await nw.executeJavaScript(`(()=>{settings.brand=${JSON.stringify(o.news.trim().slice(0, 60))};try{save()}catch(e){}try{const b=document.getElementById('brand');if(b)b.value=settings.brand}catch(e){}dirty=true;return 1})()`, true);
      if (typeof o.post === 'string') await pw.executeJavaScript(`(()=>{try{localStorage.setItem('tfcr_fbPageName',JSON.stringify(${JSON.stringify(o.post.trim().slice(0, 60))}))}catch(e){}return 1})()`, true);
      if (typeof o.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(o.logo) && o.logo.length < 8 * 1024 * 1024)
        await nw.executeJavaScript(`(async()=>{const b=await (await fetch(${JSON.stringify(o.logo)})).blob();await IDB.set('logo',b);logoImg=await blobImg(b);dirty=true;return 1})()`, true);
    }
    const news = await nw.executeJavaScript('settings.brand||""', true);
    const post = await pw.executeJavaScript("(()=>{try{return JSON.parse(localStorage.getItem('tfcr_fbPageName')||'\"\"')}catch(e){return ''}})()", true);
    const hasLogo = await nw.executeJavaScript('!!logoImg', true);
    return { news, post, hasLogo };
  } catch (err) { return null; }
});
ipcMain.handle('home:exp', (e, o) => { if (!from(e, 'home')) return null; if (o && typeof o === 'object') { expCfg = cleanExp(Object.assign({}, expCfg, o)); saveSettings(); } return Object.assign({}, expCfg, { shown: expCfg.dir || defaultOutDir(), version: app.getVersion() }); });
ipcMain.handle('home:pick-dir', async (e) => {
  if (!from(e, 'home')) return null;
  if (SELFTEST && process.env.TF_TEST_PROFILE) { const d = path.join(process.env.TF_TEST_PROFILE, 'chosen-folder'); fs.mkdirSync(d, { recursive: true }); return d; }
  const r = await dialog.showOpenDialog(win, { title: 'ভিডিও কোথায় সেভ হবে', defaultPath: expCfg.dir || defaultOutDir(), properties: ['openDirectory', 'createDirectory'] });
  return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
});

/* ---------- fast render engine (FFmpeg) ---------- */
// The apps draw every frame themselves (deterministic) and hand them over here; FFmpeg turns them into an MP4
// together with the mixed audio. This is several times faster than recording in real time and never drops frames.
let ffmpegBin = null;
function getFfmpeg() {
  if (ffmpegBin !== null) return ffmpegBin;
  ffmpegBin = '';
  try {
    let p = require('ffmpeg-static');
    if (p) { p = p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1'); if (fs.existsSync(p)) ffmpegBin = p; }
  } catch (e) {}
  if (!ffmpegBin && SELFTEST && process.env.TF_FFMPEG) ffmpegBin = process.env.TF_FFMPEG;
  return ffmpegBin;
}
let job = null;
// faster export: use the graphics card's video encoder when this computer has one that really works (tested once with a tiny clip),
// otherwise the normal x264 encoder. NVIDIA (nvenc), Intel (qsv), AMD (amf).
let hwEnc = null;
function probeHw() {
  if (hwEnc) return hwEnc;
  hwEnc = (async () => {
    const bin = getFfmpeg(); if (!bin || process.env.TF_NO_HW === '1') return '';
    const { spawnSync } = require('node:child_process');
    for (const enc of ['h264_nvenc', 'h264_qsv', 'h264_amf']) {
      try {
        const r = spawnSync(bin, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=640x360:d=0.2', '-pix_fmt', 'yuv420p', '-c:v', enc, '-f', 'null', '-'], { timeout: 8000, windowsHide: true });
        if (r.status === 0) return enc;
      } catch (e) {}
    }
    return '';
  })();
  return hwEnc;
}
function vArgs(enc, fps) {
  if (enc === 'h264_nvenc') return ['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '21', '-b:v', '0', '-r', String(fps), '-g', String(fps * 2)];
  if (enc === 'h264_qsv') return ['-c:v', 'h264_qsv', '-preset', 'faster', '-global_quality', '22', '-r', String(fps), '-g', String(fps * 2)];
  if (enc === 'h264_amf') return ['-c:v', 'h264_amf', '-quality', 'speed', '-rc', 'cqp', '-qp_i', '20', '-qp_p', '22', '-r', String(fps), '-g', String(fps * 2)];
  return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-r', String(fps), '-g', String(fps * 2)];
}
function cleanJob() { if (!job) return; const d = job.dir; job = null; try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} }
const fromApp = (e) => from(e, 'news') || from(e, 'post');
ipcMain.handle('render:available', (e) => (fromApp(e) ? !!getFfmpeg() : false));
ipcMain.handle('render:start', async (e, o) => {
  if (!fromApp(e) || !o || typeof o !== 'object') return { ok: false };
  if (job) return { ok: false, msg: 'আরেকটি ভিডিও তৈরি হচ্ছে' };
  const bin = getFfmpeg(); if (!bin) return { ok: false, msg: 'রেন্ডার ইঞ্জিন পাওয়া যায়নি' };
  const w = Math.round(+o.w), h = Math.round(+o.h), fps = Math.round(+o.fps);
  if (!(w >= 16 && w <= 4096 && h >= 16 && h <= 4096 && fps >= 1 && fps <= 60)) return { ok: false, msg: 'ভিডিওর মাপ ঠিক নয়' };
  const wav = o.wav ? Buffer.from(o.wav) : null;
  if (wav && wav.length > 900 * 1024 * 1024) return { ok: false, msg: 'অডিও অনেক বড়' };
  try {
    const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'tfms-'));
    const out = path.join(dir, 'out.mp4'), wavPath = path.join(dir, 'audio.wav');
    if (wav) fs.writeFileSync(wavPath, wav);
    const args = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0'];
    if (wav) args.push('-i', wavPath);
    const enc = await probeHw();
    args.push('-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', ...vArgs(enc, fps));
    if (wav) args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest'); else args.push('-an');
    // title / channel / description / tags inside the MP4 (players, Windows and YouTube can read them)
    const meta = o.meta && typeof o.meta === 'object' ? o.meta : null;
    if (meta) {
      const KEYS = ['title', 'artist', 'album_artist', 'album', 'genre', 'date', 'comment', 'description', 'synopsis', 'keywords', 'copyright', 'encoder'];
      for (const k of KEYS) { const v = meta[k]; if (typeof v !== 'string' || !v.trim()) continue; args.push('-metadata', k + '=' + v.replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, 4000)); }
    }
    args.push('-movflags', '+faststart', out);
    const proc = spawn(bin, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    const j = { proc, dir, out, err: '', enc: enc || 'libx264', name: String(o.name || 'video').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(0, 150).trim() || 'video' };
    j.done = new Promise((res) => { proc.on('close', (code) => res(code)); proc.on('error', () => res(-1)); });
    proc.stderr.on('data', (d) => { j.err = (j.err + d).slice(-1500); });
    proc.stdin.on('error', () => {});
    job = j;
    return { ok: true };
  } catch (err) { return { ok: false, msg: 'শুরু করা যায়নি' }; }
});
ipcMain.handle('render:frame', async (e, buf) => {
  if (!fromApp(e) || !job) return false;
  const b = Buffer.from(buf); if (b.length > 40 * 1024 * 1024) return false;
  const st = job.proc.stdin;
  if (st.destroyed || !st.writable) return false;
  if (!st.write(b)) await new Promise((res) => { const f = () => { st.off('drain', f); st.off('close', f); res(); }; st.on('drain', f); st.on('close', f); });
  return true;
});
ipcMain.handle('render:finish', async (e, opts) => {
  if (!fromApp(e) || !job) return { ok: false };
  const j = job;
  try { j.proc.stdin.end(); } catch (err) {}
  const code = await j.done;
  if (code !== 0 || !fs.existsSync(j.out)) { const m = j.err; if (j.enc !== 'libx264') hwEnc = Promise.resolve(''); cleanJob(); return { ok: false, msg: 'ভিডিও বানানো যায়নি' + (m ? ' (' + m.split('\n').pop().slice(0, 120) + ')' : '') }; }
  if (opts && opts.bytes === true) {                       // the app wants the finished file itself (reel preview / share)
    try { const data = fs.readFileSync(j.out); cleanJob(); return { ok: true, bytes: data }; } catch (err) { cleanJob(); return { ok: false, msg: 'ফাইল পড়া যায়নি' }; }
  }
  try {
    const dir = outDir();
    const dest = uniquePath(dir, j.name.replace(/\.mp4$/i, '') + '.mp4');
    try { fs.renameSync(j.out, dest); } catch (err) { fs.copyFileSync(j.out, dest); }
    cleanJob(); lastOut = dest;
    say('ভিডিও সেভ হয়েছে: ' + path.basename(dest), { folder: dest });
    return { ok: true, path: dest };
  } catch (err) { cleanJob(); return { ok: false, msg: 'ফাইল সেভ করা যায়নি' }; }
});
let lastOut = '';
/* ---------- video in the middle: FFmpeg cuts, crops and sizes the clip once, frame by frame, before the export ----------
   (seeking a video for every frame in the page is slow; reading ready-made pictures is fast and never stutters) */
let bvJob = null, bvSrc = null;
function bvClean() { if (!bvJob) return; const d = bvJob.dir; bvJob = null; try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} }
function bvSrcClean() { if (!bvSrc) return; try { fs.rmSync(bvSrc.dir, { recursive: true, force: true }); } catch (e) {} bvSrc = null; }
// the clip file on disk (written once per clip; the page only sends it when asked)
function bvSource(o) {
  const key = String(o && o.key || '').slice(0, 300);
  if (bvSrc && key && bvSrc.key === key && fs.existsSync(bvSrc.file)) return bvSrc.file;
  if (!o || !o.buf) return null;
  const b = Buffer.from(o.buf); if (b.length > 1600 * 1024 * 1024) return null;
  bvSrcClean();
  const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'tfbvs-')), file = path.join(dir, 'clip');
  fs.writeFileSync(file, b); bvSrc = { key, dir, file }; return file;
}
const runFf = (args) => new Promise((res) => { let err = ''; const p = spawn(getFfmpeg(), args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); const out = []; p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => { err = (err + d).slice(-800); }); p.on('close', (code) => res({ code, out: Buffer.concat(out), err })); p.on('error', () => res({ code: -1, out: Buffer.alloc(0), err: 'spawn' })); });
// the sound of the chosen part of the clip, as WAV (for the mix and to find where the speaker talks)
ipcMain.handle('bandvid:audio', async (e, o) => {
  if (!fromApp(e) || !o || typeof o !== 'object' || !getFfmpeg()) return { ok: false };
  const src = bvSource(o); if (!src) return { ok: false, need: true };
  const num = (x, lo, hi) => { x = +x; return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo; };
  const a = num(o.a, 0, 36000), len = num(o.len, .1, 600);
  const r = await runFf(['-hide_banner', '-loglevel', 'error', '-ss', a.toFixed(3), '-t', len.toFixed(3), '-i', src, '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1']);
  if (r.code !== 0 || r.out.length < 100) return { ok: false, none: /does not contain any stream|matches no streams/i.test(r.err), msg: r.err.split('\n').pop() };
  return { ok: true, wav: r.out };
});
ipcMain.handle('bandvid:prep', async (e, o) => {
  if (!fromApp(e) || !o || typeof o !== 'object') return { ok: false };
  const bin = getFfmpeg(); if (!bin) return { ok: false, msg: 'engine' };
  bvClean();
  const num = (x, lo, hi) => { x = +x; return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo; };
  const a = num(o.a, 0, 36000), len = num(o.len, .1, 600), fps = Math.round(num(o.fps, 1, 60));
  const W = Math.round(num(o.w, 16, 4096) / 2) * 2, H = Math.round(num(o.h, 16, 4096) / 2) * 2;
  const c = o.crop || {}, cx = num(c.x, 0, 1), cy = num(c.y, 0, 1), cw = num(c.w, .01, 1), ch = num(c.h, .01, 1);
  try {
    const src = bvSource(o); if (!src) return { ok: false, need: true };
    const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'tfbv-'));
    const vf = `crop=trunc(iw*${cw.toFixed(5)}/2)*2:trunc(ih*${ch.toFixed(5)}/2)*2:trunc(iw*${cx.toFixed(5)}):trunc(ih*${cy.toFixed(5)}),scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=bicubic,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=${fps}`;
    const args = ['-y', '-hide_banner', '-loglevel', 'error', '-ss', a.toFixed(3), '-t', len.toFixed(3), '-i', src, '-an', '-vf', vf, '-q:v', '3', path.join(dir, 'f%05d.jpg')];
    const j = { dir, n: 0, err: '' }; bvJob = j;
    const code = await new Promise((res) => { const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true }); j.proc = p; p.stderr.on('data', (d) => { j.err = (j.err + d).slice(-800); }); p.on('close', res); p.on('error', () => res(-1)); });
    if (bvJob !== j) return { ok: false, msg: 'cancel' };
    j.n = fs.readdirSync(dir).filter((f) => /^f\d+\.jpg$/.test(f)).length;
    if (code !== 0 || !j.n) { bvClean(); return { ok: false, msg: (j.err || '').split('\n').pop().slice(0, 120) }; }
    return { ok: true, n: j.n };
  } catch (err) { bvClean(); return { ok: false, msg: 'prep' }; }
});
ipcMain.handle('bandvid:frame', (e, i) => {
  if (!fromApp(e) || !bvJob || !bvJob.n) return null;
  const k = ((Math.round(+i) % bvJob.n) + bvJob.n) % bvJob.n;
  try { return fs.readFileSync(path.join(bvJob.dir, 'f' + String(k + 1).padStart(5, '0') + '.jpg')); } catch (err) { return null; }
});
ipcMain.handle('bandvid:done', (e) => { if (!fromApp(e)) return false; try { bvJob && bvJob.proc && bvJob.proc.kill(); } catch (err) {} bvClean(); return true; });
app.on('will-quit', () => { bvClean(); bvSrcClean(); });
ipcMain.handle('exp:get', (e) => (fromApp(e) ? Object.assign({}, expCfg, { shown: expCfg.dir || defaultOutDir() }) : null));
ipcMain.handle('exp:set', (e, o) => { if (!fromApp(e) || !o || typeof o !== 'object') return null; expCfg = cleanExp(Object.assign({}, expCfg, o)); saveSettings(); return Object.assign({}, expCfg, { shown: expCfg.dir || defaultOutDir() }); });
ipcMain.handle('exp:pick-dir', async (e) => {
  if (!fromApp(e)) return null;
  if (SELFTEST && process.env.TF_TEST_PROFILE) { const d = path.join(process.env.TF_TEST_PROFILE, 'chosen-folder'); fs.mkdirSync(d, { recursive: true }); return d; }   // build checks: no real dialog
  const r = await dialog.showOpenDialog(win, { title: 'ভিডিও কোথায় সেভ হবে', defaultPath: expCfg.dir || defaultOutDir(), properties: ['openDirectory', 'createDirectory'] });
  return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
});
// the thumbnail picture is saved next to the video it belongs to (only for the video just made)
ipcMain.handle('render:thumb', (e, videoPath, buf) => {
  if (!fromApp(e) || !lastOut || videoPath !== lastOut || !buf) return null;
  const b = Buffer.from(buf); if (b.length > 30 * 1024 * 1024 || b[0] !== 0x89 || b[1] !== 0x50) return null;   // PNG only
  try { const dest = uniquePath(path.dirname(lastOut), path.basename(lastOut, '.mp4') + '-thumbnail.png'); fs.writeFileSync(dest, b); return dest; } catch (err) { return null; }
});
ipcMain.handle('exp:show', (e, p) => { if (fromApp(e) && p && (p === lastOut || (fs.existsSync(p) && path.dirname(p) === path.dirname(lastOut)))) shell.showItemInFolder(p); return true; });
ipcMain.handle('render:cancel', (e) => { if (!fromApp(e) || !job) return false; try { job.proc.kill(); } catch (err) {} cleanJob(); return true; });

/* ---------- start ---------- */
protocol.registerSchemesAsPrivileged([
  { scheme: 'tfapp', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: 'tfimg', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }
]);
if (SELFTEST && process.env.TF_TEST_PROFILE) {   // build checks only: a throw-away profile, never the user's real data
  app.setPath('userData', path.join(process.env.TF_TEST_PROFILE, 'data')); app.setPath('downloads', path.join(process.env.TF_TEST_PROFILE, 'downloads'));
}
if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    loadBasket(); loadSettings();
    try { const t = app.getPath('temp'); for (const d of fs.readdirSync(t)) if (/^tfms-/.test(d)) fs.rmSync(path.join(t, d), { recursive: true, force: true }); } catch (e) {}   // leftovers of an interrupted render
    for (const n of ['news', 'post']) { const ses = session.fromPartition(PARTS[n]); registerAppProtocol(ses); setupAppSession(ses); }
    if (SELFTEST && process.env.TF_TEST_PRELOAD) for (const n of ['news', 'post', 'home', 'hub']) { const ss = session.fromPartition(PARTS[n]); if (ss.registerPreloadScript) ss.registerPreloadScript({ type: 'frame', filePath: process.env.TF_TEST_PRELOAD }); else ss.setPreloads([process.env.TF_TEST_PRELOAD]); }   // build checks only
    registerThumbProtocol(session.fromPartition(PARTS.hub)); registerThumbProtocol(session.fromPartition(PARTS.home));
    cleanOrphanMedia();
    setupPaperSession(session.fromPartition(PARTS.paper));
    createWindow();
    if (!SELFTEST) { setTimeout(() => checkUpdate().catch(() => {}), 8000); setInterval(() => checkUpdate().catch(() => {}), 2 * 60 * 60 * 1000); }
    for (const t of Object.keys(views)) views[t].webContents.on('before-input-event', (e, inp) => {
      if (inp.type !== 'keyDown' || !inp.control) return;
      const i = ['1', '2', '3'].indexOf(inp.key); if (i >= 0) showTab(TABS[i]);
    });
    app.on('window-all-closed', () => app.quit());
  });
}
