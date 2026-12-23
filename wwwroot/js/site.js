// The three screens: Tally.player, Tally.seller (club admin) and Tally.owner.
// Views/Home/*.html start them. They need wwwroot/lib/qrcode/qrcode.js loaded first.
var Tally = (() => {
  const E = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const N = n => (n < 0 ? '−' : '') + '₦' + Math.abs(n).toLocaleString('en-NG', { maximumFractionDigits: 2 });
  const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const hour = t => { const [h, m] = t.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };
  const HOW = { online: 'Online', transfer: 'Transfer', cash: 'Cash' };
  const web = async (path, body, token) => {
    let r, j;
    try { r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) } : {}); j = await r.json(); }
    catch { throw Object.assign(new Error('No network. Check your data and try again.'), { status: 0 }); }
    if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status });
    return j;
  };
  const disk = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const copy = async (b, t) => { const was = b.textContent; try { if (window.TallyPhone) window.TallyPhone.copy(t); else await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch { b.textContent = 'Press and hold the text to copy'; } setTimeout(() => b.textContent = was, 1800); };
  const val = (root, n) => root.querySelector(`[name="${n}"]`)?.value ?? '';
  const team = (list, s, n) => { const i = Math.floor((n - 1) / s); return (list || [])[i] || 'Team ' + (i % 2 ? 'B' : 'A'); };
  const reportRows = r => `<table><tr class="sum"><td>Collected (${r.sold} tallies)</td><td>${N(r.collected)}</td></tr>${r.by.map(b => `<tr><td class="mut">${HOW[b.method]}, ${b.qty}</td><td class="mut">${N(b.amount)}</td></tr>`).join('')}${r.bills.map(b => `<tr><td>${E(b.n)}</td><td>${b.a == null ? 'Not entered' : '−' + N(b.a)}</td></tr>`).join('')}${r.fees ? `<tr><td>Online payment charges</td><td>−${N(r.fees)}</td></tr>` : ''}</table><div class="row"><h3>Balance for the club</h3><div class="big fix">${N(r.balance)}</div></div>`;

  /* ---------- Player ---------- */
  function player(el, code, opt = {}) {
    const api = opt.api || web, store = opt.store || disk, key = 'tally-' + code, savedKey = key + '-saved';
    let view, orders = [], qty = 1, buying = true, last = '', timer, dead = false, offline = 0, lastOk = 0; // offline: when the shown data was fetched, while there is no network
    const until = {}; // order id: when its tallies stop being held, by this phone's clock
    el.className = 'tl';
    const ids = () => store.get(key) || [];
    const tell = m => { const x = el.querySelector('.msg'); if (x) { x.textContent = m; x.scrollIntoView?.({ block: 'nearest' }); } };
    async function load() {
      clearTimeout(timer);
      if (dead || (document.hidden && view)) return;
      try {
        view = await api('m/' + code);
        orders = (await Promise.all(ids().map(i => api('o/' + i).catch(e => { if (e.status === 404) return null; throw e; })))).filter(Boolean);
        orders.forEach(o => { if (o.status === 'pending' && typeof o.hold === 'number') until[o.id] = Date.now() + o.hold; }); // 0: time is up
        offline = 0; lastOk = Date.now();
        store.set(savedKey, { view, orders, at: lastOk }); // shown when there is no network
        if (view.report || orders.some(o => o.status !== 'rejected')) { buying = buying === 'more'; }
        draw();
      } catch (e) {
        const saved = !view && e.status === 0 && store.get(savedKey);
        if (saved?.view) { view = saved.view; orders = saved.orders || []; lastOk = saved.at; if (orders.some(o => o.status !== 'rejected')) buying = false; }
        if (view && e.status === 0) { offline = lastOk || Date.now(); draw(); }
        else if (!view) el.innerHTML = `<header><h1>Buy your tally</h1></header><main><div class="msg">${E(e.message)}</div><button data-a="again">Try again</button></main>`;
      }
      timer = setTimeout(load, orders.some(o => o.status === 'pending') ? 4000 : 20000);
    }
    function draw(force) {
      const sig = JSON.stringify([view, orders.map(({ hold, ...o }) => o), buying, offline]);
      if (sig === last && !force) return;
      if (!force && last && buying && el.querySelector('form')) { // never wipe what someone is typing
        const l = el.querySelector('[data-left]'); if (l) l.textContent = left(); last = sig;
        if (view.open) return;
      }
      last = sig;
      const mine = orders.flatMap(o => o.tickets), wait = orders.filter(o => o.status === 'pending'), no = orders.filter(o => o.status === 'rejected'), owed = orders.filter(o => o.status === 'paid' && !o.tickets.length);
      el.innerHTML = `<header><h1>${E(view.club)}</h1><p>${day(view.day)}</p></header><main>
      ${offline ? `<div class="msg">No network. This is what this phone saved at ${clock(offline)}. It updates once you are back online.</div>` : ''}
      ${view.report ? `<section><h2>Money report</h2>${reportRows(view.report)}</section>` : ''}
      ${mine.length ? `<section><h2>${mine.length > 1 ? 'Your tally numbers' : 'Your tally number'}</h2><div class="tags">${mine.map(t => `<div class="tag ${(t.no - 1) % (view.side * 2) < view.side ? 'a' : 'b'}">${t.no}<span>${E(t.name)}</span><span>Set ${Math.ceil(t.no / (view.side * 2))}, ${E(team(view.teams, view.side, t.no))}</span></div>`).join('')}</div><p class="mut">Paid. Your numbers stay on this phone, even with no network: open this page again or scan the same QR code.</p><button data-a="image">Save as image</button></section>` : ''}
      ${owed.map(o => `<div class="msg">Your ${N(o.amount)} arrived after the last tally was taken. Show this to the tally admin for a refund. Ref ${E(o.ref)}.</div>`).join('')}
      ${no.map(o => `<div class="msg">The admin did not find your ${N(o.amount)} payment (ref ${E(o.ref)}). If you paid, show them your receipt or this code.</div>`).join('')}
      ${wait.map(o => o.method === 'online' ? `<section class="item"><h3>Checking your ${N(o.amount)} payment</h3><p class="mut">Your numbers appear here once it is confirmed.</p><button data-drop="${E(o.id)}">I did not pay. Remove this</button></section>`
        : o.method === 'cash' ? `<section><h2>Pay ${N(o.amount)} cash</h2><div class="acct"><small>Tell the tally admin this code</small><div class="big">${E(o.ref)}</div></div><div class="msg ok">Give the admin your cash. Your ${o.qty > 1 ? 'numbers' : 'number'} will appear here once they confirm it.</div><div data-hold="${E(o.id)}">${holdNote(o)}</div><button data-drop="${E(o.id)}">Cancel</button></section>`
        : `<section><h2>Send ${N(o.amount)}</h2><div class="acct"><small>${E(o.bank?.bank)}</small><div class="big">${E(o.bank?.number)}</div><div>${E(o.bank?.holder)}</div></div><p>Put <b>${E(o.ref)}</b> in the transfer description.</p><div data-hold="${E(o.id)}">${holdNote(o)}</div><button data-copy="${E(o.bank?.number)}">Copy account number</button>${o.sent ? '<div class="msg ok">Waiting for the admin to see your money. Your numbers will appear here.</div>' : `<button class="pri" data-sent="${E(o.id)}">I have sent the money</button><button data-drop="${E(o.id)}">Cancel</button>`}</section>`).join('')}
      ${view.report || offline ? '' : !view.open ? '<section><h2>Sales are closed</h2><p class="mut">See the tally admin if you still want to play.</p></section>'
        : buying ? form() : '<button data-a="more">Buy more tallies</button>'}</main>`;
      if (el.querySelector('form')) names();
    }
    const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
    function holdNote(o) { // how long the tallies are still kept for an unpaid order
      if (!o || o.status !== 'pending' || o.method === 'online' || !until[o.id] || offline) return '';
      const s = Math.ceil((until[o.id] - Date.now()) / 1000), them = o.qty > 1 ? 'tallies' : 'tally';
      if (s > 0) return `<div class="msg ok">Your ${them} ${o.qty > 1 ? 'are' : 'is'} kept for you for <b>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b>. ${o.method === 'cash' ? 'Pay the admin before then.' : o.sent ? 'The admin will check your money.' : 'Send the money before then.'}</div>`;
      return `<div class="msg">Time is up, so your ${them} ${o.qty > 1 ? 'are' : 'is'} no longer kept for you. ${o.method === 'cash' ? 'Pay the admin now: you get numbers if any are left.' : o.sent ? 'The admin will still check your money: you get numbers if any are left, or your money back.' : 'If you already sent the money, tap "I have sent the money": you get numbers if any are left, or your money back.'}</div>`;
    }
    const ticker = setInterval(() => { // the countdown, every second, without redrawing the page
      if (dead) return clearInterval(ticker);
      el.querySelectorAll('[data-hold]').forEach(x => { const h = holdNote(orders.find(o => o.id === x.dataset.hold)); if (x._h !== h) { x._h = h; x.innerHTML = h; } });
    }, 1000);
    function saveImage() { // a picture of the player's numbers, to keep in their photos
      const list = orders.flatMap(o => o.tickets.map(t => ({ ...t, ref: o.ref })));
      const W = 1080, row = 210, H = 300 + list.length * row + 110, c = document.createElement('canvas'), g = c.getContext('2d');
      const font = (w, s) => `${w} ${s}px "Barlow Semi Condensed", Barlow, system-ui, sans-serif`;
      const fit = (t, max) => { t = String(t); if (g.measureText(t).width <= max) return t; while (t && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
      c.width = W; c.height = H;
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 88) { g.fillStyle = x % 176 ? '#0c6840' : '#0a5c38'; g.fillRect(x, 0, 88, 240); } // mown grass
      g.fillStyle = '#fff'; g.fillRect(0, 240, W, 5);
      const SHIRT = [[25, 0], [40, 0], [50, 6], [60, 0], [75, 0], [100, 15], [91, 33], [80, 28], [80, 100], [20, 100], [20, 28], [9, 33], [0, 15]]; // same shape as .tag in site.css
      const shirt = (x, y, w, h) => { g.beginPath(); SHIRT.forEach(([a, b], k) => g[k ? 'lineTo' : 'moveTo'](x + a * w / 100, y + b * h / 100)); g.closePath(); };
      g.fillStyle = '#fff'; g.font = font(700, 68); g.fillText(fit(view.club, W - 120), 60, 115);
      g.fillStyle = '#ffd02e'; g.font = font(600, 42); g.fillText(day(view.day), 60, 185);
      list.forEach((t, i) => {
        const y = 285 + i * row, b = (t.no - 1) % (view.side * 2) >= view.side; // team B wears white
        shirt(50, y, 230, 180); g.fillStyle = b ? '#fff' : '#ffd02e'; g.fill();
        if (b) { g.lineWidth = 4; g.strokeStyle = '#0a5c38'; g.stroke(); }
        g.fillStyle = b ? '#0a5c38' : '#10291d'; g.font = font(700, 84); g.textAlign = 'center'; g.fillText(t.no, 165, y + 140); g.textAlign = 'left';
        g.font = font(700, 50); g.fillText(fit(t.name, W - 370), 310, y + 78);
        g.fillStyle = '#51675b'; g.font = font(500, 36); g.fillText(fit(`Set ${Math.ceil(t.no / (view.side * 2))}, ${team(view.teams, view.side, t.no)}. Ref ${t.ref}`, W - 370), 310, y + 138);
      });
      g.fillStyle = '#51675b'; g.font = font(500, 34); g.fillText('Paid. Show this to the tally admin if asked.', 60, H - 60);
      // made at once, not in a callback, so phones still allow the share sheet
      const bin = atob(c.toDataURL('image/png').split(',')[1]), file = new File([Uint8Array.from(bin, ch => ch.charCodeAt(0))], `tally-${code}.png`, { type: 'image/png' });
      const download = () => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); };
      if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: `${view.club} tally` }).catch(e => e.name === 'AbortError' || download()); // AbortError: they closed the share menu
      else download();
    }
    const left = () => view.left ? `${view.left} tallies left at ${N(view.price)} each` : 'All tallies are taken';
    const form = () => { const me = store.get('tally-me') || {}; return `<form><section><h2>How many players?</h2><p class="mut" data-left>${left()}</p>
      <div class="step"><button type="button" data-q="-1" aria-label="One less">−</button><div class="big" data-qty aria-live="polite"></div><button type="button" data-q="1" aria-label="One more">+</button></div>
      <label>Your name (who is paying)<input name="name" required minlength="2" maxlength="40" autocomplete="name" value="${E(me.name)}"></label><label>Your phone number<input name="phone" required type="tel" inputmode="tel" autocomplete="tel" value="${E(me.phone)}"></label>
      <div data-names style="display:grid;gap:12px"></div><div class="msg" role="alert"></div>
      ${view.online ? '<button class="pay" name="how" value="online" data-pay></button>' : ''}${view.transfer ? `<button class="${view.online ? '' : 'pay'}" name="how" value="transfer" ${view.online ? '' : 'data-pay'}>Pay by bank transfer</button>` : ''}<button class="${view.online || view.transfer ? '' : 'pay'}" name="how" value="cash" ${view.online || view.transfer ? '' : 'data-pay'}>Pay cash to the admin</button>${view.hold ? `<small>Your tallies are kept for you for ${Math.round(view.hold / 60e3)} minutes while you pay.</small>` : ''}</section></form>`; };
    function names() {
      const box = el.querySelector('[data-names]'), had = [...box.querySelectorAll('input')].map(i => i.value);
      box.innerHTML = '<h2>Who is playing?</h2>' + Array.from({ length: qty }, (_, i) => `<label>${qty > 1 ? `Player ${i + 1}` : 'Player'}<input name="f${i}" required maxlength="40" placeholder="Player's name" value="${E(had[i] ?? (i ? '' : val(el, 'name')))}"></label>`).join('');
      el.querySelector('[data-qty]').textContent = qty;
      const p = el.querySelector('[data-pay]'); if (p) p.textContent = `Pay ${N(qty * view.price)}${{ transfer: ' by bank transfer', cash: ' cash to the admin' }[p.value] || ' online'}`;
    }
    el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.q) { qty = Math.max(1, Math.min(view.maxBuy, Math.max(1, view.left), qty + Number(d.q))); names(); }
      else if (d.a === 'again') load();
      else if (d.a === 'more') { buying = 'more'; qty = 1; draw(true); }
      else if (d.a === 'image') saveImage();
      else if (d.copy) copy(b, d.copy);
      else if (d.drop) { b.disabled = true; if (orders.find(o => o.id === d.drop)?.method !== 'online') try { await api(`o/${d.drop}/drop`, {}); } catch (x) { b.disabled = false; b.textContent = x.message; return; } store.set(key, ids().filter(i => i !== d.drop)); buying = true; load(); }
      else if (d.sent) { b.disabled = true; try { await api(`o/${d.sent}/sent`, {}); await load(); } catch (x) { b.disabled = false; b.textContent = x.message; } }
    });
    let typed = ''; // player 1 follows the payer's name until it is changed
    el.addEventListener('focusin', e => { if (e.target.name === 'name') typed = e.target.value; });
    el.addEventListener('input', e => { if (e.target.name !== 'name') return; const p1 = el.querySelector('[name=f0]'); if (p1 && p1.value === typed) p1.value = e.target.value; typed = e.target.value; });
    el.addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, name = val(f, 'name'), phone = val(f, 'phone'), method = e.submitter?.value || (view.online ? 'online' : view.transfer ? 'transfer' : 'cash');
      tell(''); f.querySelectorAll('button').forEach(b => b.disabled = true);
      try {
        const o = await api(`m/${code}`, { name, phone, qty, method, names: Array.from({ length: qty }, (_, i) => val(f, 'f' + i)) });
        store.set(key, [...ids(), o.id]); store.set('tally-me', { name, phone });
        if (o.pay) { location.href = o.pay; return; }
        buying = false; qty = 1; await load();
      } catch (x) { tell(x.message); f.querySelectorAll('button').forEach(b => b.disabled = false); }
    });
    el.innerHTML = '<header><h1>Buy your tally</h1></header><main><p>Loading</p></main>';
    document.addEventListener('visibilitychange', () => document.hidden || load());
    load();
    return { refresh: load, stop() { dead = true; clearTimeout(timer); clearInterval(ticker); } };
  }

  /* ---------- Seller ---------- */
  const WHY = { dns: 'This phone has no internet, or it cannot find the server.', ssl: 'The network is blocking the secure connection. Turn off any VPN, try mobile data, and check the phone\'s date and time.', timeout: 'The server took too long to answer. Try again in a minute.', refused: 'The server is not accepting connections. Check that it is running.' };
  const replies = {};
  window.tallyReply = (id, status, body, why) => { const f = replies[id]; delete replies[id]; f?.({ status, body, why }); };
  let calls = 0;
  const viaPhone = (url, json, token) => new Promise(done => { const id = String(++calls); replies[id] = done; window.TallyPhone.post(id, url, json, token || ''); });
  const app = (server, waiting) => async function ask(path, body, token, tries = 0) { // the installed app talks straight to the club's server
    const url = server + '/api/' + path, json = JSON.stringify(body || {});
    let status = 0, j, why = '';
    try {
      if (window.TallyPhone?.post) { const x = await viaPhone(url, json, token); status = x.status; why = x.why || ''; try { j = JSON.parse(x.body); } catch { j = null; } }
      else { const x = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: json }); status = x.status; j = await x.json(); }
      if (!j && status >= 400 && status < 500) j = {}; // refused: a real answer, never repeat it
      if (!j) throw 0;
    } catch {
      // a free server sleeps and takes about a minute to wake; only repeat calls that sell nothing
      if (why !== 'dns' && why !== 'ssl' && tries < 18 && (path === 'login' || path === 'state')) { waiting(); await new Promise(f => setTimeout(f, 5000)); return ask(path, body, token, tries + 1); }
      throw Object.assign(new Error(`Could not reach the server. ${WHY[why] || 'Check your internet and try again.'} (${why || (status ? 'answer ' + status : 'no answer')})`), { status: 0 });
    }
    if (status >= 400) throw Object.assign(new Error(j.error || (status === 401 ? (path === 'login' ? 'Wrong PIN.' : 'Sign in again.') : 'Something went wrong.')), { status });
    return j;
  };
  function seller(el, opt = {}) {
    const api = opt.api || (opt.app ? app(opt.server, () => S || say('Starting the server. This can take a minute, please wait.', 1)) : web), store = opt.store || disk;
    let token = store.get('tally-seller'), S, tab = 'sell', last = '', timer, find = '', busy = false;
    let ready = null, audio; // ready: payments already announced, so each one beeps only once
    const title = document.title, beepOn = () => store.get('tally-beep') !== false;
    const unlock = () => { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch {} };
    el.addEventListener('pointerdown', unlock); el.addEventListener('keydown', unlock); // phones only play sound after a tap
    function beep() {
      if (!beepOn()) return;
      try { navigator.vibrate?.([250, 120, 250]); } catch {}
      if (!audio) return;
      const t = audio.currentTime;
      [0, 0.3].forEach(d => { const o = audio.createOscillator(), v = audio.createGain(); o.frequency.value = 880; v.gain.setValueAtTime(0.0001, t + d); v.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02); v.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25); o.connect(v).connect(audio.destination); o.start(t + d); o.stop(t + d + 0.27); });
    }
    function announce() { // someone says they have paid, or wants to pay cash: tell the admin
      const due = (S.orders || []).filter(o => o.status === 'pending' && o.method !== 'online' && (o.sent || o.method === 'cash')).map(o => o.id);
      if (ready && due.some(id => !ready.has(id))) beep();
      ready = new Set([...(ready || []), ...due]);
      document.title = due.length ? `(${due.length}) ${title}` : title;
    }
    el.className = 'tl';
    const q = s => el.querySelector(s);
    const say = (m, ok) => { const x = q('.msg'); if (x) { x.textContent = m || ''; x.className = 'msg' + (ok ? ' ok' : ''); if (m) x.scrollIntoView?.({ block: 'nearest' }); } };
    async function call(path, body = {}) {
      try { S = await api('a/' + path, body, token); return true; }
      catch (e) { if (e.status === 401) { token = null; store.set('tally-seller', null); pin(); } else if (S) { if (path !== 'state') say(e.message); } else pin(e.message); return false; }
    }
    function pin(m = '') { last = ''; el.innerHTML = `<header><h1>Tally admin</h1><p>Sign in on the phone that will show the QR code</p></header><main><form data-f="pin"><section><label>Club code<input name="club" autocapitalize="none" autocomplete="username" spellcheck="false" value="${E(store.get('tally-club'))}"></label><label>PIN<input name="pin" type="password" autocomplete="current-password"></label><div class="msg" role="alert">${E(m)}</div><button class="pri">Sign in</button>${opt.version ? `<small>App version ${opt.version}</small>` : ''}</section></form></main>`; }
    async function tick() { clearTimeout(timer); if (token && !busy && !document.hidden && await call('state')) { if (!q('nav')) shell(); fill(); } timer = setTimeout(tick, opt.every || 5000); }
    const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const nextDays = () => { // the club's next 6 training days, leaving out today once the report time has passed (Nigeria time)
      const now = new Date(Date.now() + 3600e3), d = new Date(now), iso = x => x.toISOString();
      d.setUTCDate(d.getUTCDate() + (S.settings.weekday - d.getUTCDay() + 7) % 7);
      if (iso(d).slice(0, 10) === iso(now).slice(0, 10) && iso(now).slice(11, 16) >= S.settings.time) d.setUTCDate(d.getUTCDate() + 7);
      return Array.from({ length: 6 }, (_, i) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + i * 7); return iso(x).slice(0, 10); });
    };
    const dayShort = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const dates = on => `<fieldset><legend>Pick a ${WEEK[S.settings.weekday]}</legend><div class="days">${nextDays().map(d => `<button type="button" data-day="${d}" aria-pressed="${d === on}">${dayShort(d)}</button>`).join('')}</div></fieldset><label>Or another day<input type="date" name="day" value="${on}"></label>`;
    const mark = f => f.querySelectorAll('[data-day]').forEach(b => b.setAttribute('aria-pressed', b.dataset.day === val(f, 'day')));

    function shell() {
      const m = S.match, s = S.settings; last = '';
      const live = m && !m.done;
      const T = {
        sell: () => live ? `<section class="qr" data-r="qr"></section><section data-r="wait"></section><section data-r="board"></section>
          <section><h2>Cash from someone without a phone</h2><form data-f="cash"><section><label>Names of players<textarea name="names" rows="3" placeholder="Kafayat, Musa, Emeka"></textarea></label><small data-count>Put a comma between names. The app counts them.</small><button class="pri" disabled>Give tally</button></section></form><div data-r="gave"></div></section>
          <section><h2>Training date</h2><p>${day(m.day)}</p><details><summary>Change the date</summary><form data-f="day"><section>${dates(m.day)}<p class="mut">The QR code and every sold tally stay the same.</p><button class="pri">Save new date</button></section></form></details></section>
          <section><button data-a="pause"></button></section>`
          : `<section><h2>Set the training date</h2><p class="mut">A new QR code comes up for players to scan.</p><form data-f="open"><section>${dates(nextDays()[0])}<button class="pri">Create QR code</button></section></form></section>`,
        players: () => m ? `<section><label>Find a name or number<input name="find" type="search" value="${E(find)}"></label></section><section data-r="teams"></section><section><h2>Payments</h2><div data-r="orders" style="display:grid;gap:10px"></div></section>` : '<p>Set the training date first.</p>',
        money: () => m ? `<section><h2>Bills</h2><form data-f="bills"><section data-bills>${S.report.bills.map(bill).join('')}</section><section style="border:0;padding-top:12px"><button type="button" data-a="addbill">Add a bill</button><button class="pri">Save bills</button></section></form></section><section data-r="report"></section>${S.past.length ? `<section><h2>Past matches</h2><table>${S.past.map(p => `<tr><td>${day(p.day)}</td><td>${N(p.collected)}</td></tr>`).join('')}</table></section>` : ''}` : '<p>Set the training date first.</p>',
        settings: () => `<form data-f="settings"><section><h2>Match</h2><label>Club name<input name="club" maxlength="60" value="${E(s.club)}"></label><div class="two"><label>Price per tally (₦)<input name="price" inputmode="numeric" value="${s.price}"></label><label>Number of tallies<input name="total" inputmode="numeric" value="${s.total}"></label><label>Players per side<input name="side" inputmode="numeric" value="${s.side}"></label><label>Most per person<input name="maxBuy" inputmode="numeric" value="${s.maxBuy}"></label></div><div class="two"><label>Training day<select name="weekday">${WEEK.map((d, i) => `<option value="${i}" ${i === s.weekday ? 'selected' : ''}>${d}</option>`).join('')}</select></label><label>Send money report at<input type="time" name="time" value="${s.time}"></label></div><small>Price and numbers stay fixed once someone has bought. Changes then start from the next match.</small></section>
          <section style="margin-top:18px"><h2>Team names</h2><small>Leave a box empty to use Team A or Team B.</small>${Array.from({ length: Math.ceil(s.total / s.side / 2) }, (_, i) => `<div class="two">${[0, 1].map(k => `<label>${k ? `${(i * 2 + 1) * s.side + 1} to ${(i * 2 + 2) * s.side}` : `Set ${i + 1}: ${i * 2 * s.side + 1} to ${(i * 2 + 1) * s.side}`}<input name="team" maxlength="24" placeholder="Team ${k ? 'B' : 'A'}" value="${E(s.teams[i * 2 + k])}"></label>`).join('')}</div>`).join('')}</section>
          <section style="margin-top:18px"><h2>Club bank account</h2><label>Bank<input name="bank" maxlength="40" value="${E(s.bank.bank)}"></label><label>Account number<input name="number" inputmode="numeric" maxlength="10" value="${E(s.bank.number)}"></label><label>Account name<input name="holder" maxlength="60" value="${E(s.bank.holder)}"></label><small>Players who choose bank transfer see this. You confirm each one.</small><button class="pri">Save settings</button></section></form>
          <section style="margin-top:18px"><h2>Alerts</h2><label class="check"><input type="checkbox" name="beep" ${beepOn() ? 'checked' : ''}>Beep and vibrate when someone says they have paid</label><small>Works while this page is open on the screen. The phone must not be locked.</small></section>
          <section><h2>Sign-in</h2><p>Club code: <b>${E(S.clubCode)}</b></p><details><summary>Change PIN</summary><form data-f="newpin"><section><label>Current PIN<input name="old" type="password" autocomplete="current-password"></label><label>New PIN<input name="pin" type="password" autocomplete="new-password"></label><small>6 characters or more. Every other phone will have to sign in again.</small><button class="pri">Save new PIN</button></section></form></details>${S.online || S.telegram ? `<small>${[S.online && 'Online payment is on.', S.telegram && 'The report also goes to Telegram.'].filter(Boolean).join(' ')}</small>` : ''}<button data-a="out">Sign out</button></section>`,
      };
      el.innerHTML = `<header><h1>${E(m ? S.report.club : s.club)}</h1><p data-r="top"></p></header><main><div class="msg" role="alert"></div>${T[tab]()}</main><nav role="tablist">${[['sell', 'Sell'], ['players', 'Players'], ['money', 'Money'], ['settings', 'Settings']].map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${n}</button>`).join('')}</nav>`;
    }
    const list = v => v.split(/[,;\n]+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const count = f => { const n = list(val(f, 'names')).length, max = S.settings.maxBuy, b = f.querySelector('button.pri'); b.disabled = !n || n > max; b.textContent = n ? `Give ${n} ${n > 1 ? 'tallies' : 'tally'} for ${N(n * S.match.price)}` : 'Give tally'; f.querySelector('[data-count]').textContent = n > max ? `${n} names. The most at once is ${max}. You can change this in Settings.` : 'Put a comma between names. The app counts them.'; };
    const bill = b => `<div class="bill"><input aria-label="Bill" name="n" maxlength="50" placeholder="What for" value="${E(b.n)}"><input aria-label="Amount in naira" name="a" inputmode="numeric" placeholder="₦" value="${b.a ?? ''}"><button type="button" class="bad" data-a="delbill" aria-label="Remove bill">×</button></div>`;
    const put = (k, h) => { const x = q(`[data-r="${k}"]`); if (x && x._h !== h) { x._h = h; x.innerHTML = h; } };
    function fill() {
      const m = S.match;
      announce();
      if (!m) return put('top', 'No training date set');
      const live = !m.done, was = q('[data-r="qr"]'); if (tab === 'sell' && live !== !!was) shell();
      put('top', `${day(m.day)}. ${S.report.sold} of ${m.total} sold, ${N(S.report.collected)}`);
      const size = m.side * 2, taken = new Set(S.tickets.map(t => t.no)), wait = S.orders.filter(o => o.status === 'pending' && o.method !== 'online').sort((a, b) => (b.sent || b.method === 'cash') - (a.sent || a.method === 'cash') || a.created - b.created), got = {};
      S.tickets.forEach(t => (got[t.order_id] ||= []).push(t.no));
      if (tab === 'sell' && live) {
        if (last !== m.link) { last = m.link; const g = qrcode(0, 'M'); g.addData(m.link); g.make(); put('qr', `${g.createSvgTag({ cellSize: 6, margin: 12, scalable: true })}<p>Players scan this to buy</p>${/\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(m.link) ? '<small>Test mode: only phones on the same Wi-Fi can open this.</small>' : ''}<button data-copy="${E(m.link)}">Copy link for WhatsApp</button>`); }
        put('wait', `<h2>Payments to confirm (${wait.length})</h2>${beepOn() ? '<small>This phone beeps when someone says they have paid. Keep this screen open.</small>' : ''}` + (wait.map(o => `<div class="item ${o.sent || o.method === 'cash' ? 'hot' : ''}"><div class="row"><div><h3>${E(o.name)}</h3><small>${E(o.phone)}. Ref ${E(o.id.slice(0, 5).toUpperCase())}</small></div><div class="fix"><h3>${N(o.amount)}</h3><small>${o.qty} ${o.qty > 1 ? 'tallies' : 'tally'}</small></div></div><small>${o.method === 'cash' ? 'Paying cash. Collect it before you confirm.' : o.sent ? 'Transfer. Says the money is sent. Check your bank alert first.' : 'Transfer. Has not sent it yet.'}</small><div class="row"><button class="pri" data-go="confirm" data-id="${E(o.id)}" data-sure="Tap again: ${N(o.amount)} received">Money received</button><button class="bad" data-go="reject" data-id="${E(o.id)}" data-sure="Tap again: not received">Not received</button></div></div>`).join('') || '<p class="mut">None waiting.</p>'));
        let st = 1; while (st + size <= m.total && Array.from({ length: size }, (_, i) => st + i).every(n => taken.has(n))) st += size;
        const cells = a => Array.from({ length: m.side }, (_, i) => `<i class="${taken.has(a + i) ? 'on' : ''}">${a + i}</i>`).join('');
        put('board', `<h2>Set ${Math.ceil(st / size)} is filling: ${st} to ${st + size - 1}</h2><div class="tally"><div><h3>${E(team(S.settings.teams, m.side, st))}</h3><div class="cells">${cells(st)}</div></div><div><h3>${E(team(S.settings.teams, m.side, st + m.side))}</h3><div class="cells">${cells(st + m.side)}</div></div></div>`);
        const p = q('[data-a="pause"]'); if (p) p.textContent = m.paused ? 'Open sales again' : 'Pause sales';
      }
      if (tab === 'players') {
        const f = find.toLowerCase(), hit = t => !f || String(t.no) === f || t.name.toLowerCase().includes(f), sets = Math.ceil(Math.max(0, ...taken) / size);
        const side = a => `<div><h3>${E(team(S.settings.teams, m.side, a))}</h3><ol>${S.tickets.filter(t => t.no >= a && t.no < a + m.side && hit(t)).map(t => `<li><b>${t.no}</b><span>${E(t.name)}</span></li>`).join('') || '<li class="mut">Nobody</li>'}</ol></div>`;
        put('teams', Array.from({ length: sets }, (_, i) => `<h2>Set ${i + 1}</h2><div class="roster">${side(i * size + 1)}${side(i * size + 1 + m.side)}</div>`).join('') || '<p class="mut">No tally sold yet.</p>');
        put('orders', S.orders.filter(o => o.status === 'paid' && (!f || o.name.toLowerCase().includes(f) || (got[o.id] || []).includes(Number(f)))).map(o => `<div class="item"><div class="row"><div><h3>${E(o.name)}</h3><small>${HOW[o.method]}${o.phone ? ', ' + E(o.phone) : ''}</small></div><div class="fix"><h3>${N(o.amount)}</h3></div></div>${got[o.id] ? `<p>Numbers ${got[o.id].join(', ')}</p>` : '<div class="msg">Paid after tallies finished. Refund this person.</div>'}</div>`).join('') || '<p class="mut">No payments yet.</p>');
      }
      if (tab === 'money') put('report', `<h2>Money report</h2>${reportRows(S.report)}${m.error ? `<div class="msg">${E(m.error)}</div>` : ''}<p class="mut">${m.done ? 'The report is now open to every player on the match link.' : `Goes out at ${hour(S.settings.time)}. Sales close then.`}</p>${m.done ? '' : '<button data-go="report" data-sure="Tap again: this closes sales">Send report now</button>'}<a class="btn pri" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(S.reportText)}">Share on WhatsApp</a>`);
    }
    el.addEventListener('input', e => { if (e.target.name === 'beep') { store.set('tally-beep', e.target.checked); beep(); } if (e.target.name === 'day') mark(e.target.form); if (e.target.name === 'names') count(e.target.form); if (e.target.name === 'find') { find = e.target.value.trim(); fill(); } });
    el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.day) { const f = b.closest('form'); f.querySelector('[name=day]').value = d.day; mark(f); }
      else if (d.tab) { tab = d.tab; shell(); fill(); (el.scrollTo ? el : window).scrollTo(0, 0); if (!opt.api) scrollTo(0, 0); }
      else if (d.copy) copy(b, d.copy);
      else if (d.a === 'addbill') { q('[data-bills]').insertAdjacentHTML('beforeend', bill({ n: '', a: null })); q('.bill:last-child input').focus(); }
      else if (d.a === 'delbill') b.closest('.bill').remove();
      else if (d.a === 'out') { token = null; store.set('tally-seller', null); S = null; ready = null; document.title = title; pin(); }
      else if (d.a === 'pause') { if (await call('sales', { open: S.match.paused })) { say(); fill(); } }
      else if (d.go) {
        if (d.sure && !b.classList.contains('arm')) { const t = b.textContent; b.textContent = d.sure; b.classList.add('arm'); setTimeout(() => { b.textContent = t; b.classList.remove('arm'); }, 3500); return; }
        b.disabled = busy = true; const ok = await call(d.go, { id: d.id }); busy = false; b.disabled = false; if (ok) { say(); fill(); }
      }
    });
    el.addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, k = f.dataset.f, btn = f.querySelector('button.pri'), v = n => val(f, n);
      say(''); btn.disabled = busy = true;
      if (k === 'pin') { try { token = (await api('login', { club: v('club'), pin: v('pin') })).token; store.set('tally-seller', token); store.set('tally-club', v('club').trim()); if (await call('state')) { shell(); fill(); } } catch (x) { say(x.message); } }
      if (k === 'day' && await call('day', { day: v('day') })) { shell(); fill(); say(`Training moved to ${day(S.match.day)}.`, 1); }
      if (k === 'newpin' && await call('pin', { old: v('old'), pin: v('pin') })) { token = S.token; store.set('tally-seller', token); shell(); fill(); say('PIN changed.', 1); }
      if (k === 'open' && await call('open', { day: v('day') })) { shell(); fill(); }
      if (k === 'cash') {
        const names = list(v('names')), had = new Set(S.orders.map(o => o.id));
        if (names.length && await call('cash', { name: names[0], qty: names.length, names })) {
          const o = S.orders.find(o => o.method === 'cash' && !had.has(o.id) && o.name === names[0].slice(0, 40)), t = S.tickets.filter(t => t.order_id === o?.id);
          fill(); put('gave', `<h3>Given just now</h3><table>${t.map(t => `<tr><td>${E(t.name)}, ${E(team(S.settings.teams, S.match.side, t.no))}</td><td><b>${t.no}</b></td></tr>`).join('')}</table>`); f.reset();
        }
        busy = false; count(f); return;
      }
      if (k === 'bills' && await call('bills', { bills: [...f.querySelectorAll('.bill')].map(r => ({ n: val(r, 'n'), a: val(r, 'a').replace(/[₦,\s]/g, '') })) })) { shell(); fill(); say('Bills saved.', 1); }
      if (k === 'settings' && await call('settings', { teams: [...f.querySelectorAll('[name=team]')].map(i => i.value), ...Object.fromEntries(['club', 'price', 'total', 'side', 'maxBuy', 'time', 'weekday', 'bank', 'number', 'holder'].map(n => [n, v(n)])) })) { shell(); fill(); say('Settings saved.', 1); }
      busy = false; btn.disabled = false;
    });
    document.addEventListener('visibilitychange', () => document.hidden || tick());
    pin(); tick();
    return { refresh: tick };
  }

  /* ---------- App owner ---------- */
  function owner(el, opt = {}) {
    const api = opt.api || web, store = opt.store || disk;
    let token = store.get('tally-owner'), S;
    el.className = 'tl';
    const say = m => { const x = el.querySelector('.msg'); if (x) { x.textContent = m; x.scrollIntoView?.({ block: 'nearest' }); } };
    const pin = (m = '') => { el.innerHTML = `<header><h1>Tally owner</h1><p>Add the clubs that use your app</p></header><main><form data-f="pin"><section><label>Owner PIN<input name="pin" type="password" autocomplete="current-password"></label><div class="msg" role="alert">${E(m)}</div><button class="pri">Sign in</button></section></form></main>`; };
    async function call(path, body = {}) {
      try { S = await api('owner/' + path, body, token); draw(); }
      catch (e) { if (e.status === 401 || !S) { if (e.status === 401) store.set('tally-owner', token = null); pin(token || path !== 'state' ? e.message : ''); } else say(e.message); }
    }
    function draw() {
      const m = S.made, note = m && `Your tally app is ready for ${m.name}.\n\nAdmin page: ${S.link}\nClub code: ${m.code}\nPIN: ${m.pin}\n\nPlease change the PIN in Settings after you sign in.`;
      el.innerHTML = `<header><h1>Tally owner</h1><p>${S.clubs.length} ${S.clubs.length === 1 ? 'club' : 'clubs'}</p></header><main><div class="msg" role="alert"></div>
      ${m ? `<section class="item hot"><h2>${E(m.name)}</h2><table><tr><td>Club code</td><td><b>${E(m.code)}</b></td></tr><tr><td>PIN</td><td><b>${E(m.pin)}</b></td></tr></table><p>Copy this now. The PIN is not shown again.</p><button class="pri" data-copy="${E(note)}">Copy message for the club</button></section>` : ''}
      <section><h2>Add a club</h2><form data-f="create"><section><label>Club name<input name="name" maxlength="60" autocomplete="off"></label><button class="pri">Create club</button></section></form></section>
      <section><h2>Clubs</h2>${S.clubs.map(c => `<div class="item"><div><h3>${E(c.name)}</h3><small>Code ${E(c.code)}. ${c.trainings ? `${c.trainings} ${c.trainings > 1 ? 'trainings' : 'training'}, latest ${day(c.last)}` : 'No training yet'}.${c.active ? '' : ' <b>Paused.</b>'}</small></div><div class="row"><button data-go="reset" data-id="${c.id}" data-sure="Tap again: old PIN stops">New PIN</button><button class="${c.active ? 'bad' : ''}" data-go="active" data-id="${c.id}" data-on="${c.active ? '' : 1}" ${c.active ? 'data-sure="Tap again to pause"' : ''}>${c.active ? 'Pause' : 'Turn on again'}</button></div></div>`).join('') || '<p class="mut">No clubs yet.</p>'}<small>A paused club can finish its open training but cannot start a new one.</small></section>
      <section><button data-a="out">Sign out</button></section></main>`;
    }
    el.addEventListener('click', async e => {
      const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
      if (d.copy) copy(b, d.copy);
      else if (d.a === 'out') { store.set('tally-owner', token = null); S = null; pin(); }
      else if (d.go) {
        if (d.sure && !b.classList.contains('arm')) { const t = b.textContent; b.textContent = d.sure; b.classList.add('arm'); setTimeout(() => { b.textContent = t; b.classList.remove('arm'); }, 3500); return; }
        b.disabled = true; await call(d.go, { id: Number(d.id), active: !!d.on }); b.disabled = false; scrollTo(0, 0);
      }
    });
    el.addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target, btn = f.querySelector('button.pri'); btn.disabled = true;
      if (f.dataset.f === 'pin') { try { token = (await api('owner/login', { pin: val(f, 'pin') })).token; store.set('tally-owner', token); await call('state'); } catch (x) { say(x.message); } }
      else { await call('create', { name: val(f, 'name') }); scrollTo(0, 0); }
      btn.disabled = false;
    });
    pin(); if (token) call('state');
  }
  return { player, seller, owner };
})();
