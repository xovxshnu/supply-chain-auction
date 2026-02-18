document.addEventListener('DOMContentLoaded', () => {
  firebase.initializeApp({
    apiKey: "AIzaSyCSyzYtCd-uiolBucZnncuIWpnE5mPG9Cs",
    authDomain: "logistics-auction-show.firebaseapp.com",
    databaseURL: "https://logistics-auction-show-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "logistics-auction-show",
    storageBucket: "logistics-auction-show.firebasestorage.app",
    messagingSenderId: "596983567254",
    appId: "1:596983567254:web:91f5b863db7464886503b7"
  });
  const DB = firebase.database();
  const GREF = DB.ref('gameState');
  const DID_KEY = 'LAS_DID';

  if (!localStorage.getItem(DID_KEY)) {
    localStorage.setItem(DID_KEY, 'd_' + Math.random().toString(36).substr(2, 9));
  }

  const DID = localStorage.getItem(DID_KEY);
  let ST = {}, prevVer = null, curScreen = 'intro-screen', wRot = 0, lastResTs = 0, winShown = false;

  /* Currency: Indian Rupee */
  const $m = v => '₹' + Number(v || 0).toLocaleString('en-IN');
  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const PCOLS = { lobby: '#1E90FF', spin: '#1E90FF', betting: '#E6B800', answering: '#1E90FF', result: '#1E90FF', reveal: '#E6B800' };

  // FIREBASE
  GREF.on('value', snap => {
    const d = snap.val();
    if (!d) return;
    if (prevVer !== null && d.version !== prevVer) {
      localStorage.removeItem('LAS_SPUN_' + DID);
      wRot = 0;
      lastResTs = 0;
      winShown = false;
      document.getElementById('btn-spin').disabled = false;
      document.getElementById('btn-spin').style.display = '';
      document.getElementById('spun-msg').style.display = 'none';
      document.getElementById('spin-msg').textContent = 'Press SPIN to claim your team!';
      document.getElementById('wcanvas').style.transform = 'rotate(0deg)';
    }
    prevVer = d.version;
    ST = d;
    render(ST);
  });

  // EFFECTS
  function flash(t) {
    const e = document.getElementById('flash');
    e.className = t + ' on';
    setTimeout(() => e.classList.remove('on'), 200);
  }

  function confetti(n) {
    const cols = ['#F5C542', '#1E90FF', '#3FA9F5', '#00BFFF', '#E6B800'];
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        const el = document.createElement('div');
        el.className = 'cfp';
        el.style.cssText = `left:${Math.random() * innerWidth}px;background:${cols[Math.floor(Math.random() * cols.length)]};width:${5 + Math.random() * 8}px;height:${8 + Math.random() * 12}px;--dx:${(Math.random() - .5) * 320}px;animation-duration:${2 + Math.random() * 2}s;animation-delay:${Math.random() * .4}s`;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 5000);
      }, i * 10);
    }
  }

  function fireworks() {
    const cols = ['#F5C542', '#1E90FF', '#3FA9F5', '#00BFFF'];
    for (let i = 0; i < 60; i++) {
      setTimeout(() => {
        const el = document.createElement('div');
        el.className = 'fwk';
        el.style.cssText = `left:${Math.random() * innerWidth}px;top:${Math.random() * innerHeight * .7}px;background:${cols[Math.floor(Math.random() * cols.length)]};width:${3 + Math.random() * 6}px;height:${3 + Math.random() * 6}px;--fx:${(Math.random() - .5) * 220}px;--fy:${(Math.random() - .5) * 220}px`;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 1000);
      }, i * 55);
    }
  }

  // ANN
  let annT = null;
  function showAnn(txt) {
    if (!txt) return;
    const el = document.getElementById('ann');
    el.textContent = txt;
    el.classList.add('show');
    clearTimeout(annT);
    annT = setTimeout(() => el.classList.remove('show'), 5500);
  }

  // SCREEN
  function showScreen(id) {
    if (curScreen === id) return;
    document.getElementById(curScreen)?.classList.remove('active');
    document.getElementById(id)?.classList.add('active');
    curScreen = id;
  }

  // PHASE BAR
  function setPhasebar(phase) {
    const c = PCOLS[phase] || '#1E90FF';
    document.getElementById('phasebar').style.background = c;
  }

  // MAIN RENDER
  function render(st) {
    setPhasebar(st.phase);
    if (st.announcement) showAnn(st.announcement);
    if (st.phase === 'lobby') {
      showScreen('intro-screen');
      if (st.teams && st.teams.length) document.getElementById('wait-msg').style.display = 'block';
      return;
    }
    if (st.phase === 'spin') {
      showScreen('spin-screen');
      renderSpin(st);
      return;
    }
    if (['betting', 'answering', 'result'].includes(st.phase)) {
      showScreen('game-screen');
      renderGame(st);
      return;
    }
    if (st.phase === 'reveal') {
      showScreen('winner-screen');
      renderWinner(st);
      return;
    }
  }

  // GAME
  function renderGame(st) {
    const phase = st.phase, qs = Array.isArray(st.questions) ? st.questions : [], qi = st.currentQuestionIndex, q = qi >= 0 && qs[qi] ? qs[qi] : null;
    if (st.announcement) document.getElementById('g-ann').textContent = st.announcement;
    document.getElementById('g-round').textContent = 'ROUND ' + (st.round || 1);
    const bpb = document.getElementById('betting-phase-banner');
    if (bpb) bpb.classList.toggle('show', phase === 'betting');
    renderTimer(st);
    const banner = document.getElementById('act-banner'), aname = document.getElementById('act-name'), ast = document.getElementById('act-st');
    if (st.activeTeam) {
      banner.classList.add('glow');
      aname.textContent = st.activeTeam;
      aname.style.color = 'var(--blue)';
      ast.textContent = phase === 'answering' ? '⚡ Answering' : '📊 Result';
      ast.style.color = phase === 'answering' ? 'var(--blue)' : 'var(--gold-deep)';
    } else {
      banner.classList.remove('glow');
      aname.textContent = '—';
      aname.style.color = 'var(--black)';
      ast.textContent = phase === 'betting' ? '🔓 Betting Open' : 'Waiting';
      ast.style.color = 'var(--blue)';
    }
    const qcard = document.getElementById('qcard');
    qcard.className = 'qcard ph-' + phase;
    if (q) {
      document.getElementById('q-num').textContent = 'QUESTION ' + (qi + 1) + ' OF ' + qs.length;
      document.getElementById('q-text').textContent = q.text;
      const optsArea = document.getElementById('q-opts-area');
      if (phase === 'betting') {
        optsArea.innerHTML = `<div class="opts-locked"><div class="lock-icon">🔒</div><div class="lock-txt">Options Locked</div><div class="lock-sub">Place your bet · Options revealed when betting closes</div></div>`;
      } else {
        optsArea.innerHTML = `<div class="opts-grid">${q.options.map((o, i) => {
          let cl = 'qopt';
          if (phase === 'result' && st.lastResult) {
            if (i === q.correct) cl += ' cr';
            else if (i === st.selectedAnswer && i !== q.correct) cl += ' wr';
          }
          return `<div class="${cl}" style="animation-delay:${i * .07}s"><span class="oltr">${'ABCD'[i]}</span>${esc(o)}</div>`;
        }).join('')}</div>`;
      }
    } else {
      document.getElementById('q-num').textContent = 'WAITING FOR QUESTION';
      document.getElementById('q-text').textContent = 'Admin is selecting a question...';
      document.getElementById('q-opts-area').innerHTML = '';
    }
    document.getElementById('g-bets').innerHTML = (st.teams || []).map(t => {
      const b = st.bets && st.bets[t.name];
      return `<div class="betr ${b ? 'hb' : ''}"><span>${esc(t.name)}</span>${b ? `<span class="bamt">${$m(b)}</span>` : `<span style="color:var(--gray-mid);font-size:11px">—</span>`}</div>`;
    }).join('');
    const sorted = [...(st.teams || [])].sort((a, b) => b.money - a.money);
    document.getElementById('g-lb').innerHTML = sorted.map((t, i) => `<div class="lbr ${st.activeTeam === t.name ? 'at' : ''}"><span style="font-family:'DM Mono',monospace;font-size:11px;color:var(--gray-mid);min-width:24px">${i === 0 ? '🥇' : '#' + (i + 1)}</span><div style="flex:1"><div style="font-weight:700;font-size:13px">${esc(t.name)}</div><div style="font-size:9px;color:var(--gray-mid)">W:${t.wins || 0} L:${t.losses || 0}</div></div><span style="font-family:'DM Mono',monospace;font-size:12px;color:${i === 0 ? 'var(--gold-deep)' : 'var(--blue)'};font-weight:500">${$m(t.money)}</span></div>`).join('');
    if (st.lastResult && st.lastResult.timestamp && st.lastResult.timestamp !== lastResTs) {
      lastResTs = st.lastResult.timestamp;
      flash(st.lastResult.correct ? 'g' : 'r');
      showResultOverlay(st.lastResult);
      if (st.lastResult.correct) confetti(120); else fireworks();
    }
  }

  function renderTimer(st) {
    const el = document.getElementById('g-timer'), es = document.getElementById('g-tstatus');
    if (!el) return;
    let rem = st.timerRemaining || 0;
    if (st.timerRunning && st.timerStartedAt) rem = Math.max(0, (st.timerRemaining || 0) - (Date.now() - st.timerStartedAt) / 1000);
    const s = Math.ceil(rem);
    el.textContent = s > 0 ? String(s).padStart(2, '0') : '00';
    el.className = 't-num' + (s <= 3 && s > 0 ? ' dang' : s <= 5 && s > 0 ? ' warn' : '');
    if (es) es.textContent = st.timerRunning ? '● Running' : '■ Stopped';
    if (es) es.style.color = st.timerRunning ? 'var(--blue)' : 'var(--gray-mid)';
  }

  function showResultOverlay(res) {
    const ov = document.getElementById('result-ov');
    document.getElementById('ro-icon').textContent = res.correct ? '✅' : '❌';
    document.getElementById('ro-verdict').textContent = res.correct ? 'CORRECT!' : 'WRONG!';
    document.getElementById('ro-verdict').style.color = res.correct ? '#16a34a' : '#dc2626';
    document.getElementById('ro-money').textContent = (res.correct ? '+' : '-') + $m(res.betAmount);
    document.getElementById('ro-money').style.color = res.correct ? '#16a34a' : '#dc2626';
    document.getElementById('ro-team').textContent = res.teamName + (res.timeout ? " — TIME'S UP" : '');
    ov.classList.add('show');
    setTimeout(() => ov.classList.remove('show'), 4000);
  }

  function renderWinner(st) {
    if (!st.winner) return;
    document.getElementById('w-name').textContent = st.winner.name.toUpperCase();
    document.getElementById('w-money').textContent = $m(st.winner.money);
    if (!winShown) {
      winShown = true;
      confetti(250);
      fireworks();
    }
  }

  setInterval(() => {
    if (ST && (ST.phase === 'betting' || ST.phase === 'answering' || ST.phase === 'result')) renderTimer(ST);
  }, 350);

  // BUTTONS
  document.getElementById('btn-join').addEventListener('click', () => {
    const p = ST.phase;
    if (p === 'spin') {
      showScreen('spin-screen');
      renderSpin(ST);
    }
    else if (['betting', 'answering', 'result'].includes(p)) {
      showScreen('game-screen');
      renderGame(ST);
    }
    else document.getElementById('wait-msg').style.display = 'block';
  });

  document.getElementById('btn-spin').addEventListener('click', doSpin);

  // SPIN
  function renderSpin(st) {
    drawWheel(st.teams || []);
    const spun = localStorage.getItem('LAS_SPUN_' + DID);
    if (spun) {
      document.getElementById('btn-spin').style.display = 'none';
      document.getElementById('spun-msg').style.display = 'block';
      document.getElementById('spin-msg').innerHTML = `<span style="color:var(--gold-deep)">✅ YOU ARE: ${spun.toUpperCase()}</span>`;
    }
  }

  function drawWheel(teams) {
    const c = document.getElementById('wcanvas');
    if (!c) return;
    const ctx = c.getContext('2d'), W = c.width, cx = W / 2, r = W / 2 - 14;
    ctx.clearRect(0, 0, W, W);
    if (!teams.length) {
      ctx.fillStyle = 'rgba(30,144,255,.08)';
      ctx.beginPath();
      ctx.arc(cx, cx, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'var(--gray-mid)';
      ctx.font = 'bold 14px Plus Jakarta Sans,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NO TEAMS', cx, cx);
      return;
    }
    const sa = Math.PI * 2 / teams.length;
    const cols = ['#1E90FF', '#3FA9F5', '#00BFFF', '#F5C542', '#4DB8FF', '#E6B800', '#7EC8F7', '#B8DFF7', '#0A7AC7', '#2AA0E0'];
    teams.forEach((t, i) => {
      const a = i * sa - Math.PI / 2, b = a + sa;
      ctx.beginPath(); ctx.moveTo(cx, cx); ctx.arc(cx, cx, r, a, b); ctx.closePath();
      ctx.fillStyle = cols[i % cols.length]; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save(); ctx.translate(cx, cx); ctx.rotate(a + sa / 2);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.font = `bold ${Math.min(13, 160 / teams.length)}px Plus Jakarta Sans,sans-serif`;
      ctx.fillText(t.name.length > 10 ? t.name.substr(0, 9) + '…' : t.name, r - 12, 5); ctx.restore();
    });
    ctx.beginPath(); ctx.arc(cx, cx, 24, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.strokeStyle = 'var(--blue)'; ctx.lineWidth = 2.5; ctx.stroke();
  }

  function doSpin() {
    if (ST.phase !== 'spin') {
      document.getElementById('spin-msg').textContent = '⚠ Spin phase not active yet.';
      return;
    }
    const spun = localStorage.getItem('LAS_SPUN_' + DID);
    if (spun) {
      document.getElementById('spin-msg').innerHTML = '<span style="color:var(--gold-deep)">✅ Already assigned: ' + spun + '</span>';
      return;
    }
    const asgd = ST.assignedDevices || [];
    if (asgd.find(d => d.deviceId === DID)) {
      document.getElementById('spin-msg').textContent = '⚠ This device is already assigned.';
      return;
    }
    const taken = asgd.map(d => d.teamName), avail = (ST.teams || []).filter(t => !taken.includes(t.name));
    if (!avail.length) {
      document.getElementById('spin-msg').textContent = '⚠ All teams are taken!';
      return;
    }
    const btn = document.getElementById('btn-spin');
    btn.disabled = true;
    const picked = avail[Math.floor(Math.random() * avail.length)];
    const idx = (ST.teams || []).findIndex(t => t.name === picked.name);
    const segDeg = 360 / (ST.teams || []).length;
    const target = 360 - (idx * segDeg + segDeg / 2);
    wRot = wRot + 1800 + Math.floor(Math.random() * 360) + target;
    document.getElementById('wcanvas').style.transform = `rotate(${wRot}deg)`;
    document.getElementById('spin-msg').textContent = '🎰 Spinning...';
    setTimeout(() => {
      const newDevices = [...asgd, { deviceId: DID, teamName: picked.name }];
      GREF.update({ assignedDevices: newDevices });
      localStorage.setItem('LAS_SPUN_' + DID, picked.name);
      document.getElementById('spin-msg').innerHTML = `<span style="color:var(--gold-deep);font-size:17px">🏆 YOU ARE: ${picked.name.toUpperCase()}</span>`;
      btn.style.display = 'none';
      document.getElementById('spun-msg').style.display = 'block';
      setTimeout(() => location.href = 'team.html?team=' + encodeURIComponent(picked.name), 2800);
    }, 5600);
  }
});
