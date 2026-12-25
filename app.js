/* ============ EnglishPal 主逻辑 ============ */
"use strict";

/* ---------- 存档 ---------- */
const SAVE_KEY = "englishpal_save_v1";

function todayStr(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function yesterdayStr() {
  const d = new Date(); d.setDate(d.getDate() - 1); return todayStr(d);
}
function addMinutes(min) { return Date.now() + min * 60 * 1000; }
function addDays(n) { return Date.now() + n * 86400 * 1000; }

function defaultSave() {
  return {
    xp: 0,
    streak: 0,
    lastStudyDate: null,
    dailyNew: 10,
    studiedToday: 0,          // 今日已学卡片数（复习+新词）
    newToday: 0,              // 今日新词数
    chatsDone: 0,             // 完成的对话场景数
    totalCardsReviewed: 0,
    srs: {},                  // id -> {box, due, seen}  box: 0不认识 1模糊 2认识+
  };
}
let save = loadSave();
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return Object.assign(defaultSave(), JSON.parse(raw));
  } catch (e) { /* ignore */ }
  return defaultSave();
}
function persist() { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }

/* ---------- 等级 ---------- */
const LEVELS = [
  { xp: 0, name: "英语学徒" }, { xp: 100, name: "初级练习生" }, { xp: 300, name: "进阶学习者" },
  { xp: 600, name: "口语达人" }, { xp: 1000, name: "词汇高手" }, { xp: 1500, name: "英语达人" },
  { xp: 2500, name: "准母语者" }, { xp: 4000, name: "英语大师" },
];
function levelInfo(xp) {
  let cur = LEVELS[0], next = null;
  for (const l of LEVELS) { if (xp >= l.xp) cur = l; else { next = l; break; } }
  const pct = next ? Math.round(((xp - cur.xp) / (next.xp - cur.xp)) * 100) : 100;
  return { cur, next, pct };
}
function addXP(n) { save.xp += n; refreshTop(); }

/* ---------- 打卡 ---------- */
function touchStreak() {
  const t = todayStr();
  if (save.lastStudyDate === t) return;
  save.streak = (save.lastStudyDate === yesterdayStr()) ? save.streak + 1 : 1;
  save.lastStudyDate = t;
}

/* ---------- SRS 逻辑 ---------- */
function srsOf(id) {
  if (!save.srs[id]) save.srs[id] = { box: 0, due: 0, seen: 0 };
  return save.srs[id];
}
function isDue(id) { const s = save.srs[id]; return s && s.seen > 0 && s.due <= Date.now(); }
function isLearned(id) { const s = save.srs[id]; return s && s.seen > 0; }

/* 评分：0不认识 1模糊 2认识 */
function applyRate(id, rate) {
  const s = srsOf(id);
  if (rate === 0) { s.box = 0; s.due = addMinutes(10); }
  else if (rate === 1) { s.box = 1; s.due = addDays(1); }
  else {
    s.box = Math.min(s.box + 1, 5);
    const intervals = [0, 1, 3, 7, 14, 30];
    s.due = addDays(Math.max(1, intervals[s.box]));
  }
  s.seen++;
  save.totalCardsReviewed++;
  persist();
}

/* ---------- 今日任务队列 ---------- */
function buildSessionQueue() {
  // 到期复习词（最多 20 个）+ 新词（按每日限额）
  const dueIds = WORD_LIST.filter(w => isDue(w.id)).map(w => w.id).slice(0, 20);
  const newQuota = Math.max(0, save.dailyNew - save.newToday);
  const newIds = WORD_LIST.filter(w => !isLearned(w.id)).map(w => w.id).slice(0, newQuota);
  // 交错排列：先新词后复习穿插
  const queue = [];
  const maxLen = Math.max(newIds.length, dueIds.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < newIds.length) queue.push({ id: newIds[i], isNew: true });
    if (i < dueIds.length) queue.push({ id: dueIds[i], isNew: false });
  }
  return queue;
}

