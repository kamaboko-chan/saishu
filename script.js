// 要素取得
const spinBtn = document.getElementById('spinBtn');
const resultEl = document.getElementById('result');
const canvas = document.getElementById('wheelCanvas');
const ctx = canvas.getContext('2d');
const wheelWrap = document.getElementById('wheelWrap');

// 編集UI
const itemInput = document.getElementById('itemInput');
const addItemBtn = document.getElementById('addItemBtn');
const itemsList = document.getElementById('itemsList');
const clearBtn = document.getElementById('clearBtn');
const resetBtn = document.getElementById('resetBtn');
const bigStopOverlay = document.getElementById('bigStopOverlay');
const bigStopBtn = document.getElementById('bigStopBtn');
const pauseBtn = document.getElementById('pauseBtn');

// 特別イベント編集
const angelProbability = document.getElementById('angelProbability');
const angelPenalty = document.getElementById('angelPenalty');
const godProbability = document.getElementById('godProbability');
const godPenalty = document.getElementById('godPenalty');
const saveSpecialBtn = document.getElementById('saveSpecialBtn');

// 結果オーバーレイ
const resultOverlay = document.getElementById('resultOverlay');
const bigResultEl = document.getElementById('bigResult');

// 特別イベントオーバーレイ
const specialOverlay = document.getElementById('specialOverlay');
const specialMessageEl = document.getElementById('specialMessage');
const specialPenaltyEl = document.getElementById('specialPenalty');

const DEFAULT_SEGMENTS = [
  '1週間語尾『〜ぴ』', 'インスタのストーリーに自撮り投稿', '1週間飲み物水縛り', '1週間コンビニ禁止', '1ヶ月百均の財布', 'ランダム罰A', 'ランダム罰B'
];

const colors = [
  '#ff8a80','#ffd180','#ffff8d','#ccff90','#a7ffeb','#80d8ff','#b388ff','#eeeeee'
];

let segments = [];
let isSpinning = false;
let currentRotation = 0; // 累積回転角度（deg）
let tickInterval = null;
let stoppingInProgress = false;

// localStorage
const STORAGE_KEY = 'roulette_segments_v1';
const ARCHIVE_KEY = 'roulette_archives_v1';
const SPIN_COUNT_KEY = 'roulette_spin_count_v1';
const SPECIAL_EVENTS_KEY = 'roulette_special_events_v1';
const SPECIAL_RESULTS_KEY = 'roulette_special_results_v1';

// スピン回数カウンター
let spinCount = 0;
let angelResultShown = false;
let godResultShown = false;

// 特別イベント
const SPECIAL_EVENTS = {
  angel: { probability: 0.1, name: '天国罰解放', unlocked: false, penalty: '天国罰：罰ゲーム回避' },
  god: { probability: 0.05, name: '地獄罰解放', unlocked: false, penalty: '地獄罰：1ヶ月スーツ生活' }
};

const DEFAULT_SPECIAL_EVENTS = {
  angel: { probability: 0.1, name: '天使罰解放', unlocked: false, penalty: '天使罰：罰ゲーム回避' },
  god: { probability: 0.05, name: '神罰解放', unlocked: false, penalty: '神罰：全員で踊る' }
};

// archive storage in localStorage: [{name, created, segments}]
let archives = [];

function loadArchives() {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
}

function saveArchives() {
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archives)); } catch(e){}
}

function renderArchives() {
  const list = document.getElementById('archivesList');
  if (!list) return;
  list.innerHTML = '';
  archives.forEach((a, idx) => {
    const li = document.createElement('li');
    const meta = document.createElement('div');
    meta.className = 'archive-meta';
    const d = new Date(a.created);
    meta.textContent = `${a.name} — ${d.toLocaleString()}`;

    const actions = document.createElement('div');
    actions.className = 'archive-actions';
    const loadBtn = document.createElement('button'); loadBtn.textContent = '保存した項目を追加';
    const delBtn = document.createElement('button'); delBtn.textContent = '削除';

    loadBtn.addEventListener('click', () => {
      if (!confirm(`アーカイブ「${a.name}」を追加しますか？ 現在の項目は置き換えられます。`)) return;
      segments = a.segments.slice();
      saveSegments();
      renderSegmentList();
      drawWheel();
    });

    delBtn.addEventListener('click', () => {
      if (!confirm(`アーカイブ「${a.name}」を削除しますか？`)) return;
      archives.splice(idx,1);
      saveArchives();
      renderArchives();
    });

    expBtn.addEventListener('click', () => { exportArchive(idx); });

    actions.appendChild(loadBtn);
    actions.appendChild(delBtn);
    actions.appendChild(expBtn);

    li.appendChild(meta);
    li.appendChild(actions);
    list.appendChild(li);
  });
}

