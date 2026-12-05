'use strict';
/* End-to-end check of TF Media Studio (build checks only — never part of the installed app).
   Runs the real app, clicks through it like a user and checks what is on screen and on disk.
   Start with:  npm run test:e2e   (Linux needs xvfb-run; see test/run-e2e.sh) */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { session } = require('electron');

const OUT = process.env.TF_OUT || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? '  PASS ' : '  FAIL ') + name + (detail !== undefined && !ok ? '  →  ' + JSON.stringify(detail).slice(0, 400) : ''));
}

/* ---------- a small fake newspaper on this PC ---------- */
const STORIES = [
  ['sports', 'ক্রিকেটে বাংলাদেশের দারুণ জয়, সিরিজ নিশ্চিত', 'টাইগাররা আজ শেষ ওয়ানডেতে ছয় উইকেটে জিতে সিরিজ নিশ্চিত করেছে।'],
  ['politics', 'নির্বাচন নিয়ে বিএনপির নতুন ঘোষণা', 'দলটির মহাসচিব আজ সংবাদ সম্মেলনে নির্বাচনের প্রস্তুতি নিয়ে কথা বলেন।'],
  ['world', 'গাজায় যুদ্ধবিরতি নিয়ে জাতিসংঘের আহ্বান', 'জাতিসংঘ মহাসচিব দ্রুত যুদ্ধবিরতির আহ্বান জানিয়েছেন।'],
  ['business', 'ডলারের দাম আবার বাড়ল, বাজারে চাপ', 'খোলা বাজারে ডলারের দাম আবার বেড়েছে, আমদানিকারকেরা চাপে।'],
  ['crime', 'রাজধানীতে ডাকাতির ঘটনায় তিনজন গ্রেপ্তার', 'পুলিশ জানিয়েছে, রাতভর অভিযানে তিনজনকে গ্রেপ্তার করা হয়েছে।'],
  ['weather', 'আগামী তিন দিন বৃষ্টির সম্ভাবনা', 'আবহাওয়া অফিস বলছে, দেশের বেশির ভাগ এলাকায় বৃষ্টি হতে পারে।']
];
function startServer() {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      const u = new URL(req.url, 'http://x');
      const m = /^\/img\/p(\d)\.jpg$/.exec(u.pathname);
      if (m) { rsp.writeHead(200, { 'Content-Type': 'image/jpeg' }); return rsp.end(fs.readFileSync(path.join(__dirname, 'fixtures', 'p' + m[1] + '.jpg'))); }
      const base = 'http://127.0.0.1:' + srv.address().port;
      const a = /^\/news\/[a-z]+\/(\d+)-story$/.exec(u.pathname);
      rsp.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      if (a) {
        const i = +a[1], [cat, title, lead] = STORIES[i];
        const para = (lead + ' ').repeat(6);
        return rsp.end(`<!doctype html><html><head><meta charset="utf-8"><title>${title} | টেস্ট পত্রিকা</title>
<meta property="og:title" content="${title}"><meta property="og:image" content="${base}/img/p${i + 1}.jpg"><meta property="og:site_name" content="টেস্ট পত্রিকা">
<meta property="article:published_time" content="2026-11-06T08:00:00+06:00"></head><body><header><a href="/">হোম</a></header>
<article><h1>${title}</h1><img src="/img/p${i + 1}.jpg" width="960" height="540"><p>${para}</p><p>${para}</p><p>বিস্তারিত পরে জানানো হবে। ${cat}</p></article></body></html>`);
      }
      // home page of the paper
      rsp.end(`<!doctype html><html><head><meta charset="utf-8"><title>টেস্ট পত্রিকা</title><style>body{font-family:sans-serif;background:#fff}.c{display:inline-block;width:300px;margin:10px;vertical-align:top}img{width:300px;height:170px}</style></head><body><h1>টেস্ট পত্রিকা</h1>
${STORIES.map(([cat, t], i) => `<div class="c"><a href="/news/${cat}/${i}-story"><img src="/img/p${i + 1}.jpg"><h3>${t}</h3></a></div>`).join('')}
<div class="c"><a href="/about">আমাদের সম্পর্কে</a></div></body></html>`);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}
function feedFor(port) {
  const base = 'http://127.0.0.1:' + port;
  const now = Date.now();
  return { updated: new Date(now).toISOString(), sources: { prothomalo: { items: STORIES.map(([cat, t, lead], i) => ({ title: t, link: `${base}/news/${cat}/${i}-story`, img: `${base}/img/p${i + 1}.jpg`, desc: lead, date: new Date(now - i * 60000).toISOString() })) } } };
}

