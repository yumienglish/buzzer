// Yumi Buzzer — học sinh bấm chuông trên điện thoại, máy cô (#host) thấy ai bấm trước.
// Dữ liệu: Firebase pet-unit8 (chung với class-game), phòng nằm ở games/bz<mã 4 số> nên dùng luật sẵn có.
//   games/bzXXXX = { host, kind:'buzzer', created, round:{n, k, out:{uid:name}},
//                    players:{uid:{name, c, on, j, buzz:{n, k, t}}} }
//   n = câu hỏi (Next question → n+1), k = lượt trong câu (Wrong → k+1, người vừa sai vào out).
import { FIREBASE_CONFIG } from './firebase-config.js?v=2';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORS = ['#ff6b6b', '#4d9fff', '#3cbf7f', '#ffa62b', '#9b7bff', '#ff7eb6', '#22b8c4', '#e0b100', '#7cb342', '#ff8a5c', '#5c7cfa', '#c06cf0'];
const colorOf = p => COLORS[(p && p.c >= 0 ? p.c : 0) % COLORS.length];
const IS_HOST = location.hash === '#host';
// Tiếng riêng của từng em (snd/*.mp3, CC0 Freesound – xem snd/CREDITS.txt). 'bell' = chuông tự tạo.
const SND = [
  ['bell', '🔔', 'Bell'], ['duck', '🦆', 'Duck'], ['cat', '🐱', 'Cat'], ['dog', '🐶', 'Dog'], ['frog', '🐸', 'Frog'],
  ['cow', '🐮', 'Cow'], ['pig', '🐷', 'Pig'], ['goat', '🐐', 'Goat'], ['lion', '🦁', 'Lion'], ['monkey', '🐵', 'Monkey'],
  ['rooster', '🐓', 'Rooster'], ['airhorn', '📢', 'Air horn'], ['boing', '🦘', 'Boing'], ['laser', '⚡', 'Laser'],
  ['coin', '🪙', 'Coin'], ['kazoo', '🎉', 'Kazoo'], ['carhorn', '🚗', 'Car horn'], ['magic', '✨', 'Magic'],
  ['tada', '🎺', 'Ta-da'], ['slide', '🎢', 'Whistle'], ['pop', '🍾', 'Pop'],
].map(([id, e, name]) => ({ id, e, name }));
const SNDBY = Object.fromEntries(SND.map(x => [x.id, x]));
const sndFile = id => `snd/${id}.mp3?v=1`;
const emojiOf = p => SNDBY[p && p.s]?.e || '🔔';
const Q = new URLSearchParams(location.search);
const app = $('#app');

let D, db, uid, offset = 0;
const R = p => D.ref(db, p);
const now = () => Date.now() + offset;
const get = async p => (await D.get(R(p))).val();

async function boot() {
  const [appM, authM, dbM] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-database.js'),
  ]);
  D = dbM;
  const fa = appM.initializeApp(FIREBASE_CONFIG);
  // ?test = mỗi tab là một học sinh riêng (thử trên 1 máy); bình thường giữ nguyên người chơi khi tải lại.
  const persistence = Q.has('test') ? authM.browserSessionPersistence : authM.browserLocalPersistence;
  const auth = authM.initializeAuth(fa, { persistence });
  uid = (await authM.signInAnonymously(auth)).user.uid;
  db = D.getDatabase(fa);
  D.onValue(R('.info/serverTimeOffset'), s => { offset = s.val() || 0; });
  IS_HOST ? host() : student();
}

