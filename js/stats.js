/* ============ stats.js — 学习统计（纯回顾，不设目标） ============ */
"use strict";

const Stats = {
  render() {
    const d = Store.data;
    $("#st-time").textContent = fmtDuration(d.seconds);
    $("#st-xp").textContent = d.xp;
    $("#st-mastered").textContent = d.mastered.length;
    $("#st-days").textContent = Store.studyDays();
    $("#st-sessions").textContent = d.sessions;
    $("#st-learning").textContent = Object.keys(d.srs).length;

    // 近 7 天热力图（分钟）
    const wrap = $("#st-heatmap");
    wrap.innerHTML = "";
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(); dt.setDate(dt.getDate() - i);
      days.push({ key: todayKey(dt), label: ["日", "一", "二", "三", "四", "五", "六"][dt.getDay()] });
    }
    const maxSec = Math.max(60, ...days.map((x) => d.days[x.key] || 0));
    for (const day of days) {
      const sec = d.days[day.key] || 0;
      const h = Math.round((sec / maxSec) * 100);
      const col = document.createElement("div");
      col.className = "hm-col";
      col.innerHTML =
        '<div class="hm-bar-track"><div class="hm-bar" style="height:' + Math.max(sec > 0 ? 8 : 2, h) + '%"></div></div>' +
        '<div class="hm-label">' + day.label + "</div>" +
        '<div class="hm-min">' + (sec > 0 ? Math.round(sec / 60) + "′" : "") + "</div>";
      wrap.appendChild(col);
    }

    // 错词 Top10
    const top = $("#st-topwrong");
    const entries = Object.entries(d.wrongCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    top.innerHTML = entries.length
      ? entries.map(([id, n]) => {
          const w = Content.wordById(id);
          return w ? '<li><span>' + esc(w.en) + " · " + esc(w.zh) + '</span><b>错 ' + n + " 次</b></li>" : "";
        }).join("")
      : '<li class="vocab-empty">还没有错词记录，继续保持！</li>';
  },
};