function saveArchive(name) {
  const n = (name && name.trim()) ? name.trim() : `archive-${new Date().toISOString()}`;
  archives.unshift({ name: n, created: Date.now(), segments: segments.slice() });
  // keep some reasonable limit
  if (archives.length > 50) archives.length = 50;
  saveArchives();
  renderArchives();
}

function exportArchive(idx) {
  const a = archives[idx];
  if (!a) return;
  const blob = new Blob([JSON.stringify(a, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const aEl = document.createElement('a');
  aEl.href = url;
  aEl.download = `${a.name.replace(/[^a-z0-9_\-]/ig,'_')}.json`;
  document.body.appendChild(aEl);
  aEl.click();
  aEl.remove();
  URL.revokeObjectURL(url);
}

function importArchiveFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (parsed && parsed.name && Array.isArray(parsed.segments)) {
        archives.unshift(parsed);
        saveArchives();
        renderArchives();
        alert('アーカイブを取り込みました。');
      } else {
        alert('無効なアーカイブファイルです。');
      }
    } catch (e) { alert('読み込みに失敗しました。'); }
  };
  reader.readAsText(file);
}

function loadSegments() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) { /* ignore */ }
  return DEFAULT_SEGMENTS.slice();
}

function saveSegments() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(segments));
  } catch (e) { /* ignore */ }
}

function loadSpinCount() {
  try {
    const raw = localStorage.getItem(SPIN_COUNT_KEY);
    if (raw) return parseInt(raw, 10) || 0;
  } catch (e) {}
  return 0;
}

function saveSpinCount() {
  try { localStorage.setItem(SPIN_COUNT_KEY, spinCount.toString()); } catch(e){}
}

function loadSpecialEvents() {
  try {
    const raw = localStorage.getItem(SPECIAL_EVENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.angel && parsed.god) {
        SPECIAL_EVENTS.angel = { ...SPECIAL_EVENTS.angel, ...parsed.angel };
        SPECIAL_EVENTS.god = { ...SPECIAL_EVENTS.god, ...parsed.god };
      }
    }
  } catch (e) { /* ignore */ }
}

function saveSpecialEvents() {
  try {
    localStorage.setItem(SPECIAL_EVENTS_KEY, JSON.stringify(SPECIAL_EVENTS));
  } catch (e) { /* ignore */ }
}

function loadSpecialResults() {
  try {
    const raw = localStorage.getItem(SPECIAL_RESULTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      angelResultShown = parsed.angel || false;
      godResultShown = parsed.god || false;
    }
  } catch (e) { /* ignore */ }
}

function saveSpecialResults() {
  try {
    localStorage.setItem(SPECIAL_RESULTS_KEY, JSON.stringify({ angel: angelResultShown, god: godResultShown }));
  } catch (e) { /* ignore */ }
}

function renderSegmentList() {
  itemsList.innerHTML = '';
  segments.forEach((label, idx) => {
    const li = document.createElement('li');
    const span = document.createElement('div');
    span.className = 'item-label';
    span.textContent = label;

    const actions = document.createElement('div');
    actions.className = 'item-actions';
    const editBtn = document.createElement('button');
    editBtn.textContent = '編集';
    const delBtn = document.createElement('button');
    delBtn.textContent = '削除';

    editBtn.addEventListener('click', () => {
      const newVal = prompt('項目を編集', label);
      if (newVal != null && newVal.trim() !== '') {
        segments[idx] = newVal.trim();
        saveSegments();
        renderSegmentList();
        drawWheel();
      }
    });

    delBtn.addEventListener('click', () => {
      if (confirm(`「${label}」を削除しますか？`)) {
        segments.splice(idx, 1);
        saveSegments();
        renderSegmentList();
        drawWheel();
      }
    });

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    li.appendChild(span);
    li.appendChild(actions);
    itemsList.appendChild(li);
  });
}

function addSegmentFromInput() {
  const v = itemInput.value.trim();
  if (!v) return;
  segments.push(v);
  itemInput.value = '';
  saveSegments();
  renderSegmentList();
  drawWheel();
}

addItemBtn.addEventListener('click', addSegmentFromInput);
itemInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addSegmentFromInput(); });

