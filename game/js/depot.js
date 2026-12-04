// 🧽 차고지 정비: 운행을 마친 버스를 세차하고, 타이어 공기압 · 브레이크를 점검해요 (손가락으로 하는 작은 놀이)
const STEPS = [['wash', '🧽 세차'], ['tire', '🛞 타이어 공기압'], ['brake', '🛑 브레이크 점검']];
const PAY = 200000, ALL_BONUS = 300000;

export function openDepot({ busName = '', color = '#36d1c4', audio } = {}) {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.id = 'depot';
    document.body.appendChild(root);
    const done = {};
    let step = 'wash', cleanup = null;
    const beep = (f, d = 0.08) => audio && audio.tone && audio.tone(f, d, 'square', 0.04);
    const finish = () => {
      if (cleanup) cleanup();
      const n = Object.keys(done).length;
      const pay = n * PAY + (n === STEPS.length ? ALL_BONUS : 0);
      root.remove();
      resolve({ pay, all: n === STEPS.length, n });
    };
    const render = () => {
      if (cleanup) { cleanup(); cleanup = null; }
      root.innerHTML = `<div class="dp-card">
        <div class="dp-head"><b>🏁 차고지 정비${busName ? ` · ${busName}번 버스` : ''}</b><small>하나에 20만원 · 셋 다 하면 +30만원</small><button class="dp-x">완료 ✕</button></div>
        <div class="dp-tabs">${STEPS.map(([k, n]) => `<button data-s="${k}" class="${step === k ? 'sel' : ''}">${done[k] ? '✅ ' : ''}${n}</button>`).join('')}</div>
        <div class="dp-body"></div></div>`;
      root.querySelector('.dp-x').onclick = finish;
      root.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { step = b.dataset.s; render(); });
      const body = root.querySelector('.dp-body');
      const ok = (msg) => {
        done[step] = true; audio && audio.coin && audio.coin();
        const next = STEPS.find(([k]) => !done[k]);
        body.insertAdjacentHTML('beforeend', `<div class="dp-ok">${msg}<button>${next ? '다음: ' + next[1] + ' ▶' : '정비 끝! 🎉'}</button></div>`);
        body.querySelector('.dp-ok button').onclick = () => { if (next) { step = next[0]; render(); } else finish(); };
      };
      cleanup = ({ wash, tire, brake })[step](body, ok, beep, color, done[step]);
    };
    render();
  });
}

// 1) 세차: 버스 옆모습의 흙탕물 자국을 문질러 지워요
function wash(body, ok, beep, color, already) {
  body.innerHTML = `<p class="dp-tip">손가락(마우스)으로 버스를 문질러 흙을 지워요 — <b id="dp-pct">0%</b></p><canvas class="dp-cv" width="900" height="380"></canvas>`;
  const cv = body.querySelector('canvas'), g = cv.getContext('2d');
  const mud = document.createElement('canvas'); mud.width = 900; mud.height = 380; const m = mud.getContext('2d');
  const drawBus = () => {
    g.clearRect(0, 0, 900, 380);
    g.fillStyle = '#d9e3ea'; g.fillRect(0, 330, 900, 50); // 바닥
    g.fillStyle = color; g.beginPath(); g.roundRect(40, 60, 820, 250, 26); g.fill();
    g.fillStyle = '#f5f7f8'; g.fillRect(40, 60, 820, 60);
    g.fillStyle = '#1d2a33'; for (let i = 0; i < 7; i++) { g.beginPath(); g.roundRect(90 + i * 104, 130, 90, 80, 8); g.fill(); }
    g.fillStyle = '#26323a'; g.fillRect(780, 130, 60, 160); // 문
    for (const x of [190, 690]) { g.fillStyle = '#111'; g.beginPath(); g.arc(x, 310, 46, 0, Math.PI * 2); g.fill(); g.fillStyle = '#aab'; g.beginPath(); g.arc(x, 310, 20, 0, Math.PI * 2); g.fill(); }
    g.drawImage(mud, 0, 0);
  };
  if (!already) {
    for (let i = 0; i < 70; i++) {
      const x = 60 + Math.random() * 780, y = 150 + Math.random() * 170, r = 14 + Math.random() * 40;
      m.fillStyle = `rgba(${110 + Math.random() * 30},${80 + Math.random() * 20},${50},${0.75 + Math.random() * 0.25})`;
      m.beginPath(); m.arc(x, y, r, 0, Math.PI * 2); m.fill();
    }
  }
  drawBus();
  const total = countMud(m) || 1;
  let down = false, last = null, finished = already;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (900 / r.width), (e.clientY - r.top) * (380 / r.height)]; };
  const rub = (e) => {
    if (!down || finished) return;
    const [x, y] = pos(e);
    m.globalCompositeOperation = 'destination-out'; m.lineWidth = 70; m.lineCap = 'round';
    m.beginPath(); m.moveTo(...(last || [x, y])); m.lineTo(x, y); m.stroke();
    m.globalCompositeOperation = 'source-over';
    last = [x, y];
    drawBus();
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60, 4 + Math.random() * 10, 0, Math.PI * 2); g.fill(); } // 거품
  };
  cv.onpointerdown = (e) => { down = true; last = null; cv.setPointerCapture(e.pointerId); rub(e); };
  cv.onpointermove = rub;
  cv.onpointerup = cv.onpointercancel = () => { down = false; last = null; };
  const iv = setInterval(() => {
    if (finished) return;
    const left = countMud(m) / total, pct = Math.round((1 - left) * 100);
    const el = body.querySelector('#dp-pct'); if (el) el.textContent = pct + '%';
    if (pct >= 90) { finished = true; m.clearRect(0, 0, 900, 380); drawBus(); beep(1400, 0.15); ok('✨ 반짝반짝! 버스가 깨끗해졌어요'); }
  }, 300);
  return () => clearInterval(iv);
}
function countMud(m) { const d = m.getImageData(0, 0, 900, 380).data; let n = 0; for (let i = 3; i < d.length; i += 64) if (d[i] > 40) n++; return n; }