/* ---------- DOM ---------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function refreshTop() {
  $("#stat-streak").textContent = save.streak;
  $("#stat-xp").textContent = save.xp;
  $("#stat-due").textContent = WORD_LIST.filter(w => isDue(w.id)).length;
}

function renderLearnView() {
  const queue = buildSessionQueue();
  const totalPlanned = Math.min(queue.length, 999);
  const doneToday = save.studiedToday;
  $("#learn-sub").textContent = queue.length === 0
    ? "今日任务已完成！明天再来保持连胜 🔥"
    : `待复习 ${WORD_LIST.filter(w => isDue(w.id)).length} 个 · 新词 ${save.dailyNew - save.newToday} 个可学`;
  const btn = $("#btn-start-session");
  btn.disabled = queue.length === 0;
  btn.textContent = queue.length === 0 ? "今日已完成 ✓" : `开始今日任务（${queue.length} 张卡片）`;
  const pct = Math.min(100, Math.round((doneToday / Math.max(1, doneToday + queue.length)) * 100));
  $("#learn-progress").style.width = pct + "%";

  // 分类统计
  const catGrid = $("#cat-grid");
  catGrid.innerHTML = "";
  let totalLearned = 0;
  for (const [key, c] of Object.entries(CATEGORIES)) {
    const words = WORD_LIST.filter(w => w.cat === key);
    const learned = words.filter(w => isLearned(w.id)).length;
    totalLearned += learned;
    const card = document.createElement("div");
    card.className = "cat-card";
    card.innerHTML = `<div class="cat-emoji">${c.emoji}</div>
      <div class="cat-name">${c.name}</div>
      <div class="cat-count">${learned}/${words.length} 已学</div>`;
    card.onclick = () => openCategory(key);
    catGrid.appendChild(card);
  }
  $("#cat-summary").textContent = `共 ${totalLearned}/${WORD_LIST.length}`;
  renderWordList($("#word-list"), WORD_LIST, $("#word-search").value);
}

function statusBadge(w) {
  if (!isLearned(w.id)) return '<span class="word-status status-new">新词</span>';
  if (isDue(w.id)) return '<span class="word-status status-due">待复习</span>';
  return '<span class="word-status status-learned">已学</span>';
}

function renderWordList(ul, words, filter) {
  ul.innerHTML = "";
  const f = (filter || "").trim().toLowerCase();
  const shown = f ? words.filter(w => w.word.toLowerCase().includes(f)) : words;
  for (const w of shown) {
    const li = document.createElement("li");
    li.className = "word-item";
    li.innerHTML = `<div class="word-main"><b>${w.word}</b><span class="phonetic">${w.phonetic}</span>
      <div class="meaning">${w.pos} ${w.meaning}</div></div>${statusBadge(w)}`;
    ul.appendChild(li);
  }
  if (shown.length === 0) ul.innerHTML = '<li class="word-item muted">没有匹配的单词</li>';
}

/* ---------- 学习会话 ---------- */
let session = null; // {queue, index, flipped}

function startSession() {
  const queue = buildSessionQueue();
  if (queue.length === 0) return;
  session = { queue, index: 0, flipped: false };
  $("#session-overlay").hidden = false;
  $("#session-done").hidden = true;
  showSessionCard();
}

function showSessionCard() {
  const item = session.queue[session.index];
  const w = WORD_LIST[item.id];
  session.flipped = false;
  $("#fc-word").textContent = w.word;
  $("#fc-phonetic").textContent = w.phonetic;
  $("#fc-pos").textContent = w.pos;
  $("#fc-meaning").textContent = w.meaning;
  $("#fc-example").textContent = w.example;
  $("#fc-example-cn").textContent = w.exampleCn;
  $("#fc-back").hidden = true;
  $("#fc-hint").hidden = false;
  $("#session-actions").hidden = true;
  $("#session-count").textContent = (session.index + 1) + "/" + session.queue.length;
  $("#session-progress").style.width = Math.round((session.index / session.queue.length) * 100) + "%";
}

function flipCard() {
  if (session.flipped) return;
  session.flipped = true;
  $("#fc-back").hidden = false;
  $("#fc-hint").hidden = true;
  $("#session-actions").hidden = false;
}

function rateCurrent(rate) {
  const item = session.queue[session.index];
  applyRate(item.id, rate);
  save.studiedToday++;
  if (item.isNew) save.newToday++;
  addXP(rate === 2 ? 2 : rate === 1 ? 3 : 5); // 不认识加分更多，鼓励反复复习
  touchStreak();
  persist();
  session.index++;
  if (session.index >= session.queue.length) {
    $("#session-progress").style.width = "100%";
    $("#session-actions").hidden = true;
    $("#session-done").hidden = false;
    const m = Math.floor(save.studiedToday / 1) ;
    $("#done-detail").textContent = `本次学习 ${session.queue.length} 张卡片 · 连胜 ${save.streak} 天 · 总经验 ${save.xp} XP`;
  } else {
    showSessionCard();
  }
  refreshTop();
}

