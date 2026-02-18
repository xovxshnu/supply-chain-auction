var DB, GREF, ST, adminReady = false, _autoJudged = false, editTeams = [];
var DEFAULT_Q = [
    { id: 'q1', text: 'What does ETA stand for in logistics?', options: ['Estimated Time of Arrival', 'Electronic Tracking Agent', 'Express Transport Authorization', 'Enhanced Transit Algorithm'], correct: 0 },
    { id: 'q2', text: 'Which Incoterm means seller bears all risk until buyer destination?', options: ['FOB Origin', 'CIF', 'EXW', 'DDP'], correct: 3 },
    { id: 'q3', text: 'What is a cross-dock operation?', options: ['Loading cargo across borders', 'Transfer inbound to outbound without storage', 'A shared dock between warehouses', 'Overnight freight handling'], correct: 1 },
    { id: 'q4', text: 'What does 3PL stand for?', options: ['Third-Party Logistics', 'Three-Point Loading', 'Triple Parcel Layer', 'Tri-Phase Logistics'], correct: 0 },
    { id: 'q5', text: 'Which technology uses radio waves to track inventory?', options: ['GPS', 'NFC', 'RFID', 'Barcode'], correct: 2 },
    { id: 'q6', text: 'Which inventory method assumes first item received is first sold?', options: ['LIFO', 'FIFO', 'JIT', 'ABC Analysis'], correct: 1 },
    { id: 'q7', text: 'What document is required for international ocean freight?', options: ['Air Waybill', 'Bill of Lading', 'Packing Slip', 'Purchase Order'], correct: 1 },
    { id: 'q8', text: 'What is "last mile" delivery?', options: ['Final 1-mile drive', 'Delivery from hub to end customer', 'International customs', 'Warehouse to port transport'], correct: 1 },
    { id: 'q9', text: 'Total time from order to customer delivery?', options: ['Transit Time', 'Lead Time', 'Cycle Time', 'Processing Time'], correct: 1 },
    { id: 'q10', text: 'What does SKU stand for?', options: ['Stock Keeping Unit', 'Supply Key Update', 'Store Knowledge Upload', 'Shipment Kit Utility'], correct: 0 }
];

function freshState() {
    return {
        phase: 'lobby', version: Date.now(),
        teams: [], questions: JSON.parse(JSON.stringify(DEFAULT_Q)),
        currentQuestionIndex: -1, activeTeam: null,
        timerDuration: 30, timerRemaining: 30, timerRunning: false, timerStartedAt: null,
        announcement: '', round: 0, bets: {},
        selectedAnswer: null, lastResult: null, winner: null, assignedDevices: []
    };
}

function $m(v) { return '₹' + Number(v || 0).toLocaleString('en-IN'); }
function esc(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function upd(patch) { GREF.update(patch); }

function notif(msg, type) {
    var el = document.getElementById('notif');
    if (!el) return;
    el.textContent = msg;
    var map = { success: 'ok', error: 'err', info: 'info' };
    el.className = 'show ' + (map[type] || 'info');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.className = (el.className || '').replace('show', '').trim(); }, 3200);
}