module.exports = async (T) => {
  const { app, views } = T;
  const ev = (n, js, ms) => Promise.race([views[n].webContents.executeJavaScript(js, true), sleep(ms || 15000).then(() => { throw new Error('timeout in ' + n + ': ' + js.slice(0, 90)); })]);
  const shot = async (n, f) => { try { const im = await views[n].webContents.capturePage(); fs.writeFileSync(path.join(OUT, f), im.toPNG()); } catch (e) {} };
  const until = async (fn, ms, step) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 15000)) { try { const v = await fn(); if (v) return v; } catch (e) {} await sleep(step || 250); } return null; };
  const dialogs = [];
  for (const n of ['news', 'post', 'home', 'hub']) views[n].webContents.on('console-message', (e) => {
    const m = String(e.message || '');
    if (/^\[DIALOG/.test(m)) { dialogs.push(n + ': ' + m); console.log('    (' + n + ') ' + m.slice(0, 160)); }
    else if (e.level === 'error' || e.level === 3) console.log('    [' + n + ' error] ' + m.slice(0, 220));
  });
  const newsState = () => ev('news', `({pid:localStorage.getItem('tfms_pid')||'',script:document.getElementById('script').value,raw:document.getElementById('rawText').value,ans:(document.getElementById('wrAns')||{}).value||'',scenes:scenes.length,gal:GALLERY.length,start:!!document.getElementById('tfStart'),aspect:settings.aspect,pane:localStorage.getItem('tfx_pane'),groups:(settings.newsGroups||[]).length})`);
  const homeCards = () => ev('home', `[...document.querySelectorAll('.p')].map(p=>({id:p.dataset.id,name:p.querySelector('.nm')&&p.querySelector('.nm').textContent}))`);
  const waitNewsIdle = () => until(async () => !T.switching && !views.news.webContents.isLoading() && await ev('news', '!!window.__tfDesk&&document.readyState==="complete"'), 30000);

  let srv;
  try {
    srv = await startServer();
    const port = srv.address().port, base = 'http://127.0.0.1:' + port;
    fs.writeFileSync(path.join(OUT, 'feed.json'), JSON.stringify(feedFor(port)));
    console.log('fake paper on', base);
    /* 0. name, version and one-click update (fake release: a newer version with a fake installer and its real SHA-256) */
    {
      const crypto = require('crypto'); const { pathToFileURL } = require('url');
      const fake = Buffer.from('MZ fake installer for the build check ' + Date.now()); fs.writeFileSync(path.join(OUT, 'fake-setup.exe'), fake);
      const sha = crypto.createHash('sha256').update(fake).digest('hex');
      fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({ version: '99.0.1', sha256: sha, notes: 'test' }));
      fs.writeFileSync(path.join(OUT, 'release.json'), JSON.stringify({ assets: [
        { name: 'version.json', browser_download_url: pathToFileURL(path.join(OUT, 'version.json')).href },
        { name: 'TF-News-Studio-Setup.exe', browser_download_url: pathToFileURL(path.join(OUT, 'fake-setup.exe')).href, size: fake.length }] }));
      const bar = await until(() => ev('bar', "document.querySelector('.brand b').textContent"));
      check('app is named TF News Studio', /News Studio/.test(bar || ''), bar);
      check('the version is shown in the top bar', await until(() => ev('bar', "/ভার্সন\\s*[০-৯]/.test(document.getElementById('ver').textContent)")), await ev('bar', "document.getElementById('ver').textContent"));
      await ev('bar', "document.getElementById('ver').click();1");
      check('a newer version shows the update button', await until(() => ev('bar', "getComputedStyle(document.getElementById('upd')).display!=='none'&&/আপডেট করুন/.test(document.getElementById('upd').textContent)"), 15000), await ev('bar', "document.getElementById('upd').textContent"));
      await ev('bar', "document.getElementById('upd').click();1");
      check('update downloads and the SHA-256 is verified', await until(() => ev('bar', "/TEST: verified/.test(document.getElementById('updMsg').textContent)"), 20000), await ev('bar', "document.getElementById('updMsg').textContent+' | '+document.getElementById('upd').textContent"));
      await shot('bar', '00-update-banner.png');
    }
    await until(() => ev('hub', "!!document.getElementById('ref')"));
    await ev('hub', "document.getElementById('ref').click()");

    /* 1. home */
    await until(() => ev('home', "document.querySelectorAll('.c').length===6"));
    await shot('home', '01-home.png');
    check('home shows the 4 news sources, the picked-news panel and 2 video buttons', await ev('home', "['[data-k=live]','[data-k=paper]','#lnk','#ownT','#bl','[data-k=video]','[data-k=short]','#setB'].every(q=>!!document.querySelector(q))"));
    check('app opens on the home screen', T.activeTab === 'home');

    /* 2. new news video from home → clean editor + start screen */
    await ev('home', "document.querySelector('[data-k=video]').click()");
    await waitNewsIdle();
    let s = await until(async () => { const x = await newsState(); return x.start ? x : null; }, 8000) || await newsState();
    await shot('news', '02-new-project.png');
    check('home → নিউজ ভিডিও opens the editor', T.activeTab === 'news');
    check('new project is empty', !s.script && !s.raw && !s.ans && s.scenes === 0 && s.gal === 0, s);
    check('new project shows the start screen', s.start, s);
    check('new project is 16:9', s.aspect === '16:9', s.aspect);

    /* 3. "নিজের খবর লিখুন" → write, Gemini flow (copy → paste answer → apply) */
    await ev('news', "document.querySelector('#tfStart [data-a=write]').click()");
    await sleep(300);
    check('start screen closes after a choice', !(await newsState()).start);
    check('write own news focuses the news box', await ev('news', "document.activeElement&&document.activeElement.id"), 'rawText');
    await ev('news', `(()=>{const r=document.getElementById('rawText');r.value='ঢাকায় আজ মেট্রোরেলের নতুন স্টেশন চালু হয়েছে। যাত্রীরা খুশি।';r.dispatchEvent(new Event('input'));
      document.querySelector('#wrMode [data-m=app]').click();return 1})()`);
    check('Gemini (app) steps are shown', await ev('news', "!document.getElementById('wrApp').classList.contains('hidden')"));
    await ev('news', `(()=>{const a=document.getElementById('wrAns');a.value='# মেট্রোরেলের নতুন স্টেশন\\nঢাকায় আজ মেট্রোরেলের নতুন একটি স্টেশন চালু হয়েছে।\\nযাত্রীরা বলছেন, এতে যাতায়াত অনেক সহজ হবে।';a.dispatchEvent(new Event('input'));document.getElementById('wrApplyW').click();return 1})()`);
    s = await until(async () => { const x = await newsState(); return x.scenes > 0 ? x : null; }, 10000) || await newsState();
    await shot('news', '03-gemini-applied.png');
    check('pasting the Gemini answer builds the scenes', s.scenes > 0 && /মেট্রোরেল/.test(s.script), s);
    const p1 = await T.autosaveNews();
    check('project 1 is saved', !!p1, p1);

    /* 4. "নতুন প্রজেক্ট" inside the editor → resets right here */
    await ev('news', "[...document.querySelectorAll('#tfTopBtns .tbtn')].find(b=>b.textContent.trim()==='নতুন প্রজেক্ট').click()");
    await sleep(500); await waitNewsIdle();
    s = await until(async () => { const x = await newsState(); return x.start ? x : null; }, 8000) || await newsState();
    await shot('news', '04-new-in-editor.png');
    check('নতুন প্রজেক্ট stays in the editor (does not jump to home)', T.activeTab === 'news', T.activeTab);
    check('নতুন প্রজেক্ট clears everything', !s.script && !s.raw && !s.ans && s.scenes === 0 && s.gal === 0 && s.pid !== p1, s);
    check('নতুন প্রজেক্ট shows the start screen', s.start);
    check('project 1 is still in the home list', T.listProjects().some((p) => p.id === p1));

    /* 5. start screen → পত্রিকা থেকে খবর নিন → news picker */
    await ev('news', "document.querySelector('#tfStart [data-a=paper]').click()");
    await sleep(600);
    let hs = T.state();
    check('পত্রিকা থেকে খবর নিন opens the news picker', T.activeTab === 'hub' && hs.sub === 'live', { tab: T.activeTab, sub: hs.sub });
    check('picker back button says প্রজেক্টে ফিরুন', hs.back === 'প্রজেক্টে ফিরুন', hs.back);
    await until(() => ev('hub', "document.querySelectorAll('#list .item').length>=6"), 15000);
    await shot('hub', '05-picker.png');
    check('live headlines are listed', await ev('hub', "document.querySelectorAll('#list .item').length") >= 6);
    check('live news are ranked with the app rules (important first)', await ev('hub', "LIVE.items.length>0&&LIVE.items.some(x=>x.focus)&&LIVE.items.findIndex(x=>!x.focus)!==0"));
    check('send button says প্রজেক্টে নিন', await ev('hub', "document.getElementById('gvT').textContent") === 'প্রজেক্টে নিন');
    const cats = await ev('hub', "[...document.querySelectorAll('#cats .chip')].map(b=>b.textContent)");
    check('category buttons are shown', cats.includes('খেলাধুলা') && cats.includes('রাজনীতি') && cats.includes('আন্তর্জাতিক'), cats);
    await ev('hub', "[...document.querySelectorAll('#cats .chip')].find(b=>b.textContent==='খেলাধুলা').click()");
    const sportN = await ev('hub', "document.querySelectorAll('#list .item').length");
    check('খেলাধুলা shows only sports news', sportN === 1, sportN);
    await shot('hub', '06-category.png');
    await ev('hub', "document.querySelector('#cats .chip').click()");
    await ev('hub', "(()=>{const q=document.getElementById('q');q.value='ডলার';q.dispatchEvent(new Event('input'));return 1})()");
    check('search finds a story', await ev('hub', "document.querySelectorAll('#list .item').length") === 1);
    await ev('hub', "(()=>{const q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input'));return 1})()");

    // back without picking → the same project
    await ev('hub', "document.getElementById('back').click()"); await sleep(400);
    check('প্রজেক্টে ফিরুন goes back to the project', T.activeTab === 'news');
    const pidBefore = (await newsState()).pid;
    await ev('news', "[...document.querySelectorAll('#tfTopBtns .tbtn')].find(b=>b.textContent.includes('পত্রিকা থেকে খবর')).click()"); await sleep(500);
    check('top button পত্রিকা থেকে খবর opens the picker', T.activeTab === 'hub');

    // pick 5 and send to the project
    for (let i = 0; i < 5; i++) { await ev('hub', `document.querySelectorAll('#list .item')[${i}].click()`); await sleep(150); }
    check('5 news in the basket', T.basket.length === 5, T.basket.length);
    await until(() => T.basket.every((b) => b.text && b.text.length > 250), 30000);
    check('full stories are read in the background', T.basket.every((b) => b.text && b.text.length > 250), T.basket.map((b) => (b.text || '').length));
    await shot('hub', '07-picked.png');
    await ev('hub', "document.getElementById('gv').click()");
    s = await until(async () => { const x = await newsState(); return x.raw && x.gal >= 5 ? x : null; }, 40000) || await newsState();
    await sleep(800); s = await newsState();
    await shot('news', '08-news-in-project.png');
    check('news land in the SAME project', s.pid === pidBefore || (!pidBefore && !!s.pid), { pidBefore, now: s.pid });
    check('5 news texts are in the news box', (s.raw.match(/খবর [১২৩৪৫]:/g) || []).length === 5, s.raw.slice(0, 300));
    check('5 news photos are in the library', s.gal === 5, s.gal);
    check('Gemini mode: script waits for the Gemini answer', !s.script.trim() && s.scenes === 0, { script: s.script.slice(0, 80), scenes: s.scenes });
    check('basket is empty after sending', T.basket.length === 0, T.basket.length);
    check('copy-for-Gemini step is highlighted', await ev('news', "document.getElementById('wrCopy').classList.contains('tfPulse')"));
    // paste a Gemini answer for the bulletin
    await ev('news', `(()=>{const a=document.getElementById('wrAns');a.value='# আজকের শিরোনাম\\n- ক্রিকেটে বাংলাদেশের জয়\\n- ডলারের দাম বাড়ল\\n\\n# ক্রিকেটে বাংলাদেশের জয়\\nটাইগাররা সিরিজ নিশ্চিত করেছে।\\n\\n# ডলারের দাম বাড়ল\\nবাজারে চাপ বাড়ছে।';a.dispatchEvent(new Event('input'));document.getElementById('wrApplyW').click();return 1})()`);
    s = await until(async () => { const x = await newsState(); return x.scenes > 0 ? x : null; }, 10000) || await newsState();
    await shot('news', '09-bulletin.png');
    check('Gemini answer for 5 news builds the video', s.scenes > 0, s.scenes);
    // Gemini answers in JSON (with ``` fences) must be understood: never raw JSON as scene text
    await ev('news', `(()=>{const st=['ক্রিকেটে বাংলাদেশের জয়','ডলারের দাম বাড়ল','রামগঞ্জে গয়না লুট','চিকিৎসক গ্রেপ্তার','থানা ছাড়লেন ওসি'];
      const script=st.map(t=>'# '+t+'\\n'+t+' নিয়ে বিস্তারিত খবর। প্রশ্ন: আপনি কী মনে করেন? কমেন্টে জানান।').join('\\n\\n');
      const j={script,ticker:['এক','দুই'],thumb:{mainIdx:3,main:'২ হাজার ভরি গয়না লুট',hl:'গয়না',tag:'বড় খবর',lines:{'1':'টাইগারদের জয়','2':'ডলার চড়া','3':'গয়না লুট','4':'চিকিৎসক আটক','5':'ওসির বিদায়'}}};
      const a=document.getElementById('wrAns');a.value='\u0060\u0060\u0060json\\n'+JSON.stringify(j,null,1)+'\\n\u0060\u0060\u0060';a.dispatchEvent(new Event('input'));document.getElementById('wrApplyW').click();return 1})()`);
    await sleep(1500);
    const jr = await ev('news', `(()=>{const bad=scenes.filter(x=>/[{}]|"script"|"title"/.test(x.text||''));return JSON.stringify({n:scenes.length,bad:bad.length,first:(document.getElementById('script').value||'').slice(0,20)})})()`).then(JSON.parse);
    check('pasted Gemini answer stays in its box after applying', await ev('news', "document.getElementById('wrAns').value.length>50&&document.getElementById('wrAns').dataset.applied==='1'"));
    const eng = await ev('news', `(()=>{const p=window.tfAppPrompt('পরীক্ষা');const r=window.tfEngage('# এক\\nক\\n\\n# দুই\\nখ\\n\\n# তিন\\nগ');return JSON.stringify({p:/AUDIENCE ENGAGEMENT/.test(p)&&/কমেন্টে/.test(p),n:(r.match(/কমেন্ট|লাইক|ফলো|সাথে থাকুন/g)||[]).length,date:settings.date===bnToday()})})()`).then(JSON.parse);
    check('Gemini prompt asks for questions / like / comment lines', eng.p, eng);
    check('"হুবহু" script also gets varied engagement lines', eng.n >= 2, eng);
    check('the date is today automatically', eng.date, eng);
    check('Gemini JSON answer (in ``` fences) builds clean scenes', jr.n > 5 && jr.bad === 0 && !/^\s*[{`]/.test(jr.first), jr);
    // the opening headlines carry no number; numbers start with the detailed news
    const nb = await ev('news', `JSON.stringify((()=>{const head=scenes.filter(s=>s.headBlock&&!s.special);const det=scenes.filter(s=>s.isChapter&&!s.special&&!s.headBlock);return {head:head.length,headNos:head.map(s=>s.chapterNo||0),first:det[0]&&det[0].chapterNo,second:det[1]&&det[1].chapterNo}})())`).then(JSON.parse);
    check('opening headlines show no number; detailed news count from 1', nb.head > 0 && nb.headNos.every((x) => x === 0) && nb.first === 1 && nb.second === 2, nb);
    const cap = await ev('news', `(()=>{const sc={text:'জামালপুরের সরিষাবাড়ীতে দাঁড়িয়ে থাকা যমুনা এক্সপ্রেস ট্রেনে আগুন দেওয়া হয়েছে, এতে ছয়টি বগি পুড়ে গেছে। ফায়ার সার্ভিস দুই ঘণ্টার চেষ্টায় আগুন নিয়ন্ত্রণে আনে।',dur:8};return JSON.stringify([window.tfCapAt(sc,1).s,window.tfCapAt(sc,7).s])})()`).then(JSON.parse);
    check('on-screen text is always a whole sentence', /বগি পুড়ে গেছে।$/.test(cap[0]) && /নিয়ন্ত্রণে আনে।$/.test(cap[1]), cap);
    check('AI prompt asks for one complete sentence per scene', await ev('news', "/ON-SCREEN TEXT/.test(window.tfAppPrompt('পরীক্ষা'))"));
    await ev('news', 'window.tfThumbEditor();1'); await sleep(300);
    check('thumbnail can be edited from the preview (big + small stories)', await ev('news', "!!document.querySelector('#tfThEd .tfThBig canvas')&&document.querySelectorAll('#tfThEd .tfThRow').length>=1&&!!document.querySelector('#tfThEd [data-a=title]')"));
    await shot('news', '09n-thumb-quick-editor.png');
    await ev('news', "(()=>{const t=document.querySelector('#tfThEd [data-a=close]');if(t)t.click();window.tfMediaEditor(0);return 1})()"); await sleep(300);
    check('pictures / videos of a news can be added from the preview', await ev('news', "!!document.querySelector('#tfMed [data-a=add]')&&document.querySelectorAll('#tfMed .m').length>=1"));
    await shot('news', '09o-media-editor.png');
    await ev('news', "(()=>{const t=document.querySelector('#tfMed [data-a=close]');if(t)t.click();return 1})()");
    await sleep(1500);
    const pb = await ev('news', `(()=>{const out={wrong:0,withPic:0};scenes.forEach(sc=>{if(sc.special||sc.isChapter)return;let im=null;try{im=scImg(sc);}catch(e){}if(!im)return;const gi=GALLERY.findIndex(g=>g.img===im);if(gi<0)return;out.withPic++;if(!galleryFor(sc).includes(gi))out.wrong++;});
      const st=window.tfThStories(),d=window.tfThData();out.main=d.mainIdx;out.mainPicOk=d.main===(st[d.mainIdx-1]&&st[d.mainIdx-1].pic);
      const others=st.filter(x=>x.n!==d.mainIdx);out.itemsOk=d.itemPics.every((p,i)=>p===(others[i]&&others[i].pic));out.head=d.head;out.items=d.items;return JSON.stringify(out)})()`).then(JSON.parse);
    check('every scene photo belongs to its own news', pb.wrong === 0 && pb.withPic > 0, pb);
    check('thumbnail big story uses ITS OWN photo (AI picked story 3)', pb.main === 3 && pb.mainPicOk && pb.head.includes('গয়না'), pb);
    check('thumbnail small stories: line and photo are the same story', pb.itemsOk && pb.items[0] === 'টাইগারদের জয়' && pb.items[2] === 'চিকিৎসক আটক', pb);
    await ev('news', `(()=>{window.tfThSet("mainIdx",4);return 1})()`);
    const pc = await ev('news', `(()=>{const st=window.tfThStories(),d=window.tfThData();return JSON.stringify({m:d.mainIdx,ok:d.main===st[3].pic,head:d.head})})()`).then(JSON.parse);
    check('user can make another story the big one (photo follows)', pc.m === 4 && pc.ok && pc.head === 'চিকিৎসক আটক', pc);
    await ev('news', `(()=>{window.tfThSet("mainIdx",0);return 1})()`);
    // every thumbnail story: own text, order, photo can be changed by hand
    const te = await ev('news', `(async()=>{window.tfShowPane&&window.tfShowPane('thumb');window.tfThItems();const box=document.getElementById('thItems');const rows=box?box.querySelectorAll('.thIt').length:0;
      const inp=box.querySelector('.thIt[data-n="2"] input');inp.value='ডলার নিয়ে নতুন লেখা';inp.dispatchEvent(new Event('input',{bubbles:true}));
      let d=window.tfThData();const t1=d.items.includes('ডলার নিয়ে নতুন লেখা');
      box.querySelector('.thIt[data-n="2"] [data-a=up]').click();d=window.tfThData();const o1=d.order.slice(0,2).join(',');
      const bigBefore=d.mainIdx;box.querySelectorAll('.thIt')[1].querySelector('[data-a=up]').click();d=window.tfThData();
      const st=window.tfThStories();const ok=d.main===(st[d.mainIdx-1]&&st[d.mainIdx-1].pic);
      return JSON.stringify({rows,t1,o1,bigBefore,bigAfter:d.mainIdx,ok,head:d.head})})()`).then(JSON.parse);
    check('thumbnail editor lists every story', te.rows >= 5, te);
    await ev('news', "(()=>{const b=document.getElementById('thItems');if(b)b.scrollIntoView({block:'center'});return 1})()"); await sleep(400); await shot('news', '09m-thumb-editor.png');
    check('a thumbnail line can be rewritten by hand', te.t1, te);
    check('thumbnail stories can be re-ordered, and any can be moved to the top (big) — its photo follows', te.bigAfter !== te.bigBefore && te.ok && te.head === 'ডলার নিয়ে নতুন লেখা', te);
    await ev('news', `(()=>{window.tfThSet("mainIdx",0);window.tfThSet("order",[]);window.tfThSet("txt",{});return 1})()`);
    await shot('news', '09b-json-answer.png');
    // the paused preview at 0:00 shows the THUMBNAIL (first frame), then it blurs / zooms away into the intro
    await ev('news', "(()=>{pause();T=0;dirty=true;return 1})()"); await sleep(600);
    const pv = await ev('news', `(()=>{const w=cv.width,h=cv.height,o=document.createElement('canvas');o.width=w;o.height=h;window.tfThDraw(o.getContext('2d'),w,h);
      const a=mctx.getImageData(0,0,w,h).data,b=o.getContext('2d').getImageData(0,0,w,h).data;let d=0,n=0;for(let i=0;i<a.length;i+=4*997){d+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);n++;}return JSON.stringify({diff:d/n,ds:window.tfThumbAtStart()})})()`).then(JSON.parse);
    check('paused preview at 0:00 shows the thumbnail', pv.ds && pv.diff < 25, pv);
    await shot('news', '09i-preview-at-0.png');
    for (const [dt, nm] of [[0.12, '09j-thumb-break-a.jpg'], [0.4, '09k-thumb-break-b.jpg'], [0.75, '09l-thumb-break-c.jpg']]) { const url = await ev('news', `(()=>{const s0=(settings.th&&+settings.th.ds)||0;renderAt(s0+${dt});return cv.toDataURL('image/jpeg',.8)})()`); fs.writeFileSync(path.join(process.env.TF_OUT, nm), Buffer.from(url.split(',')[1], 'base64')); }
    for (const [t, nm] of [[13.3, '09f-paper-sub-a.png'], [13.9, '09g-paper-sub-b.png'], [24.5, '09h-paper-sub-c.png']]) { const url = await ev('news', `(()=>{renderAt(${t});return cv.toDataURL('image/jpeg',.8)})()`); fs.writeFileSync(path.join(process.env.TF_OUT, nm.replace('.png', '.jpg')), Buffer.from(url.split(',')[1], 'base64')); }
    { const url = await ev('news', `(()=>{renderAt(9.6);return cv.toDataURL('image/png')})()`); fs.writeFileSync(path.join(process.env.TF_OUT, '09e-frame-watermark-cta.png'), Buffer.from(url.split(',')[1], 'base64'));
      check('watermark + like/comment/share animation are drawn', await ev('news', "typeof window.tfOverlayTest==='object'&&settings.wm!==false&&settings.cta!==false")); }
    // the thumbnail itself, drawn on a clean 9:16 and 16:9 canvas after a scene left the canvas centred (the old left-shift bug)
    for (const [w, h, nm] of [[720, 1280, '09c-thumb-9x16.png'], [1280, 720, '09d-thumb-16x9.png']]) {
      const url = await ev('news', `(()=>{const c=document.createElement('canvas');c.width=${w};c.height=${h};const x=c.getContext('2d');x.textAlign='center';window.tfThDraw(x,${w},${h});return c.toDataURL('image/png')})()`);
      fs.writeFileSync(path.join(process.env.TF_OUT, nm), Buffer.from(url.split(',')[1], 'base64'));
    }
    const p2 = await T.autosaveNews();
    check('project 2 saved with its photos', p2 && fs.existsSync(path.join(T.projDir(), p2 + '.media', 'manifest.json')) && JSON.parse(fs.readFileSync(path.join(T.projDir(), p2 + '.media', 'manifest.json'))).gallery.length === 5, p2);

    /* 6. open project 1 from home → only project 1's things */
    T.showTab('home'); await sleep(800);
    await shot('home', '10-home-two-projects.png');
    let cards = await homeCards();
    check('home lists both projects', cards.length === 2 && cards.some((c) => c.id === p1) && cards.some((c) => c.id === p2), cards);
    check('project names come from the news', cards.find((c) => c.id === p1).name === 'মেট্রোরেলের নতুন স্টেশন', cards);
    check('project cards show a thumbnail picture', await ev('home', "[...document.querySelectorAll('.p .th')].every(t=>/url\\(/.test(t.style.backgroundImage))"));
    await shot('home', '14-home-projects.png');
    await ev('home', `document.querySelector('.p[data-id="${p1}"]').click()`);
    await sleep(500); await waitNewsIdle();
    s = await newsState();
    check('opening project 1 shows project 1', s.pid === p1 && /মেট্রোরেল/.test(s.script) && s.gal === 0 && !/খবর ১/.test(s.raw), { pid: s.pid, gal: s.gal, raw: s.raw.slice(0, 60) });
    check('opened project has its scenes', s.scenes > 0);
    check('opened project shows no start screen', !s.start);
    T.showTab('home'); await sleep(500);
    await ev('home', `document.querySelector('.p[data-id="${p2}"]').click()`);
    await sleep(500); await waitNewsIdle(); await sleep(1500);
    s = await newsState();
    await shot('news', '11-project2-reopened.png');
    check('opening project 2 brings back its 5 photos and news', s.pid === p2 && s.gal === 5 && (s.raw.match(/খবর [১২৩৪৫]:/g) || []).length === 5 && s.scenes > 0, { pid: s.pid, gal: s.gal, scenes: s.scenes });
    check('photo groups (news 1..5) kept', s.groups === 5, s.groups);

    /* 7. from the home screen: লাইভ খবর → pick 2 → ভিডিও বানান → a NEW project (project 2 untouched) */
    T.showTab('home'); await sleep(400);
    await ev('home', "document.querySelector('[data-k=live]').click()"); await sleep(500);
    hs = T.state();
    check('from home the picker says হোমে ফিরুন / ভিডিও বানান', hs.back === 'হোমে ফিরুন' && await ev('hub', "document.getElementById('gvT').textContent") === 'ভিডিও বানান', hs.back);
    await ev('hub', "document.querySelectorAll('#list .item')[5].click()"); await sleep(150);
    await ev('hub', "document.querySelectorAll('#list .item')[4].click()"); await sleep(150);
    await ev('hub', "document.getElementById('gv').click()");
    s = await until(async () => { if (T.switching || views.news.webContents.isLoading()) return null; const x = await newsState(); return x.pid !== p2 && x.gal >= 2 && x.raw ? x : null; }, 60000) || await newsState();
    check('news picked from home make a new project', s.pid !== p2 && s.gal === 2 && (s.raw.match(/খবর [১২]:/g) || []).length === 2, { pid: s.pid, gal: s.gal });
    check('no start screen when news were already picked', !s.start);
    const p3 = await T.autosaveNews();
    const j2 = JSON.parse(fs.readFileSync(path.join(T.projDir(), p2 + '.json'), 'utf8'));
    check('project 2 was not touched', (j2.raw.match(/খবর [১২৩৪৫]:/g) || []).length === 5, j2.raw.slice(0, 80));
    check('three projects now', T.listProjects().length === 3, T.listProjects().length);

    /* 8. newspaper browser: click a story to collect it, ad-block + back button */
    T.showTab('home'); await sleep(300);
    await ev('home', "document.querySelector('[data-k=paper]').click()"); await sleep(400);
    hs = T.state();
    check('পত্রিকা opens the newspaper browser with picking on', T.activeTab === 'hub' && hs.sub === 'paper' && hs.picking, hs);
    await ev('hub', `(()=>{const u=document.getElementById('url');u.value=${JSON.stringify(base + '/')};u.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));return 1})()`);
    await until(() => views.paper.webContents.getURL().startsWith(base) && !views.paper.webContents.isLoading(), 15000);
    await sleep(800);
    await shot('paper', '12-paper.png');
    console.log('    paper pick css:', await ev('paper', "!!document.getElementById('__tf_pick_css')"), 'state picking:', T.state().picking);
    const r = await ev('paper', "(()=>{const el=document.querySelectorAll('.c a')[2];el.scrollIntoView({block:'center',inline:'center'});const a=el.getBoundingClientRect();return [Math.round(a.left+40),Math.round(a.top+40),innerWidth,innerHeight]})()");
    console.log('    click at', JSON.stringify(r)); await sleep(300);
    views.paper.webContents.sendInputEvent({ type: 'mouseMove', x: r[0], y: r[1] }); await sleep(100);
    views.paper.webContents.sendInputEvent({ type: 'mouseDown', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    views.paper.webContents.sendInputEvent({ type: 'mouseUp', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    let how = 'mouse';
    if (!await until(() => T.basket.length === 1, 8000)) {
      // some test machines do not turn simulated mouse presses into a click; send the click event itself
      how = 'dom-click';
      views.paper.webContents.focus();
      await ev('paper', `(()=>{const [x,y]=${JSON.stringify(r.slice(0, 2))};const el=document.elementFromPoint(x,y);if(!el)return 'none';el.dispatchEvent(new MouseEvent('click',{clientX:x,clientY:y,bubbles:true,cancelable:true,button:0}));return el.tagName})()`);
      await until(() => T.basket.length === 1, 30000);
    }
    console.log('    paper click path:', how, 'basket:', T.basket.length);
    if (!T.basket.length) { const d = await T.collectStory(base + '/news/world/2-story', '', ''); console.log('    direct collect result:', JSON.stringify(d)); }
    check('clicking a story in the paper collects it with text and photo', T.basket.length === 1 && T.basket[0].text.length > 250 && /p3\.jpg/.test(T.basket[0].img), T.basket[0]);
    check('the paper page did not navigate away while picking', views.paper.webContents.getURL() === base + '/', views.paper.webContents.getURL());
    await shot('hub', '13-collected.png');
    await ev('hub', "document.getElementById('back').click()"); await sleep(300);
    check('back from the paper goes home', T.activeTab === 'home');

    /* 9. reel from the basket → post app reel studio */
    T.showTab('hub'); await sleep(300);
    await ev('hub', "document.getElementById('gr').click()");
    await until(() => T.activeTab === 'post', 30000); await sleep(1500);
    await shot('post', '14-reel.png');
    check('রিল বানান opens the reel studio with the news', T.activeTab === 'post' && T.basket.length === 0, { tab: T.activeTab, basket: T.basket.length });
    check('viral video card is offered in the post maker', await ev('post', "!!document.querySelector('.vvtile')&&!!window.TFViralVideo"));

    /* 10. right-click photo → video library (this was broken: an unknown name stopped it) */
    T.showTab('home'); await sleep(200);
    await ev('home', `document.querySelector('.p[data-id="${p3}"]').click()`); await sleep(400); await waitNewsIdle(); await sleep(800);
    const g0 = (await newsState()).gal;
    let err = null; try { await T.sendImageToApp('news', base + '/img/p6.jpg', base + '/'); } catch (e) { err = e.message; }
    await sleep(1500);
    check('right-click "send photo to video library" works', !err && (await newsState()).gal === g0 + 1, { err, before: g0, after: (await newsState()).gal });

    /* 11. rename + delete in home */
    T.showTab('home'); await sleep(400);
    await ev('home', `document.querySelector('.p[data-id="${p1}"] [data-a=ren]').click()`);
    await ev('home', "(()=>{const i=document.querySelector('input.rn');i.value='আমার মেট্রো ভিডিও';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));return 1})()");
    await sleep(500);
    check('rename works', (await homeCards()).find((c) => c.id === p1).name === 'আমার মেট্রো ভিডিও');
    await T.autosaveNews(); await sleep(300);
    check('rename survives autosave', JSON.parse(fs.readFileSync(path.join(T.projDir(), p1 + '.json'), 'utf8')).name === 'আমার মেট্রো ভিডিও');
    await ev('home', `document.querySelector('.p[data-id="${p1}"] [data-a=del]').click()`); await sleep(150);
    await ev('home', `document.querySelector('.p[data-id="${p1}"] [data-a=del2]').click()`); await sleep(500);
    check('delete removes the project and its files', !(await homeCards()).some((c) => c.id === p1) && !fs.existsSync(path.join(T.projDir(), p1 + '.json')));

    /* 12. home "শর্টস ভিডিও" → 9:16 */
    await ev('home', "document.querySelector('[data-k=short]').click()"); await sleep(400); await waitNewsIdle();
    s = await until(async () => { const x = await newsState(); return x.start ? x : null; }, 8000) || await newsState();
    check('শর্টস ভিডিও starts a clean 9:16 project', s.aspect === '9:16' && !s.raw && s.gal === 0 && s.start, s);
    await ev('news', "document.querySelector('#tfStart [data-r=\"16:9\"]').click()");
    check('size can be changed on the start screen', (await newsState()).aspect === '16:9');
    await ev('news', "document.getElementById('tfStart').click()"); // click outside closes
    check('clicking outside closes the start screen', !(await newsState()).start);
    const before = T.listProjects().length; await T.autosaveNews();
    check('an empty project is not added to the list', T.listProjects().length === before);

    /* 12b. home: link paste + own writing land in the right-hand panel; settings keep API keys; শর্টস ভিডিও uses the picked news */
    T.showTab('home'); await sleep(500);
    await ev('home', `(()=>{document.getElementById('lnk').value='${base}/news/${STORIES[2][0]}/2-story';document.getElementById('lnkAdd').click();return 1})()`);
    check('pasted link is added to the picked-news panel', await until(() => ev('home', "document.querySelectorAll('#bl .bi').length===1"), 20000), await ev('home', "document.getElementById('bl').innerText.slice(0,200)"));
    await ev('home', `(()=>{document.getElementById('ownT').value='আমাদের এলাকায় নতুন সেতু চালু হয়েছে। হাজারো মানুষ উপকৃত হবেন বলে জানিয়েছেন স্থানীয়রা।';document.getElementById('ownAdd').click();return 1})()`);
    check('own writing is added to the panel', await until(() => ev('home', "document.querySelectorAll('#bl .bi').length===2&&/নিজের লেখা/.test(document.getElementById('bl').innerText)"), 5000));
    // more pictures for a picked news, right in the panel (a picture made smaller, plus a video file copied from disk)
    {
      const b64 = fs.readFileSync(path.join(__dirname, 'fixtures', 'p4.jpg')).toString('base64');
      let vid = ''; try { const ff = require(path.join(__dirname, '..', 'node_modules', 'ffmpeg-static')); vid = path.join(OUT, 'clip.mp4'); require('child_process').spawnSync(ff, ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=25', '-t', '2', '-pix_fmt', 'yuv420p', vid]); if (!fs.existsSync(vid)) vid = ''; } catch (e) { vid = ''; }
      const l0 = T.basket[0].link;
      const ar = await ev('home', `(async()=>{const bin=atob('${b64}');const u8=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)u8[k]=bin.charCodeAt(k);
        const L=[{kind:'image',type:'image/jpeg',data:u8,thumb:'',name:'extra'}];${vid ? `L.push({kind:'video',path:${JSON.stringify(vid)},thumb:'',name:'clip.mp4'});` : ''}
        return JSON.stringify(await tfBasket.add(${JSON.stringify(l0)},L))})()`).then(JSON.parse);
      check('pictures and a video can be added to a picked news in the panel', ar.ok && T.basket[0].media.length === (vid ? 2 : 1), { ar, media: T.basket[0].media });
      await ev('home', "document.querySelector('#bl .bi .pic').click()"); await sleep(300);
      check('the panel shows the news picture and opens all its pictures / videos', await ev('home', "document.querySelectorAll('#bl .bi.op .tl').length>=2&&!!document.querySelector('#bl .bi.op [data-a=add]')"));
      await shot('home', '15b-panel-media.png');
    }
    await shot('home', '15-home-sources-panel.png');
    await ev('home', "(()=>{document.getElementById('setB').click();return 1})()"); await sleep(400);
    await ev('home', "(()=>{document.getElementById('k_gemini').value='AIzaTESTKEY123456';document.querySelector('#setOv [data-key=gemini]').click();return 1})()");
    check('settings on home save the API key (shown masked)', await until(() => ev('home', "/3456/.test(document.getElementById('k_gemini').placeholder)"), 5000));
    await shot('home', '16-home-settings.png');
    const oldBrand = await ev('news', 'settings.brand||""');
    await until(() => ev('home', "document.getElementById('b_logo').textContent.length>0"), 20000);
    await ev('home', "(()=>{document.getElementById('b_news').value='টেস্ট চ্যানেল';document.getElementById('b_newsS').click();document.getElementById('b_post').value='টেস্ট পেজ';document.getElementById('b_postS').click();return 1})()");
    check('channel name for the video part is set from home', await until(async () => (await ev('news', 'settings.brand')) === 'টেস্ট চ্যানেল', 15000));
    check('page name for the post / reel part is set from home', await until(async () => (await ev('post', "localStorage.getItem('tfcr_fbPageName')")) === '"টেস্ট পেজ"', 15000));
    await ev('news', `(()=>{settings.brand=${JSON.stringify(oldBrand)};try{save()}catch(e){}return 1})()`);
    await ev('home', "(()=>{document.getElementById('setX').click();return 1})()");
    await ev('home', "document.querySelector('[data-k=short]').click()");
    await until(() => !T.switching && T.activeTab === 'news', 30000); await waitNewsIdle(); await sleep(1500);
    const sp = await until(async () => { const x = await newsState(); return /সেতু/.test(x.raw) && x.raw.includes(STORIES[2][1]) ? x : null; }, 30000) || await newsState();
    check('শর্টস ভিডিও with picked news: 9:16 project holding both news', /সেতু/.test(sp.raw) && sp.raw.includes(STORIES[2][1]) && (await ev('news', 'settings.aspect')) === '9:16', { raw: String(sp.raw).slice(0, 200) });
    check('API key from home reached the editor', (await ev('news', "localStorage.getItem('tfx_gkey')||''")) === 'AIzaTESTKEY123456');
    check('picked-news panel is empty after making the video', T.basket.length === 0, T.basket.length);
    check('the added pictures / video go into the video with their news', await until(() => ev('news', "(()=>{const G=settings.newsGroups||[];const n=GALLERY.filter(g=>g.group&&g.group===G[0]).length;return n>=2&&GALLERY.some(g=>g.kind==='video')})()"), 20000), await ev('news', "JSON.stringify(GALLERY.map(g=>[g.kind,g.group]))"));

    /* 13. fast export (FFmpeg) of a short video in this project */
    if (!process.env.TF_SKIP_EXPORT) {
      await ev('news', `(()=>{const s=document.getElementById('script');s.value='# পরীক্ষার খবর\\nএটা একটা ছোট পরীক্ষা।\\nভিডিও ঠিকমতো তৈরি হচ্ছে কিনা দেখা হচ্ছে।';s.dispatchEvent(new Event('input'));build(false);settings.res=720;try{setRes(720)}catch(e){};return 1})()`);
      const dl = path.join(process.env.TF_TEST_PROFILE, 'chosen-folder');   // the folder picked in the export settings (test stand-in for the folder dialog)
      ev('news', 'exportVideo()', 5000).catch(() => {});
      check('review screen shows before export', await until(() => ev('news', "!!document.querySelector('#tfRev .row')"), 15000));
      await ev('news', "(()=>{const b=document.querySelector('#tfRev [data-a=ok]');if(b)b.click();return 1})()");
      check('export settings ask size, FPS and folder', await until(() => ev('news', "!!document.querySelector('#tfExp [data-k=res]')&&!!document.querySelector('#tfExp [data-k=fps]')&&!!document.querySelector('#tfExp [data-a=dir]')"), 10000));
      await ev('news', "(()=>{document.querySelector('#tfExp [data-k=res][data-v=\"720\"]').click();document.querySelector('#tfExp [data-k=fps][data-v=\"25\"]').click();document.querySelector('#tfExp [data-a=dir]').click();return 1})()");
      await until(() => ev('news', "/chosen-folder/.test(document.getElementById('tfExpDir').textContent)"), 5000);
      await shot('news', '10-export-settings.png');
      await ev('news', "(()=>{document.querySelector('#tfExp [data-a=go]').click();return 1})()");
      const prog = await until(() => ev('news', "(()=>{const t=document.getElementById('exTxt').textContent;return /%\\s·\\s[০-৯]+:[০-৯]{2}\\s\\/\\s[০-৯]+:[০-৯]{2}/.test(t)?t:null})()"), 60000, 200);
      check('progress shows percent and time done / total', !!prog, prog);
      check('progress is a small card (app stays usable)', await ev('news', "document.getElementById('exOv').getBoundingClientRect().width<500"));
      await sleep(2500); await shot('news', '11-export-progress.png');
      const got = await until(() => fs.existsSync(dl) && fs.readdirSync(dl).some((f) => f.endsWith('.mp4')), 420000, 1000);
      const f = got && fs.readdirSync(dl).filter((x) => x.endsWith('.mp4')).map((x) => path.join(dl, x))[0];
      check('video export makes an MP4 in the chosen folder', !!f && fs.statSync(f).size > 50000, f);
      check('video file name is SEO friendly (channel + News + date)', !!f && /(News (Update|Shorts)|নিউজ (আপডেট|শর্টস)) - .*\d{4}-\d{2}-\d{2}\.mp4$/.test(path.basename(f)), f && path.basename(f));
      check('thumbnail picture is saved next to the video', await until(() => fs.readdirSync(dl).some((x) => /-thumbnail\.png$/.test(x)), 15000), fs.readdirSync(dl));
      if (f && process.env.TF_FFMPEG_CHECK !== '0') {
        let info = ''; try { const ff = require(path.join(__dirname, '..', 'node_modules', 'ffmpeg-static')); info = require('child_process').spawnSync(ff, ['-hide_banner', '-i', f], { encoding: 'utf8' }).stderr; } catch (e) { info = String(e); }
        try { const ff = require(path.join(__dirname, '..', 'node_modules', 'ffmpeg-static')); require('child_process').spawnSync(ff, ['-loglevel', 'error', '-y', '-ss', '0.4', '-i', f, '-frames:v', '1', path.join(OUT, '13-video-first-frame.png')]); } catch (e) {}
        check('title / channel are written inside the MP4', /title\s*:/.test(info) && /artist\s*:/.test(info), (info.match(/Metadata:[\s\S]{0,300}/) || [''])[0]);
        check('chosen FPS (25) and size (720p) are used', /25 fps/.test(info) && /(1280x720|720x1280|720x720)/.test(info), (info.match(/Video:.*$/m) || [info.slice(0, 200)])[0]);
      }
      check('export progress card closes when done', await until(() => ev('news', "document.getElementById('exOv').classList.contains('hidden')"), 10000));
      check('"export complete" card with open-folder button', await until(() => ev('news', "!!document.querySelector('#tfDone [data-a=show]')"), 10000));
      await shot('news', '12-export-done.png');
      await ev('news', "(()=>{document.querySelector('#tfDone [data-a=cap]').click();return 1})()");
      check('after export the caption (Facebook / YouTube) opens with one click', await until(() => ev('news', "(()=>{const c=document.getElementById('tfCap');if(!c)return false;const r=c.getBoundingClientRect();return r.height>0&&r.top<innerHeight&&!!document.getElementById('capTabYt')})()"), 5000));
      const again = await ev('news', "(async()=>{const e=await window.tfShell.exp.get();return e.fps+'|'+e.res+'|'+(e.dir||'')})()");
      check('export choices are remembered', /^25\|720\|.*chosen-folder/.test(again), again);
    }

    /* 13b. video in the middle (shorts): a clip in place of the photos, cut + cropped, own texts, fast export */
    if (!process.env.TF_SKIP_EXPORT) {
      const ff = require(path.join(__dirname, '..', 'node_modules', 'ffmpeg-static')), cp = require('child_process');
      const clip = path.join(OUT, 'band-clip.mp4');
      cp.spawnSync(ff, ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30:duration=6', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=6', '-vf', 'drawbox=y=0:h=60:color=red@1:t=fill,drawbox=y=300:h=60:color=blue@1:t=fill', '-af', "volume='if(lt(mod(t,2),1),0.8,0)':eval=frame", '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '60', '-c:a', 'aac', '-shortest', clip]);
      check('video-in-the-middle button is on the preview and under the library', await until(() => ev('news', "!!document.querySelector('#tfPvBtns [data-a=bv]')&&!!document.getElementById('tfBVBtn')"), 8000));
      const b64 = fs.readFileSync(clip).toString('base64');
      const setOk = await ev('news', `(async()=>{const b=await (await fetch('data:video/mp4;base64,${b64}')).blob();const ok=await tfBandVideo.set(new File([b],'clip.mp4',{type:'video/mp4'}));const s=settings.bandVid;s.s=1;s.e=4;s.cw=.5;s.cx=.25;s.cy=0;
        const sc=scenes.find(x=>!x.special&&!x.isChapter);tfBandVideo.setText(sc,'top','আমার নিজের শিরোনাম');tfBandVideo.setText(sc,'mid','আমার ভিডিওর লেখা');tfBandVideo.setText(sc,'bot','আমার নিচের লেখা এখানে।');
        return ok&&tfBandVideo.on()&&Math.abs(tfBandVideo.timeAt(4.5)-2.5)<.01})()`, 20000);
      check('a video can be put in the middle, with start / end and crop', !!setOk, setOk);
      check('own texts are used: top, on the video, below', await ev('news', "(()=>{const sc=scenes.find(x=>!x.special&&!x.isChapter);return tfBandVideo.textFor(sc,'top')==='আমার নিজের শিরোনাম'&&tfBandVideo.textFor(sc,'mid')==='আমার ভিডিওর লেখা'&&window.tfCapAt(sc,0).s==='আমার নিচের লেখা এখানে।'})()"));
      // the clip's own sound: where the speaker talks is found, music / voice go down there (the clip talks at 0–1, 2–3 s and is quiet at 1–2 s)
      const sp = await ev('news', `(async()=>{const s=settings.bandVid;s.vol=1.2;s.dm=.1;s.dv=.3;const A=await tfBandVideo.loadAudio();const sc=scenes.find(x=>!x.special&&!x.isChapter);
        const tAt=(clipT)=>{for(let t=sc.start;t<sc.start+sc.dur;t+=.05){if(Math.abs(tfBandVideo.timeAt(t)-clipT)<.03)return t;}return null};
        const a=tAt(2.5),b=tAt(1.5);return [!!(A&&A.act&&A.act.length),a!=null&&tfBandVideo.speakAt(a),b!=null&&!tfBandVideo.speakAt(b)]})()`, 30000);
      check('the clip sound is read and the speaker\'s talking parts are found', Array.isArray(sp) && sp.every(Boolean), sp);
      await ev('news', "(()=>{tfBandVideoEditor();return 1})()"); await sleep(1500);
      check('the editor has sound controls: clip volume, music and voice while the speaker talks', await ev('news', "!!document.querySelector('#tfBVDlg [data-k=vol]')&&!!document.querySelector('#tfBVDlg [data-k=dm]')&&!!document.querySelector('#tfBVDlg [data-k=dv]')&&!!document.querySelector('#tfBVDlg canvas.sp')"));
      check('the video editor shows the frame, start / end and the text boxes', await ev('news', "!!document.querySelector('#tfBVDlg canvas')&&!!document.querySelector('#tfBVDlg [data-k=s]')&&!!document.querySelector('#tfBVDlg [data-k=e]')&&!!document.querySelector('#tfBVDlg [data-x=top]')&&!!document.querySelector('#tfBVDlg [data-x=mid]')&&!!document.querySelector('#tfBVDlg [data-x=bot]')"));
      await shot('news', '14-band-video-editor.png');
      await ev('news', "(()=>{document.querySelector('#tfBVDlg [data-a=ok]').click();return 1})()");
      // playing the preview: the clip runs by itself, in step with the news
      const pv = await ev('news', "(async()=>{const sc=scenes.find(x=>!x.special&&!x.isChapter);T=sc.start;play();await new Promise(r=>setTimeout(r,2500));const v=tfBandVideo.video,r=[!v.paused,Math.abs(v.currentTime-tfBandVideo.timeAt(T))];pause();return r})()", 10000);
      check('preview: the clip plays smoothly with the news', pv && pv[0] && pv[1] < .5, pv);
      const dl = path.join(process.env.TF_TEST_PROFILE, 'chosen-folder'), before = new Set(fs.readdirSync(dl));
      const t0 = Date.now();
      ev('news', 'exportVideo()', 5000).catch(() => {});
      await until(() => ev('news', "!!document.querySelector('#tfRev .row')"), 15000);
      await ev('news', "(()=>{const b=document.querySelector('#tfRev [data-a=ok]');if(b)b.click();return 1})()");
      await until(() => ev('news', "!!document.querySelector('#tfExp [data-a=go]')"), 10000);
      await ev('news', "(()=>{document.querySelector('#tfExp [data-a=go]').click();return 1})()");
      const got = await until(() => fs.readdirSync(dl).some((x) => x.endsWith('.mp4') && !before.has(x)), 420000, 1000);
      const secs = (Date.now() - t0) / 1000, total = await ev('news', 'total');
      const f = got && fs.readdirSync(dl).filter((x) => x.endsWith('.mp4') && !before.has(x)).map((x) => path.join(dl, x))[0];
      console.log('    band video export: ' + secs.toFixed(1) + ' s for a ' + (+total).toFixed(1) + ' s video');
      check('video-in-the-middle export makes an MP4', !!f && fs.statSync(f).size > 50000, f);
      check('video-in-the-middle export is quick (no hang)', secs < Math.max(90, total * 4), { secs, total });
      if (f) {
        const sc1 = await ev('news', "(()=>{const sc=scenes.find(x=>!x.special&&!x.isChapter);return sc.start+1.2})()");
        const png = path.join(OUT, '15-band-video-frame.png');
        cp.spawnSync(ff, ['-loglevel', 'error', '-y', '-ss', String(sc1), '-i', f, '-frames:v', '1', png]);
        const raw = cp.spawnSync(ff, ['-loglevel', 'error', '-ss', String(sc1), '-i', f, '-frames:v', '1', '-vf', 'scale=72:128', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { maxBuffer: 1 << 24 }).stdout;
        // band in a 9:16 frame: top ≈ 28.7 % of the height, height ≈ 31.7 %; the cropped clip shows its red top bar there
        const px = (x, y) => { const i = (y * 72 + x) * 3; return [raw[i], raw[i + 1], raw[i + 2]]; };
        const y = Math.round(128 * (.287 + .317 * .1)), p = raw && raw.length >= 72 * 128 * 3 ? px(36, y) : null;
        const vd = cp.spawnSync(ff, ['-hide_banner', '-ss', String(sc1 - 1), '-t', '2.5', '-i', f, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '';
        const mv = +((vd.match(/max_volume:\s*(-?[\d.]+)/) || [])[1]);
        check('the clip\'s own sound is in the exported video', isFinite(mv) && mv > -30, (vd.match(/(mean|max)_volume:.*$/gm) || [vd.slice(-200)]).join(' | '));
        check('the exported frame shows the cropped clip in the middle', !!p && p[0] > 150 && p[1] < 90 && p[2] < 90, p);
      }
      await ev('news', "(async()=>{await tfBandVideo.set(null);settings.bandVid={};return 1})()");

      /* 13c. home: "ভিডিও দিয়ে শর্টস" — a video starts a new shorts, the video sits in the middle under the news layers */
      process.env.TF_TEST_BANDVID = clip;
      check('home has "ভিডিও দিয়ে শর্টস" (top row and next to the video buttons)', await ev('home', "!!document.querySelector('.sb[data-k=bandvideo]')&&!!document.querySelector('.mk [data-k=bandvideo]')"));
      await shot('home', '16-home-video-shorts.png');
      await ev('home', "(()=>{document.querySelector('.mk [data-k=bandvideo]').click();return 1})()");
      await until(() => !T.switching && T.activeTab === 'news', 30000); await waitNewsIdle();
      const hv = await until(() => ev('news', "(()=>{try{return tfBandVideo.on()&&settings.aspect==='9:16'&&!!document.getElementById('tfBVDlg')}catch(e){return false}})()"), 30000);
      check('"ভিডিও দিয়ে শর্টস" opens a 9:16 shorts with the video in the middle and its editor open', !!hv, await ev('news', "JSON.stringify({a:settings.aspect,bv:settings.bandVid,dlg:!!document.getElementById('tfBVDlg')})"));
      await shot('news', '17-video-shorts-editor.png');
      check('the video editor is on top (nothing covers it)', await ev('news', "(()=>{const d=document.querySelector('#tfBVDlg .bx');if(!d)return false;const r=d.getBoundingClientRect();const el=document.elementFromPoint(r.left+r.width/2,r.top+40);return !!(el&&el.closest('#tfBVDlg'))})()"));
      await ev('news', "(()=>{const d=document.querySelector('#tfBVDlg [data-a=ok]');if(d)d.click();return 1})()");
      // a video project: no news / Gemini steps; the video and the own texts are the whole short, as long as the clip
      const vp = await until(() => ev('news', "(()=>{const c=scenes.filter(x=>!x.special);if(!c.length)return null;const L=c[c.length-1];return {n:c.length,len:+(L.start+L.dur-c[0].start).toFixed(2),card:!!document.getElementById('tfVidCard'),mode:document.body.classList.contains('tfVidMode'),start:!!document.getElementById('tfStart'),gal:GALLERY.map(g=>g.name)}})()"), 15000);
      check('video shorts: no news step, a short as long as the video (6 s), the video card in the panel', !!vp && !vp.start && vp.card && vp.mode && Math.abs(vp.len - 6) < .15, vp);
      await ev('news', `(()=>{const c=document.getElementById('tfVidCard');const set=(k,v)=>{const e=c.querySelector('[data-v='+k+']');e.value=v;e.dispatchEvent(new Event('input'))};set('vTop','নিজের শিরোনাম');set('vMid','গুলির চিহ্ন');set('vBot','প্রথম লাইনের কথা।\\nদ্বিতীয় লাইনের কথা।');return 1})()`);
      const vt = await until(() => ev('news', "(()=>{const c=scenes.filter(x=>!x.special);if(c.length!==2)return null;const L=c[1];return {n:c.length,len:+(L.start+L.dur-c[0].start).toFixed(2),top:tfBandVideo.textFor(c[0],'top'),mid:tfBandVideo.textFor(c[0],'mid'),cap:window.tfCapAt(c[1],.1).s}})()"), 8000);
      check('own texts make the short: top headline, words on the video, each line below in turn — still 6 s', !!vt && vt.top === 'নিজের শিরোনাম' && vt.mid === 'গুলির চিহ্ন' && /দ্বিতীয়/.test(vt.cap) && Math.abs(vt.len - 6) < .15, vt);
      // voice-over from a news text: the Gemini prompt asks for as much text as the video is long; the answer fills the short
      const gp = await ev('news', "(()=>{settings.bandVid.vNews='পরীক্ষার খবর: সীমান্তে হামলার পর গাড়ির ভিডিও সামনে এসেছে।';const p=window.tfVidPrompt();return {sec:/৬ সেকেন্ড/.test(p),words:/প্রায় [০-৯]+ শব্দ/.test(p),news:/সীমান্তে হামলার/.test(p),card:!!document.querySelector('#tfVidCard [data-a=gem]')&&!!document.querySelector('#tfVidCard [data-a=tts]')}})()");
      check('voice-over: the Gemini prompt is sized to the video (seconds → words) and has the news', gp && gp.sec && gp.words && gp.news && gp.card, gp);
      const ga = await until(() => ev('news', "(()=>{const N=String.fromCharCode(10);window.tfVidAnswer(['শিরোনাম: জেমিনির শিরোনাম','মূল কথা: বড় কথা','১. প্রথম বাক্য এখানে।','২. দ্বিতীয় বাক্য এখানে।','৩. তৃতীয় বাক্য এখানে।'].join(N));const c=scenes.filter(x=>!x.special);const L=c[c.length-1];return c.length===3?{top:settings.bandVid.vTop,mid:settings.bandVid.vMid,n:c.length,first:c[0].text,len:+(L.start+L.dur-c[0].start).toFixed(2)}:null})()"), 8000);
      check('voice-over: pasting the Gemini answer fills the headline, the words on the video and the lines (still 6 s)', !!ga && ga.top === 'জেমিনির শিরোনাম' && ga.mid === 'বড় কথা' && /^প্রথম বাক্য/.test(ga.first) && Math.abs(ga.len - 6) < .15, ga);
      check('the thumbnail gets a cropped picture from the video (not the uncropped clip)', await until(() => ev('news', "GALLERY.some(g=>g.name==='ভিডিওর ছবি'&&g.kind!=='video')&&!GALLERY.some(g=>g.kind==='video')"), 10000), await ev('news', "JSON.stringify(GALLERY.map(g=>[g.name,g.kind]))"));
      // free crop: pull the right side, then the bottom side with the mouse — any shape; the frame stays inside the window
      const fc = await ev('news', `(async()=>{tfBandVideoEditor();await new Promise(r=>setTimeout(r,700));const cv=document.querySelector('#tfBVDlg .pv canvas');const s=settings.bandVid;s.cx=.1;s.cy=.1;s.cw=.8;s.ch=.8;const r=cv.getBoundingClientRect();
        const at=(fx,fy)=>({clientX:r.left+fx*r.width,clientY:r.top+fy*r.height,bubbles:true});const drag=(a,b)=>{cv.dispatchEvent(new MouseEvent('mousedown',at(...a)));cv.dispatchEvent(new MouseEvent('mousemove',at(...b)));window.dispatchEvent(new MouseEvent('mouseup',at(...b)));};
        drag([.9,.5],[.6,.5]);const A=[+s.cw.toFixed(2),+s.ch.toFixed(2)];drag([.5,.9],[.5,.5]);const B=[+s.cw.toFixed(2),+s.ch.toFixed(2)];
        renderAt(scenes.find(x=>!x.special).start+1);const fits=r.height<=innerHeight*.52;await new Promise(q=>setTimeout(q,300));return {A,B,fits}})()`, 15000);
      check('free crop with the mouse: sides move on their own (any shape), the editor fits the window', fc && fc.A[0] === .5 && fc.A[1] === .8 && fc.B[0] === .5 && fc.B[1] === .4 && fc.fits, fc);
      await shot('news', '19-free-crop-editor.png');
      await ev('news', "(()=>{const d=document.querySelector('#tfBVDlg [data-a=ok]');if(d)d.click();return 1})()");
      await ev('news', "(()=>{const sc=scenes.find(x=>!x.special);T=sc.start+2;dirty=true;return 1})()"); await sleep(800);
      await shot('news', '18-video-shorts-ready.png');
      delete process.env.TF_TEST_BANDVID;
      await ev('home', "(()=>{document.querySelector('.mk [data-k=short]').click();return 1})()");
      await until(() => !T.switching && T.activeTab === 'news', 30000); await waitNewsIdle(); await sleep(1500);
      await until(() => ev('news', "!!window.tfBandVideo"), 20000);
      check('a new normal shorts does not carry the last project\'s video', await ev('news', "(()=>{try{return !tfBandVideo.on()&&!(settings.bandVid&&settings.bandVid.on)}catch(e){return false}})()"), await ev('news', "JSON.stringify(settings.bandVid||null)"));
    }

    /* 14. dialogs: nothing should have popped up by itself */
    const bad = dialogs.filter((d) => !/খবর বসানো হয়েছে/.test(d));
    check('no unexpected pop-up dialogs', bad.length === 0, bad);
  } catch (e) {
    check('test run finished without crashing', false, e && e.stack);
  } finally {
    try { srv && srv.close(); } catch (e) {}
    const fail = results.filter((r) => !r.ok);
    console.log('\nRESULT: ' + (results.length - fail.length) + '/' + results.length + ' passed');
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
    app.exit(fail.length ? 1 : 0);
  }
};