function closeSession() {
  $("#session-overlay").hidden = true;
  session = null;
  renderLearnView();
  renderMeView();
}

/* ---------- 分类弹层 ---------- */
function openCategory(key) {
  $("#cat-overlay").hidden = false;
  $("#cat-title").textContent = CATEGORIES[key].emoji + " " + CATEGORIES[key].name;
  renderWordList($("#cat-word-list"), WORD_LIST.filter(w => w.cat === key), "");
}

/* ---------- 对话 ---------- */
let chat = null; // {scenario, step, done}

function renderScenarios() {
  const grid = $("#scenario-grid");
  grid.innerHTML = "";
  for (const sc of SCENARIOS) {
    const card = document.createElement("div");
    card.className = "scenario-card";
    card.innerHTML = `<div class="scenario-emoji">${sc.emoji}</div>
      <div class="scenario-info"><b>${sc.name}</b><p>${sc.desc} · ${sc.steps.length} 轮对话</p></div>`;
    card.onclick = () => startChat(sc);
    grid.appendChild(card);
  }
}

function startChat(sc) {
  chat = { scenario: sc, step: 0 };
  $("#chat-scenarios").hidden = true;
  $("#chat-room").hidden = false;
  $("#chat-title").textContent = sc.emoji + " " + sc.name;
  $("#chat-subtitle").textContent = `模拟陪练 · ${sc.npcName}`;
  $("#chat-log").innerHTML = "";
  pushNPC(sc.steps[0].npc);
  renderSuggestions();
}

function pushBubble(cls, html) {
  const log = $("#chat-log");
  const div = document.createElement("div");
  div.className = "bubble " + cls;
  div.innerHTML = html;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return div;
}
function pushNPC(text) {
  pushBubble("npc", `<span class="npc-name">${chat.scenario.npcName}</span>${escapeHtml(text)}`);
}
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderSuggestions() {
  const box = $("#chat-suggestions");
  box.innerHTML = "";
  if (!chat || chat.step >= chat.scenario.steps.length) return;
  for (const opt of chat.scenario.steps[chat.step].options) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "suggestion-chip";
    chip.textContent = opt;
    chip.onclick = () => sendReply(opt, true);
    box.appendChild(chip);
  }
}

function checkCorrections(text) {
  const notes = [];
  for (const rule of CORRECTIONS) {
    if (rule.re.test(text)) notes.push(`💡 ${rule.fix} —— ${rule.tip}`);
  }
  for (const p of PRAISE_PATTERNS) {
    if (p.re.test(text)) notes.push(p.msg);
    break; // 只取第一条匹配的表扬，避免刷屏
  }
  return notes;
}

function sendReply(text, fromChip) {
  if (!chat || chat.step >= chat.scenario.steps.length) return;
  text = text.trim();
  if (!text) return;
  pushBubble("me", escapeHtml(text));
  $("#chat-input").value = "";

  // 模拟 AI 助手纠错（仅自由输入时）
  if (!fromChip) {
    const notes = checkCorrections(text);
    for (const n of notes) {
      if (n.startsWith("💡")) pushBubble("correction", n);
    }
    // 延迟给正向反馈
    const praise = PRAISE_PATTERNS.find(p => p.re.test(text));
    if (praise && !notes.some(n => n === praise.msg)) {
      setTimeout(() => pushBubble("correction", praise.msg), 300);
    }
  }

  const step = chat.scenario.steps[chat.step];
  chat.step++;
  setTimeout(() => {
    if (chat.step < chat.scenario.steps.length) {
      pushNPC(chat.scenario.steps[chat.step].npc);
      renderSuggestions();
    } else {
      finishChat();
    }
  }, 350);
}

function finishChat() {
  $("#chat-suggestions").innerHTML = "";
  const sc = chat.scenario;
  pushBubble("npc", escapeHtml("(场景练习完成 🎉)"));
  const card = document.createElement("div");
  card.className = "chat-done-card";
  card.innerHTML = `<b>场景完成！+10 XP</b><br>
    <span style="font-size:12px;color:#5a6b63">相关词汇可去「背单词」里复习：${sc.words.join("、")}</span>`;
  $("#chat-log").appendChild(card);
  $("#chat-log").scrollTop = $("#chat-log").scrollHeight;
  save.chatsDone++;
  addXP(10);
  touchStreak();
  persist();
  renderMeView();
}