// 2) 타이어 공기압: 꾹 누르면 바람이 들어가요. 초록 칸에서 손을 떼면 성공!
function tire(body, ok, beep, color, already) {
  const T = [['앞 왼쪽', 92], ['앞 오른쪽', 100], ['뒤 왼쪽', 86], ['뒤 오른쪽', 95]].map(([n, p]) => ({ n, p: already ? 115 : p, ok: !!already }));
  body.innerHTML = `<p class="dp-tip">타이어를 <b>꾹 누르고 있으면</b> 바람이 들어가요. 바늘이 <b style="color:#2ee06a">초록 칸(110~120)</b>에 있을 때 손을 떼요!</p><div class="dp-tires">${T.map((t, i) => `<button class="dp-tire" data-i="${i}"><svg viewBox="0 0 120 70"><path d="M10 64 A50 50 0 0 1 110 64" fill="none" stroke="#33404a" stroke-width="10"/><path d="M${arcPt(110)} A50 50 0 0 1 ${arcPt(120)}" fill="none" stroke="#2ee06a" stroke-width="10"/><line class="nd" x1="60" y1="64" x2="60" y2="18" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg><b>${t.n}</b><small class="pv"></small></button>`).join('')}</div>`;
  const els = [...body.querySelectorAll('.dp-tire')];
  let hold = -1, finished = !!already;
  const draw = () => els.forEach((el, i) => {
    const t = T[i], a = ((t.p - 60) / 80) * Math.PI - Math.PI; // 60~140 psi
    const nd = el.querySelector('.nd'); nd.setAttribute('x2', 60 + Math.cos(a) * 46); nd.setAttribute('y2', 64 + Math.sin(a) * 46);
    el.querySelector('.pv').textContent = t.ok ? '✅ ' + Math.round(t.p) + ' psi' : Math.round(t.p) + ' psi';
    el.classList.toggle('done', t.ok);
  });
  els.forEach((el, i) => {
    el.onpointerdown = (e) => { e.preventDefault(); if (!T[i].ok) hold = i; };
    el.onpointerup = el.onpointerleave = el.onpointercancel = () => {
      if (hold !== i) return; hold = -1;
      const t = T[i];
      if (t.p >= 110 && t.p <= 120) { t.ok = true; beep(1200, 0.12); } else if (t.p > 120) { t.p = 95; beep(220, 0.25); }
      draw();
      if (!finished && T.every((q) => q.ok)) { finished = true; ok('🛞 타이어 네 개 모두 딱 맞아요!'); }
    };
  });
  const iv = setInterval(() => { if (hold >= 0) { const t = T[hold]; t.p += 1.4; if (t.p > 138) t.p = 138; if (Math.random() < 0.3) beep(600 + t.p * 4, 0.02); draw(); } }, 50);
  draw();
  return () => clearInterval(iv);
}
function arcPt(p) { const a = ((p - 60) / 80) * Math.PI - Math.PI; return `${(60 + Math.cos(a) * 50).toFixed(1)} ${(64 + Math.sin(a) * 50).toFixed(1)}`; }

// 3) 브레이크 점검: 페달을 밟으면 공기가 빠지고 뒤 브레이크등이 켜져요. 3번 밟고, 공기를 다시 채워요
function brake(body, ok, beep, color, already) {
  body.innerHTML = `<p class="dp-tip">① 브레이크 페달을 <b>3번</b> 꾹 밟아 브레이크등이 켜지는지 봐요 ② 공기탱크 압력이 <b>8bar</b>까지 다시 찰 때까지 기다려요</p>
    <div class="dp-brake"><div class="dp-rear"><i class="l"></i><i class="r"></i><b>버스 뒤</b></div>
    <div class="dp-air"><span>공기탱크</span><i><b></b></i><em>0 bar</em></div>
    <button class="dp-pedal">🦶 브레이크</button><div class="dp-cnt">0 / 3</div></div>`;
  const lamps = body.querySelectorAll('.dp-rear i'), bar = body.querySelector('.dp-air b'), em = body.querySelector('.dp-air em'), cnt = body.querySelector('.dp-cnt'), ped = body.querySelector('.dp-pedal');
  let air = already ? 8.5 : 6.2, n = already ? 3 : 0, press = false, finished = !!already, presT = 0;
  ped.onpointerdown = (e) => { e.preventDefault(); press = true; presT = 0; lamps.forEach((l) => l.classList.add('on')); beep(300, 0.1); };
  ped.onpointerup = ped.onpointerleave = ped.onpointercancel = () => { if (!press) return; press = false; lamps.forEach((l) => l.classList.remove('on')); if (presT > 0.4 && n < 3) { n++; beep(900, 0.08); } };
  const iv = setInterval(() => {
    if (press) { presT += 0.05; air = Math.max(4, air - 0.05); } else if (n >= 3) air = Math.min(8.6, air + 0.06);
    bar.style.width = Math.round((air / 10) * 100) + '%'; bar.style.background = air >= 8 ? '#2ee06a' : air >= 6 ? '#f2c418' : '#ff6b5a';
    em.textContent = air.toFixed(1) + ' bar'; cnt.textContent = `${n} / 3`;
    if (!finished && n >= 3 && air >= 8) { finished = true; ok('🛑 브레이크 등도, 공기 압력도 정상이에요!'); }
  }, 50);
  return () => clearInterval(iv);
}