// archive UI bindings
const saveArchiveBtn = document.getElementById('saveArchiveBtn');
const archiveNameInput = document.getElementById('archiveName');
const importFileInput = document.getElementById('importFile');
if (saveArchiveBtn) saveArchiveBtn.addEventListener('click', () => { saveArchive(archiveNameInput.value); archiveNameInput.value=''; });
if (importFileInput) importFileInput.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) importArchiveFile(f); importFileInput.value=''; });

clearBtn.addEventListener('click', () => {
  if (!confirm('全ての項目を削除しますか？')) return;
  segments = [];
  saveSegments();
  renderSegmentList();
  drawWheel();
});

resetBtn.addEventListener('click', () => {
  if (!confirm('テンプレ罰に戻しますか？')) return;
  segments = DEFAULT_SEGMENTS.slice();
  saveSegments();
  renderSegmentList();
  drawWheel();
});

// 深夜帯チェック（0時〜5時）
function isMidnight() {
  const now = new Date();
  const hour = now.getHours();
  return hour >= 0 && hour < 5;
}

// 特別罰追加
function addSpecialPenalties() {
  const specials = [];
  if (isMidnight()) {
    specials.push('深夜限定: 即座に寝る');
  }
  return specials;
}

// 弾幕コメント表示
function showBarrageComments(comments) {
  const container = document.getElementById('barrageContainer');
  if (!container) return;
  container.innerHTML = '';
  comments.forEach((comment, i) => {
    setTimeout(() => {
      const div = document.createElement('div');
      div.className = 'barrage-comment';
      div.textContent = comment;
      div.style.top = `${Math.random() * 80 + 10}%`;
      div.style.left = `${Math.random() * 20 - 10}%`;
      container.appendChild(div);
      setTimeout(() => div.remove(), 3000);
    }, i * 500);
  });
}