document.addEventListener('DOMContentLoaded', function () {
    var FB_CONFIG = {
        apiKey: "AIzaSyCSyzYtCd-uiolBucZnncuIWpnE5mPG9Cs",
        authDomain: "logistics-auction-show.firebaseapp.com",
        databaseURL: "https://logistics-auction-show-default-rtdb.asia-southeast1.firebasedatabase.app",
        projectId: "logistics-auction-show",
        storageBucket: "logistics-auction-show.firebasestorage.app",
        messagingSenderId: "596983567254",
        appId: "1:596983567254:web:91f5b863db7464886503b7"
    };
    try { firebase.initializeApp(FB_CONFIG); } catch (e) {
        document.body.innerHTML = '<div style="position:fixed;inset:0;background:#fff;color:#ef4444;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:20px;font-family:sans-serif;font-size:18px;z-index:9999"><div>⚠ Firebase Error</div><div style="font-size:14px;color:#666">' + e.message + '</div></div>';
    }
    DB = firebase.database();
    GREF = DB.ref('gameState');

    ST = freshState();

    GREF.on('value', function (snap) {
        var d = snap.val();
        if (!d) { ST = freshState(); GREF.set(ST); return; }
        ST = d;
        if (adminReady) onST(ST);
    });

    function doLogin() {
        var pw = document.getElementById('pw').value;
        if (pw === 'admin123') {
            document.getElementById('login').style.display = 'none';
            document.getElementById('admin').style.display = 'block';
            initAdmin();
        } else {
            document.getElementById('lerr').textContent = 'Wrong password';
            setTimeout(function () { document.getElementById('lerr').textContent = ''; }, 3000);
        }
    }

    var PINFO = {
        lobby: { l: 'LOBBY', c: '#1E90FF' },
        spin: { l: 'SPIN', c: '#1E90FF' },
        betting: { l: 'BETTING', c: '#E6B800' },
        answering: { l: 'ANSWERING', c: '#1E90FF' },
        result: { l: 'RESULT', c: '#1E90FF' },
        reveal: { l: 'CHAMPION', c: '#E6B800' }
    };
    function updatePhaseUI(phase) {
        var info = PINFO[phase] || { l: phase.toUpperCase(), c: '#1E90FF' };
        document.getElementById('phasebar').style.background = info.c;
        document.getElementById('phase-lbl').textContent = info.l;
        var badge = document.getElementById('phase-badge');
        badge.style.background = info.c + '18';
        badge.style.borderColor = info.c + '44';
        badge.style.color = info.c;
        document.getElementById('pdot').style.background = info.c;
    }

    function onST(st) {
        updatePhaseUI(st.phase);
        renderSidebar(st);
        renderLivePanel(st);
        renderQBank(st);
    }

    function initAdmin() {
        editTeams = ST.teams && ST.teams.length ? clone(ST.teams) : genDT(4);
        document.getElementById('teamCount').value = editTeams.length;
        document.getElementById('timerDef').value = ST.timerDuration || 30;
        renderTeamInputs();
        renderQBank(ST);
        renderSidebar(ST);
        renderLivePanel(ST);
        renderBroadcast();
        updatePhaseUI(ST.phase);
        adminReady = true;
        setInterval(timerTick, 250);

        DB.ref('gameState/violations').on('child_added', function (snap) {
            var v = snap.val(); if (!v) return;
            if (Date.now() - (v.timestamp || 0) > 30000) return;
            showViolationAlert(v.teamName, new Date(v.timestamp).toLocaleTimeString());
        });
        DB.ref('gameState/violations').on('child_changed', function (snap) {
            var v = snap.val(); if (!v) return;
            if (Date.now() - (v.timestamp || 0) > 10000) return;
            showViolationAlert(v.teamName, new Date(v.timestamp).toLocaleTimeString());
        });
    }

    function genDT(n) {
        var arr = [];
        for (var i = 0; i < n; i++) arr.push({ name: 'Team ' + (i + 1), money: 10000, wins: 0, losses: 0 });
        return arr;
    }

    function genSlots() {
        var n = parseInt(document.getElementById('teamCount').value);
        if (isNaN(n) || n < 2 || n > 10) { notif('2-10 teams', 'error'); return; }
        while (editTeams.length < n) editTeams.push({ name: 'Team ' + (editTeams.length + 1), money: 10000, wins: 0, losses: 0 });
        editTeams = editTeams.slice(0, n);
        renderTeamInputs();
    }

    function renderTeamInputs() {
        var el = document.getElementById('teamInputs');
        var html = '';
        for (var i = 0; i < editTeams.length; i++) {
            var t = editTeams[i];
            html += '<div class="trow">' +
                '<span style="font-family:DM Mono,monospace;font-size:11px;color:var(--blue);min-width:24px;font-weight:500">' + (i + 1) + '</span>' +
                '<input class="inp" type="text" value="' + esc(t.name) + '" data-tn="' + i + '" style="flex:2" placeholder="Team name">' +
                '<input class="inp" type="number" value="' + (t.money || 10000) + '" data-tm="' + i + '" style="width:110px">' +
                '<button class="btn btn-red btn-sm" data-td="' + i + '">✕</button>' +
                '</div>';
        }
        el.innerHTML = html;
        var tns = el.querySelectorAll('[data-tn]');
        for (var i = 0; i < tns.length; i++) {
            (function (elem) {
                elem.addEventListener('input', function () { editTeams[parseInt(elem.dataset.tn)].name = elem.value; });
            })(tns[i]);
        }
        var tms = el.querySelectorAll('[data-tm]');
        for (var i = 0; i < tms.length; i++) {
            (function (elem) {
                elem.addEventListener('input', function () { editTeams[parseInt(elem.dataset.tm)].money = parseInt(elem.value) || 0; });
            })(tms[i]);
        }
        var tds = el.querySelectorAll('[data-td]');
        for (var i = 0; i < tds.length; i++) {
            (function (elem) {
                elem.addEventListener('click', function () {
                    editTeams.splice(parseInt(elem.dataset.td), 1);
                    document.getElementById('teamCount').value = editTeams.length;
                    renderTeamInputs();
                });
            })(tds[i]);
        }
    }

    function applyAll() {
        var v = parseInt(document.getElementById('allMoney').value);
        if (isNaN(v) || v < 0) { notif('Invalid amount', 'error'); return; }
        for (var i = 0; i < editTeams.length; i++) editTeams[i].money = v;
        renderTeamInputs();
        notif('Applied!', 'success');
    }

    function saveSetup() {
        var tns = document.querySelectorAll('[data-tn]');
        for (var i = 0; i < tns.length; i++) editTeams[parseInt(tns[i].dataset.tn)].name = tns[i].value.trim() || 'Team ' + (parseInt(tns[i].dataset.tn) + 1);
        var tms = document.querySelectorAll('[data-tm]');
        for (var i = 0; i < tms.length; i++) editTeams[parseInt(tms[i].dataset.tm)].money = parseInt(tms[i].value) || 0;
        if (editTeams.length < 2) { notif('Need 2+ teams', 'error'); return; }
        var names = editTeams.map(function (t) { return t.name; });
        var uniq = {};
        for (var i = 0; i < names.length; i++) { if (uniq[names[i]]) { notif('Duplicate names!', 'error'); return; } uniq[names[i]] = 1; }
        var td = parseInt(document.getElementById('timerDef').value) || 30;
        upd({ teams: clone(editTeams), timerDuration: td, timerRemaining: td });
        notif('Config saved!', 'success');
        document.getElementById('setupMsg').innerHTML = '<span style="color:var(--green)">✅ ' + editTeams.length + ' Teams Saved</span>';
    }

    function startShow() {
        if (!ST.teams || ST.teams.length < 2) { notif('Save config first!', 'error'); return; }
        upd({ phase: 'spin', assignedDevices: [], announcement: '🎬 SHOW STARTING! betting to spin and join!' });
        notif('Show started!', 'success');
    }

    function renderQBank(st) {
        var qs = Array.isArray(st.questions) ? st.questions : [];
        var sel = document.getElementById('qSelect');
        if (sel) {
            var opts = '<option value="-1">— Choose question —</option>';
            for (var i = 0; i < qs.length; i++) {
                var q = qs[i];
                var txt = q.text.length > 48 ? q.text.substr(0, 48) + '...' : q.text;
                opts += '<option value="' + i + '"' + (st.currentQuestionIndex === i ? ' selected' : '') + '>Q' + (i + 1) + ': ' + esc(txt) + '</option>';
            }
            sel.innerHTML = opts;
        }
        var el = document.getElementById('qBank');
        if (!el) return;
        var html = '';
        for (var i = 0; i < qs.length; i++) {
            var q = qs[i];
            html += '<div class="qcard ' + (st.currentQuestionIndex === i ? 'sel' : '') + '" id="qcard-' + i + '">';
            html += '<div class="qhdr"><span class="qnl">Q' + (i + 1) + '</span><div class="qtext">' + esc(q.text) + '</div>';
            html += '<button style="border:none;background:transparent;cursor:pointer;color:var(--gray-mid);font-size:15px;padding:4px;border-radius:4px" data-qe="' + i + '" title="Edit">✏</button>';
            html += '<button style="border:none;background:transparent;cursor:pointer;color:var(--red);font-size:15px;padding:4px;border-radius:4px;opacity:.5" data-qd="' + i + '" title="Delete">🗑</button>';
            html += '</div>';
            html += '<div class="qbody" id="qbody-' + i + '">';
            html += '<div style="margin-bottom:10px"><label class="lbl">Question</label><textarea class="inp" id="qt-' + i + '" rows="2">' + esc(q.text) + '</textarea></div>';
            html += '<div style="margin-bottom:10px"><label class="lbl">Options (click ● = correct answer)</label>';
            var letters = ['A', 'B', 'C', 'D'];
            for (var j = 0; j < q.options.length; j++) {
                html += '<div class="qorow">';
                html += '<span style="font-family:DM Mono,monospace;font-size:10px;color:var(--blue);min-width:18px;font-weight:500">' + letters[j] + '</span>';
                html += '<input class="inp" id="qo-' + i + '-' + j + '" value="' + esc(q.options[j]) + '" style="flex:1">';
                html += '<div class="cdot ' + (q.correct === j ? 'on' : '') + '" data-qi="' + i + '" data-qj="' + j + '">' + (q.correct === j ? '✓' : '') + '</div>';
                html += '</div>';
            }
            html += '</div>';
            html += '<div style="display:flex;gap:8px"><button class="btn btn-green btn-sm" data-qs="' + i + '">💾 Save</button><button class="btn btn-ghost btn-sm" data-qc="' + i + '">✕ Cancel</button></div>';
            html += '</div></div>';
        }
        el.innerHTML = html;
        var qes = el.querySelectorAll('[data-qe]');
        for (var i = 0; i < qes.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    var body = document.getElementById('qbody-' + btn.dataset.qe);
                    if (body) body.classList.toggle('open');
                });
            })(qes[i]);
        }
        var qds = el.querySelectorAll('[data-qd]');
        for (var i = 0; i < qds.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    if (!confirm('Delete this question?')) return;
                    var qs2 = clone(ST.questions || []);
                    qs2.splice(parseInt(btn.dataset.qd), 1);
                    upd({ questions: qs2, currentQuestionIndex: -1 });
                    notif('Deleted', 'info');
                });
            })(qds[i]);
        }
        var qss = el.querySelectorAll('[data-qs]');
        for (var i = 0; i < qss.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () { saveQ(parseInt(btn.dataset.qs)); });
            })(qss[i]);
        }
        var qcs = el.querySelectorAll('[data-qc]');
        for (var i = 0; i < qcs.length; i++) {
            (function (btn) {
                btn.addEventListener('click', function () {
                    var body = document.getElementById('qbody-' + btn.dataset.qc);
                    if (body) body.classList.remove('open');
                });
            })(qcs[i]);
        }
        var cdots = el.querySelectorAll('.cdot');
        for (var i = 0; i < cdots.length; i++) {
            (function (dot) {
                dot.addEventListener('click', function () {
                    var qs2 = clone(ST.questions || []);
                    var qi = parseInt(dot.dataset.qi);
                    if (qs2[qi]) qs2[qi].correct = parseInt(dot.dataset.qj);
                    upd({ questions: qs2 });
                    notif('Correct answer set', 'success');
                });
            })(cdots[i]);
        }
    }

    function saveQ(i) {
        var qs = clone(ST.questions || []);
        if (!qs[i]) return;
        var qt = document.getElementById('qt-' + i);
        if (qt) qs[i].text = qt.value.trim() || qs[i].text;
        for (var j = 0; j < 4; j++) {
            var e = document.getElementById('qo-' + i + '-' + j);
            if (e) qs[i].options[j] = e.value.trim();
        }
        upd({ questions: qs });
        notif('Question saved!', 'success');
        var body = document.getElementById('qbody-' + i);
        if (body) body.classList.remove('open');
    }

    function addQ() {
        var qs = clone(Array.isArray(ST.questions) ? ST.questions : []);
        qs.push({ id: 'q_' + Date.now(), text: 'New question — click ✏ to edit', options: ['Option A', 'Option B', 'Option C', 'Option D'], correct: 0 });
        upd({ questions: qs });
        notif('Question added', 'success');
        setTimeout(function () {
            var body = document.getElementById('qbody-' + (qs.length - 1));
            if (body) body.classList.add('open');
        }, 200);
    }

    function renderSidebar(st) {
        var sorted = (st.teams || []).slice().sort(function (a, b) { return b.money - a.money; });
        var lbHtml = '';
        for (var i = 0; i < sorted.length; i++) {
            var t = sorted[i];
            lbHtml += '<div class="lbr ' + (st.activeTeam === t.name ? 'at' : '') + '">' +
                '<span style="font-family:DM Mono,monospace;font-size:11px;color:var(--gray-mid);min-width:24px">' + (i === 0 ? '🥇' : '#' + (i + 1)) + '</span>' +
                '<span style="flex:1;font-size:13px;font-weight:600">' + esc(t.name) + '</span>' +
                '<span style="font-family:DM Mono,monospace;font-size:11px;color:' + (i === 0 ? 'var(--gold-deep)' : 'var(--blue)') + ';font-weight:500">' + $m(t.money) + '</span></div>';
        }
        document.getElementById('S_lb').innerHTML = lbHtml;
        var betsHtml = '';
        var teams = st.teams || [];
        for (var i = 0; i < teams.length; i++) {
            var t = teams[i];
            var b = st.bets && st.bets[t.name];
            betsHtml += '<div class="betr ' + (b ? 'hb' : '') + '">' +
                '<span style="font-size:13px;font-weight:600">' + esc(t.name) + '</span>' +
                (b ? '<span style="font-family:DM Mono,monospace;font-size:11px;color:var(--gold-deep);font-weight:500">' + $m(b) + '</span>'
                    : '<span style="color:var(--gray-mid);font-size:11px">—</span>') +
                '</div>';
        }
        document.getElementById('S_bets').innerHTML = betsHtml;
        var qs = Array.isArray(st.questions) ? st.questions : [];
        var q = st.currentQuestionIndex >= 0 ? qs[st.currentQuestionIndex] : null;
        document.getElementById('S_q').textContent = q ? ('Q' + (st.currentQuestionIndex + 1) + ': ' + q.text) : 'None selected';
    }

    function renderLivePanel(st) {
        var qs = Array.isArray(st.questions) ? st.questions : [];
        var tal = document.getElementById('teamActList');
        if (tal) {
            var html = '';
            var teams = st.teams || [];
            for (var i = 0; i < teams.length; i++) {
                var t = teams[i];
                var bet = st.bets && st.bets[t.name];
                var on = st.activeTeam === t.name;
                html += '<button class="act-btn ' + (on ? 'on' : '') + '" data-act="' + esc(t.name) + '">' +
                    '<div><div style="font-size:14px;font-weight:700;' + (on ? 'color:var(--blue)' : '') + '">' + esc(t.name) + '</div>' +
                    '<div style="font-size:11px;color:var(--gray-mid)">' + $m(t.money) + ' · W:' + (t.wins || 0) + ' L:' + (t.losses || 0) + (bet ? ' · Bet:' + $m(bet) : ' · no bet') + '</div></div>' +
                    '<span style="font-size:16px">' + (on ? '⚡' : '○') + '</span></button>';
            }
            tal.innerHTML = html;
            var acts = tal.querySelectorAll('[data-act]');
            for (var i = 0; i < acts.length; i++) {
                (function (btn) {
                    btn.addEventListener('click', function () { activateTeam(btn.dataset.act); });
                })(acts[i]);
            }
        }
        var ad = document.getElementById('ansDisplay');
        if (ad) {
            if (st.selectedAnswer !== null && st.selectedAnswer !== undefined && st.currentQuestionIndex >= 0) {
                var q = qs[st.currentQuestionIndex];
                var ltr = 'ABCD'[st.selectedAnswer];
                var optTxt = q ? q.options[st.selectedAnswer] : '';
                ad.innerHTML = '<div style="display:flex;align-items:center;gap:12px;width:100%">' +
                    '<span style="font-family:DM Mono,monospace;font-size:20px;color:var(--gold-deep)">[' + ltr + ']</span>' +
                    '<span style="flex:1;font-size:15px;font-weight:600">' + esc(optTxt) + '</span>' +
                    '<span style="font-size:11px;color:var(--gray-mid)">— ' + esc(st.activeTeam || '?') + '</span></div>';
                document.getElementById('A_correct').disabled = false;
                document.getElementById('A_wrong').disabled = false;
            } else {
                ad.innerHTML = '⏳ Waiting for team answer...';
                document.getElementById('A_correct').disabled = true;
                document.getElementById('A_wrong').disabled = true;
            }
        }
        var ma = document.getElementById('moneyAdj');
        if (ma) {
            var html = '';
            var teams = st.teams || [];
            for (var i = 0; i < teams.length; i++) {
                var t = teams[i];
                html += '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">' +
                    '<span style="font-size:14px;font-weight:700;min-width:110px">' + esc(t.name) + '</span>' +
                    '<span style="font-family:DM Mono,monospace;font-size:12px;color:var(--gold-deep);min-width:80px">' + $m(t.money) + '</span>' +
                    '<input class="inp" type="number" data-mai="' + i + '" placeholder="±amount" style="width:100px">' +
                    '<button class="btn btn-outline btn-sm" data-maa="' + i + '">Apply</button></div>';
            }
            ma.innerHTML = html;
            var maas = ma.querySelectorAll('[data-maa]');
            for (var i = 0; i < maas.length; i++) {
                (function (btn) {
                    btn.addEventListener('click', function () {
                        var idx = parseInt(btn.dataset.maa);
                        var inp = ma.querySelector('[data-mai="' + idx + '"]');
                        if (!inp) return;
                        var v = parseInt(inp.value);
                        if (isNaN(v)) { notif('Invalid amount', 'error'); return; }
                        var teams2 = clone(ST.teams);
                        if (!teams2[idx]) return;
                        teams2[idx].money = Math.max(0, teams2[idx].money + v);
                        upd({ teams: teams2 });
                        inp.value = '';
                        notif(teams2[idx].name + ': ' + (v >= 0 ? '+' : '') + $m(v), 'info');
                    });
                })(maas[i]);
            }
        }
    }

    function renderBroadcast() {
        var QM = [
            ['🎬 Welcome', '🎬 Welcome to the SUPPLY CHAIN Auction Show!'],
            ['💰 Bet Open', '💰 Betting OPEN — read the question and place your bets!'],
            ['🔒 Reveal', '🔒 Betting closed! Options revealed — answer now!'],
            ['⏱ Timer', '⏱ Timer starting — good luck!'],
            ['⏭ Next Q', '⏭ Next question loading — get ready!'],
            ['⚠ Break', '⚠ Short break — please stand by...']
        ];
        var html = '';
        for (var i = 0; i < QM.length; i++) html += '<button class="btn btn-outline btn-sm" data-qmi="' + i + '">' + QM[i][0] + '</button>';
        var el = document.getElementById('quickMsgs');
        el.innerHTML = html;
        var btns = el.querySelectorAll('[data-qmi]');
        for (var i = 0; i < btns.length; i++) {
            (function (btn, msgs) {
                btn.addEventListener('click', function () {
                    document.getElementById('annInput').value = msgs[parseInt(btn.dataset.qmi)][1];
                    sendAnn();
                });
            })(btns[i], QM);
        }
    }

    function sendAnn() {
        var m = document.getElementById('annInput').value.trim();
        if (!m) { notif('Enter a message', 'error'); return; }
        upd({ announcement: m });
        notif('Broadcast sent!', 'success');
    }

    function setQ() {
        var idx = parseInt(document.getElementById('qSelect').value);
        if (idx < 0) { notif('Choose a question first', 'error'); return; }
        upd({ currentQuestionIndex: idx, selectedAnswer: null, lastResult: null, bets: {} });
        notif('Q' + (idx + 1) + ' loaded', 'success');
    }

    function openBetting() {
        if (ST.currentQuestionIndex < 0) { notif('Select a question first!', 'error'); return; }
        upd({
            phase: 'betting', bets: {}, selectedAnswer: null, lastResult: null,
            timerRunning: false, timerRemaining: ST.timerDuration, timerStartedAt: null,
            announcement: '💰 BETTING OPEN — Read question and place bets! Options hidden.'
        });
        notif('💰 Betting opened!', 'success');
    }

    function closeBetting() {
        upd({ phase: 'answering', announcement: '🔒 Betting closed! Options now REVEALED!' });
        notif('Options revealed → Answering', 'info');
    }

    function activateTeam(name) {
        upd({ activeTeam: name, selectedAnswer: null, phase: 'answering', announcement: '⚡ ' + name + ' is now answering!' });
        notif('⚡ ' + name + ' activated', 'info');
    }

    function startTimer() {
        var ov = parseInt(document.getElementById('timerOvr').value);
        var dur = isNaN(ov) || ov < 1 ? (ST.timerDuration || 30) : Math.min(120, Math.max(1, ov));
        upd({ timerDuration: dur, timerRemaining: dur, timerRunning: true, timerStartedAt: Date.now() });
        document.getElementById('timerOvr').value = '';
        notif('Timer: ' + dur + 's started', 'info');
    }

    function stopTimer() {
        var rem = ST.timerRemaining || 0;
        if (ST.timerRunning && ST.timerStartedAt) rem = Math.max(0, (ST.timerRemaining || 0) - (Date.now() - ST.timerStartedAt) / 1000);
        upd({ timerRunning: false, timerRemaining: rem, timerStartedAt: null });
        notif('Timer stopped', 'info');
    }

    function resetTimer() {
        upd({ timerRunning: false, timerRemaining: ST.timerDuration || 30, timerStartedAt: null });
        notif('Timer reset', 'info');
    }

    function timerTick() {
        if (!adminReady) return;
        var rem = ST.timerRemaining || 0;
        if (ST.timerRunning && ST.timerStartedAt) rem = Math.max(0, (ST.timerRemaining || 0) - (Date.now() - ST.timerStartedAt) / 1000);
        var s = Math.ceil(rem);
        var el = document.getElementById('S_timer');
        if (el) {
            el.textContent = s > 0 ? (s < 10 ? '0' + s : '' + s) : '00';
            el.className = 'tbig' + (s <= 3 && s > 0 ? ' dang' : s <= 5 && s > 0 ? ' warn' : '');
        }
        var ts = document.getElementById('S_tstatus');
        if (ts) { ts.textContent = ST.timerRunning ? '● Running' : '■ Stopped'; ts.style.color = ST.timerRunning ? 'var(--blue)' : 'var(--gray-mid)'; }
        if (rem <= 0 && ST.timerRunning && !_autoJudged && ST.phase === 'answering' && ST.activeTeam) {
            _autoJudged = true;
            upd({ timerRunning: false, timerRemaining: 0, timerStartedAt: null });
            autoTimeout();
        }
        if (rem > 0) _autoJudged = false;
    }

    function autoTimeout() {
        var teams = clone(ST.teams || []);
        var ti = -1;
        for (var i = 0; i < teams.length; i++) { if (teams[i].name === ST.activeTeam) { ti = i; break; } }
        if (ti < 0) return;
        var bet = ST.bets && ST.bets[ST.activeTeam] ? parseInt(ST.bets[ST.activeTeam]) : 0;
        teams[ti].money = Math.max(0, teams[ti].money - bet);
        teams[ti].losses = (teams[ti].losses || 0) + 1;
        upd({
            teams: teams, phase: 'result', timerRunning: false, timerStartedAt: null,
            lastResult: { teamName: ST.activeTeam, correct: false, betAmount: bet, timestamp: Date.now(), timeout: true },
            announcement: "⏰ TIME'S UP! " + ST.activeTeam + " ran out of time!"
        });
        notif('Timeout!', 'error');
    }

    function judgeAnswer(correct) {
        if (ST.selectedAnswer === null || ST.selectedAnswer === undefined) { notif('No answer yet', 'error'); return; }
        if (!ST.activeTeam) { notif('No active team', 'error'); return; }
        var teams = clone(ST.teams || []);
        var ti = -1;
        for (var i = 0; i < teams.length; i++) { if (teams[i].name === ST.activeTeam) { ti = i; break; } }
        if (ti < 0) return;
        var team = teams[ti];
        var bet = ST.bets && ST.bets[ST.activeTeam] ? parseInt(ST.bets[ST.activeTeam]) : 0;
        if (correct) { team.money += bet; team.wins = (team.wins || 0) + 1; }
        else { team.money = Math.max(0, team.money - bet); team.losses = (team.losses || 0) + 1; }
        upd({
            teams: teams, phase: 'result', timerRunning: false, timerStartedAt: null,
            lastResult: { teamName: ST.activeTeam, correct: correct, betAmount: bet, timestamp: Date.now() },
            announcement: correct ? '✅ ' + ST.activeTeam + ' CORRECT! +' + $m(bet) : '❌ ' + ST.activeTeam + ' WRONG! -' + $m(bet)
        });
        notif(correct ? 'CORRECT +' + $m(bet) : 'WRONG -' + $m(bet), correct ? 'success' : 'error');
    }

    function nextQ() {
        upd({
            phase: 'betting', activeTeam: null, selectedAnswer: null, lastResult: null,
            bets: {}, timerRunning: false, timerRemaining: ST.timerDuration || 30, timerStartedAt: null,
            round: (ST.round || 0) + 1, announcement: '⏭ Next question loading — get ready to bet!'
        });
        notif('Next question', 'info');
    }

    function endGame() {
        if (!ST.teams || !ST.teams.length) { notif('No teams', 'error'); return; }
        if (!confirm('End show and reveal winner?')) return;
        var winner = (ST.teams || []).slice().sort(function (a, b) { return b.money - a.money; })[0];
        upd({
            phase: 'reveal', winner: winner, timerRunning: false, timerStartedAt: null,
            announcement: '🏆 ' + winner.name + ' WINS THE SUPPLY CHAIN AUCTION SHOW!'
        });
        notif('🏆 ' + winner.name + ' WINS!', 'success');
    }

    function showViolationAlert(teamName, timeStr) {
        var vc = document.getElementById('viol-container');
        if (!vc) {
            vc = document.createElement('div');
            vc.id = 'viol-container';
            vc.style.cssText = 'position:fixed; top:70px; right:20px; z-index:9900; display:flex; flex-direction:column; gap:8px; max-width:340px;';
            document.body.appendChild(vc);
        }
        var card = document.createElement('div');
        card.className = 'viol-alert';
        card.style.cssText = 'background:#fff; border:2px solid #dc2626; border-radius:10px; padding:14px 16px; box-shadow:0 4px 20px rgba(220,38,38,.25); animation:violIn .35s cubic-bezier(.22,1,.36,1) both;';
        card.innerHTML =
            '<button class="viol-close" style="float:right; border:none; background:transparent; cursor:pointer; color:#9AAFC7; font-size:16px; line-height:1; margin-left:8px;">✕</button>' +
            '<div class="viol-title" style="font-size:11px; font-weight:800; letter-spacing:2px; color:#dc2626; text-transform:uppercase; margin-bottom:6px;">⚠ Navigation Violation</div>' +
            '<div class="viol-body" style="font-size:14px; font-weight:700; color:#1A2B42;">Team: <span style="color:#dc2626">' + (teamName || 'Unknown') + '</span></div>' +
            '<div class="viol-time" style="font-size:11px; color:#9AAFC7; font-weight:600; margin-top:4px;">' + (timeStr || '') + ' — switched tab/app during game</div>';

        card.querySelector('.viol-close').onclick = function () { card.remove(); };
        vc.appendChild(card);
        setTimeout(function () { if (card.parentElement) card.remove(); }, 15000);

        var logEl = document.getElementById('viol-log');
        if (logEl) {
            var entry = document.createElement('div');
            entry.className = 'viol-log-entry';
            entry.style.cssText = 'padding:8px 10px; border-radius:6px; background:#fff5f5; border:1px solid rgba(220,38,38,.2); margin-bottom:6px; font-size:13px; font-weight:600; color:#7f1d1d;';
            entry.textContent = '⚠ ' + (teamName || '?') + ' — ' + (timeStr || '') + ' — Navigation Violation';
            logEl.prepend(entry);
        }
        notif('⚠ Violation: ' + (teamName || 'Unknown'), 'error');
    }

    // EVENT LISTENERS
    document.getElementById('L_btn').addEventListener('click', doLogin);
    document.getElementById('pw').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
    document.getElementById('A_display').addEventListener('click', function () { window.open('index.html', '_blank'); });
    document.getElementById('A_reset').addEventListener('click', function () {
        if (!confirm('Full reset? All team assignments and progress will be cleared.')) return;
        editTeams = genDT(4);
        document.getElementById('teamCount').value = 4;
        renderTeamInputs();
        var resetState = freshState();
        resetState.version = Date.now();
        for (var i = 0; i < resetState.teams.length; i++) resetState.teams[i].deviceId = null;
        GREF.set(resetState);
        notif('Reset complete — all devices can spin again', 'info');
    });
    document.getElementById('A_sync').addEventListener('click', function () { upd({ _sync: Date.now() }); notif('Synced!', 'success'); });
    document.getElementById('A_gen').addEventListener('click', genSlots);
    document.getElementById('A_allMoney').addEventListener('click', applyAll);
    document.getElementById('A_save').addEventListener('click', saveSetup);
    document.getElementById('A_start').addEventListener('click', startShow);
    document.getElementById('A_addQ').addEventListener('click', addQ);
    document.getElementById('A_setQ').addEventListener('click', setQ);
    document.getElementById('A_openBet').addEventListener('click', openBetting);
    document.getElementById('A_closeBet').addEventListener('click', closeBetting);
    document.getElementById('A_timerStart').addEventListener('click', startTimer);
    document.getElementById('A_timerStop').addEventListener('click', stopTimer);
    document.getElementById('A_timerReset').addEventListener('click', resetTimer);
    document.getElementById('A_correct').addEventListener('click', function () { judgeAnswer(true); });
    document.getElementById('A_wrong').addEventListener('click', function () { judgeAnswer(false); });
    document.getElementById('A_nextQ').addEventListener('click', nextQ);
    document.getElementById('A_endGame').addEventListener('click', endGame);
    document.getElementById('A_annSend').addEventListener('click', sendAnn);
    document.getElementById('A_annClear').addEventListener('click', function () { upd({ announcement: '' }); document.getElementById('annInput').value = ''; });

    var pwToggle = document.getElementById('pw-toggle');
    if (pwToggle) {
        pwToggle.addEventListener('click', function () {
            var pwInp = document.getElementById('pw');
            if (pwInp.type === 'password') {
                pwInp.type = 'text';
                pwToggle.textContent = '🚫';
            } else {
                pwInp.type = 'password';
                pwToggle.textContent = '👁';
            }
        });
    }

    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
        (function (tab) {
            tab.addEventListener('click', function () {
                var all = document.querySelectorAll('.tab');
                for (var j = 0; j < all.length; j++) all[j].classList.remove('on');
                var panels = document.querySelectorAll('.tabp');
                for (var j = 0; j < panels.length; j++) panels[j].classList.remove('on');
                tab.classList.add('on');
                var panel = document.getElementById('tabp-' + tab.dataset.t);
                if (panel) panel.classList.add('on');
            });
        })(tabs[i]);
    }
});
