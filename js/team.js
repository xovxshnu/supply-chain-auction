document.addEventListener('DOMContentLoaded', function () {
    firebase.initializeApp({
        apiKey: "AIzaSyCSyzYtCd-uiolBucZnncuIWpnE5mPG9Cs",
        authDomain: "logistics-auction-show.firebaseapp.com",
        databaseURL: "https://logistics-auction-show-default-rtdb.asia-southeast1.firebasedatabase.app",
        projectId: "logistics-auction-show",
        storageBucket: "logistics-auction-show.firebasestorage.app",
        messagingSenderId: "596983567254",
        appId: "1:596983567254:web:91f5b863db7464886503b7"
    });
    const DB = firebase.database(), GREF = DB.ref('gameState');

    // ── TEAM IDENTITY ──────────────────────────────
    const params = new URLSearchParams(location.search);
    let myName = params.get('team') || localStorage.getItem('LAS_TEAM') || '';
    if (myName) localStorage.setItem('LAS_TEAM', myName);
    else {
        document.getElementById('main-content').innerHTML = '<div class="waiting-card"><div class="waiting-icon">⚠️</div><div class="waiting-txt">No Team Assigned</div><div style="font-size:14px;font-weight:500;color:var(--gray-mid)">Please spin</div><a href="index.html" style="font-size:12px;font-weight:700;color:var(--blue);letter-spacing:1px;text-decoration:none">← Back to Spin</a></div>';
        document.getElementById('team-name').textContent = 'NO TEAM';
    }

    const TEAM_COLORS = ['#1E90FF', '#E6B800', '#3FA9F5', '#00BFFF', '#1A7DE8', '#F5C542', '#4DB8FF', '#0A7AC7', '#2AA0E0', '#6BBFE0'];
    /* Currency: Indian Rupee */
    const $m = v => '₹' + Number(v || 0).toLocaleString('en-IN');
    const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const PCOLS = { lobby: '#1E90FF', spin: '#1E90FF', betting: '#E6B800', answering: '#1E90FF', result: '#1E90FF', reveal: '#E6B800' };

    let ST = {}, prevVer = null, hasBet = false, hasAns = false, myBet = 0, lastResTs = 0, prevMoney = null, prevPhase = null;

    // ── EFFECTS ────────────────────────────────────
    function flash(t) { const e = document.getElementById('flash'); e.className = t + ' on'; setTimeout(() => e.classList.remove('on'), 200); }
    function moneyPop(amount, correct) {
        const pop = document.createElement('div'); pop.className = 'mpop';
        const hdr = document.getElementById('team-money').getBoundingClientRect();
        pop.style.cssText = `left:${hdr.left}px;top:${hdr.top}px;color:${correct ? 'var(--green)' : 'var(--red)'}`;
        pop.textContent = (correct ? '+' : '-') + $m(amount);
        document.body.appendChild(pop); setTimeout(() => pop.remove(), 2100);
    }
    // ── ANN ────────────────────────────────────────
    let annT = null;
    function showAnn(txt) {
        if (!txt) return;
        const el = document.getElementById('ann');
        el.textContent = txt; el.classList.add('show');
        clearTimeout(annT); annT = setTimeout(() => el.classList.remove('show'), 5500);
        // Show broadcast popup overlay if available
        if (window._showBroadcastModal) window._showBroadcastModal(txt);
    }
    // ── PHASE BAR ──────────────────────────────────
    function setPhasebar(p) { const c = PCOLS[p] || '#1E90FF'; document.getElementById('phasebar').style.background = c; }
    // ── PHASE INDICATOR ────────────────────────────
    const PINFO = {
        lobby: { l: 'LOBBY', c: '#1E90FF', s: 'Waiting for show to start' },
        spin: { l: 'TEAM SPIN', c: '#1E90FF', s: 'Spin the wheel to join' },
        betting: { l: 'BETTING OPEN', c: '#E6B800', s: 'Place your bet now!' },
        answering: { l: 'ANSWERING', c: '#1E90FF', s: 'Active team is answering' },
        result: { l: 'RESULT', c: '#1E90FF', s: 'Round complete' },
        reveal: { l: 'CHAMPION', c: '#E6B800', s: 'Game over!' }
    };
    function updatePhaseInd(st) {
        const p = st.phase; const { l, c, s } = PINFO[p] || { l: p.toUpperCase(), c: '#1E90FF', s: '' };
        document.getElementById('ph-dot').style.background = c;
        document.getElementById('ph-lbl').textContent = l; document.getElementById('ph-lbl').style.color = c;
        const psub = p === 'answering' && st.activeTeam === myName ? '⚡ YOUR TURN!' : p === 'betting' ? 'Read question → Place bet' : s;
        document.getElementById('ph-sub').textContent = psub;
        const ind = document.getElementById('phase-ind');
        ind.style.background = c + '18'; ind.style.borderColor = c + '30';
    }
    // ── TIMER ─────────────────────────────────────
    function renderTimer(st) {
        const el = document.getElementById('t-num'), es = document.getElementById('t-status'); if (!el) return;
        let rem = st.timerRemaining || 0;
        if (st.timerRunning && st.timerStartedAt) rem = Math.max(0, (st.timerRemaining || 0) - (Date.now() - st.timerStartedAt) / 1000);
        const s = Math.ceil(rem);
        el.textContent = s > 0 ? String(s).padStart(2, '0') : '00';
        el.className = 't-num' + (s <= 3 && s > 0 ? ' dang' : s <= 5 && s > 0 ? ' warn' : '');
        if (es) { es.textContent = st.timerRunning ? '● Running' : '■ Stopped'; es.style.color = st.timerRunning ? 'var(--blue)' : 'var(--gray-mid)'; }
        const tp = document.querySelector('.timer-panel');
        if (tp) { if (s <= 5 && s > 0) { tp.style.borderColor = 'rgba(239,68,68,.35)'; } else { tp.style.borderColor = 'var(--gray-border)'; } }
    }
    // ── FIREBASE ───────────────────────────────────
    GREF.on('value', snap => {
        const d = snap.val(); if (!d) return;

        // ── RESET DETECTION ─────────────────────────
        if (prevVer !== null && d.version !== prevVer) {
            hasBet = false; hasAns = false; myBet = 0; lastResTs = 0; prevMoney = null;
            const teams = Array.isArray(d.teams) ? d.teams : [];
            const DID = localStorage.getItem('LAS_DID') || '';
            const stillAssigned = teams.some(t => t.deviceId === DID && t.name === myName);
            if (!stillAssigned && d.phase !== 'lobby') {
                localStorage.removeItem('LAS_TEAM');
                if (d.phase === 'spin') { location.href = 'index.html'; return; }
                myName = '';
                document.getElementById('team-name').textContent = 'RESET';
                document.getElementById('team-money').textContent = '$—';
            }
        }
        prevVer = d.version;

        if (prevPhase && prevPhase !== 'betting' && d.phase === 'betting') { hasBet = false; hasAns = false; myBet = 0; }
        if (d.phase === 'result' && prevPhase === 'answering') { hasAns = false; }
        prevPhase = d.phase;
        ST = d;
        renderAll(ST);
    });

    function renderAll(st) {
        if (st.announcement) showAnn(st.announcement);
        setPhasebar(st.phase);
        updatePhaseInd(st);
        // Toggle betting overlay banner
        const bettingOv = document.getElementById('betting-overlay');
        if (bettingOv) { bettingOv.classList.toggle('active', st.phase === 'betting'); }
        // Find my team
        const teams = Array.isArray(st.teams) ? st.teams : [];
        const myIdx = teams.findIndex(t => t.name === myName);
        const myTeam = myIdx >= 0 ? teams[myIdx] : null;
        const tc = TEAM_COLORS[myIdx >= 0 ? myIdx % TEAM_COLORS.length : 0];
        // Update header + spotlight if active team
        const hdr = document.querySelector('.hdr');
        if (hdr) { hdr.classList.toggle('active-spotlight', st.phase === 'answering' && st.activeTeam === myName); }
        if (myTeam) {
            document.getElementById('team-name').textContent = myTeam.name.toUpperCase();
            document.getElementById('team-name').style.color = tc;
            if (prevMoney !== null && myTeam.money !== prevMoney) {
                const diff = myTeam.money - prevMoney;
                moneyPop(Math.abs(diff), diff > 0);
                flash(diff > 0 ? 'g' : 'r');
            }
            prevMoney = myTeam.money;
            document.getElementById('team-money').textContent = $m(myTeam.money);
            document.getElementById('team-stats').textContent = 'W: ' + (myTeam.wins || 0) + ' · L: ' + (myTeam.losses || 0);
        }
        renderTimer(st);
        renderMain(st, myTeam, tc);
    }

    function renderMain(st, myTeam, tc) {
        const phase = st.phase;
        const mc = document.getElementById('main-content');
        const isActive = st.activeTeam === myName;
        const myBetAmt = (st.bets && st.bets[myName]) ? parseInt(st.bets[myName]) : 0;

        if (phase === 'lobby' || phase === 'spin') {
            mc.innerHTML = `
      <div class="waiting-card">
        <div class="waiting-icon">📡</div>
        <div class="waiting-txt">Show Starting Soon</div>
        <div style="font-size:14px;font-weight:500;color:var(--gray-mid)">Admin is setting up the game</div>
      </div>`;
            return;
        }

        if (phase === 'reveal') {
            const w = st.winner;
            mc.innerHTML = `
      <div id="winner-panel">
        <div class="w-trophy">🏆</div>
        <div style="font-size:10px;font-weight:700;letter-spacing:4px;color:var(--blue);text-transform:uppercase">Champion</div>
        <div style="font-size:clamp(36px,9vw,64px);font-weight:800;color:var(--black);letter-spacing:-1px">${esc(w ? w.name.toUpperCase() : 'WINNER')}</div>
        <div style="font-family:'DM Mono',monospace;font-size:28px;color:var(--gold-deep)">${w ? $m(w.money) : ''}</div>
        ${w && w.name === myName ? '<div style="font-size:28px;font-weight:800;color:var(--blue);margin-top:8px">🎉 That\'s You!</div>' : ''}
      </div>`;
            return;
        }

        if (phase === 'betting') {
            renderBettingPhase(st, myTeam, tc, myBetAmt);
            return;
        }

        renderQuestionPhase(st, myTeam, tc, isActive, myBetAmt);
    }

    function renderBettingPhase(st, myTeam, tc, myBetAmt) {
        const mc = document.getElementById('main-content');
        const bal = myTeam ? myTeam.money : 10000;
        let html = '';

        html += `
    <div class="q-card ph-betting" style="text-align:center;padding:28px 20px">
      <div style="font-size:38px;margin-bottom:10px">💰</div>
      <div style="font-size:13px;font-weight:800;letter-spacing:3px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:6px">Betting In Progress</div>
      <div style="font-size:14px;font-weight:500;color:var(--gray-mid)">Place your bet below.<br>Question reveals after betting closes.</div>
    </div>`;

        if (hasBet || myBetAmt > 0) {
            html += `
      <div class="bet-panel">
        <div class="bet-submitted">
          <span style="font-size:28px">✅</span>
          <div>
            <div style="font-size:12px;font-weight:700;letter-spacing:1px;color:var(--green);text-transform:uppercase">Bet Placed!</div>
            <div style="font-family:'DM Mono',monospace;font-weight:500;font-size:22px;color:var(--gold-deep)">${$m(myBetAmt)}</div>
            <div style="font-size:13px;font-weight:500;color:var(--gray-mid)">Waiting for admin to close betting...</div>
          </div>
        </div>
      </div>`;
        } else {
            html += `
      <div class="bet-panel">
        <div class="bet-ttl">💰 Place Your Bet — Balance: ${$m(bal)}</div>
        <div class="bet-presets" id="bet-presets">
          <div class="bet-preset" data-pct="0.1">10%</div>
          <div class="bet-preset" data-pct="0.25">25%</div>
          <div class="bet-preset" data-pct="0.5">50%</div>
          <div class="bet-preset" data-pct="0.75">75%</div>
          <div class="bet-preset" data-pct="1">ALL IN</div>
          <div class="bet-preset" data-fixed="500">₹500</div>
        </div>
        <div class="bet-input-row">
          <input class="bet-input" type="number" id="bet-val"
            placeholder="${Math.floor(bal * 0.25)}" min="1" max="${bal}">
        </div>
        <div class="bet-err" id="bet-err"></div>
        <button class="btn btn-gold btn-full" id="btn-bet">💰 Place Bet</button>
      </div>`;
        }

        mc.innerHTML = html;

        if (!hasBet && !myBetAmt) {
            document.querySelectorAll('.bet-preset').forEach(p => {
                p.addEventListener('click', () => {
                    document.querySelectorAll('.bet-preset').forEach(x => x.classList.remove('on'));
                    p.classList.add('on');
                    const pct = parseFloat(p.dataset.pct);
                    const fixed = parseInt(p.dataset.fixed);
                    const val = !isNaN(pct) ? Math.floor(bal * pct) : (!isNaN(fixed) ? Math.min(fixed, bal) : 0);
                    const inp = document.getElementById('bet-val');
                    if (inp) inp.value = val;
                });
            });

            const btnBet = document.getElementById('btn-bet');
            if (btnBet) {
                btnBet.addEventListener('click', () => {
                    const inp = document.getElementById('bet-val');
                    if (!inp) return;
                    const v = parseInt(inp.value);
                    const err = document.getElementById('bet-err');
                    if (isNaN(v) || v < 1) { err.textContent = 'Enter a valid amount!'; return; }
                    if (v > bal) { err.textContent = 'Bet exceeds your balance!'; return; }
                    if (!myName) { err.textContent = 'No team assigned!'; return; }
                    const newBets = Object.assign({}, ST.bets || {});
                    newBets[myName] = v;
                    GREF.update({ bets: newBets });
                    hasBet = true; myBet = v;
                    btnBet.disabled = true;
                    if (err) err.textContent = '';
                    renderBettingPhase(ST, myTeam, tc, v);
                });
            }
        }
    }

    function renderQuestionPhase(st, myTeam, tc, isActive, myBetAmt) {
        const phase = st.phase;
        const mc = document.getElementById('main-content');
        const qs = Array.isArray(st.questions) ? st.questions : [];
        const qi = st.currentQuestionIndex;
        const q = (qi >= 0 && qs[qi]) ? qs[qi] : null;
        let html = '';

        html += `<div class="q-card ph-${phase}">`;
        if (q) {
            html += `<div class="q-num">Question ${qi + 1}</div>`;
            html += `<div class="q-text">${esc(q.text)}</div>`;
            html += `<div class="opts-list">`;
            q.options.forEach((o, i) => {
                let cl = 'qopt';
                if (phase === 'result') {
                    if (i === q.correct) cl += ' cr';
                    else if (i === st.selectedAnswer && i !== q.correct) cl += ' wr';
                } else if (phase === 'answering' && st.selectedAnswer === i) {
                    cl += ' sel';
                }
                const disabled = (!isActive || hasAns || phase !== 'answering') ? 'disabled' : '';
                html += `<button class="${cl}" data-ans="${i}" ${disabled}
        style="animation-delay:${i * 0.06}s">
        <span class="oltr">${'ABCD'[i]}</span>${esc(o)}
      </button>`;
            });
            html += `</div>`;
        } else {
            html += `<div class="q-num">Waiting</div>
             <div class="q-text" style="color:var(--gray-mid)">Admin is selecting a question...</div>`;
        }
        html += `</div>`;

        if (phase === 'answering') {
            if (hasAns || (st.selectedAnswer !== null && st.selectedAnswer !== undefined)) {
                const ltr = (st.selectedAnswer !== null && st.selectedAnswer !== undefined)
                    ? 'ABCD'[st.selectedAnswer] : '?';
                html += `
        <div class="ans-panel">
          <div class="ans-ttl">Answer Submitted</div>
          <div class="bet-submitted">
            <span style="font-size:24px">📝</span>
            <div>
              <div style="font-size:12px;font-weight:700;letter-spacing:1px;color:var(--blue);text-transform:uppercase">Submitted [${ltr}]</div>
              <div style="font-size:14px;font-weight:500;color:var(--gray-mid);margin-top:4px">Waiting for admin to judge...</div>
            </div>
          </div>
        </div>`;
            } else if (isActive) {
                html += `
        <div class="ans-panel">
          <div class="ans-ttl">⚡ Your Turn — Select an Answer Above</div>
          <div style="font-size:14px;font-weight:500;color:var(--gray-mid);padding:8px 0">
            Tap an option to submit. You can only answer once.
          </div>
        </div>`;
            } else {
                html += `
        <div class="ans-panel">
          <div class="locked-msg">
            <div class="icon">🔒</div>
            <div style="font-size:11px;font-weight:700;letter-spacing:2px;color:var(--gray-mid);text-transform:uppercase">
              ${st.activeTeam ? esc(st.activeTeam) + ' is Answering' : 'Waiting for Active Team'}
            </div>
          </div>
        </div>`;
            }
        }

        if (phase === 'result' && st.lastResult) {
            const res = st.lastResult;
            const isMe = res.teamName === myName;
            const correct = res.correct;
            if (isMe) {
                html += `
        <div class="result-banner ${correct ? 'win' : 'lose'}">
          <div class="result-verdict" style="color:${correct ? 'var(--green)' : 'var(--red)'}">
            ${correct ? '✅ Correct!' : '❌ Wrong!'}
          </div>
          <div class="result-money" style="color:${correct ? 'var(--green)' : 'var(--red)'}">
            ${correct ? '+' : '-'}${$m(res.betAmount)}
          </div>
          <div style="font-size:14px;font-weight:500;color:var(--gray-mid);margin-top:8px">
            ${res.timeout ? 'Time ran out!' : correct ? 'Great answer!' : 'Better luck next round!'}
          </div>
        </div>`;
            } else {
                html += `
        <div class="result-banner ${correct ? 'win' : 'lose'}" style="opacity:.7">
          <div style="font-size:13px;font-weight:700;letter-spacing:1px;color:var(--gray-mid);text-transform:uppercase">
            ${esc(res.teamName)} ${correct ? 'Correct ✅' : 'Wrong ❌'}
          </div>
          <div style="font-family:'DM Mono',monospace;font-size:22px;font-weight:500;color:${correct ? 'var(--green)' : 'var(--red)'};">
            ${correct ? '+' : '-'}${$m(res.betAmount)}
          </div>
        </div>`;
            }
        }

        mc.innerHTML = html;

        if (phase === 'answering' && isActive && !hasAns) {
            document.querySelectorAll('[data-ans]').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (hasAns) return;
                    const idx = parseInt(btn.dataset.ans);
                    GREF.update({ selectedAnswer: idx });
                    hasAns = true;
                    document.querySelectorAll('[data-ans]').forEach(b => {
                        b.disabled = true;
                        b.classList.remove('sel');
                    });
                    btn.classList.add('sel');
                    renderQuestionPhase(ST, myTeam, tc, isActive, myBetAmt);
                });
            });
        }
    }

    // ── LIVE TIMER INTERVAL ──────────────────────────
    setInterval(() => { if (ST && ST.timerRunning) renderTimer(ST); }, 350);

    // ═══════════════════════════════════════════════
    // BROADCAST POPUP OVERLAY — shows admin messages as large modal
    // ═══════════════════════════════════════════════
    (function () {
        const modal = document.createElement('div');
        modal.id = 'broadcast-modal';
        modal.style.cssText = `
    display:none; position:fixed; inset:0; z-index:9500;
    background:rgba(20,40,80,0.72); backdrop-filter:blur(12px);
    -webkit-backdrop-filter:blur(12px);
    align-items:center; justify-content:center;
    animation:bcfadein .35s ease both;
  `;
        modal.innerHTML = `
    <div id="broadcast-box" style="
      background:#fff; border-radius:16px; padding:40px 36px;
      max-width:min(520px,88vw); text-align:center;
      box-shadow:0 16px 56px rgba(10,30,80,.28);
      border-top:5px solid var(--gold);
      animation:bcpopin .4s cubic-bezier(.22,1,.36,1) both;
    ">
      <div style="font-size:11px;font-weight:700;letter-spacing:4px;color:var(--gold-deep);text-transform:uppercase;margin-bottom:18px;">📢 ANNOUNCEMENT</div>
      <div id="broadcast-text" style="font-size:clamp(20px,5vw,30px);font-weight:800;color:var(--black);line-height:1.4;letter-spacing:-.3px;"></div>
      <div style="margin-top:22px;font-size:11px;color:var(--gray-mid);font-weight:600;letter-spacing:1px;">Auto-closing in <span id="bc-countdown">5</span>s</div>
    </div>
  `;
        document.body.appendChild(modal);

        const sty = document.createElement('style');
        sty.textContent = `
    @keyframes bcfadein{from{opacity:0}to{opacity:1}}
    @keyframes bcpopin{from{opacity:0;transform:scale(.85) translateY(24px)}to{opacity:1;transform:scale(1) translateY(0)}}
    @keyframes bcfadeout{to{opacity:0;transform:scale(.92)}}
  `;
        document.head.appendChild(sty);

        let bcTimer = null, bcCountdown = null, lastAnn = '';

        window._showBroadcastModal = function (msg) {
            if (!msg || msg === lastAnn) return;
            lastAnn = msg;
            clearTimeout(bcTimer); clearInterval(bcCountdown);
            document.getElementById('broadcast-text').textContent = msg;
            let secs = 5;
            document.getElementById('bc-countdown').textContent = secs;
            modal.style.display = 'flex';
            bcCountdown = setInterval(() => {
                secs--;
                const el = document.getElementById('bc-countdown');
                if (el) el.textContent = secs;
                if (secs <= 0) { clearInterval(bcCountdown); }
            }, 1000);
            bcTimer = setTimeout(() => {
                modal.style.animation = 'bcfadeout .3s ease both forwards';
                setTimeout(() => { modal.style.display = 'none'; modal.style.animation = 'bcfadein .35s ease both'; }, 320);
            }, 5500);
        };

        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                clearTimeout(bcTimer); clearInterval(bcCountdown);
                modal.style.display = 'none';
            }
        });
    })();

    // ═══════════════════════════════════════════════
    // NAVIGATION VIOLATION DETECTION
    // ═══════════════════════════════════════
    (function () {
        let violationCooldown = false;

        const warnDiv = document.createElement('div');
        warnDiv.id = 'nav-warn';
        warnDiv.style.cssText = `
    display:none; position:fixed; top:60px; left:50%; transform:translateX(-50%);
    z-mail:9600; background:#dc2626; color:#fff;
    padding:12px 24px; border-radius:10px; font-size:14px; font-weight:700;
    box-shadow:0 4px 20px rgba(220,38,38,.5); letter-spacing:.5px;
    text-align:center; max-width:90vw;
  `;
        warnDiv.textContent = '⚠️ Navigation Violation Detected! Stay on this page during the game.';
        document.body.appendChild(warnDiv);
        let warnTimer = null;

        function showTeamWarning() {
            warnDiv.style.display = 'block';
            clearTimeout(warnTimer);
            warnTimer = setTimeout(() => { warnDiv.style.display = 'none'; }, 5000);
        }

        function isRestrictedPhase() {
            return ST && (ST.phase === 'betting' || ST.phase === 'answering');
        }

        function reportViolation() {
            if (!myName || !isRestrictedPhase()) return;
            if (violationCooldown) return;
            violationCooldown = true;
            setTimeout(() => { violationCooldown = false; }, 8000);

            const violRef = DB.ref('gameState/violations/' + myName.replace(/[.#$[\]]/g, '_'));
            violRef.set({
                teamName: myName,
                time: new Date().toISOString(),
                phase: ST.phase,
                timestamp: Date.now(),
                message: 'Navigation Violation Detected'
            });

            showTeamWarning();
        }

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) reportViolation();
        });

        window.addEventListener('blur', () => {
            reportViolation();
        });

        window.addEventListener('beforeunload', (e) => {
            if (isRestrictedPhase()) {
                e.preventDefault();
                e.returnValue = 'You are in the middle of a game. Are you sure you want to leave?';
                reportViolation();
            }
        });
    })();
});
