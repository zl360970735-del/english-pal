/* ============ session.js — 答题引擎 v3 ============
 * 一屏一题 / 即时反馈 / 不阻断 / 章节制 / 连击音阶
 * 题型：看图选词、听音选词、中译英(词/句)、连词成句、填缺词、跟读、
 *       配对、键盘输入、听写、对话补全
 */
"use strict";

function _callSpread(a, e, l) { return a.apply(e, l); }
function _toConsumableArray(r) { var a = _iterableToArray(r); return a === r ? _arrayLikeToArray(r) : a || _unsupportedIterableToArray(r) || _nonIterableSpread(); }
function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }
function _iterableToArray(r) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == e || e === ("undefined" != typeof Symbol && [][Symbol.iterator]) || e === []["@@iterator"])) return r; if (null != e) { for (var t, o = [], a = e.call(r); !(t = a.next()).done;) o.push(t.value); return o; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
var Session = {
  active: false,
  nodeId: null,
  // 复习会话为 null
  unit: null,
  node: null,
  questions: [],
  index: 0,
  xpEarned: 0,
  firstTryCorrect: 0,
  wrongWords: [],
  combo: 0,
  // 连击（连续一次答对）
  _timer: null,
  _retried: false,
  _answered: false,
  _orderState: null,
  _matchState: null,
  _chunkSize: 4,
  _chapterFirst: 0,
  // 当前章节内一次答对数
  _hintUsed: false,
  /* ---------- 入口 ---------- */startNode: function startNode(unit, node) {
    this.unit = unit;
    this.node = node;
    this.nodeId = node.id;
    this.questions = this._buildForNode(unit, node.kind);
    this._begin();
  },
  startReview: function startReview(wordIds) {
    var _this = this;
    var words = wordIds.map(function (id) {
      return Content.wordById(id);
    }).filter(Boolean);
    this.unit = null;
    this.node = null;
    this.nodeId = null;
    // 智能复习：混合题型（含拼写/听写，强化输出）
    this.questions = shuffle(words).map(function (w) {
      return _this._reviewQuestion(w);
    });
    this._begin();
  },
  /** 复习专用题型：比新学关卡更侧重「输出」（拼写/听写） */_reviewQuestion: function _reviewQuestion(w) {
    var unit = Content.unitOfWord(w.id);
    var types = ["zh2en", "listen", "type"];
    if (w.emoji) types.push("pic");
    if (Math.random() < 0.4) types.push("dictation");
    var type = types[Math.floor(Math.random() * types.length)];
    return {
      type: type,
      word: w,
      unit: unit
    };
  },
  _begin: function _begin() {
    this.index = 0;
    this.xpEarned = 0;
    this.firstTryCorrect = 0;
    this.wrongWords = [];
    this.combo = 0;
    this._chapterFirst = 0;
    this.active = true;
    $("#session-overlay").hidden = false;
    $("#session-summary").hidden = true;
    $("#session-close").hidden = false;
    this._timer = setInterval(function () {
      if (document.visibilityState === "visible") Store.addSeconds(1);
    }, 1000);
    this.renderQuestion();
  },
  /* ---------- 出题 ---------- */_buildForNode: function _buildForNode(unit, kind) {
    var qs = [];
    var words = shuffle(unit.words);
    var sents = shuffle(unit.sentences);
    if (kind === "words" && unit.type === "letters") {
      // 字母单元：字形/读音/首字母 三种逻辑题，图文强关联
      _callSpread(qs.push, qs, _toConsumableArray(this._buildLetters(unit)));
    } else if (kind === "words") {
      // 8 道选择 + 1 配对 + 1 键盘输入
      for (var i = 0; i < 8 && i < words.length; i++) qs.push(this._wordQuestion(words[i], unit));
      qs.push(this._matchQuestion(unit, words.slice(8, 12).length >= 4 ? words.slice(8, 12) : words.slice(0, 4)));
      qs.push(this._typeQuestion(unit, words[8] || words[0]));
    } else if (kind === "sentences") {
      // 4 连词成句 + 2 填缺词 + 2 中译英句 + 2 对话补全
      sents.slice(0, 4).forEach(function (s) {
        return qs.push({
          type: "order",
          sent: s,
          unit: unit
        });
      });
      sents.slice(4, 6).forEach(function (s) {
        return qs.push({
          type: "blank",
          sent: s,
          unit: unit
        });
      });
      sents.slice(6, 8).forEach(function (s) {
        return qs.push({
          type: "zh2en-s",
          sent: s,
          unit: unit
        });
      });
      this._addDialogues(qs, unit, 2);
    } else if (kind === "dialogue") {
      // 每段对话：1 道选回应 + 1 道把回应连词成句；不足 8 题用填缺词补
      var dlgs = shuffle(unit.dialogues || []);
      dlgs.forEach(function (d) {
        qs.push({
          type: "dialogue",
          dlg: d,
          unit: unit
        });
        qs.push({
          type: "order",
          sent: {
            id: "dlg-a-" + d.q.en,
            en: d.a.en,
            zh: d.a.zh
          },
          unit: unit
        });
      });
      var spare = shuffle(unit.sentences);
      var si = 0;
      while (qs.length < 8 && si < spare.length) {
        qs.push({
          type: "blank",
          sent: spare[si],
          unit: unit
        });
        si++;
      }
    } else if (kind === "reading") {
      // 每篇短文的理解题；不足用词题补
      (unit.readings || []).forEach(function (r) {
        (r.questions || []).forEach(function (qq) {
          return qs.push({
            type: "readq",
            passage: r,
            question: qq,
            unit: unit
          });
        });
      });
      var _spare = shuffle(unit.words);
      var wi = 0;
      while (qs.length < 8 && wi < _spare.length) {
        qs.push(this._wordQuestion(_spare[wi], unit));
        wi++;
      }
    } else {
      // mixed：4 词 + 2 填缺 + 1 连词 + 1 对话 + 1 输入 + 1 跟读
      for (var _i = 0; _i < 4 && _i < words.length; _i++) qs.push(this._wordQuestion(words[_i], unit));
      sents.slice(0, 2).forEach(function (s) {
        return qs.push({
          type: "blank",
          sent: s,
          unit: unit
        });
      });
      if (sents[2]) qs.push({
        type: "order",
        sent: sents[2],
        unit: unit
      });
      this._addDialogues(qs, unit, 1);
      qs.push(this._typeQuestion(unit, words[4] || words[0]));
      if (sents[3]) qs.push({
        type: "read",
        sent: sents[3],
        unit: unit
      });
    }
    return shuffle(qs);
  },
  _addDialogues: function _addDialogues(qs, unit, n) {
    var dlgs = unit.dialogues || [];
    if (dlgs.length === 0) {
      // 无对话数据时退化为填缺词
      var sents = unit.sentences;
      for (var i = 0; i < n && i < sents.length; i++) qs.push({
        type: "blank",
        sent: sents[i],
        unit: unit
      });
      return;
    }
    var picked = shuffle(dlgs).slice(0, n);
    picked.forEach(function (d) {
      return qs.push({
        type: "dialogue",
        dlg: d,
        unit: unit
      });
    });
  },
  _wordQuestion: function _wordQuestion(w, unit) {
    var types = ["zh2en", "listen"];
    if (w.emoji) types.push("pic");
    var type = types[Math.floor(Math.random() * types.length)];
    return {
      type: type,
      word: w,
      unit: unit
    };
  },
  _matchQuestion: function _matchQuestion(unit, candidates) {
    var picked = (candidates && candidates.length >= 4 ? candidates : shuffle(unit.words)).slice(0, 4);
    return {
      type: "match",
      words: picked,
      unit: unit
    };
  },
  _typeQuestion: function _typeQuestion(unit, w) {
    return {
      type: "type",
      word: w,
      unit: unit
    };
  },
  /* 字母单元出题：字形→读音、听音→字形、例词→首字母（图文强逻辑关联） */_buildLetters: function _buildLetters(unit) {
    var qs = [];
    var ws = shuffle(unit.words);
    // 3 道看字形选读音 + 3 道听音选字形 + 3 道例词选首字母 + 1 道字形配对
    var shapes = ws.slice(0, 3),
      sounds = ws.slice(3, 6),
      initials = ws.slice(6, 9);
    shapes.forEach(function (w) {
      return qs.push({
        type: "letterShape",
        word: w,
        unit: unit
      });
    });
    sounds.forEach(function (w) {
      return qs.push({
        type: "letterSound",
        word: w,
        unit: unit
      });
    });
    initials.forEach(function (w) {
      return qs.push({
        type: "initialLetter",
        word: w,
        unit: unit
      });
    });
    qs.push(this._letterMatchQuestion(unit, ws.slice(9, 13).length >= 4 ? ws.slice(9, 13) : ws.slice(0, 4)));
    return shuffle(qs);
  },
  _letterMatchQuestion: function _letterMatchQuestion(unit, candidates) {
    var picked = (candidates && candidates.length >= 4 ? candidates : shuffle(unit.words)).slice(0, 4);
    return {
      type: "letterMatch",
      words: picked,
      unit: unit
    };
  },
  /* 自适应难度干扰项：
   * 正确率高 → 同场景标签的相近词（更难分辨）
   * 正确率中等 → 本单元词
   * 正确率低/新手 → 跨单元随机词（更容易排除） */
  _distractorWords: function _distractorWords(unit, excludeId, n) {
    var target = unit.words.find(function (x) {
      return x.id === excludeId;
    });
    var acc = Store.recentAccuracy();
    var pool;
    if (acc !== null && acc >= 0.85) {
      // 困难：同标签词优先
      pool = Content.allWords().filter(function (w) {
        return w.id !== excludeId && target && target.tags && w.tags && w.tags.some(function (t) {
          return target.tags.indexOf(t) >= 0;
        });
      });
      if (pool.length < n) {
        var extra = Content.allWords().filter(function (w) {
          return w.id !== excludeId && (!target || w.en !== target.en) && pool.indexOf(w) < 0;
        });
        pool = pool.concat(extra);
      }
    } else if (acc !== null && acc < 0.6) {
      // 简单：跨单元随机，干扰弱
      pool = Content.allWords().filter(function (w) {
        return w.id !== excludeId && (!target || w.en !== target.en);
      });
    } else {
      // 中等：本单元
      pool = unit.words.filter(function (w) {
        return w.id !== excludeId && (!target || w.en !== target.en);
      });
    }
    var seen = {};
    var out = [];
    shuffle(pool).forEach(function (w) {
      if (!seen[w.en] && out.length < n) {
        seen[w.en] = 1;
        out.push(w.en);
      }
    });
    return out;
  },
  /* ---------- 渲染 ---------- */renderQuestion: function renderQuestion() {
    var q = this.questions[this.index];
    if (this.index % this._chunkSize === 0) this._chapterFirst = 0;
    this._retried = false;
    this._answered = false;
    this._hintUsed = false;
    $("#session-summary").hidden = true;
    $("#q-fb").innerHTML = "";
    this._updateHeader();
    var card = $("#q-card");
    card.className = "q-card";
    if (q.type === "pic") this._renderPic(card, q);else if (q.type === "listen") this._renderListen(card, q);else if (q.type === "zh2en") this._renderZh2en(card, q);else if (q.type === "order") this._renderOrder(card, q);else if (q.type === "blank") this._renderBlank(card, q);else if (q.type === "zh2en-s") this._renderZh2enS(card, q);else if (q.type === "read") this._renderRead(card, q);else if (q.type === "match") this._renderMatch(card, q);else if (q.type === "type") this._renderType(card, q, false);else if (q.type === "dictation") this._renderType(card, q, true);else if (q.type === "dialogue") this._renderDialogue(card, q);else if (q.type === "readq") this._renderReadQ(card, q);else if (q.type === "letterShape") this._renderLetterShape(card, q);else if (q.type === "letterSound") this._renderLetterSound(card, q);else if (q.type === "initialLetter") this._renderInitialLetter(card, q);else if (q.type === "letterMatch") this._renderLetterMatch(card, q);
  },
  _updateHeader: function _updateHeader() {
    var total = this.questions.length;
    var html = this.index + 1 + " / " + total;
    if (this.combo >= 2) html += ' <span class="combo-badge">🔥×' + this.combo + "</span>";
    $("#session-count").innerHTML = html;
    $("#session-progress").style.width = Math.round(this.index / total * 100) + "%";
  },
  _qTitle: function _qTitle(t) {
    return '<div class="q-title">' + t + "</div>";
  },
  _renderPic: function _renderPic(card, q) {
    var w = q.word;
    card.innerHTML = this._qTitle("看图选词") + '<div class="q-emoji">' + (w.emoji || "❓") + "</div>" + '<div class="q-prompt muted">下面哪个是它？</div>' + this._optionRow(shuffle([w.en].concat(_toConsumableArray(this._distractorWords(q.unit, w.id, 3)))), w.en, w);
  },
  _renderListen: function _renderListen(card, q) {
    var w = q.word;
    card.innerHTML = this._qTitle("听音选词") + '<button class="btn-audio" id="btn-replay">🔊 再听一遍</button>' + '<div class="q-prompt muted">听到的是哪个词？</div>' + this._optionRow(shuffle([w.en].concat(_toConsumableArray(this._distractorWords(q.unit, w.id, 3)))), w.en, w);
    setTimeout(function () {
      return Speech.speak(w.en);
    }, 250);
    $("#btn-replay").onclick = function () {
      return Speech.speak(w.en);
    };
  },
  _renderZh2en: function _renderZh2en(card, q) {
    var w = q.word;
    card.innerHTML = this._qTitle("中译英") + '<div class="q-word-zh">' + esc(w.zh) + "</div>" + '<div class="q-prompt muted">选出对应的英文</div>' + this._optionRow(shuffle([w.en].concat(_toConsumableArray(this._distractorWords(q.unit, w.id, 3)))), w.en, w);
  },
  _renderZh2enS: function _renderZh2enS(card, q) {
    var s = q.sent;
    var others = shuffle(q.unit.sentences.filter(function (x) {
      return x.id !== s.id;
    })).slice(0, 3).map(function (x) {
      return x.en;
    });
    card.innerHTML = this._qTitle("中译英（句子）") + '<div class="q-word-zh">' + esc(s.zh) + "</div>" + '<div class="q-prompt muted">选出对应的英文句子</div>' + this._optionRow(shuffle([s.en].concat(_toConsumableArray(others))), s.en, null, s);
  },
  _renderBlank: function _renderBlank(card, q) {
    var s = q.sent;
    var tokens = s.en.split(" ");
    var candidates = tokens.map(function (t, i) {
      return {
        t: t,
        i: i
      };
    }).filter(function (x) {
      return x.i > 0 && x.t.replace(/[^A-Za-z]/g, "").length > 2;
    });
    var pickOne = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : {
      t: tokens[0],
      i: 0
    };
    var others = shuffle(tokens.filter(function (t) {
      return t !== pickOne.t;
    })).slice(0, 2);
    while (others.length < 2) others.push("…");
    var display = tokens.map(function (t, i) {
      return i === pickOne.i ? "____" : t;
    }).join(" ");
    card.innerHTML = this._qTitle("填缺词") + '<div class="q-sentence">' + esc(display) + "</div>" + '<div class="q-prompt muted">选出缺少的词</div>' + this._optionRow(shuffle([pickOne.t].concat(_toConsumableArray(others))), pickOne.t, null, s);
  },
  _renderOrder: function _renderOrder(card, q) {
    var _this2 = this;
    var s = q.sent;
    var tokens = s.en.split(" ");
    var decoyWords = [];
    q.unit.sentences.filter(function (x) {
      return x.id !== s.id;
    }).forEach(function (x) {
      x.en.split(" ").forEach(function (t) {
        return decoyWords.push(t);
      });
    });
    var decoyPool = decoyWords.filter(function (t) {
      return !tokens.includes(t) && t.replace(/[^A-Za-z]/g, "").length > 2;
    });
    var decoy = decoyPool.length ? decoyPool[Math.floor(Math.random() * decoyPool.length)] : null;
    var all = shuffle(tokens.concat(decoy ? [decoy] : []));
    this._orderState = {
      tokens: tokens,
      all: all,
      answer: []
    };
    card.innerHTML = this._qTitle("连词成句") + '<div class="q-sentence-zh">' + esc(s.zh) + "</div>" + '<div class="order-answer" id="order-answer"><span class="muted">点下方词块，按顺序拼出句子</span></div>' + '<div class="order-pool" id="order-pool"></div>' + '<div class="order-actions"><button class="btn-primary" id="btn-order-check">检查</button></div>';
    this._renderOrderTiles();
    $("#btn-order-check").onclick = function () {
      return _this2._checkOrder(s);
    };
  },
  _renderOrderTiles: function _renderOrderTiles() {
    var _this3 = this;
    var st = this._orderState;
    var pool = $("#order-pool"),
      ans = $("#order-answer");
    pool.innerHTML = "";
    ans.innerHTML = "";
    st.all.forEach(function (t, i) {
      var inAns = st.answer.indexOf(i) >= 0;
      var b = document.createElement("button");
      b.className = "tile" + (inAns ? " used" : "");
      b.textContent = t;
      b.onclick = function () {
        if (_this3._answered) return;
        if (inAns) st.answer = st.answer.filter(function (x) {
          return x !== i;
        });else st.answer.push(i);
        _this3._renderOrderTiles();
      };
      (inAns ? ans : pool).appendChild(b);
    });
    if (st.answer.length === 0) ans.innerHTML = '<span class="muted">点下方词块，按顺序拼出句子</span>';
  },
  _checkOrder: function _checkOrder(s) {
    if (this._answered) return;
    var st = this._orderState;
    if (st.answer.length !== st.tokens.length) {
      toast("还有词块没放在答案里");
      return;
    }
    var built = st.answer.map(function (i) {
      return st.all[i];
    }).join(" ");
    if (built.toLowerCase() === s.en.toLowerCase()) this._succeed(null);else this._fail(null, "正确答案：" + s.en + " —— " + s.zh, s);
  },
  _renderRead: function _renderRead(card, q) {
    var _this4 = this;
    var s = q.sent;
    var supported = Speech.canRecognize();
    card.innerHTML = this._qTitle("跟读评分") + '<div class="q-sentence">' + esc(s.en) + "</div>" + '<div class="q-sentence-zh">' + esc(s.zh) + "</div>" + '<div class="read-actions">' + '<button class="btn-audio" id="btn-read-demo">🔊 听示范</button>' + (supported ? '<button class="btn-primary" id="btn-read-go">🎙️ 开始跟读</button>' : '<button class="btn-ghost" id="btn-read-self">我读完了（自评通过）</button>') + "</div>" + '<div class="read-result muted" id="read-result"></div>';
    $("#btn-read-demo").onclick = function () {
      return Speech.speak(s.en);
    };
    setTimeout(function () {
      return Speech.speak(s.en);
    }, 250);
    if (supported) {
      var self = this;
      $("#btn-read-go").onclick = function () {
        var res = $("#read-result");
        res.textContent = "请朗读上面的句子…";
        Speech.recognize().then(function (r) {
          var scored = Speech.score(s.en, r.transcript);
          res.innerHTML = "识别到：" + esc(r.transcript) + "（相似度 " + Math.round(scored.score * 100) + "%）";
          if (scored.ok) self._succeed(null);else self._fail(null, "没关系，再听一遍示范跟读试试。参考：" + s.en, s);
        }).catch(function () {
          res.textContent = "没有听清，再试一次，或者点「听示范」多听几遍。";
        });
      };
    } else {
      $("#btn-read-self").onclick = function () {
        return _this4._succeed(null);
      };
    }
  },
  /* ---------- 新题型：配对 ---------- */_renderMatch: function _renderMatch(card, q) {
    var pairs = q.words;
    this._matchState = {
      selL: -1,
      matched: 0,
      mismatches: 0,
      total: pairs.length
    };
    var left = shuffle(pairs.map(function (w, i) {
      return {
        w: w,
        i: i
      };
    }));
    var right = shuffle(pairs.map(function (w, i) {
      return {
        w: w,
        i: i
      };
    }));
    card.innerHTML = this._qTitle("配对：词 ↔ 释义") + '<div class="q-prompt muted">点左边的词，再点它对应的意思</div>' + '<div class="match-grid">' + '<div class="match-col" id="match-left">' + left.map(function (x) {
      return '<button class="match-card" data-side="l" data-i="' + x.i + '">' + esc(x.w.en) + "</button>";
    }).join("") + "</div>" + '<div class="match-col" id="match-right">' + right.map(function (x) {
      return '<button class="match-card" data-side="r" data-i="' + x.i + '">' + esc(x.w.zh) + "</button>";
    }).join("") + "</div>" + "</div>";
    var self = this;
    card.querySelectorAll(".match-card").forEach(function (btn) {
      btn.onclick = function () {
        return self._onMatchTap(btn);
      };
    });
  },
  _onMatchTap: function _onMatchTap(btn) {
    var _this5 = this;
    if (this._answered) return;
    var st = this._matchState;
    var side = btn.dataset.side,
      i = Number(btn.dataset.i);
    if (btn.classList.contains("matched")) return;
    if (side === "l") {
      // 取消之前选中的
      var prev = $("#q-card").querySelector(".match-card.sel");
      if (prev) prev.classList.remove("sel");
      btn.classList.add("sel");
      st.selL = i;
      return;
    }
    // 点了右边
    if (st.selL < 0) {
      toast("先点左边的单词");
      return;
    }
    if (st.selL === i) {
      // 配对了
      st.matched++;
      btn.classList.add("matched");
      btn.classList.remove("sel");
      var leftBtn = $("#q-card").querySelector('.match-card[data-side="l"][data-i="' + i + '"]');
      if (leftBtn) {
        leftBtn.classList.add("matched");
        leftBtn.classList.remove("sel");
      }
      Speech.beep("ok", st.matched);
      st.selL = -1;
      if (st.matched >= st.total) {
        this._retried = st.mismatches > 0;
        setTimeout(function () {
          return _this5._succeed(null);
        }, 400);
      }
    } else {
      // 配错了：抖动提示，不扣分
      var prevL = st.selL;
      st.mismatches++;
      st.selL = -1;
      btn.classList.add("shake");
      var _leftBtn = $("#q-card").querySelector('.match-card[data-side="l"][data-i="' + prevL + '"]');
      if (_leftBtn) _leftBtn.classList.add("shake");
      var card = $("#q-card");
      setTimeout(function () {
        card.querySelectorAll(".shake").forEach(function (b) {
          return b.classList.remove("shake", "sel");
        });
      }, 450);
      Speech.beep("no");
    }
  },
  /* ---------- 新题型：键盘输入 / 听写 ---------- */_renderType: function _renderType(card, q, isDictation) {
    var _this6 = this;
    var w = q.word;
    this._typeState = {
      answer: w.en
    };
    var norm = function norm(s) {
      return s.toLowerCase().replace(/['']/g, "'").replace(/\s+/g, " ").trim();
    };
    this._typeNorm = norm;
    var head;
    if (isDictation) {
      head = '<button class="btn-audio" id="btn-dict-play">🔊 播放（可重复）</button>' + '<div class="q-prompt muted">听发音，把单词拼出来</div>';
    } else {
      head = '<div class="q-word-zh">' + esc(w.zh) + "</div>" + '<div class="q-prompt muted">把英文拼出来' + (w.phonetic ? "（" + esc(w.phonetic) + "）" : "") + "</div>";
    }
    card.innerHTML = this._qTitle(isDictation ? "听写拼词" : "键盘输入") + head + '<input class="type-input" id="type-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="在此输入…">' + '<div class="char-check" id="char-check"></div>' + '<div class="type-actions">' + '<button class="btn-ghost" id="btn-hint">💡 提示首字母</button>' + '<button class="btn-primary" id="btn-type-submit">提交</button>' + "</div>";
    var input = $("#type-input");
    var self = this;
    this._renderCharCheck("");
    input.oninput = function () {
      _this6._renderCharCheck(input.value);
      // 输够长度自动判定
      if (norm(input.value).length >= norm(w.en).length) _this6._submitType();
    };
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") _this6._submitType();
    });
    $("#btn-type-submit").onclick = function () {
      return _this6._submitType();
    };
    $("#btn-hint").onclick = function () {
      if (_this6._hintUsed) return;
      _this6._hintUsed = true;
      var cc = $("#char-check");
      if (cc.firstChild) cc.firstChild.classList.add("hint");
      input.focus();
    };
    if (isDictation) {
      $("#btn-dict-play").onclick = function () {
        return Speech.speak(w.en);
      };
      setTimeout(function () {
        return Speech.speak(w.en);
      }, 250);
    }
    setTimeout(function () {
      return input.focus();
    }, 300);
    this._submitType = function () {
      if (self._answered) return;
      var val = input.value;
      if (!val.trim()) {
        toast("先输入答案");
        return;
      }
      if (norm(val) === norm(w.en)) {
        self._succeed(w);
      } else {
        self._fail(w, "正确答案：" + w.en + " " + w.phonetic + " —— " + w.zh + (self._hintUsed ? "" : "（试试点「提示首字母」）"), null);
        // 允许修改后重交：保持输入内容
        var retryBtn = $("#fb-retry");
        if (retryBtn) {
          var oldRetry = retryBtn.onclick;
          retryBtn.onclick = function () {
            oldRetry();
            input.focus();
          };
        }
      }
    };
  },
  _renderCharCheck: function _renderCharCheck(value) {
    var cc = $("#char-check");
    if (!cc) return;
    var answer = this._typeState.answer;
    var norm = this._typeNorm;
    var v = norm(value);
    var html = "";
    for (var i = 0; i < answer.length; i++) {
      var ch = answer[i];
      if (!/[A-Za-z0-9']/.test(ch)) {
        html += '<span class="c-skip">' + esc(ch) + "</span>";
        continue;
      }
      var typed = v[i];
      var cls = "c-pending";
      if (typed !== undefined) cls = typed.toLowerCase() === ch.toLowerCase() ? "c-right" : "c-wrong";
      html += '<span class="' + cls + '">' + esc(ch) + "</span>";
    }
    cc.innerHTML = html;
  },
  /* ---------- 新题型：对话补全 ---------- */_renderDialogue: function _renderDialogue(card, q) {
    var d = q.dlg;
    // 干扰项：其他对话的回答 + 本单元句子
    var pool = [];
    (q.unit.dialogues || []).forEach(function (x) {
      if (x !== d) pool.push(x.a.en);
    });
    q.unit.sentences.forEach(function (s) {
      return pool.push(s.en);
    });
    var distractors = shuffle(pool.filter(function (x) {
      return x !== d.a.en;
    })).slice(0, 3);
    var options = shuffle([d.a.en].concat(distractors));
    card.innerHTML = this._qTitle("对话补全") + '<div class="dlg-q"><div class="dlg-label">对方说：</div><div class="dlg-en">' + esc(d.q.en) + "</div>" + '<div class="dlg-zh">' + esc(d.q.zh) + "</div></div>" + '<div class="q-prompt muted">最合适的回应是？</div>' + '<div class="option-grid" id="dlg-opts">' + options.map(function (o) {
      return '<button class="option-btn" data-v="' + escAttr(o) + '">' + esc(o) + "</button>";
    }).join("") + "</div>";
    var self = this;
    $("#dlg-opts").querySelectorAll(".option-btn").forEach(function (btn) {
      btn.onclick = function () {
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
  /* ---------- 新题型：阅读理解 ---------- */_renderReadQ: function _renderReadQ(card, q) {
    var r = q.passage;
    var question = q.question;
    var answerIdx = question.answer;
    var options = shuffle(question.options.map(function (o, i) {
      return {
        o: o,
        i: i
      };
    }));
    card.innerHTML = this._qTitle("阅读理解") + '<div class="passage-box">' + '<div class="passage-title">' + esc(r.title) + "</div>" + '<div class="passage-text">' + esc(r.text) + "</div>" + '<button class="btn-mini" id="btn-passage-zh">查看中文</button>' + '<div class="passage-zh" id="passage-zh" hidden>' + esc(r.zh) + "</div>" + "</div>" + '<div class="readq-q">' + esc(question.q) + "</div>" + '<div class="option-grid" id="readq-opts">' + options.map(function (x) {
      return '<button class="option-btn" data-i="' + x.i + '">' + esc(x.o) + "</button>";
    }).join("") + "</div>";
    $("#btn-passage-zh").onclick = function () {
      var z = $("#passage-zh");
      z.hidden = !z.hidden;
      $("#btn-passage-zh").textContent = z.hidden ? "查看中文" : "隐藏中文";
    };
    var self = this;
    $("#readq-opts").querySelectorAll(".option-btn").forEach(function (btn) {
      btn.onclick = function () {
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
  /* ---------- 字母题型（图文强逻辑关联） ---------- */_letterDistractors: function _letterDistractors(unit, w, field, n) {
    var pool = unit.words.filter(function (x) {
      return x.id !== w.id;
    });
    var seen = {};
    var out = [];
    shuffle(pool).forEach(function (x) {
      var v = x[field];
      if (v && !seen[v] && out.length < n) {
        seen[v] = 1;
        out.push(v);
      }
    });
    return out;
  },
  // 看字形选读音：大字展示字母，选它的读音
  _renderLetterShape: function _renderLetterShape(card, q) {
    var w = q.word;
    var opts = shuffle([w.sound].concat(_toConsumableArray(this._letterDistractors(q.unit, w, "sound", 3))));
    card.innerHTML = this._qTitle("认一认：这个字母读什么？") + '<div class="letter-glyph">' + esc(w.en) + "</div>" + '<div class="q-prompt muted">选出它的读音</div>' + '<div class="option-grid" id="ls-opts">' + opts.map(function (o) {
      return '<button class="option-btn" data-v="' + escAttr(o) + '">' + esc(o) + "</button>";
    }).join("") + "</div>";
    var self = this;
    $("#ls-opts").querySelectorAll(".option-btn").forEach(function (btn) {
      btn.onclick = function () {
        if (self._answered) return;
        if (btn.dataset.v === w.sound) {
          btn.classList.add("right");
          Speech.speak(w.en[0]);
          self._succeed(w);
        } else {
          btn.classList.add("wrongbtn");
          self._fail(w, "正确答案：" + w.sound + "（" + w.en + " 读 " + w.sound + "）", null);
        }
      };
    });
  },
  // 听音选字形：播读音，选对应字母
  _renderLetterSound: function _renderLetterSound(card, q) {
    var w = q.word;
    var opts = shuffle([w.en].concat(_toConsumableArray(this._letterDistractors(q.unit, w, "en", 3))));
    card.innerHTML = this._qTitle("听一听：这是哪个字母？") + '<button class="btn-audio" id="btn-ls-replay">🔊 再听一遍</button>' + '<div class="option-grid" id="ls2-opts">' + opts.map(function (o) {
      return '<button class="option-btn letter-opt" data-v="' + escAttr(o) + '">' + esc(o) + "</button>";
    }).join("") + "</div>";
    $("#btn-ls-replay").onclick = function () {
      return Speech.speak(w.en[0]);
    };
    setTimeout(function () {
      return Speech.speak(w.en[0]);
    }, 250);
    var self = this;
    $("#ls2-opts").querySelectorAll(".option-btn").forEach(function (btn) {
      btn.onclick = function () {
        if (self._answered) return;
        if (btn.dataset.v === w.en) {
          btn.classList.add("right");
          self._succeed(w);
        } else {
          btn.classList.add("wrongbtn");
          self._fail(w, "正确答案：" + w.en + "（读 " + w.sound + "）", null);
        }
      };
    });
  },
  // 例词选首字母：emoji + 单词文字（明确展示），选首字母
  _renderInitialLetter: function _renderInitialLetter(card, q) {
    var w = q.word;
    var first = w.en[0];
    var opts = shuffle([first].concat(_toConsumableArray(this._letterDistractors(q.unit, w, "en", 3).map(function (g) {
      return g[0];
    }))));
    card.innerHTML = this._qTitle("想一想：它的首字母是？") + '<div class="letter-word"><span class="lw-emoji">' + esc(w.wordEmoji || "❓") + "</span>" + '<span class="lw-text">' + esc(w.word) + "</span></div>" + '<div class="q-prompt muted">' + esc(w.word) + "（" + esc(w.wordZh) + "）以哪个字母开头？</div>" + '<div class="option-grid" id="il-opts">' + opts.map(function (o) {
      return '<button class="option-btn letter-opt" data-v="' + escAttr(o) + '">' + esc(o) + "</button>";
    }).join("") + "</div>";
    var self = this;
    $("#il-opts").querySelectorAll(".option-btn").forEach(function (btn) {
      btn.onclick = function () {
        if (self._answered) return;
        if (btn.dataset.v === first) {
          btn.classList.add("right");
          Speech.speak(w.word);
          self._succeed(w);
        } else {
          btn.classList.add("wrongbtn");
          self._fail(w, w.word + " 的首字母是 " + first + "（" + w.en + "）", null);
        }
      };
    });
  },
  // 大小写配对：左列大写右列小写
  _renderLetterMatch: function _renderLetterMatch(card, q) {
    var pairs = q.words;
    this._matchState = {
      selL: -1,
      matched: 0,
      mismatches: 0,
      total: pairs.length
    };
    var left = shuffle(pairs.map(function (w, i) {
      return {
        w: w,
        i: i
      };
    }));
    var right = shuffle(pairs.map(function (w, i) {
      return {
        w: w,
        i: i
      };
    }));
    card.innerHTML = this._qTitle("连一连：大写 ↔ 小写") + '<div class="match-grid">' + '<div class="match-col">' + left.map(function (x) {
      return '<button class="match-card letter-opt" data-side="l" data-i="' + x.i + '">' + esc(x.w.en[0]) + "</button>";
    }).join("") + "</div>" + '<div class="match-col">' + right.map(function (x) {
      return '<button class="match-card" data-side="r" data-i="' + x.i + '">' + esc(x.w.en[1]) + "</button>";
    }).join("") + "</div>" + "</div>";
    var self = this;
    card.querySelectorAll(".match-card").forEach(function (btn) {
      btn.onclick = function () {
        return self._onMatchTap(btn);
      };
    });
  },
  _optionRow: function _optionRow(options, correctEn, word, sent) {
    var html = '<div class="option-grid">' + options.map(function (o) {
      return '<button class="option-btn" data-v="' + escAttr(o) + '">' + esc(o) + "</button>";
    }).join("") + "</div>";
    var self = this;
    setTimeout(function () {
      document.querySelectorAll(".option-btn").forEach(function (btn) {
        if (btn.dataset.wired) return;
        btn.dataset.wired = "1";
        btn.onclick = function () {
          if (self._answered) return;
          if (btn.dataset.v === correctEn) {
            btn.classList.add("right");
            self._succeed(word);
          } else {
            btn.classList.add("wrongbtn");
            self._fail(word, null, sent);
          }
        };
      });
    }, 0);
    return html;
  },
  /* ---------- 反馈 ---------- */_succeed: function _succeed(word) {
    var _this7 = this;
    this._answered = true;
    var gain = this._retried ? 1 : 2;
    this.xpEarned += gain;
    Store.addXP(gain);
    if (Store.data.settings.vibrate && navigator.vibrate) {
      try {
        navigator.vibrate(25);
      } catch (e) {}
    }
    if (!this._retried) {
      this.firstTryCorrect++;
      this.combo++;
      this._chapterFirst++;
      Store.markAnswer(true); // 计入自适应难度窗口
      if (this.combo > Store.data.maxCombo) Store.data.maxCombo = this.combo;
    }
    Speech.beep("ok", this.combo);
    if (this.nodeId === null && word) Store.srsReview(word.id, true);
    if (this.combo >= 3) toast("🔥 连击 ×" + this.combo + "！+" + gain + " XP");else toast("+" + gain + " XP");
    this._showFb(true, null);
    setTimeout(function () {
      return _this7.next();
    }, 750);
  },
  _fail: function _fail(word, customMsg, sent) {
    Speech.beep("no");
    this.combo = 0; // 连击柔和重置（无惩罚）
    Store.markAnswer(false); // 计入自适应难度窗口
    if (Store.data.settings.vibrate && navigator.vibrate) {
      try {
        navigator.vibrate([40, 30, 40]);
      } catch (e) {}
    }
    if (word && !this.wrongWords.some(function (w) {
      return w.id === word.id;
    })) {
      this.wrongWords.push(word);
      if (this.nodeId !== null) Store.srsWrong(word.id);
    }
    var msg = customMsg;
    if (!msg) {
      if (word) msg = "正确答案：" + word.en + " " + word.phonetic + " —— " + word.zh;else if (sent) msg = "正确答案：" + sent.en + " —— " + sent.zh;
    }
    this._updateHeader(); // 刷掉连击标记
    this._showFb(false, msg);
  },
  _showFb: function _showFb(ok, msg) {
    var fb = $("#q-fb");
    if (ok) {
      fb.innerHTML = '<div class="fb fb-ok">✓ ' + (this.combo >= 3 ? "状态火热！" : "很好！") + "</div>";
    } else {
      fb.innerHTML = '<div class="fb fb-bad"><div class="fb-msg">' + esc(msg || "") + "</div>" + '<div class="fb-actions">' + '<button class="btn-ghost" id="fb-retry">再试一次</button>' + '<button class="btn-ghost" id="fb-next">看答案，下一题</button>' + "</div></div>";
      var self = this;
      $("#fb-retry").onclick = function () {
        self._retried = true;
        fb.innerHTML = "";
        $("#q-card").querySelectorAll(".option-btn").forEach(function (b) {
          return b.classList.remove("wrongbtn");
        });
      };
      $("#fb-next").onclick = function () {
        return self.next();
      };
    }
  },
  next: function next() {
    this.index++;
    // 章节边界 → 插入小庆祝
    if (this.index > 0 && this.index % this._chunkSize === 0 && this.index < this.questions.length) {
      this._showChapterBreak();
      return;
    }
    if (this.index >= this.questions.length) this.finish();else this.renderQuestion();
  },
  _showChapterBreak: function _showChapterBreak() {
    var _this8 = this;
    var chapterNo = Math.floor(this.index / this._chunkSize);
    var chapterSize = Math.min(this._chunkSize, this.questions.length - (chapterNo - 1) * this._chunkSize);
    Speech.beep("done");
    if (typeof confettiBurst === "function") confettiBurst(24);
    var card = $("#q-card");
    card.innerHTML = '<div class="chapter-break">' + '<div class="cb-emoji">🎊</div>' + "<h3>第 " + chapterNo + " 章完成！</h3>" + '<p class="muted">本章一次答对 ' + this._chapterFirst + " / " + chapterSize + "</p>" + '<button class="btn-primary" id="cb-continue">继续 →</button>' + "</div>";
    $("#q-fb").innerHTML = "";
    $("#session-count").innerHTML = "章节 " + chapterNo + " ✓";
    $("#cb-continue").onclick = function () {
      return _this8.renderQuestion();
    };
  },
  /* ---------- 结算 ---------- */finish: function finish() {
    var _this9 = this;
    clearInterval(this._timer);
    this._timer = null;
    this.active = false;
    Speech.stop();
    Speech.beep("done");
    if (typeof confettiBurst === "function") confettiBurst(50);
    if (this.nodeId) {
      Store.data.nodes[this.nodeId] = {
        done: true,
        at: Date.now()
      };
      Store.data.sessions++;
    }
    // 记录本局指标
    var total0 = this.questions.length;
    if (total0 >= 8 && this.firstTryCorrect === total0) Store.data.bestPerfect = true;
    if (this.nodeId === null) Store.data.reviewCount++; // 复习课
    var hour = new Date().getHours();
    if (hour >= 22 || hour < 5) Store.data.studiedLateNight = true;
    if (hour >= 5 && hour < 7) Store.data.studiedEarlyMorning = true;
    // 徽章检查
    var newBadges = Store.checkBadges();
    Store.persist();
    $("#q-card").innerHTML = "";
    $("#q-fb").innerHTML = "";
    $("#session-count").textContent = "";
    $("#session-progress").style.width = "100%";
    var sum = $("#session-summary");
    sum.hidden = false;
    var total = this.questions.length;
    var pct = total ? Math.round(this.firstTryCorrect / total * 100) : 0;
    var ringColor = pct >= 90 ? "#2e8b6d" : pct >= 60 ? "#f5a623" : "#3b82c4";
    var circ = 2 * Math.PI * 52;

    // 里程碑横幅（10/50/100/200/500 关）
    var MILESTONES = [10, 50, 100, 200, 500];
    var milestone = MILESTONES.indexOf(Store.data.sessions) >= 0 ? '<div class="milestone-banner">🏆 里程碑达成：已完成 ' + Store.data.sessions + " 个关卡！</div>" : "";

    // 错词卡片
    var wrongHtml;
    if (this.wrongWords.length) {
      wrongHtml = '<div class="sum-section"><b>本次错词（已加入复习队列）：</b><div class="wrong-cards">' + this.wrongWords.map(function (w) {
        return '<div class="wrong-card"><div><b>' + esc(w.en) + "</b> <span class='phonetic'>" + esc(w.phonetic) + "</span>" + '<div class="wc-zh">' + esc(w.zh) + "</div></div>" + '<button class="btn-mini" data-speak="' + escAttr(w.en) + '">🔊</button></div>';
      }).join("") + "</div></div>";
    } else {
      wrongHtml = '<div class="sum-wrong none">🌟 全部一次答对，太棒了！</div>';
    }

    // 宝箱彩蛋（高正确率触发，纯娱乐）
    var chestHtml = "";
    if (total >= 8 && pct >= 80 && Math.random() < 0.5) {
      chestHtml = '<div class="chest" id="sum-chest"><div class="chest-emoji">🎁</div><div>发现宝箱！点我打开</div></div>';
    }
    var nextUnitId = this.node && this.node.unitId || this.unit && this.unit.id;
    var nextInfo = this.nodeId ? nextNodeAfter(nextUnitId, this.nodeId) : null;
    sum.innerHTML = '<div class="sum-ring-wrap">' + '<svg class="sum-ring" viewBox="0 0 120 120">' + '<circle cx="60" cy="60" r="52" fill="none" stroke="#e4eae7" stroke-width="10"/>' + '<circle cx="60" cy="60" r="52" fill="none" stroke="' + ringColor + '" stroke-width="10" stroke-linecap="round"' + ' stroke-dasharray="' + circ + '" stroke-dashoffset="' + circ * (1 - pct / 100) + '" transform="rotate(-90 60 60)"/>' + '<text x="60" y="66" text-anchor="middle" font-size="24" font-weight="800" fill="' + ringColor + '">' + pct + "%</text>" + "</svg>" + '<div class="sum-ring-label">一次答对率</div>' + "</div>" + "<h2>" + (this.nodeId ? "关卡完成！" : "复习完成！") + "</h2>" + milestone + '<p class="sum-xp-break">获得 <b>' + this.xpEarned + " XP</b> · 一次答对 " + this.firstTryCorrect + "/" + total + (this.combo >= 3 ? " · 最高连击 🔥" : "") + "</p>" + wrongHtml + chestHtml + '<div class="sum-actions">' + (nextInfo ? '<button class="btn-primary" id="sum-next">进入下一关 →</button>' : "") + (this.wrongWords.length ? '<button class="btn-ghost" id="sum-review">🔥 趁热打铁：复习错词</button>' : "") + '<button class="btn-ghost" id="sum-back">返回地图</button>' + "</div>";

    // 新徽章解锁弹窗
    if (newBadges.length) {
      setTimeout(function () {
        return showBadgeModal(newBadges);
      }, 900);
    }

    // 宝箱打开
    var chest = $("#sum-chest");
    if (chest) {
      chest.onclick = function () {
        var msgs = ["状态满分！", "语感越来越好了！", "这个水平保持下去！", "你的坚持看得见！", "完美表现！"];
        chest.innerHTML = '<div class="chest-emoji">✨</div><div>' + msgs[Math.floor(Math.random() * msgs.length)] + " +5 XP</div>";
        Store.addXP(5);
        _this9.xpEarned += 5;
        Speech.beep("done");
        if (typeof confettiBurst === "function") confettiBurst(30);
        Topbar.render();
      };
    }
    // 错词卡发音
    sum.querySelectorAll("[data-speak]").forEach(function (b) {
      b.onclick = function () {
        return Speech.speak(b.dataset.speak);
      };
    });
    if (nextInfo) {
      $("#sum-next").onclick = function () {
        _this9.close();
        Path.render();
        Session.startNode(nextInfo.unit, nextInfo.node);
      };
    }
    var rv = $("#sum-review");
    if (rv) rv.onclick = function () {
      var ids = _this9.wrongWords.map(function (w) {
        return w.id;
      });
      _this9.close();
      Session.startReview(ids);
    };
    $("#sum-back").onclick = function () {
      _this9.close();
      Path.render();
    };
    $("#session-close").hidden = true;
  },
  close: function close() {
    clearInterval(this._timer);
    this._timer = null;
    this.active = false;
    Speech.stop();
    $("#session-overlay").hidden = true;
    Vocab.render();
    Stats.render();
    Path.render();
    Topbar.render();
  }
};

/* ---------- 工具 ---------- */
function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escAttr(s) {
  return esc(s).replace(/"/g, "&quot;");
}
