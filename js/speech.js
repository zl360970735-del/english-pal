/* ============ speech.js — 朗读 / 跟读评分 / 音效 ============ */
"use strict";

var Speech = {
  synth: window.speechSynthesis || null,
  _voice: null,
  /** APK 原生 TTS 桥接是否可用 */_native: function _native() {
    return !!(window.AndroidTTS && typeof window.AndroidTTS.speak === "function");
  },
  /** 朗读英文，语速取设置（0.8 / 1.0 / 1.2）。APK 走原生桥接，网页走 speechSynthesis */speak: function speak(text, rateOverride) {
    var _this = this;
    var rate = rateOverride || Store.data.settings.rate || 1.0;
    // 1) APK：原生 TextToSpeech 桥接（WebView 不支持浏览器 speechSynthesis）
    if (this._native()) {
      try {
        window.AndroidTTS.speak(text, rate);
        return;
      } catch (e) {/* fallthrough */}
    }
    // 2) 网页：浏览器 speechSynthesis
    if (!this.synth) return;
    try {
      this.synth.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = rate;
      if (!this._voice) {
        var pick = function pick() {
          _this._voice = _this._bestVoice();
          if (_this._voice) u.voice = _this._voice;
        };
        pick();
        if (!this._voice) this.synth.onvoiceschanged = function () {
          _this._voice = _this._bestVoice();
          if (_this._voice) u.voice = _this._voice;
        };
      } else {
        u.voice = this._voice;
      }
      this.synth.speak(u);
    } catch (e) {/* 静默降级 */}
  },
  /**
   * 优选最「拟人」的英文语音：神经/增强语音 > Google/Siri 等优质声线 > 本地语音。
   * 不同设备可用语音不同，这里按质量打分排序。
   */
  _bestVoice: function _bestVoice() {
    if (!this.synth) return null;
    var voices = [];
    try {
      voices = this.synth.getVoices() || [];
    } catch (e) {
      return null;
    }
    if (!voices.length) return null;
    var score = function score(v) {
      var n = String(v.name || "").toLowerCase();
      var l = String(v.lang || "").toLowerCase();
      var s = 0;
      if (l.indexOf("en") === 0) s += 10; // 英文语音
      if (l === "en-us" || l === "en_us") s += 3;
      if (/natural|neural|enhanced|premium|wavenet|studio|online/.test(n)) s += 8; // 神经/增强
      if (/google/.test(n)) s += 5;
      if (/siri|troi|nathan|serena|aria|jenny/.test(n)) s += 4; // 苹果/微软优质声线
      if (v.localService) s += 1; // 本地语音更稳
      if (/zh|chinese|中文/.test(n)) s -= 3; // 避免中文声线读英文
      return s;
    };
    var sorted = voices.slice().sort(function (a, b) {
      return score(b) - score(a);
    });
    return sorted[0] || null;
  },
  stop: function stop() {
    if (this._native()) {
      try {
        window.AndroidTTS.stop();
      } catch (e) {}
    }
    if (this.synth) this.synth.cancel();
  },
  /** TTS 是否可用（原生桥接或浏览器合成） */canSpeak: function canSpeak() {
    return this._native() || !!this.synth;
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