/* ───────── Âm thanh (chỉ máy cô) ───────── */
let ac;
function audio() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function bell(at, f, vol) {
  const a = audio();
  [[1, 1], [2, .45], [3, .25], [4.2, .15]].forEach(([m, amp]) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = f * m;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol * amp, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4 / m);
    o.connect(g).connect(a.destination); o.start(at); o.stop(at + 1.5);
  });
}
const rawSnd = {}, bufSnd = {};
function loadSounds() {
  SND.forEach(x => { if (x.id !== 'bell') fetch(sndFile(x.id)).then(r => r.arrayBuffer()).then(ab => { rawSnd[x.id] = ab; }).catch(() => {}); });
}
async function bufOf(id) {
  if (bufSnd[id]) return bufSnd[id];
  if (!rawSnd[id]) return null;
  return (bufSnd[id] = await audio().decodeAudioData(rawSnd[id].slice(0)));
}
const sfx = {
  on: localStorage.getItem('bz.mute') !== '1',
  async sig(id) {
    if (!this.on) return;
    const b = id && id !== 'bell' ? await bufOf(id).catch(() => null) : null;
    if (!b) return this.ding();
    const a = audio(), src = a.createBufferSource();
    src.buffer = b; src.connect(a.destination); src.start();
  },
  ding() { if (!this.on) return; const t = audio().currentTime; bell(t, 1046.5, .5); bell(t + .16, 1318.5, .45); },
  blip() {
    if (!this.on) return;
    const a = audio(), t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(780, t + .08);
    g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.0001, t + .15);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + .16);
  },
};

function wakeLock() { try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { } }

/* ───────── Máy cô ───────── */
async function newRoom() {
  for (let i = 0; i < 25; i++) {
    const c = String(1000 + Math.floor(Math.random() * 9000));
    if (await get('games/bz' + c)) continue;
    try {
      await D.set(R('games/bz' + c), { host: uid, kind: 'buzzer', created: now(), round: { n: 1, k: 1 } });
      localStorage.setItem('bz.room', c);
      return c;
    } catch { /* có người lấy mất mã → thử mã khác */ }
  }
  throw new Error('Could not create a room');
}

