/* ============ session.js — 答题引擎 v3 ============
 * 一屏一题 / 即时反馈 / 不阻断 / 章节制 / 连击音阶
 * 题型：看图选词、听音选词、中译英(词/句)、连词成句、填缺词、跟读、
 *       配对、键盘输入、听写、对话补全
 */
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
  wrongWords: [],
  combo: 0,              // 连击（连续一次答对）
  _timer: null,
  _retried: false,
  _answered: false,
  _orderState: null,
  _matchState: null,
  _chunkSize: 4,
  _chapterFirst: 0,      // 当前章节内一次答对数
  _hintUsed: false,

  /* ---------- 入口 ---------- */
  startNode(unit, node) {
    this.unit = unit; this.node = node; this.nodeId = node.id;
    this.questions = this._buildForNode(unit, node.kind);
    this._begin();
  },

  startReview(wordIds) {
    const words = wordIds.map((id) => Content.wordById(id)).filter(Boolean);
    this.unit = null; this.node = null; this.nodeId = null;
    // 智能复习：混合题型（含拼写/听写，强化输出）
    this.questions = shuffle(words).map((w) => this._reviewQuestion(w));
    this._begin();
  },

  /** 复习专用题型：比新学关卡更侧重「输出」（拼写/听写） */
  _reviewQuestion(w) {
    const unit = Content.unitOfWord(w.id);
    const types = ["zh2en", "listen", "type"];
    if (w.emoji) types.push("pic");
    if (Math.random() < 0.4) types.push("dictation");
    const type = types[Math.floor(Math.random() * types.length)];
    return { type, word: w, unit };
  },

  _begin() {
    this.index = 0; this.xpEarned = 0; this.firstTryCorrect = 0;
    this.wrongWords = []; this.combo = 0; this._chapterFirst = 0;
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
    const words = shuffle(unit.words);
    const sents = shuffle(unit.sentences);

    if (kind === "words" && unit.type === "letters") {
      // 字母单元：字形/读音/首字母 三种逻辑题，图文强关联
      qs.push(...this._buildLetters(unit));
    } else if (kind === "words") {
      // 8 道选择 + 1 配对 + 1 键盘输入
      for (let i = 0; i < 8 && i < words.length; i++) qs.push(this._wordQuestion(words[i], unit));
      qs.push(this._matchQuestion(unit, words.slice(8, 12).length >= 4 ? words.slice(8, 12) : words.slice(0, 4)));
      qs.push(this._typeQuestion(unit, words[8] || words[0]));
    } else if (kind === "sentences") {
      // 4 连词成句 + 2 填缺词 + 2 中译英句 + 2 对话补全
      sents.slice(0, 4).forEach((s) => qs.push({ type: "order", sent: s, unit }));
      sents.slice(4, 6).forEach((s) => qs.push({ type: "blank", sent: s, unit }));
      sents.slice(6, 8).forEach((s) => qs.push({ type: "zh2en-s", sent: s, unit }));
      this._addDialogues(qs, unit, 2);
    } else if (kind === "dialogue") {
      // 每段对话：1 道选回应 + 1 道把回应连词成句；不足 8 题用填缺词补
      const dlgs = shuffle(unit.dialogues || []);
      dlgs.forEach((d) => {
        qs.push({ type: "dialogue", dlg: d, unit });
        qs.push({ type: "order", sent: { id: "dlg-a-" + d.q.en, en: d.a.en, zh: d.a.zh }, unit });
      });
      const spare = shuffle(unit.sentences);
      let si = 0;
      while (qs.length < 8 && si < spare.length) {
        qs.push({ type: "blank", sent: spare[si], unit });
        si++;
      }
    } else if (kind === "reading") {
      // 每篇短文的理解题；不足用词题补
      (unit.readings || []).forEach((r) => {
        (r.questions || []).forEach((qq) => qs.push({ type: "readq", passage: r, question: qq, unit }));
      });
      const spare = shuffle(unit.words);
      let wi = 0;
      while (qs.length < 8 && wi < spare.length) {
        qs.push(this._wordQuestion(spare[wi], unit));
        wi++;
      }
    } else { // mixed：4 词 + 2 填缺 + 1 连词 + 1 对话 + 1 输入 + 1 跟读
      for (let i = 0; i < 4 && i < words.length; i++) qs.push(this._wordQuestion(words[i], unit));
      sents.slice(0, 2).forEach((s) => qs.push({ type: "blank", sent: s, unit }));
      if (sents[2]) qs.push({ type: "order", sent: sents[2], unit });
      this._addDialogues(qs, unit, 1);
      qs.push(this._typeQuestion(unit, words[4] || words[0]));
      if (sents[3]) qs.push({ type: "read", sent: sents[3], unit });
    }
    return shuffle(qs);
  },

  _addDialogues(qs, unit, n) {
    const dlgs = unit.dialogues || [];
    if (dlgs.length === 0) {
      // 无对话数据时退化为填缺词
      const sents = unit.sentences;
      for (let i = 0; i < n && i < sents.length; i++) qs.push({ type: "blank", sent: sents[i], unit });
      return;
    }
    const picked = shuffle(dlgs).slice(0, n);
    picked.forEach((d) => qs.push({ type: "dialogue", dlg: d, unit }));
  },

  _wordQuestion(w, unit) {
    const types = ["zh2en", "listen"];
    if (w.emoji) types.push("pic");
    const type = types[Math.floor(Math.random() * types.length)];
    return { type, word: w, unit };
  },

  _matchQuestion(unit, candidates) {
    const picked = (candidates && candidates.length >= 4 ? candidates : shuffle(unit.words)).slice(0, 4);
    return { type: "match", words: picked, unit };
  },

  _typeQuestion(unit, w) {
    return { type: "type", word: w, unit };
  },

  /* 字母单元出题：字形→读音、听音→字形、例词→首字母（图文强逻辑关联） */
  _buildLetters(unit) {
    const qs = [];
    const ws = shuffle(unit.words);
    // 3 道看字形选读音 + 3 道听音选字形 + 3 道例词选首字母 + 1 道字形配对
    const shapes = ws.slice(0, 3), sounds = ws.slice(3, 6), initials = ws.slice(6, 9);
    shapes.forEach((w) => qs.push({ type: "letterShape", word: w, unit }));
    sounds.forEach((w) => qs.push({ type: "letterSound", word: w, unit }));
    initials.forEach((w) => qs.push({ type: "initialLetter", word: w, unit }));
    qs.push(this._letterMatchQuestion(unit, ws.slice(9, 13).length >= 4 ? ws.slice(9, 13) : ws.slice(0, 4)));
    return shuffle(qs);
  },

  _letterMatchQuestion(unit, candidates) {
    const picked = (candidates && candidates.length >= 4 ? candidates : shuffle(unit.words)).slice(0, 4);
    return { type: "letterMatch", words: picked, unit };
  },

  /* 自适应难度干扰项：
   * 正确率高 → 同场景标签的相近词（更难分辨）
   * 正确率中等 → 本单元词
   * 正确率低/新手 → 跨单元随机词（更容易排除） */
  _distractorWords(unit, excludeId, n) {
    const target = unit.words.find((x) => x.id === excludeId);
    const acc = Store.recentAccuracy();
    let pool;
    if (acc !== null && acc >= 0.85) {
      // 困难：同标签词优先
      pool = Content.allWords().filter((w) => w.id !== excludeId && target && target.tags && w.tags &&
        w.tags.some((t) => target.tags.indexOf(t) >= 0));
      if (pool.length < n) {
        const extra = Content.allWords().filter((w) => w.id !== excludeId && (!target || w.en !== target.en) && pool.indexOf(w) < 0);
        pool = pool.concat(extra);
      }
    } else if (acc !== null && acc < 0.6) {
      // 简单：跨单元随机，干扰弱
      pool = Content.allWords().filter((w) => w.id !== excludeId && (!target || w.en !== target.en));
    } else {
      // 中等：本单元
      pool = unit.words.filter((w) => w.id !== excludeId && (!target || w.en !== target.en));
    }
    const seen = {};
    const out = [];
    shuffle(pool).forEach((w) => {
      if (!seen[w.en] && out.length < n) { seen[w.en] = 1; out.push(w.en); }
    });
    return out;
  },

  /* ---------- 渲染 ---------- */
  renderQuestion() {
    const q = this.questions[this.index];
    if (this.index % this._chunkSize === 0) this._chapterFirst = 0;
    this._retried = false; this._answered = false; this._hintUsed = false;
    $("#session-summary").hidden = true;
    $("#q-fb").innerHTML = "";
    this._updateHeader();

    const card = $("#q-card");
    card.className = "q-card";
    if (q.type === "pic") this._renderPic(card, q);
    else if (q.type === "listen") this._renderListen(card, q);
    else if (q.type === "zh2en") this._renderZh2en(card, q);
    else if (q.type === "order") this._renderOrder(card, q);
    else if (q.type === "blank") this._renderBlank(card, q);
    else if (q.type === "zh2en-s") this._renderZh2enS(card, q);
    else if (q.type === "read") this._renderRead(card, q);
    else if (q.type === "match") this._renderMatch(card, q);
    else if (q.type === "type") this._renderType(card, q, false);
    else if (q.type === "dictation") this._renderType(card, q, true);
    else if (q.type === "dialogue") this._renderDialogue(card, q);
    else if (q.type === "readq") this._renderReadQ(card, q);
    else if (q.type === "letterShape") this._renderLetterShape(card, q);
    else if (q.type === "letterSound") this._renderLetterSound(card, q);
    else if (q.type === "initialLetter") this._renderInitialLetter(card, q);
    else if (q.type === "letterMatch") this._renderLetterMatch(card, q);
  },

  _updateHeader() {
    const total = this.questions.length;
    let html = (this.index + 1) + " / " + total;
    if (this.combo >= 2) html += ' <span class="combo-badge">🔥×' + this.combo + "</span>";
    $("#session-count").innerHTML = html;
    $("#session-progress").style.width = Math.round((this.index / total) * 100) + "%";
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
    const decoyWords = [];
    q.unit.sentences.filter((x) => x.id !== s.id).forEach((x) => { x.en.split(" ").forEach((t) => decoyWords.push(t)); });
    const decoyPool = decoyWords.filter((t) => !tokens.includes(t) && t.replace(/[^A-Za-z]/g, "").length > 2);
    const decoy = decoyPool.length ? decoyPool[Math.floor(Math.random() * decoyPool.length)] : null;
    const all = shuffle(tokens.concat(decoy ? [decoy] : []));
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
      const inAns = st.answer.indexOf(i) >= 0;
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
    if (built.toLowerCase() === s.en.toLowerCase()) this._succeed(null);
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
      const self = this;
      $("#btn-read-go").onclick = () => {
        const res = $("#read-result");
        res.textContent = "请朗读上面的句子…";
        Speech.recognize().then((r) => {
          const scored = Speech.score(s.en, r.transcript);
          res.innerHTML = "识别到：" + esc(r.transcript) + "（相似度 " + Math.round(scored.score * 100) + "%）";
          if (scored.ok) self._succeed(null);
          else self._fail(null, "没关系，再听一遍示范跟读试试。参考：" + s.en, s);
        }).catch(() => {
          res.textContent = "没有听清，再试一次，或者点「听示范」多听几遍。";
        });
      };
    } else {
      $("#btn-read-self").onclick = () => this._succeed(null);
    }
  },

  /* ---------- 新题型：配对 ---------- */
  _renderMatch(card, q) {
    const pairs = q.words;
    this._matchState = { selL: -1, matched: 0, mismatches: 0, total: pairs.length };
    const left = shuffle(pairs.map((w, i) => ({ w, i })));
    const right = shuffle(pairs.map((w, i) => ({ w, i })));
    card.innerHTML = this._qTitle("配对：词 ↔ 释义") +
      '<div class="q-prompt muted">点左边的词，再点它对应的意思</div>' +
      '<div class="match-grid">' +
        '<div class="match-col" id="match-left">' +
          left.map((x) => '<button class="match-card" data-side="l" data-i="' + x.i + '">' + esc(x.w.en) + "</button>").join("") +
        "</div>" +
        '<div class="match-col" id="match-right">' +
          right.map((x) => '<button class="match-card" data-side="r" data-i="' + x.i + '">' + esc(x.w.zh) + "</button>").join("") +
        "</div>" +
      "</div>";
    const self = this;
    card.querySelectorAll(".match-card").forEach((btn) => {
      btn.onclick = () => self._onMatchTap(btn);
    });
  },

  _onMatchTap(btn) {
    if (this._answered) return;
    const st = this._matchState;
    const side = btn.dataset.side, i = Number(btn.dataset.i);
    if (btn.classList.contains("matched")) return;

    if (side === "l") {
      // 取消之前选中的
      const prev = $("#q-card").querySelector(".match-card.sel");
      if (prev) prev.classList.remove("sel");
      btn.classList.add("sel");
      st.selL = i;
      return;
    }
    // 点了右边
    if (st.selL < 0) { toast("先点左边的单词"); return; }
    if (st.selL === i) {
      // 配对了
      st.matched++;
      btn.classList.add("matched"); btn.classList.remove("sel");
      const leftBtn = $("#q-card").querySelector('.match-card[data-side="l"][data-i="' + i + '"]');
      if (leftBtn) { leftBtn.classList.add("matched"); leftBtn.classList.remove("sel"); }
      Speech.beep("ok", st.matched);
      st.selL = -1;
      if (st.matched >= st.total) {
        this._retried = st.mismatches > 0;
        setTimeout(() => this._succeed(null), 400);
      }
    } else {
      // 配错了：抖动提示，不扣分
      const prevL = st.selL;
      st.mismatches++;
      st.selL = -1;
      btn.classList.add("shake");
      const leftBtn = $("#q-card").querySelector('.match-card[data-side="l"][data-i="' + prevL + '"]');
      if (leftBtn) leftBtn.classList.add("shake");
      const card = $("#q-card");
      setTimeout(() => {
        card.querySelectorAll(".shake").forEach((b) => b.classList.remove("shake", "sel"));
      }, 450);
      Speech.beep("no");
    }
  },

  /* ---------- 新题型：键盘输入 / 听写 ---------- */
  _renderType(card, q, isDictation) {
    const w = q.word;
    this._typeState = { answer: w.en };
    const norm = (s) => s.toLowerCase().replace(/['']/g, "'").replace(/\s+/g, " ").trim();
    this._typeNorm = norm;

    let head;
    if (isDictation) {
      head = '<button class="btn-audio" id="btn-dict-play">🔊 播放（可重复）</button>' +
        '<div class="q-prompt muted">听发音，把单词拼出来</div>';
    } else {
      head = '<div class="q-word-zh">' + esc(w.zh) + "</div>" +
        '<div class="q-prompt muted">把英文拼出来' + (w.phonetic ? "（" + esc(w.phonetic) + "）" : "") + "</div>";
    }

    card.innerHTML = this._qTitle(isDictation ? "听写拼词" : "键盘输入") + head +
      '<input class="type-input" id="type-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="在此输入…">' +
      '<div class="char-check" id="char-check"></div>' +
      '<div class="type-actions">' +
        '<button class="btn-ghost" id="btn-hint">💡 提示首字母</button>' +
        '<button class="btn-primary" id="btn-type-submit">提交</button>' +
      "</div>";

    const input = $("#type-input");
    const self = this;

    this._renderCharCheck("");
    input.oninput = () => {
      this._renderCharCheck(input.value);
      // 输够长度自动判定
      if (norm(input.value).length >= norm(w.en).length) this._submitType();
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") this._submitType(); });
    $("#btn-type-submit").onclick = () => this._submitType();
    $("#btn-hint").onclick = () => {
      if (this._hintUsed) return;
      this._hintUsed = true;
      const cc = $("#char-check");
      if (cc.firstChild) cc.firstChild.classList.add("hint");
      input.focus();
    };
    if (isDictation) {
      $("#btn-dict-play").onclick = () => Speech.speak(w.en);
      setTimeout(() => Speech.speak(w.en), 250);
    }
    setTimeout(() => input.focus(), 300);

    this._submitType = function () {
      if (self._answered) return;
      const val = input.value;
      if (!val.trim()) { toast("先输入答案"); return; }
      if (norm(val) === norm(w.en)) {
        self._succeed(w);
      } else {
        self._fail(w, "正确答案：" + w.en + " " + w.phonetic + " —— " + w.zh + (self._hintUsed ? "" : "（试试点「提示首字母」）"), null);
        // 允许修改后重交：保持输入内容
        const retryBtn = $("#fb-retry");
        if (retryBtn) {
          const oldRetry = retryBtn.onclick;
          retryBtn.onclick = () => { oldRetry(); input.focus(); };
        }
      }
    };
  },

  _renderCharCheck(value) {
    const cc = $("#char-check");
    if (!cc) return;
    const answer = this._typeState.answer;
    const norm = this._typeNorm;
    const v = norm(value);
    let html = "";
    for (let i = 0; i < answer.length; i++) {
      const ch = answer[i];
      if (!/[A-Za-z0-9']/.test(ch)) { html += '<span class="c-skip">' + esc(ch) + "</span>"; continue; }
      const typed = v[i];
      let cls = "c-pending";
      if (typed !== undefined) cls = (typed.toLowerCase() === ch.toLowerCase()) ? "c-right" : "c-wrong";
      html += '<span class="' + cls + '">' + esc(ch) + "</span>";
    }
    cc.innerHTML = html;
  },

  /* ---------- 新题型：对话补全 ---------- */
  _renderDialogue(card, q) {
    const d = q.dlg;
    // 干扰项：其他对话的回答 + 本单元句子
    const pool = [];
    (q.unit.dialogues || []).forEach((x) => { if (x !== d) pool.push(x.a.en); });
    q.unit.sentences.forEach((s) => pool.push(s.en));
    const distractors = shuffle(pool.filter((x) => x !== d.a.en)).slice(0, 3);
    const options = shuffle([d.a.en].concat(distractors));

    card.innerHTML = this._qTitle("对话补全") +
      '<div class="dlg-q"><div class="dlg-label">对方说：</div><div class="dlg-en">' + esc(d.q.en) + "</div>" +
      '<div class="dlg-zh">' + esc(d.q.zh) + "</div></div>" +
      '<div class="q-prompt muted">最合适的回应是？</div>' +
      '<div class="option-grid" id="dlg-opts">' +
        options.map((o) => '<button class="option-btn" data-v="' + escAttr(o) + '">' + esc(o) + "</button>").join("") +
      "</div>";

    const self = this;
    $("#dlg-opts").querySelectorAll(".option-btn").forEach((btn) => {
      btn.onclick = () => {
        if (self._answered) return;
        if (btn.dataset.v === d.a.en) {
          btn.classList.add("right");
          self._succeed(null);
        } else {
          btn.classList.add("wrongbtn");
          self._fail(null, "更自然的回应：" + d.a.en + " —— " + d.a.zh, null);
        }
      };
    });
  },

  /* ---------- 新题型：阅读理解 ---------- */
  _renderReadQ(card, q) {
    const r = q.passage;
    const question = q.question;
    const answerIdx = question.answer;
    const options = shuffle(question.options.map((o, i) => ({ o, i })));
    card.innerHTML = this._qTitle("阅读理解") +
      '<div class="passage-box">' +
        '<div class="passage-title">' + esc(r.title) + "</div>" +
        '<div class="passage-text">' + esc(r.text) + "</div>" +
        '<button class="btn-mini" id="btn-passage-zh">查看中文</button>' +
        '<div class="passage-zh" id="passage-zh" hidden>' + esc(r.zh) + "</div>" +
      "</div>" +
      '<div class="readq-q">' + esc(question.q) + "</div>" +
      '<div class="option-grid" id="readq-opts">' +
        options.map((x) => '<button class="option-btn" data-i="' + x.i + '">' + esc(x.o) + "</button>").join("") +
      "</div>";
    $("#btn-passage-zh").onclick = () => {
      const z = $("#passage-zh");
      z.hidden = !z.hidden;
      $("#btn-passage-zh").textContent = z.hidden ? "查看中文" : "隐藏中文";
    };
    const self = this;
    $("#readq-opts").querySelectorAll(".option-btn").forEach((btn) => {
      btn.onclick = () => {
        if (self._answered) return;
        if (Number(btn.dataset.i) === answerIdx) {
          btn.classList.add("right");
          self._succeed(null);
        } else {
          btn.classList.add("wrongbtn");
          self._fail(null, "正确答案：" + question.options[answerIdx], null);
        }
      };
    });
  },

  /* ---------- 字母题型（图文强逻辑关联） ---------- */
  _letterDistractors(unit, w, field, n) {
    const pool = unit.words.filter((x) => x.id !== w.id);
    const seen = {};
    const out = [];
    shuffle(pool).forEach((x) => {
      const v = x[field];
      if (v && !seen[v] && out.length < n) { seen[v] = 1; out.push(v); }
    });
    return out;
  },

  // 看字形选读音：大字展示字母，选它的读音
  _renderLetterShape(card, q) {
    const w = q.word;
    const opts = shuffle([w.sound, ...this._letterDistractors(q.unit, w, "sound", 3)]);
    card.innerHTML = this._qTitle("认一认：这个字母读什么？") +
      '<div class="letter-glyph">' + esc(w.en) + "</div>" +
      '<div class="q-prompt muted">选出它的读音</div>' +
      '<div class="option-grid" id="ls-opts">' +
        opts.map((o) => '<button class="option-btn" data-v="' + escAttr(o) + '">' + esc(o) + "</button>").join("") +
      "</div>";
    const self = this;
    $("#ls-opts").querySelectorAll(".option-btn").forEach((btn) => {
      btn.onclick = () => {
        if (self._answered) return;
        if (btn.dataset.v === w.sound) { btn.classList.add("right"); Speech.speak(w.en[0]); self._succeed(w); }
        else { btn.classList.add("wrongbtn"); self._fail(w, "正确答案：" + w.sound + "（" + w.en + " 读 " + w.sound + "）", null); }
      };
    });
  },

  // 听音选字形：播读音，选对应字母
  _renderLetterSound(card, q) {
    const w = q.word;
    const opts = shuffle([w.en, ...this._letterDistractors(q.unit, w, "en", 3)]);
    card.innerHTML = this._qTitle("听一听：这是哪个字母？") +
      '<button class="btn-audio" id="btn-ls-replay">🔊 再听一遍</button>' +
      '<div class="option-grid" id="ls2-opts">' +
        opts.map((o) => '<button class="option-btn letter-opt" data-v="' + escAttr(o) + '">' + esc(o) + "</button>").join("") +
      "</div>";
    $("#btn-ls-replay").onclick = () => Speech.speak(w.en[0]);
    setTimeout(() => Speech.speak(w.en[0]), 250);
    const self = this;
    $("#ls2-opts").querySelectorAll(".option-btn").forEach((btn) => {
      btn.onclick = () => {
        if (self._answered) return;
        if (btn.dataset.v === w.en) { btn.classList.add("right"); self._succeed(w); }
        else { btn.classList.add("wrongbtn"); self._fail(w, "正确答案：" + w.en + "（读 " + w.sound + "）", null); }
      };
    });
  },

  // 例词选首字母：emoji + 单词文字（明确展示），选首字母
  _renderInitialLetter(card, q) {
    const w = q.word;
    const first = w.en[0];
    const opts = shuffle([first, ...this._letterDistractors(q.unit, w, "en", 3).map((g) => g[0])]);
    card.innerHTML = this._qTitle("想一想：它的首字母是？") +
      '<div class="letter-word"><span class="lw-emoji">' + esc(w.wordEmoji || "❓") + "</span>" +
      '<span class="lw-text">' + esc(w.word) + "</span></div>" +
      '<div class="q-prompt muted">' + esc(w.word) + "（" + esc(w.wordZh) + "）以哪个字母开头？</div>" +
      '<div class="option-grid" id="il-opts">' +
        opts.map((o) => '<button class="option-btn letter-opt" data-v="' + escAttr(o) + '">' + esc(o) + "</button>").join("") +
      "</div>";
    const self = this;
    $("#il-opts").querySelectorAll(".option-btn").forEach((btn) => {
      btn.onclick = () => {
        if (self._answered) return;
        if (btn.dataset.v === first) { btn.classList.add("right"); Speech.speak(w.word); self._succeed(w); }
        else { btn.classList.add("wrongbtn"); self._fail(w, w.word + " 的首字母是 " + first + "（" + w.en + "）", null); }
      };
    });
  },

  // 大小写配对：左列大写右列小写
  _renderLetterMatch(card, q) {
    const pairs = q.words;
    this._matchState = { selL: -1, matched: 0, mismatches: 0, total: pairs.length };
    const left = shuffle(pairs.map((w, i) => ({ w, i })));
    const right = shuffle(pairs.map((w, i) => ({ w, i })));
    card.innerHTML = this._qTitle("连一连：大写 ↔ 小写") +
      '<div class="match-grid">' +
        '<div class="match-col">' +
          left.map((x) => '<button class="match-card letter-opt" data-side="l" data-i="' + x.i + '">' + esc(x.w.en[0]) + "</button>").join("") +
        "</div>" +
        '<div class="match-col">' +
          right.map((x) => '<button class="match-card" data-side="r" data-i="' + x.i + '">' + esc(x.w.en[1]) + "</button>").join("") +
        "</div>" +
      "</div>";
    const self = this;
    card.querySelectorAll(".match-card").forEach((btn) => { btn.onclick = () => self._onMatchTap(btn); });
  },

  _optionRow(options, correctEn, word, sent) {
    const html = '<div class="option-grid">' +
      options.map((o) => '<button class="option-btn" data-v="' + escAttr(o) + '">' + esc(o) + "</button>").join("") +
      "</div>";
    const self = this;
    setTimeout(() => {
      document.querySelectorAll(".option-btn").forEach((btn) => {
        if (btn.dataset.wired) return;
        btn.dataset.wired = "1";
        btn.onclick = () => {
          if (self._answered) return;
          if (btn.dataset.v === correctEn) { btn.classList.add("right"); self._succeed(word); }
          else { btn.classList.add("wrongbtn"); self._fail(word, null, sent); }
        };
      });
    }, 0);
    return html;
  },

  /* ---------- 反馈 ---------- */
  _succeed(word) {
    this._answered = true;
    const gain = this._retried ? 1 : 2;
    this.xpEarned += gain;
    Store.addXP(gain);
    if (Store.data.settings.vibrate && navigator.vibrate) { try { navigator.vibrate(25); } catch (e) {} }
    if (!this._retried) {
      this.firstTryCorrect++;
      this.combo++;
      this._chapterFirst++;
      Store.markAnswer(true); // 计入自适应难度窗口
      if (this.combo > Store.data.maxCombo) Store.data.maxCombo = this.combo;
    }
    Speech.beep("ok", this.combo);
    if (this.nodeId === null && word) Store.srsReview(word.id, true);
    if (this.combo >= 3) toast("🔥 连击 ×" + this.combo + "！+" + gain + " XP");
    else toast("+" + gain + " XP");
    this._showFb(true, null);
    setTimeout(() => this.next(), 750);
  },

  _fail(word, customMsg, sent) {
    Speech.beep("no");
    this.combo = 0; // 连击柔和重置（无惩罚）
    Store.markAnswer(false); // 计入自适应难度窗口
    if (Store.data.settings.vibrate && navigator.vibrate) { try { navigator.vibrate([40, 30, 40]); } catch (e) {} }
    if (word && !this.wrongWords.some((w) => w.id === word.id)) {
      this.wrongWords.push(word);
      if (this.nodeId !== null) Store.srsWrong(word.id);
    }
    let msg = customMsg;
    if (!msg) {
      if (word) msg = "正确答案：" + word.en + " " + word.phonetic + " —— " + word.zh;
      else if (sent) msg = "正确答案：" + sent.en + " —— " + sent.zh;
    }
    this._updateHeader(); // 刷掉连击标记
    this._showFb(false, msg);
  },

  _showFb(ok, msg) {
    const fb = $("#q-fb");
    if (ok) {
      fb.innerHTML = '<div class="fb fb-ok">✓ ' + (this.combo >= 3 ? "状态火热！" : "很好！") + "</div>";
    } else {
      fb.innerHTML = '<div class="fb fb-bad"><div class="fb-msg">' + esc(msg || "") + "</div>" +
        '<div class="fb-actions">' +
          '<button class="btn-ghost" id="fb-retry">再试一次</button>' +
          '<button class="btn-ghost" id="fb-next">看答案，下一题</button>' +
        "</div></div>";
      const self = this;
      $("#fb-retry").onclick = () => {
        self._retried = true;
        fb.innerHTML = "";
        $("#q-card").querySelectorAll(".option-btn").forEach((b) => b.classList.remove("wrongbtn"));
      };
      $("#fb-next").onclick = () => self.next();
    }
  },

  next() {
    this.index++;
    // 章节边界 → 插入小庆祝
    if (this.index > 0 && this.index % this._chunkSize === 0 && this.index < this.questions.length) {
      this._showChapterBreak();
      return;
    }
    if (this.index >= this.questions.length) this.finish();
    else this.renderQuestion();
  },

  _showChapterBreak() {
    const chapterNo = Math.floor(this.index / this._chunkSize);
    const chapterSize = Math.min(this._chunkSize, this.questions.length - (chapterNo - 1) * this._chunkSize);
    Speech.beep("done");
    if (typeof confettiBurst === "function") confettiBurst(24);
    const card = $("#q-card");
    card.innerHTML =
      '<div class="chapter-break">' +
        '<div class="cb-emoji">🎊</div>' +
        "<h3>第 " + chapterNo + " 章完成！</h3>" +
        '<p class="muted">本章一次答对 ' + this._chapterFirst + " / " + chapterSize + "</p>" +
        '<button class="btn-primary" id="cb-continue">继续 →</button>' +
      "</div>";
    $("#q-fb").innerHTML = "";
    $("#session-count").innerHTML = "章节 " + chapterNo + " ✓";
    $("#cb-continue").onclick = () => this.renderQuestion();
  },

  /* ---------- 结算 ---------- */
  finish() {
    clearInterval(this._timer); this._timer = null;
    this.active = false;
    Speech.stop();
    Speech.beep("done");
    if (typeof confettiBurst === "function") confettiBurst(50);
    if (this.nodeId) {
      Store.data.nodes[this.nodeId] = { done: true, at: Date.now() };
      Store.data.sessions++;
    }
    // 记录本局指标
    const total0 = this.questions.length;
    if (total0 >= 8 && this.firstTryCorrect === total0) Store.data.bestPerfect = true;
    if (this.nodeId === null) Store.data.reviewCount++; // 复习课
    const hour = new Date().getHours();
    if (hour >= 22 || hour < 5) Store.data.studiedLateNight = true;
    if (hour >= 5 && hour < 7) Store.data.studiedEarlyMorning = true;
    // 徽章检查
    const newBadges = Store.checkBadges();
    Store.persist();

    $("#q-card").innerHTML = "";
    $("#q-fb").innerHTML = "";
    $("#session-count").textContent = "";
    $("#session-progress").style.width = "100%";

    const sum = $("#session-summary");
    sum.hidden = false;
    const total = this.questions.length;
    const pct = total ? Math.round((this.firstTryCorrect / total) * 100) : 0;
    const ringColor = pct >= 90 ? "#2e8b6d" : pct >= 60 ? "#f5a623" : "#3b82c4";
    const circ = 2 * Math.PI * 52;

    // 里程碑横幅（10/50/100/200/500 关）
    const MILESTONES = [10, 50, 100, 200, 500];
    const milestone = MILESTONES.indexOf(Store.data.sessions) >= 0
      ? '<div class="milestone-banner">🏆 里程碑达成：已完成 ' + Store.data.sessions + " 个关卡！</div>"
      : "";

    // 错词卡片
    let wrongHtml;
    if (this.wrongWords.length) {
      wrongHtml = '<div class="sum-section"><b>本次错词（已加入复习队列）：</b><div class="wrong-cards">' +
        this.wrongWords.map((w) =>
          '<div class="wrong-card"><div><b>' + esc(w.en) + "</b> <span class='phonetic'>" + esc(w.phonetic) + "</span>" +
          '<div class="wc-zh">' + esc(w.zh) + "</div></div>" +
          '<button class="btn-mini" data-speak="' + escAttr(w.en) + '">🔊</button></div>'
        ).join("") + "</div></div>";
    } else {
      wrongHtml = '<div class="sum-wrong none">🌟 全部一次答对，太棒了！</div>';
    }

    // 宝箱彩蛋（高正确率触发，纯娱乐）
    let chestHtml = "";
    if (total >= 8 && pct >= 80 && Math.random() < 0.5) {
      chestHtml = '<div class="chest" id="sum-chest"><div class="chest-emoji">🎁</div><div>发现宝箱！点我打开</div></div>';
    }

    const nextUnitId = (this.node && this.node.unitId) || (this.unit && this.unit.id);
    const nextInfo = this.nodeId ? nextNodeAfter(nextUnitId, this.nodeId) : null;

    sum.innerHTML =
      '<div class="sum-ring-wrap">' +
        '<svg class="sum-ring" viewBox="0 0 120 120">' +
          '<circle cx="60" cy="60" r="52" fill="none" stroke="#e4eae7" stroke-width="10"/>' +
          '<circle cx="60" cy="60" r="52" fill="none" stroke="' + ringColor + '" stroke-width="10" stroke-linecap="round"' +
          ' stroke-dasharray="' + circ + '" stroke-dashoffset="' + (circ * (1 - pct / 100)) + '" transform="rotate(-90 60 60)"/>' +
          '<text x="60" y="66" text-anchor="middle" font-size="24" font-weight="800" fill="' + ringColor + '">' + pct + "%</text>" +
        "</svg>" +
        '<div class="sum-ring-label">一次答对率</div>' +
      "</div>" +
      "<h2>" + (this.nodeId ? "关卡完成！" : "复习完成！") + "</h2>" +
      milestone +
      '<p class="sum-xp-break">获得 <b>' + this.xpEarned + " XP</b> · 一次答对 " + this.firstTryCorrect + "/" + total +
        (this.combo >= 3 ? " · 最高连击 🔥" : "") + "</p>" +
      wrongHtml + chestHtml +
      '<div class="sum-actions">' +
        (nextInfo ? '<button class="btn-primary" id="sum-next">进入下一关 →</button>' : "") +
        (this.wrongWords.length ? '<button class="btn-ghost" id="sum-review">🔥 趁热打铁：复习错词</button>' : "") +
        '<button class="btn-ghost" id="sum-back">返回地图</button>' +
      "</div>";

    // 新徽章解锁弹窗
    if (newBadges.length) {
      setTimeout(() => showBadgeModal(newBadges), 900);
    }

    // 宝箱打开
    const chest = $("#sum-chest");
    if (chest) {
      chest.onclick = () => {
        const msgs = ["状态满分！", "语感越来越好了！", "这个水平保持下去！", "你的坚持看得见！", "完美表现！"];
        chest.innerHTML = '<div class="chest-emoji">✨</div><div>' + msgs[Math.floor(Math.random() * msgs.length)] + " +5 XP</div>";
        Store.addXP(5);
        this.xpEarned += 5;
        Speech.beep("done");
        if (typeof confettiBurst === "function") confettiBurst(30);
        Topbar.render();
      };
    }
    // 错词卡发音
    sum.querySelectorAll("[data-speak]").forEach((b) => {
      b.onclick = () => Speech.speak(b.dataset.speak);
    });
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
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function escAttr(s) { return esc(s).replace(/"/g, "&quot;"); }