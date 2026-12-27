/* ============ speech.js — 朗读 / 跟读评分 / 音效 ============ */
"use strict";

var Speech = {
  synth: window.speechSynthesis || null,
  _voice: null,
  /** 朗读英文，语速取设置（0.8 / 1.0 / 1.2） */speak: function speak(text, rateOverride) {
    var _this = this;
    if (!this.synth) return;
    try {
      this.synth.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = rateOverride || Store.data.settings.rate || 1.0;
      if (!this._voice) {
        var pick = function pick() {
          _this._voice = _this.synth.getVoices().find(function (v) {
            return v.lang.startsWith("en");
          }) || null;
        };
        pick();
        if (!this._voice) this.synth.onvoiceschanged = pick;
      }
      if (this._voice) u.voice = this._voice;
      this.synth.speak(u);
    } catch (e) {/* 静默降级 */}
  },
  stop: function stop() {
    if (this.synth) this.synth.cancel();
  },
  /** 浏览器是否支持语音识别（跟读评分） */canRecognize: function canRecognize() {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  },
  /**
   * 跟读一次，返回 Promise<{transcript}>；不支持或失败时 reject
   */
  recognize: function recognize() {
    var timeoutMs = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : 6000;
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    return new Promise(function (resolve, reject) {
      if (!Rec) return reject(new Error("unsupported"));
      try {
        var r = new Rec();
        r.lang = "en-US";
        r.interimResults = false;
        r.maxAlternatives = 1;
        var done = false;
        var timer = setTimeout(function () {
          if (!done) {
            done = true;
            try {
              r.stop();
            } catch (e) {}
            reject(new Error("timeout"));
          }
        }, timeoutMs);
        r.onresult = function (e) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve({
            transcript: e.results[0][0].transcript
          });
        };
        r.onerror = function (e) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          reject(new Error(e.error || "error"));
        };
        r.onend = function () {
          if (!done) {
            done = true;
            clearTimeout(timer);
            reject(new Error("ended"));
          }
        };
        r.start();
      } catch (e) {
        reject(e);
      }
    });
  },
  /**
   * 跟读评分：词级重合度（降级实现，不追求音素级精度）
   * 返回 { score: 0~1, ok: boolean }
   */
  score: function score(modelText, transcript) {
    var norm = function norm(s) {
      return s.toLowerCase().replace(/[^a-z0-9' ]/g, "").split(/\s+/).filter(Boolean);
    };
    var a = norm(modelText),
      b = norm(transcript);
    if (a.length === 0) return {
      score: 0,
      ok: false
    };
    var hit = 0;
    var used = new Set();
    a.forEach(function (w) {
      var i = b.findIndex(function (x, j) {
        return !used.has(j) && (x === w || w.length > 3 && x.startsWith(w.slice(0, Math.max(3, w.length - 2))));
      });
      if (i >= 0) {
        used.add(i);
        hit++;
      }
    });
    var score = hit / a.length;
    return {
      score: score,
      ok: score >= 0.6
    }; // 读对六成以上算过
  },
  /* ---- 轻音效（WebAudio 合成，无需音频文件） ---- */
  _ctx: null,
  _tone: function _tone(freq, t0, dur) {
    var gainVal = arguments.length > 3 && arguments[3] !== undefined ? arguments[3] : 0.08;
    var c = this._ctx;
    var o = c.createOscillator(),
      g = c.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, c.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(gainVal, c.currentTime + t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(c.currentTime + t0);
    o.stop(c.currentTime + t0 + dur + 0.05);
  },
  /* 答对音效带「连击音阶」：连击越高音越高（多邻国式上瘾反馈） */
  _SCALE: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51],
  beep: function beep(kind, comboStep) {
    if (!Store.data.settings.sound) return;
    try {
      if (!this._ctx) this._ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this._ctx.state === "suspended") this._ctx.resume();
      if (kind === "ok") {
        var idx = Math.min(Math.max((comboStep || 1) - 1, 0), this._SCALE.length - 1);
        var f = this._SCALE[idx];
        this._tone(f, 0, 0.13);
        this._tone(f * 1.5, 0.1, 0.17);
      } else if (kind === "no") {
        this._tone(220, 0, 0.2, 0.05);
      } else if (kind === "done") {
        this._tone(523, 0, 0.12);
        this._tone(659, 0.12, 0.12);
        this._tone(784, 0.24, 0.2);
      }
    } catch (e) {}
  }
};