async function host() {
  document.body.className = 'is-host';
  let code = localStorage.getItem('bz.room');
  if (code && (await get('games/bz' + code + '/host')) !== uid) code = null;
  if (!code) code = await newRoom();
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  const joinUrl = base + '?c=' + code;
  const shortUrl = (location.host + location.pathname).replace(/index\.html$/, '').replace(/\/$/, '');
  const qr = qrDataUrl(joinUrl);

  app.innerHTML = `
  <div class="host">
    <header>
      <div class="brand">🔔 Yumi Buzzer</div>
      <div class="joinline">Join: <b>${esc(shortUrl)}</b> · Code <b class="code">${code}</b></div>
      <button class="qrbtn" id="qrbtn" title="Show QR code">${qr ? `<img src="${qr}" alt="QR">` : '▦'}</button>
    </header>
    <main>
      <section class="stage" id="stage"></section>
      <aside class="side">
        <h3>Players <span id="pcount">0</span></h3>
        <div class="plist" id="plist"></div>
      </aside>
    </main>
    <footer>
      <button class="btn next" id="bnext">↺ Next question <kbd>Space</kbd></button>
      <button class="btn wrong" id="bwrong">✗ Wrong – others buzz <kbd>X</kbd></button>
      <span class="grow"></span>
      <button class="btn small" id="bmute">${sfx.on ? '🔊' : '🔇'}</button>
      <button class="btn small" id="bnew" title="Make a new room (new code)">New room</button>
    </footer>
    <div class="overlay" id="qrbig" hidden>
      <div class="qrcard">
        <div class="qrtitle">Scan to join</div>
        ${qr ? `<img src="${qr}" alt="QR">` : ''}
        <div class="qrurl">${esc(shortUrl)}</div>
        <div class="qrcode">Code <b>${code}</b></div>
        <div class="qrhint">Click anywhere to close</div>
      </div>
    </div>
    <div class="soundhint" id="soundhint">🔊 Click anywhere to turn on the sound</div>
  </div>`;

  const room = 'games/bz' + code;
  loadSounds();
  let S = { round: { n: 1, k: 1 }, players: {} };
  let shownFirst = '', revealTimer = 0, stageSig = '', listSig = '', seenPlayers = null, autoQR = true;

  const qrbig = $('#qrbig');
  $('#qrbtn').onclick = () => { qrbig.hidden = false; autoQR = false; };
  qrbig.onclick = () => { qrbig.hidden = true; autoQR = false; };
  const unlock = () => {
    audio();
    if (ac.state === 'running') {
      $('#soundhint')?.remove(); document.removeEventListener('pointerdown', unlock);
      SND.forEach(x => bufOf(x.id).catch(() => {})); // giải mã sẵn để kêu ngay
    }
  };
  document.addEventListener('pointerdown', unlock);
  wakeLock();

  const next = () => D.set(R(room + '/round'), { n: (S.round.n || 1) + 1, k: 1, at: now() });
  const wrong = () => {
    const first = buzzesOf(S)[0];
    if (!first) return;
    D.update(R(room + '/round'), { k: (S.round.k || 1) + 1, ['out/' + first.id]: first.name });
  };
  $('#bnext').onclick = next;
  $('#bwrong').onclick = wrong;
  $('#bmute').onclick = e => {
    sfx.on = !sfx.on; localStorage.setItem('bz.mute', sfx.on ? '0' : '1');
    e.currentTarget.textContent = sfx.on ? '🔊' : '🔇';
  };
  $('#bnew').onclick = async () => {
    if (!confirm('Make a new room? Students will need the new code.')) return;
    localStorage.removeItem('bz.room'); location.reload();
  };
  document.addEventListener('keydown', e => {
    if (e.target.closest('input,textarea')) return;
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); next(); }
    else if (e.code === 'KeyX' || e.code === 'Backspace') { e.preventDefault(); wrong(); }
    else if (e.code === 'Escape') qrbig.hidden = true;
  });
  $('#plist').onclick = e => {
    const pl = e.target.closest('[data-play]');
    if (pl) return sfx.sig(pl.dataset.play);
    const b = e.target.closest('[data-kick]');
    if (!b || !confirm('Remove ' + b.dataset.name + '?')) return;
    const upd = { [b.dataset.kick]: null };
    for (const [sid, owner] of Object.entries(S.players._snd || {})) if (owner === b.dataset.kick) upd['_snd/' + sid] = null;
    D.update(R(room + '/players'), upd);
  };

  function render() {
    const bz = buzzesOf(S);
    const first = bz[0];
    const key = first ? `${S.round.n}.${S.round.k}` : '';
    // Có người bấm đầu tiên của lượt này → chờ 0,3 s cho các lần bấm sát nút về, rồi công bố + phát tiếng riêng của em thắng.
    if (key && key !== shownFirst) {
      shownFirst = key;
      clearTimeout(revealTimer);
      revealTimer = setTimeout(() => { revealTimer = 0; const w = buzzesOf(S)[0]; if (w) sfx.sig(w.s); render(); }, 300);
    } else if (!key) shownFirst = '';
    renderStage(bz, !!revealTimer);
    renderPlayers(bz);
  }

  function renderStage(bz, ringing) {
    const out = Object.entries(S.round.out || {});
    const sig = JSON.stringify([S.round.n, S.round.k, ringing, bz.map(b => [b.id, b.t]), out]);
    if (sig === stageSig) return;
    stageSig = sig;
    const outHtml = out.length ? `<div class="outrow">${out.map(([, n]) => `<span class="outchip">✗ ${esc(n)}</span>`).join('')}</div>` : '';
    let html;
    if (!bz.length) {
      html = `<div class="waiting"><div class="bigbell">🔔</div><div class="wtext">${out.length ? 'Others can buzz now…' : 'Waiting for a buzz…'}</div></div>`;
    } else if (ringing) {
      html = `<div class="waiting"><div class="bigbell ring">🔔</div></div>`;
    } else {
      const f = bz[0];
      html = `
        <div class="winner pop" style="--c:${colorOf(f)}">
          <div class="place">1st</div>
          <div class="wname"><span class="wemoji">${emojiOf(f)}</span>${esc(f.name)}</div>
        </div>
        <ol class="later">${bz.slice(1, 8).map((b, i) => `
          <li style="--c:${colorOf(b)}"><span class="lp">${ordinal(i + 2)}</span><span class="ln">${emojiOf(b)} ${esc(b.name)}</span><span class="lt">+${((b.t - f.t) / 1000).toFixed(2)} s</span></li>`).join('')}
        </ol>`;
    }
    $('#stage').innerHTML = `<div class="qno">Question ${S.round.n}${S.round.k > 1 ? ` · try ${S.round.k}` : ''}</div>${html}${outHtml}`;
  }

  function renderPlayers(bz) {
    const ps = playersOf(S);
    const pos = Object.fromEntries(bz.map((b, i) => [b.id, i + 1]));
    const sig = JSON.stringify(ps.map(p => [p.id, p.name, p.s, p.on, pos[p.id] || 0, !!(S.round.out || {})[p.id]]));
    if (sig === listSig) return;
    listSig = sig;
    $('#pcount').textContent = ps.length;
    $('#plist').innerHTML = ps.length ? ps.map(p => `
      <div class="pchip ${p.on === false ? 'off' : ''} ${(S.round.out || {})[p.id] ? 'isout' : ''}" style="--c:${colorOf(p)}">
        <span class="dot"></span><button class="se" data-play="${esc(p.s || 'bell')}" title="Play ${esc(SNDBY[p.s]?.name || 'Bell')}">${emojiOf(p)}</button><span class="pn">${esc(p.name)}</span>
        ${pos[p.id] ? `<span class="pp">${ordinal(pos[p.id])}</span>` : ''}
        <button class="kick" data-kick="${p.id}" data-name="${esc(p.name)}" title="Remove">×</button>
      </div>`).join('') : `<div class="empty">Nobody yet.<br>Students scan the QR code.</div>`;
    // tiếng "bíp" khi có em mới vào
    const ids = new Set(ps.map(p => p.id));
    if (seenPlayers) for (const id of ids) if (!seenPlayers.has(id)) { sfx.blip(); break; }
    seenPlayers = ids;
    if (autoQR) qrbig.hidden = ps.length > 0; // chưa ai vào → hiện QR to
  }

  D.onValue(R(room), s => {
    const v = s.val();
    if (!v) { localStorage.removeItem('bz.room'); location.reload(); return; }
    S = { round: v.round || { n: 1, k: 1 }, players: v.players || {} };
    render();
  });
}