function drawWheel() {
  const dpr = window.devicePixelRatio || 1;
  const size = Math.min(canvas.clientWidth, canvas.clientHeight);
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  if (ctx.resetTransform) ctx.resetTransform();
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.translate(canvas.width/2, canvas.height/2);
  ctx.scale(dpr, dpr);

  const radius = size/2 - 6;
  const count = Math.max(1, segments.length);
  const segmentAngle = (2 * Math.PI) / count;
  const startAngle = -Math.PI / 2; // 上から開始

  for (let i = 0; i < count; i++) {
    const angle = startAngle + i * segmentAngle;
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.arc(0, 0, radius, angle, angle + segmentAngle);
    ctx.closePath();
    // use dynamic color generator for better separation
    ctx.fillStyle = getColor(i, count);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // テキスト
    ctx.save();
    const textAngle = angle + segmentAngle / 2;
    ctx.rotate(textAngle);
    ctx.fillStyle = '#222';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'right';
    const label = segments[i] || '';
    ctx.fillText(label, radius - 12, 6);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0,0,28,0,Math.PI*2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ddd';
  ctx.stroke();
}

function getColor(i, total) {
  // HSL-based palette to generate many distinct colors
  const hue = Math.round((i * 360 / total) % 360);
  // 落ち着いたトーン: 彩度を抑えめ、明度やや高め
  const sat = 48;
  const light = 66;
  return `hsl(${hue} ${sat}% ${light}%)`;
}

function spin() {
  if (isSpinning) return;
  if (segments.length === 0) { alert('項目がありません。追加してください。'); return; }
  // 特別罰を追加（midnightのみ）
  const specials = addSpecialPenalties();
  specials.forEach(s => {
    if (!segments.includes(s)) segments.push(s);
  });
  drawWheel(); // ホイールを再描画
  isSpinning = true;
  spinBtn.disabled = true;
  // small stop button removed; big overlay will be shown
  resultEl.textContent = '回転中…';
  // ポインタ等のアニメーションを有効化
  wheelWrap.classList.add('spinning');
  // 無限回転アニメーションを開始（押すまで止まらない）
  // 速度を速めてエキサイティングに
  const duration = (Math.random() * 0.3) + 0.28; // 0.28〜0.58 秒
  canvas.style.animation = `spin-inf ${duration}s linear infinite`;

  // 大きな停止オーバーレイを表示（パチンコ風）
  if (bigStopOverlay) bigStopOverlay.classList.remove('hidden');

  // サウンドを開始（短い効果音 + ティック）
  playClickShort(880, 0.04);
  startTick();
}

function onSpinEnd() {
  const finalDeg = currentRotation % 360;
  // pointer は上（270deg）に固定。回転によってどの角度が上に来ているかを求め、
  // ホイール描画の startAngle が 270deg (上) から始まっていることを考慮して
  // 相対角度を計算する。
  const pointerDeg = 270;
  const angleAtPointer = (pointerDeg - finalDeg + 360) % 360; // ホイール上の元の角度
  const startAngleDeg = 270; // 描画時のセグメント0開始角度
  const segmentSize = 360 / Math.max(1, segments.length);
  const relative = (angleAtPointer - startAngleDeg + 360) % 360;
  let index = Math.floor(relative / segmentSize) % segments.length;
  if (index < 0) index = 0;
  const picked = segments[index];

  resultEl.textContent = `結果: ${picked}`;
  isSpinning = false;
  spinBtn.disabled = false;
  // アニメーション解除
  wheelWrap.classList.remove('spinning');
  // hide big overlay and stop tick
  if (bigStopOverlay) bigStopOverlay.classList.add('hidden');
  stopTick();
  playWinChime();

  // スピン回数インクリメント
  spinCount++;
  saveSpinCount();
  saveSpecialResults();

  // 特別イベントチェック
  let specialTriggered = false;
  if (!SPECIAL_EVENTS.angel.unlocked && Math.random() < SPECIAL_EVENTS.angel.probability) {
    SPECIAL_EVENTS.angel.unlocked = true;
    specialTriggered = true;
    showSpecialEvent('angel');
  }
  if (!SPECIAL_EVENTS.god.unlocked && Math.random() < SPECIAL_EVENTS.god.probability) {
    SPECIAL_EVENTS.god.unlocked = true;
    specialTriggered = true;
    setTimeout(() => showSpecialEvent('god'), specialTriggered && SPECIAL_EVENTS.angel.unlocked ? 2500 : 0);
  }

  // 解放された場合、結果を特別罰にする
  if (SPECIAL_EVENTS.angel.unlocked && !angelResultShown) {
    picked = SPECIAL_EVENTS.angel.penalty;
    angelResultShown = true;
  } else if (SPECIAL_EVENTS.god.unlocked && !godResultShown) {
    picked = SPECIAL_EVENTS.god.penalty;
    godResultShown = true;
  }

  // 結果オーバーレイを表示（特別イベントがないか終わった後に）
  setTimeout(() => {
    bigResultEl.textContent = picked;
    resultOverlay.style.display = 'flex';
    // 5秒後に自動で閉じる
    setTimeout(() => {
      resultOverlay.style.display = 'none';
    }, 5000);
  }, specialTriggered ? 5000 : 0);

  // 弾幕コメント表示
  const barrageComments = [
    'おめでとう！', '罰ゲームだ！', '運が悪いね', '次は頑張れ', '笑', '😈', '罰だ罰だ', 'お疲れ様',
    'すごい！', '残念！', 'また挑戦！', '運試し', 'ドキドキ', 'ワクワク', '緊張感', '興奮'
  ];
  showBarrageComments(barrageComments);
}

// 途中停止ボタン処理
function getCanvasRotationDeg() {
  const st = window.getComputedStyle(canvas);
  const tr = st.transform || st.webkitTransform;
  if (!tr || tr === 'none') return 0;
  const values = tr.split('(')[1].split(')')[0].split(',');
  const a = parseFloat(values[0]);
  const b = parseFloat(values[1]);
  const angle = Math.atan2(b, a) * (180/Math.PI);
  // CSS では角度が -180..180 になり得るので正規化
  return (Math.round(angle) + 360) % 360;
}

// big overlay stop: press to initiate suspenseful deceleration
if (bigStopBtn) {
  bigStopBtn.addEventListener('click', () => {
    if (!isSpinning) return;
    if (stoppingInProgress) return; // 二重押しを防ぐ
    stoppingInProgress = true;
    if (bigStopBtn) { bigStopBtn.disabled = true; bigStopBtn.style.pointerEvents = 'none'; }
    // get current displayed deg
    const displayedDeg = getCanvasRotationDeg();
    const base = Math.floor(currentRotation / 360) * 360;
    currentRotation = base + displayedDeg;

    // stop the infinite animation and tick; keep current visual angle
    canvas.style.animation = 'none';
    stopTick();

    // play a pronounced stop sound
    playClickShort(440, 0.06);

    // add suspense: perform a deceleration animation of a few extra rotations
    // small extra rotations for suspense (1~2 extra turns)
    const extra = (Math.floor(Math.random() * 2) + 1) * 360; // 360 or 720 deg
    const finalRotation = currentRotation + extra;

    // apply transition (長めの焦らし効果)
    const DECEL_SECONDS = 5.2; // 長めにして焦らしを強化
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        canvas.style.transition = `transform ${DECEL_SECONDS}s cubic-bezier(0.22, 0.9, 0.35, 1)`;
        canvas.style.transform = `rotate(${finalRotation}deg)`;
      });
    });

    // finalize currentRotation to finalRotation for result calc
    currentRotation = finalRotation;

    // wait for transition end to compute result
    const handler = () => {
      canvas.removeEventListener('transitionend', handler);
      stoppingInProgress = false;
      if (bigStopBtn) { bigStopBtn.disabled = false; bigStopBtn.style.pointerEvents = ''; }
      onSpinEnd();
    };
    canvas.addEventListener('transitionend', handler);
  });
}

