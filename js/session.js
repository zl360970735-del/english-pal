/* ============ session.js — 答题引擎（一屏一题 / 即时反馈 / 不阻断） ============ */
"use strict";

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
  // 本次答错的词条对象（去重）
  _timer: null,
  _retried: false,
  _answered: false,
  _orderState: null,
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
    this.questions = words.map(function (w) {
      return _this._reviewQuestion(w);
    });
    this._begin();
  },
  _begin: function _begin() {
    this.index = 0;
    this.xpEarned = 0;
    this.firstTryCorrect = 0;
    this.wrongWords = [];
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
    var _this2 = this;
    var qs = [];
    if (kind === "words") {
      var words = shuffle(unit.words).slice(0, 10);
      words.forEach(function (w) {
        return qs.push(_this2._wordQuestion(w, unit));
      });
    } else if (kind === "sentences") {
      var sents = shuffle(unit.sentences);
      var order = sents.slice(0, 4),
        blank = sents.slice(4, 7),
        zh = sents.slice(7, 10);
      order.forEach(function (s) {
        return qs.push({
          type: "order",
          sent: s
        });
      });
      blank.forEach(function (s) {
        return qs.push({
          type: "blank",
          sent: s
        });
      });
      zh.forEach(function (s) {
        return qs.push({
          type: "zh2en-s",
          sent: s,
          unit: unit
        });
      });
    } else {
      // mixed
      var _words = shuffle(unit.words).slice(0, 5);
      var _sents = shuffle(unit.sentences);
      _words.forEach(function (w) {
        return qs.push(_this2._wordQuestion(w, unit));
      });
      _sents.slice(0, 3).forEach(function (s) {
        return qs.push({
          type: "blank",
          sent: s
        });
      });
      _sents.slice(3, 5).forEach(function (s) {
        return qs.push({
          type: "read",
          sent: s
        });
      });
    }
    return shuffle(qs);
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
  _reviewQuestion: function _reviewQuestion(w) {
    var unit = Content.unitOfWord(w.id);
    var types = ["zh2en", "listen"];
    if (w.emoji) types.push("pic");
    return this._wordQuestion(w, unit);
  },
  _distractorWords: function _distractorWords(unit, excludeId, n) {
    var excludeWord = unit.words.find(function (x) {
      return x.id === excludeId;
    });
    var pool = unit.words.filter(function (w) {
      return w.id !== excludeId && (!excludeWord || w.en !== excludeWord.en);
    });
    return shuffle(pool).slice(0, n).map(function (w) {
      return w.en;
    });
  },
  /* ---------- 渲染 ---------- */renderQuestion: function renderQuestion() {
    var q = this.questions[this.index];
    this._retried = false;
    this._answered = false;
    $("#session-summary").hidden = true;
    $("#q-fb").innerHTML = "";
    $("#session-count").textContent = this.index + 1 + " / " + this.questions.length;
    $("#session-progress").style.width = Math.round(this.index / this.questions.length * 100) + "%";
    var card = $("#q-card");
    card.className = "q-card";
    if (q.type === "pic") this._renderPic(card, q);else if (q.type === "listen") this._renderListen(card, q);else if (q.type === "zh2en") this._renderZh2en(card, q);else if (q.type === "order") this._renderOrder(card, q);else if (q.type === "blank") this._renderBlank(card, q);else if (q.type === "zh2en-s") this._renderZh2enS(card, q);else if (q.type === "read") this._renderRead(card, q);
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
    var _this3 = this;
    var s = q.sent;
    var tokens = s.en.split(" ");
    // 加 1 个干扰词块（从本单元其他句子里借一个词）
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
    var all = shuffle([].concat(_toConsumableArray(tokens), _toConsumableArray(decoy ? [decoy] : [])));
    this._orderState = {
      tokens: tokens,
      all: all,
      answer: []
    };
    card.innerHTML = this._qTitle("连词成句") + '<div class="q-sentence-zh">' + esc(s.zh) + "</div>" + '<div class="order-answer" id="order-answer"><span class="muted">点下方词块，按顺序拼出句子</span></div>' + '<div class="order-pool" id="order-pool"></div>' + '<div class="order-actions"><button class="btn-primary" id="btn-order-check">检查</button></div>';
    this._renderOrderTiles();
    $("#btn-order-check").onclick = function () {
      return _this3._checkOrder(s);
    };
  },
  _renderOrderTiles: function _renderOrderTiles() {
    var _this4 = this;
    var st = this._orderState;
    var pool = $("#order-pool"),
      ans = $("#order-answer");
    pool.innerHTML = "";
    ans.innerHTML = "";
    st.all.forEach(function (t, i) {
      var inAns = st.answer.includes(i);
      var b = document.createElement("button");
      b.className = "tile" + (inAns ? " used" : "");
      b.textContent = t;
      b.onclick = function () {
        if (_this4._answered) return;
        if (inAns) st.answer = st.answer.filter(function (x) {
          return x !== i;
        });else st.answer.push(i);
        _this4._renderOrderTiles();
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
    if (built === s.en) this._succeed(null);else this._fail(null, "正确答案：" + s.en + " —— " + s.zh, s);
  },
  _renderRead: function _renderRead(card, q) {
    var _this5 = this;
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
        return _this5._succeed(null);
      };
    }
  },
  _optionRow: function _optionRow(options, correctEn, word, sent) {
    var _this6 = this;
    var id = "opts-" + Math.random().toString(36).slice(2);
    var html = '<div class="option-grid" id="' + id + '">' + options.map(function (o) {
      return '<button class="option-btn" data-v="' + escAttr(o) + '">' + esc(o) + "</button>";
    }).join("") + "</div>";
    setTimeout(function () {
      var grid = document.getElementById(id);
      if (!grid) return;
      grid.querySelectorAll(".option-btn").forEach(function (btn) {
        btn.onclick = function () {
          if (_this6._answered) return;
          if (btn.dataset.v === correctEn) {
            btn.classList.add("right");
            _this6._succeed(word);
          } else {
            btn.classList.add("wrongbtn");
            _this6._fail(word, null, sent);
            btn.disabled = false;
          }
        };
      });
    }, 0);
    return html;
  },
  /* ---------- 反馈 ---------- */_succeed: function _succeed(word) {
    var _this7 = this;
    this._answered = true;
    Speech.beep("ok");
    var gain = this._retried ? 1 : 2;
    this.xpEarned += gain;
    Store.addXP(gain);
    if (!this._retried) this.firstTryCorrect++;
    if (this.nodeId === null && word) Store.srsReview(word.id, true); // 复习会话
    toast("+" + gain + " XP");
    this._showFb(true, null);
    setTimeout(function () {
      return _this7.next();
    }, 750);
  },
  _fail: function _fail(word, customMsg, sent) {
    Speech.beep("no");
    if (word && !this.wrongWords.some(function (w) {
      return w.id === word.id;
    })) {
      this.wrongWords.push(word);
      if (this.nodeId !== null) Store.srsWrong(word.id); // 关卡会话：错词入 SRS 队列
    }
    var msg = customMsg;
    if (!msg) {
      if (word) msg = "正确答案：" + word.en + " " + word.phonetic + " —— " + word.zh;else if (sent) msg = "正确答案：" + sent.en + " —— " + sent.zh;
    }
    this._showFb(false, msg);
  },
  _showFb: function _showFb(ok, msg) {
    var _this8 = this;
    var fb = $("#q-fb");
    if (ok) {
      fb.innerHTML = '<div class="fb fb-ok">✓ 很好！</div>';
    } else {
      fb.innerHTML = '<div class="fb fb-bad"><div class="fb-msg">' + esc(msg || "") + "</div>" + '<div class="fb-actions">' + '<button class="btn-ghost" id="fb-retry">再试一次</button>' + '<button class="btn-ghost" id="fb-next">看答案，下一题</button>' + "</div></div>";
      $("#fb-retry").onclick = function () {
        _this8._retried = true;
        fb.innerHTML = "";
        // 重置按钮状态，允许重选
        $("#q-card").querySelectorAll(".option-btn").forEach(function (b) {
          return b.classList.remove("wrongbtn");
        });
        if (_this8.questions[_this8.index].type === "order") {
          // 保留词块，允许重新拼
        }
      };
      $("#fb-next").onclick = function () {
        return _this8.next();
      };
    }
  },
  next: function next() {
    this.index++;
    if (this.index >= this.questions.length) this.finish();else this.renderQuestion();
  },
  /* ---------- 结算 ---------- */finish: function finish() {
    var _this9 = this;
    clearInterval(this._timer);
    this._timer = null;
    this.active = false;
    Speech.stop();
    Speech.beep("done");
    if (this.nodeId) {
      Store.data.nodes[this.nodeId] = {
        done: true,
        at: Date.now()
      };
      Store.data.sessions++;
      Store.persist();
    }
    $("#q-card").innerHTML = "";
    $("#q-fb").innerHTML = "";
    $("#session-count").textContent = "";
    $("#session-progress").style.width = "100%";
    var sum = $("#session-summary");
    sum.hidden = false;
    var wrongHtml = this.wrongWords.length ? '<div class="sum-wrong"><b>本次错词（已进入复习队列）：</b><br>' + this.wrongWords.map(function (w) {
      return esc(w.en + " · " + w.zh);
    }).join("<br>") + "</div>" : '<div class="sum-wrong none">全部答对，太棒了！</div>';
    var nextUnitId = this.node && this.node.unitId || this.unit && this.unit.id;
    var nextInfo = this.nodeId ? nextNodeAfter(nextUnitId, this.nodeId) : null;
    sum.innerHTML = '<div class="sum-emoji">🎉</div>' + "<h2>" + (this.nodeId ? "关卡完成！" : "复习完成！") + "</h2>" + '<p class="muted">获得 ' + this.xpEarned + " XP · 一次答对 " + this.firstTryCorrect + " / " + this.questions.length + "</p>" + wrongHtml + '<div class="sum-actions">' + (nextInfo ? '<button class="btn-primary" id="sum-next">进入下一关 →</button>' : "") + (this.wrongWords.length ? '<button class="btn-ghost" id="sum-review">马上复习错词</button>' : "") + '<button class="btn-ghost" id="sum-back">返回地图</button>' + "</div>";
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
    var _ref = [a[j], a[i]];
    a[i] = _ref[0];
    a[j] = _ref[1];
  }
  return a;
}
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escAttr(s) {
  return esc(s).replace(/"/g, "&quot;");
}