function qrDataUrl(text) {
  try { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createDataURL(10, 2); } catch { return ''; }
}
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const playersOf = S => Object.entries(S.players || {}).filter(([id, p]) => id !== '_snd' && p && p.name)
  .map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.j || 0) - (b.j || 0));
const buzzesOf = S => playersOf(S).filter(p => p.buzz && p.buzz.n === S.round.n && p.buzz.k === S.round.k && !(S.round.out || {})[p.id])
  .map(p => ({ ...p, t: p.buzz.t })).sort((a, b) => a.t - b.t);

/* ───────── Điện thoại học sinh ───────── */
async function student() {
  document.body.className = 'is-student';
  const qc = (Q.get('c') || Q.get('code') || '').replace(/\D/g, '');
  const saved = localStorage.getItem('bz.joined');
  const name = localStorage.getItem('bz.name') || '';
  // Tải lại trang / mở lại link cũ → vào lại phòng luôn nếu vẫn còn tên trong phòng.
  if (saved && (!qc || qc === saved) && name) {
    const me = await get(`games/bz${saved}/players/${uid}`);
    if (me && me.name) return play(saved);
  }
  joinForm(qc || '', name, Q.has('left') ? 'You are out of the room. Join again?' : '');
}

let unRoom = null;
function joinForm(code, name, msg) {
  if (unRoom) { unRoom(); unRoom = null; }
  let pick = localStorage.getItem('bz.snd') || '', taken = {}, roomCode = '', preview = null;
  app.innerHTML = `
  <form class="join" id="jf" autocomplete="off">
    <div class="jbell">🔔</div>
    <h1>Yumi Buzzer</h1>
    ${msg ? `<div class="jmsg">${esc(msg)}</div>` : ''}
    <label>Room code<input id="jc" inputmode="numeric" maxlength="4" placeholder="1234" value="${esc(code)}"></label>
    <label>Your name<input id="jn" maxlength="16" placeholder="Name" value="${esc(name)}"></label>
    <div class="jlab">Pick your sound <small>(tap to listen)</small></div>
    <div class="sgrid" id="sgrid"></div>
    <div class="jmsg" id="jerr" hidden></div>
    <button class="jgo" id="jgo">Join</button>
  </form>`;
  const jc = $('#jc'), jn = $('#jn'), grid = $('#sgrid'), jerr = $('#jerr');
  const err = t => { jerr.hidden = !t; jerr.textContent = t || ''; };
  const drawGrid = () => {
    if (taken[pick] && taken[pick] !== uid) pick = '';
    grid.innerHTML = SND.map(x => {
      const who = taken[x.id] && taken[x.id] !== uid ? taken[x.id] : '';
      return `<button type="button" class="stile ${pick === x.id ? 'on' : ''} ${who ? 'taken' : ''}" data-s="${x.id}" ${who ? 'disabled' : ''}>
        <span class="se">${x.e}</span><span class="sn">${who ? esc(nameOf(who)) : esc(x.name)}</span></button>`;
    }).join('');
  };
  let players = {};
  const nameOf = id => players[id]?.name || 'Taken';
  // Theo dõi phòng để biết tiếng nào đã có người giữ (chỉ tính người còn trong phòng)
  const watch = () => {
    const c = jc.value.replace(/\D/g, '');
    if (c === roomCode) return;
    roomCode = c; if (unRoom) { unRoom(); unRoom = null; }
    taken = {}; players = {}; drawGrid();
    if (c.length !== 4) return;
    unRoom = D.onValue(R(`games/bz${c}/players`), snap => {
      players = snap.val() || {};
      taken = {};
      for (const [sid, owner] of Object.entries(players._snd || {})) if (players[owner]?.name) taken[sid] = owner;
      drawGrid();
    });
  };
  jc.addEventListener('input', watch);
  watch(); drawGrid();
  grid.onclick = e => {
    const t = e.target.closest('[data-s]');
    if (!t || t.disabled) return;
    pick = t.dataset.s; err(''); drawGrid();
    try { // nghe thử trên điện thoại (chỉ lúc chọn)
      preview?.pause();
      if (pick === 'bell') { const was = sfx.on; sfx.on = true; sfx.ding(); sfx.on = was; }
      else { preview = new Audio(sndFile(pick)); preview.play().catch(() => {}); }
    } catch { }
  };
  (code ? jn : jc).focus();
  $('#jf').onsubmit = async e => {
    e.preventDefault();
    const c = jc.value.replace(/\D/g, ''), n = jn.value.trim().replace(/\s+/g, ' ');
    if (c.length !== 4) return shake(jc);
    if (!n) return shake(jn);
    if (!pick) { err('Pick your sound first 🔔'); grid.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const go = $('#jgo'); go.disabled = true; go.textContent = '…';
    const fail = t => { err(t); go.disabled = false; go.textContent = 'Join'; };
    if (!(await get(`games/bz${c}/host`).catch(() => null))) return fail('No room with this code. Check the code on the screen.');
    const ps = (await get(`games/bz${c}/players`)) || {};
    // Giữ tiếng: ai ghi trước được trước (transaction), chủ cũ đã rời phòng thì lấy lại được
    const stale = ps._snd?.[pick];
    const res = await D.runTransaction(R(`games/bz${c}/players/_snd/${pick}`),
      cur => (!cur || cur === uid || (cur === stale && !ps[stale]?.name)) ? uid : undefined).catch(() => null);
    if (!res || !res.committed) { roomCode = ''; watch(); return fail('Someone just took that sound. Pick another one!'); }
    const rel = {};
    for (const [sid, owner] of Object.entries(ps._snd || {})) if (owner === uid && sid !== pick) rel['_snd/' + sid] = null;
    const mine = ps[uid];
    const used = new Set(Object.entries(ps).filter(([id]) => id !== '_snd').map(([, p]) => p && p.c));
    let col = mine && mine.c >= 0 ? mine.c : 0;
    if (!(mine && mine.c >= 0)) while (used.has(col) && col < COLORS.length) col++;
    await D.update(R(`games/bz${c}/players`), {
      ...rel, [uid + '/name']: n, [uid + '/c']: col % COLORS.length, [uid + '/on']: true, [uid + '/j']: mine?.j || now(), [uid + '/s']: pick,
    });
    localStorage.setItem('bz.name', n); localStorage.setItem('bz.joined', c); localStorage.setItem('bz.snd', pick);
    if (unRoom) { unRoom(); unRoom = null; }
    preview?.pause();
    play(c);
  };
}
function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); el.focus(); }