// Tick sound while spinning (like pachinko tick)
function startTick() {
  if (tickInterval) return;
  tickInterval = setInterval(() => { playClickShort(1200, 0.02); }, 120);
}
function stopTick() { if (tickInterval) { clearInterval(tickInterval); tickInterval = null; } }

// WebAudio simple effects
const audioCtx = (window.AudioContext || window.webkitAudioContext) ? new (window.AudioContext || window.webkitAudioContext)() : null;
function playClickShort(freq = 1000, duration = 0.03) {
  if (!audioCtx) return;
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = 'square';
  o.frequency.value = freq;
  g.gain.value = 0.0001;
  o.connect(g);
  g.connect(audioCtx.destination);
  const now = audioCtx.currentTime;
  g.gain.linearRampToValueAtTime(0.12, now + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  o.start(now);
  o.stop(now + duration + 0.02);
}

function playWinChime() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const freqs = [880, 1100, 1320];
  freqs.forEach((f, i) => {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.value = 0.0001;
    o.connect(g);
    g.connect(audioCtx.destination);
    const t = now + i * 0.09;
    g.gain.linearRampToValueAtTime(0.14, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.start(t);
    o.stop(t + 0.34);
  });
}

window.addEventListener('load', () => {
  segments = loadSegments();
  spinCount = loadSpinCount();
  loadSpecialEvents();
  loadSpecialResults();
  // 特別イベントUIに値をセット
  angelProbability.value = (SPECIAL_EVENTS.angel.probability * 100).toFixed(0);
  angelPenalty.value = SPECIAL_EVENTS.angel.penalty;
  godProbability.value = (SPECIAL_EVENTS.god.probability * 100).toFixed(0);
  godPenalty.value = SPECIAL_EVENTS.god.penalty;
  renderSegmentList();
  drawWheel();
  archives = loadArchives();
  renderArchives();
  canvas.style.transformOrigin = '50% 50%';
  window.addEventListener('resize', () => { drawWheel(); });
  
  // 一時停止ボタン
  pauseBtn.addEventListener('click', () => {
    if (isSpinning) {
      const currentState = canvas.style.animationPlayState || 'running';
      if (currentState === 'running') {
        canvas.style.animationPlayState = 'paused';
        pauseBtn.textContent = '再開';
      } else {
        canvas.style.animationPlayState = 'running';
        pauseBtn.textContent = '一時停止';
      }
    }
  });
  
  // 特別イベント保存
  saveSpecialBtn.addEventListener('click', () => {
    SPECIAL_EVENTS.angel.probability = parseFloat(angelProbability.value) / 100;
    SPECIAL_EVENTS.angel.penalty = angelPenalty.value.trim() || DEFAULT_SPECIAL_EVENTS.angel.penalty;
    SPECIAL_EVENTS.god.probability = parseFloat(godProbability.value) / 100;
    SPECIAL_EVENTS.god.penalty = godPenalty.value.trim() || DEFAULT_SPECIAL_EVENTS.god.penalty;
    saveSpecialEvents();
    alert('特別イベントを保存しました');
  });
});

// 特別イベント表示
function showSpecialEvent(type) {
  const messages = {
    angel: '天国罰解放！',
    god: '地獄罰解放！'
  };
  specialMessageEl.textContent = messages[type];
  specialMessageEl.className = `special-message ${type}`;
  specialPenaltyEl.textContent = SPECIAL_EVENTS[type].penalty;
  specialPenaltyEl.className = 'special-penalty';
  specialOverlay.style.display = 'flex';
  
  // 2秒後にメッセージを隠し、penaltyを表示
  setTimeout(() => {
    specialMessageEl.style.display = 'none';
    specialPenaltyEl.style.opacity = '1';
  }, 2000);
  
  // 5秒後にオーバーレイを隠す
  setTimeout(() => {
    specialOverlay.style.display = 'none';
    specialMessageEl.style.display = 'block'; // 次回用にリセット
    specialPenaltyEl.style.opacity = '0';
  }, 5000);
}

spinBtn.addEventListener('click', spin);