function backToScenarios() {
  chat = null;
  $("#chat-room").hidden = true;
  $("#chat-scenarios").hidden = false;
}

/* ---------- 我的 ---------- */
function renderMeView() {
  const lv = levelInfo(save.xp);
  $("#me-avatar").textContent = "L" + (LEVELS.indexOf(lv.cur) + 1);
  $("#me-level").textContent = lv.cur.name;
  $("#me-xp-text").textContent = save.xp + " XP" + (lv.next ? ` · 距「${lv.next.name}」还差 ${lv.next.xp - save.xp} XP` : " · 已达最高等级！");
  $("#me-level-progress").style.width = lv.pct + "%";

  const learned = WORD_LIST.filter(w => isLearned(w.id)).length;
  const due = WORD_LIST.filter(w => isDue(w.id)).length;
  const boxes = [
    [save.streak, "🔥 连胜天数"], [learned, "📖 已学单词"], [due, "⏰ 待复习"],
    [save.chatsDone, "💬 完成对话"], [save.totalCardsReviewed, "🔄 累计复习"], [save.newToday + "/" + save.dailyNew, "🆕 今日新词"],
  ];
  $("#stats-grid").innerHTML = boxes.map(([n, l]) =>
    `<div class="stat-box"><div class="num">${n}</div><div class="lbl">${l}</div></div>`).join("");

  $("#set-daily-new").value = String(save.dailyNew);
}

/* ---------- 视图切换 ---------- */
function switchView(name) {
  $$(".view").forEach(v => v.classList.remove("active"));
  $("#view-" + name).classList.add("active");
  $$(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === name));
  if (name === "learn") renderLearnView();
  if (name === "me") renderMeView();
}

/* ---------- 每日重置检查 ---------- */
function dailyRollover() {
  const t = todayStr();
  if (save._day !== t) {
    save.studiedToday = 0;
    save.newToday = 0;
    save._day = t;
    // 连胜中断检测：昨天没学 → 清零
    if (save.lastStudyDate && save.lastStudyDate !== t && save.lastStudyDate !== yesterdayStr()) {
      save.streak = 0;
    }
    persist();
  }
}

/* ---------- 事件绑定 ---------- */
function bindEvents() {
  $$(".tab").forEach(t => t.onclick = () => switchView(t.dataset.view));
  $("#btn-start-session").onclick = startSession;
  $("#flashcard").onclick = flipCard;
  $$(".rate-btn").forEach(b => b.onclick = () => rateCurrent(Number(b.dataset.rate)));
  $("#btn-session-close").onclick = () => { if (confirm("退出本次学习？进度已保存的部分不会丢失。")) closeSession(); };
  $("#btn-done-close").onclick = closeSession;
  $("#btn-cat-close").onclick = () => { $("#cat-overlay").hidden = true; };
  $("#cat-overlay").onclick = (e) => { if (e.target.id === "cat-overlay") $("#cat-overlay").hidden = true; };
  $("#word-search").oninput = () => renderWordList($("#word-list"), WORD_LIST, $("#word-search").value);
  $("#btn-chat-back").onclick = backToScenarios;
  $("#chat-form").onsubmit = (e) => { e.preventDefault(); sendReply($("#chat-input").value, false); };
  $("#set-daily-new").onchange = (e) => { save.dailyNew = Number(e.target.value); persist(); renderLearnView(); };
  $("#btn-reset").onclick = () => {
    if (confirm("确定要清空所有学习进度吗？此操作不可恢复。")) {
      localStorage.removeItem(SAVE_KEY);
      save = defaultSave();
      location.reload();
    }
  };
  // PWA 安装
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredPrompt = e; });
  $("#btn-install").onclick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
    } else {
      alert("如果浏览器没有弹出安装提示：\n点浏览器右上角 ⋮ 菜单 → 「添加到主屏幕 / 安装应用」即可把 EnglishPal 装到手机桌面上。");
    }
  };
  $("#chip-streak").onclick = () => switchView("me");
  $("#chip-xp").onclick = () => switchView("me");
  $("#chip-due").onclick = () => switchView("learn");
}

/* ---------- 启动 ---------- */
function init() {
  dailyRollover();
  bindEvents();
  renderScenarios();
  renderLearnView();
  renderMeView();
  refreshTop();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}
document.addEventListener("DOMContentLoaded", init);