function play(code) {
  const room = 'games/bz' + code;
  wakeLock();
  app.innerHTML = `
  <div class="phone" id="ph">
    <div class="ptop"><span class="pname" id="pname"></span><span class="pcode">Room ${code}</span><button class="pleave" id="pleave">Leave</button></div>
    <div class="pmid"><button class="buzz" id="buzz"><span id="blabel">BUZZ!</span></button></div>
    <div class="pmsg" id="pmsg"></div>
  </div>`;
  const ph = $('#ph'), btn = $('#buzz'), lab = $('#blabel'), msg = $('#pmsg');
  let S = null, pending = '', state = '';

  // online / offline
  const onRef = R(`${room}/players/${uid}/on`);
  D.onValue(R('.info/connected'), s => {
    if (s.val() === true) D.onDisconnect(onRef).set(false).then(() => D.set(onRef, true)).catch(() => {});
  });

  const press = e => {
    e.preventDefault();
    if (!S || state !== 'ready') return;
    const t = now();
    const key = `${S.round.n}.${S.round.k}`;
    pending = key;
    navigator.vibrate?.(60);
    D.set(R(`${room}/players/${uid}/buzz`), { n: S.round.n, k: S.round.k, t });
    show();
  };
  btn.addEventListener('pointerdown', press);
  document.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') press(e); });
  $('#pleave').onclick = async () => {
    if (!confirm('Leave this room?')) return;
    await D.onDisconnect(onRef).cancel().catch(() => {});
    const upd = { [uid]: null };
    if (S?.players?._snd?.[S.players[uid]?.s] === uid) upd['_snd/' + S.players[uid].s] = null;
    await D.update(R(`${room}/players`), upd);
    localStorage.removeItem('bz.joined'); location.href = location.pathname;
  };

  function show() {
    const me = S.players[uid];
    $('#pname').textContent = emojiOf(me) + ' ' + me.name;
    ph.style.setProperty('--c', colorOf(me));
    const key = `${S.round.n}.${S.round.k}`;
    const bz = buzzesOf(S);
    const out = (S.round.out || {})[uid];
    const mineIdx = bz.findIndex(b => b.id === uid);
    let st, label, text = '';
    if (out) { st = 'out'; label = '✗'; text = 'Not this time.<br>Wait for the next question.'; }
    else if (mineIdx === 0) { st = 'first'; label = '1st!'; text = 'You were first! 🎉<br>Answer now!'; }
    else if (mineIdx > 0) { st = 'late'; label = ordinal(mineIdx + 1); text = `+${((bz[mineIdx].t - bz[0].t) / 1000).toFixed(2)} s · ${esc(bz[0].name)} was first`; }
    else if (pending === key) { st = 'sent'; label = '…'; }
    else if (bz.length) { st = 'locked'; label = 'Too late'; text = `${esc(bz[0].name)} was first`; }
    else { st = 'ready'; label = 'BUZZ!'; text = S.round.k > 1 ? 'Your chance! Buzz now!' : ''; }
    if (st !== state && st === 'ready') { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
    state = st;
    ph.dataset.st = st;
    lab.textContent = label;
    msg.innerHTML = text;
  }

  D.onValue(R(room), s => {
    const v = s.val();
    if (!v) { localStorage.removeItem('bz.joined'); joinForm('', localStorage.getItem('bz.name') || '', 'This room has closed. Ask your teacher for the new code.'); return; }
    if (!v.players?.[uid]?.name) {
      D.onDisconnect(onRef).cancel().catch(() => {});
      localStorage.removeItem('bz.joined');
      location.replace(location.pathname + '?c=' + code + '&left=1');
      return;
    }
    S = { round: v.round || { n: 1, k: 1 }, players: v.players || {} };
    show();
  });
}

boot().catch(err => {
  console.error(err);
  app.innerHTML = `<div class="loading">⚠️ Can't connect. Check the internet and reload.<br><small>${esc(err.message)}</small></div>`;
});
