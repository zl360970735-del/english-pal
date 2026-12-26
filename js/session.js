/* ============ session.js — 答题引擎（一屏一题 / 即时反馈 / 不阻断） ============ */
"use strict";

const Session = {
  active: false,
  nodeId: null,          // 复习会话为 null
  unit: null,
  node: null,
  questions: [],
  index: 0,
  xpEarned: 0,
  firstTryCorrect: 0,
  wrongWords: [],        // 本次答错的词条对象（去重）
  _timer: null,
  _retried: false,
  _answered: false,
  _orderState: null,

  /* ---------- 入口 ---------- */
  startNode(unit, node) {
    this.unit = unit; this.node = node; this.nodeId = node.id;
    this.questions = this._buildForNode(unit, node.kind);
    this._begin();
  },

  startReview(wordIds) {
    const words = wordIds.map((id) => Content.wordById(id)).filter(Boolean);
    this.unit = null; this.node = null; this.nodeId = null;
    this.questions = words.map((w) => this._reviewQuestion(w));
    this._begin();
  },

  _begin() {
    this.index = 0; this.xpEarned = 0; this.firstTryCorrect = 0; this.wrongWords = [];
    this.active = true;
    $("#session-overlay").hidden = false;
    $("#session-summary").hidden = true;
    $("#session-close").hidden = false;
    this._timer = setInterval(() => {
      if (document.visibilityState === "visible") Store.addSeconds(1);
    }, 1000);
    this.renderQuestion();
  },

  /* ---------- 出题 ---------- */
  _buildForNode(unit, kind) {
    const qs = [];
    if (kind === "words") {
      const words = shuffle(unit.words).slice(0, 10);
      for (const w of words) qs.push(this._wordQuestion(w, unit));
    } else if (kind === "sentences") {
      const sents = shuffle(unit.sentences);
      const order = sents.slice(0, 4), blank = sents.slice(4, 7), zh = sents.slice(7, 10);
      for (const s of order) qs.push({ type: "order", sent: s });
      for (const s of blank) qs.push({ type: "blank", sent: s });
      for (const s of zh) qs.push({ type: "zh2en-s", sent: s, unit });
    } else { // mixed
      const words = shuffle(unit.words).slice(0, 5);
      const sents = shuffle(unit.sentences);
      for (const w of words) qs.push(this._wordQuestion(w, unit));
      for (const s of sents.slice(0, 3)) qs.push({ type: "blank", sent: s });
      for (const s of sents.slice(3, 5)) qs.push({ type: "read", sent: s });
    }
    return shuffle(qs);
  },

  _wordQuestion(w, unit) {
    const types = ["zh2en", "listen"];
    if (w.emoji) types.push("pic");
    const type = types[Math.floor(Math.random() * types.length)];
    return { type, word: w, unit };
  },

  _reviewQuestion(w) {
    const unit = Content.unitOfWord(w.id);
    const types = ["zh2en", "listen"];
    if (w.emoji) types.push("pic");
    return this._wordQuestion(w, unit);
  },

  _distractorWords(unit, excludeId, n) {
    const excludeWord = unit.words.find((x) => x.id === excludeId);
    const pool = unit.words.filter((w) => w.id !== excludeId && (!excludeWord || w.en !== excludeWord.en));
    return shuffle(pool).slice(0, n).map((w) => w.en);
  },

  /* ---------- 渲染 ---------- */
  renderQuestion() {
    const q = this.questions[this.index];
    this._retried = false; this._answered = false;
    $("#session-summary").hidden = true;
    $("#q-fb").innerHTML = "";
    $("#session-count").textContent = (this.index + 1) + " / " + this.questions.length;
    $("#session-progress").style.width = Math.round((this.index / this.questions.length) * 100) + "%";

    const card = $("#q-card");
    card.className = "q-card";
    if (q.type === "pic") this._renderPic(card, q);
    else if (q.type === "listen") this._renderListen(card, q);
    else if (q.type === "zh2en") this._renderZh2en(card, q);
    else if (q.type === "order") this._renderOrder(card, q);
    else if (q.type === "blank") this._renderBlank(card, q);
    else if (q.type === "zh2en-s") this._renderZh2enS(card, q);
    else if (q.type === "read") this._renderRead(card, q);
  },

  _qTitle(t) { return '<div class="q-title">' + t + "</div>"; },

  _renderPic(card, q) {
    const w = q.word;
    card.innerHTML = this._qTitle("看图选词") +
      '<div class="q-emoji">' + (w.emoji || "❓") + "</div>" +
      '<div class="q-prompt muted">下面哪个是它？</div>' +
      this._optionRow(shuffle([w.en, ...this._distractorWords(q.unit, w.id, 3)]), w.en, w);
  },

  _renderListen(card, q) {
    const w = q.word;
    card.innerHTML = this._qTitle("听音选词") +
      '<button class="btn-audio" id="btn-replay">🔊 再听一遍</button>' +
      '<div class="q-prompt muted">听到的是哪个词？</div>' +
      this._optionRow(shuffle([w.en, ...this._distractorWords(q.unit, w.id, 3)]), w.en, w);
    setTimeout(() => Speech.speak(w.en), 250);
    $("#btn-replay").onclick = () => Speech.speak(w.en);
  },

  _renderZh2en(card, q) {
    const w = q.word;
    card.innerHTML = this._qTitle("中译英") +
      '<div class="q-word-zh">' + esc(w.zh) + "</div>" +
      '<div class="q-prompt muted">选出对应的英文</div>' +
      this._optionRow(shuffle([w.en, ...this._distractorWords(q.unit, w.id, 3)]), w.en, w);
  },

  _renderZh2enS(card, q) {
    const s = q.sent;
    const others = shuffle(q.unit.sentences.filter((x) => x.id !== s.id)).slice(0, 3).map((x) => x.en);
    card.innerHTML = this._qTitle("中译英（句子）") +
      '<div class="q-word-zh">' + esc(s.zh) + "</div>" +
      '<div class="q-prompt muted">选出对应的英文句子</div>' +
      this._optionRow(shuffle([s.en, ...others]), s.en, null, s);
  },

  _renderBlank(card, q) {
    const s = q.sent;
    const tokens = s.en.split(" ");
    const candidates = tokens.map((t, i) => ({ t, i })).filter((x) => x.i > 0 && x.t.replace(/[^A-Za-z]/g, "").length > 2);
    const pickOne = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : { t: tokens[0], i: 0 };
    const others = shuffle(tokens.filter((t) => t !== pickOne.t)).slice(0, 2);
    while (others.length < 2) others.push("…");
    const display = tokens.map((t, i) => (i === pickOne.i ? "____" : t)).join(" ");
    card.innerHTML = this._qTitle("填缺词") +
      '<div class="q-sentence">' + esc(display) + "</div>" +
      '<div class="q-prompt muted">选出缺少的词</div>' +
      this._optionRow(shuffle([pickOne.t, ...others]), pickOne.t, null, s);
  },

  _renderOrder(card, q) {
    const s = q.sent;
    const tokens = s.en.split(" ");
    // 加 1 个干扰词块（从本单元其他句子里借一个词）
    const decoyWords = [];
    q.unit.sentences.filter((x) => x.id !== s.id).forEach((x) => { x.en.split(" ").forEach((t) => decoyWords.push(t)); });
    const decoyPool = decoyWords
      .filter((t) => !tokens.includes(t) && t.replace(/[^A-Za-z]/g, "").length > 2);
    const decoy = decoyPool.length ? decoyPool[Math.floor(Math.random() * decoyPool.length)] : null;
    const all = shuffle([...tokens, ...(decoy ? [decoy] : [])]);
    this._orderState = { tokens, all, answer: [] };
    card.innerHTML = this._qTitle("连词成句") +
      '<div class="q-sentence-zh">' + esc(s.zh) + "</div>" +
      '<div class="order-answer" id="order-answer"><span class="muted">点下方词块，按顺序拼出句子</span></div>' +
      '<div class="order-pool" id="order-pool"></div>' +
      '<div class="order-actions"><button class="btn-primary" id="btn-order-check">检查</button></div>';
    this._renderOrderTiles();
    $("#btn-order-check").onclick = () => this._checkOrder(s);
  },

  _renderOrderTiles() {
    const st = this._orderState;
    const pool = $("#order-pool"), ans = $("#order-answer");
    pool.innerHTML = ""; ans.innerHTML = "";
    st.all.forEach((t, i) => {
      const inAns = st.answer.includes(i);
      const b = document.createElement("button");
      b.className = "tile" + (inAns ? " used" : "");
      b.textContent = t;
      b.onclick = () => {
        if (this._answered) return;
        if (inAns) st.answer = st.answer.filter((x) => x !== i);
        else st.answer.push(i);
        this._renderOrderTiles();
      };
      (inAns ? ans : pool).appendChild(b);
    });
    if (st.answer.length === 0) ans.innerHTML = '<span class="muted">点下方词块，按顺序拼出句子</span>';
  },

  _checkOrder(s) {
    if (this._answered) return;
    const st = this._orderState;
    if (st.answer.length !== st.tokens.length) { toast("还有词块没放在答案里"); return; }
    const built = st.answer.map((i) => st.all[i]).join(" ");
    if (built === s.en) this._succeed(null);
    else this._fail(null, "正确答案：" + s.en + " —— " + s.zh, s);
  },

  _renderRead(card, q) {
    const s = q.sent;
    const supported = Speech.canRecognize();
    card.innerHTML = this._qTitle("跟读评分") +
      '<div class="q-sentence">' + esc(s.en) + "</div>" +
      '<div class="q-sentence-zh">' + esc(s.zh) + "</div>" +
      '<div class="read-actions">' +
        '<button class="btn-audio" id="btn-read-demo">🔊 听示范</button>' +
        (supported
          ? '<button class="btn-primary" id="btn-read-go">🎙️ 开始跟读</button>'
          : '<button class="btn-ghost" id="btn-read-self">我读完了（自评通过）</button>') +
      "</div>" +
      '<div class="read-result muted" id="read-result"></div>';
    $("#btn-read-demo").onclick = () => Speech.speak(s.en);
    setTimeout(() => Speech.speak(s.en), 250);
    if (supported) {
      $("#btn-read-go").onclick = async () => {
        const res = $("#read-result");
        res.textContent = "请朗读上面的句子…";
        try {
          const { transcript } = await Speech.recognize();
          const { score, ok } = Speech.score(s.en, transcript);
          res.innerHTML = "识别到：" + esc(transcript) + "（相似度 " + Math.round(score * 100) + "%）";
          if (ok) this._succeed(null);
          else this._fail(null, "没关系，再听一遍示范跟读试试。参考：" + s.en, s);
        } catch (e) {
          res.textContent = "没有听清，再试一次，或者点「听示范」多听几遍。";
        }
      };
    } else {
      $("#btn-read-self").onclick = () => this._succeed(null);
    }
  },

  _optionRow(options, correctEn, word, sent) {
    const id = "opts-" + Math.random().toString(36).slice(2);
    const html = '<div class="option-grid" id="' + id + '">' +
      options.map((o) => '<button class="option-btn" data-v="' + escAttr(o) + '">' + esc(o) + "</button>").join("") +
      "</div>";
    setTimeout(() => {
      const grid = document.getElementById(id);
      if (!grid) return;
      grid.querySelectorAll(".option-btn").forEach((btn) => {
        btn.onclick = () => {
          if (this._answered) return;
          if (btn.dataset.v === correctEn) { btn.classList.add("right"); this._succeed(word); }
          else { btn.classList.add("wrongbtn"); this._fail(word, null, sent); btn.disabled = false; }
        };
      });
    }, 0);
    return html;
  },

  /* ---------- 反馈 ---------- */
  _succeed(word) {
    this._answered = true;
    Speech.beep("ok");
    const gain = this._retried ? 1 : 2;
    this.xpEarned += gain;
    Store.addXP(gain);
    if (!this._retried) this.firstTryCorrect++;
    if (this.nodeId === null && word) Store.srsReview(word.id, true); // 复习会话
    toast("+" + gain + " XP");
    this._showFb(true, null);
    setTimeout(() => this.next(), 750);
  },

  _fail(word, customMsg, sent) {
    Speech.beep("no");
    if (word && !this.wrongWords.some((w) => w.id === word.id)) {
      this.wrongWords.push(word);
      if (this.nodeId !== null) Store.srsWrong(word.id); // 关卡会话：错词入 SRS 队列
    }
    let msg = customMsg;
    if (!msg) {
      if (word) msg = "正确答案：" + word.en + " " + word.phonetic + " —— " + word.zh;
      else if (sent) msg = "正确答案：" + sent.en + " —— " + sent.zh;
    }
    this._showFb(false, msg);
  },

  _showFb(ok, msg) {
    const fb = $("#q-fb");
    if (ok) {
      fb.innerHTML = '<div class="fb fb-ok">✓ 很好！</div>';
    } else {
      fb.innerHTML = '<div class="fb fb-bad"><div class="fb-msg">' + esc(msg || "") + "</div>" +
        '<div class="fb-actions">' +
          '<button class="btn-ghost" id="fb-retry">再试一次</button>' +
          '<button class="btn-ghost" id="fb-next">看答案，下一题</button>' +
        "</div></div>";
      $("#fb-retry").onclick = () => {
        this._retried = true;
        fb.innerHTML = "";
        // 重置按钮状态，允许重选
        $("#q-card").querySelectorAll(".option-btn").forEach((b) => b.classList.remove("wrongbtn"));
        if (this.questions[this.index].type === "order") {
          // 保留词块，允许重新拼
        }
      };
      $("#fb-next").onclick = () => this.next();
    }
  },

  next() {
    this.index++;
    if (this.index >= this.questions.length) this.finish();
    else this.renderQuestion();
  },

  /* ---------- 结算 ---------- */
  finish() {
    clearInterval(this._timer); this._timer = null;
    this.active = false;
    Speech.stop();
    Speech.beep("done");
    if (this.nodeId) {
      Store.data.nodes[this.nodeId] = { done: true, at: Date.now() };
      Store.data.sessions++;
      Store.persist();
    }
    $("#q-card").innerHTML = "";
    $("#q-fb").innerHTML = "";
    $("#session-count").textContent = "";
    $("#session-progress").style.width = "100%";
    const sum = $("#session-summary");
    sum.hidden = false;
    const wrongHtml = this.wrongWords.length
      ? '<div class="sum-wrong"><b>本次错词（已进入复习队列）：</b><br>' +
        this.wrongWords.map((w) => esc(w.en + " · " + w.zh)).join("<br>") + "</div>"
      : '<div class="sum-wrong none">全部答对，太棒了！</div>';
    const nextUnitId = (this.node && this.node.unitId) || (this.unit && this.unit.id);
    const nextInfo = this.nodeId ? nextNodeAfter(nextUnitId, this.nodeId) : null;
    sum.innerHTML =
      '<div class="sum-emoji">🎉</div>' +
      "<h2>" + (this.nodeId ? "关卡完成！" : "复习完成！") + "</h2>" +
      '<p class="muted">获得 ' + this.xpEarned + " XP · 一次答对 " + this.firstTryCorrect + " / " + this.questions.length + "</p>" +
      wrongHtml +
      '<div class="sum-actions">' +
        (nextInfo ? '<button class="btn-primary" id="sum-next">进入下一关 →</button>' : "") +
        (this.wrongWords.length ? '<button class="btn-ghost" id="sum-review">马上复习错词</button>' : "") +
        '<button class="btn-ghost" id="sum-back">返回地图</button>' +
      "</div>";
    if (nextInfo) {
      $("#sum-next").onclick = () => { this.close(); Path.render(); Session.startNode(nextInfo.unit, nextInfo.node); };
    }
    const rv = $("#sum-review");
    if (rv) rv.onclick = () => { const ids = this.wrongWords.map((w) => w.id); this.close(); Session.startReview(ids); };
    $("#sum-back").onclick = () => { this.close(); Path.render(); };
    $("#session-close").hidden = true;
  },

  close() {
    clearInterval(this._timer); this._timer = null;
    this.active = false;
    Speech.stop();
    $("#session-overlay").hidden = true;
    Vocab.render(); Stats.render(); Path.render(); Topbar.render();
  },
};

/* ---------- 工具 ---------- */
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function escAttr(s) { return esc(s).replace(/"/g, "&quot;"); }