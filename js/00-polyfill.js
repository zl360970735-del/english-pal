/* ============ 00-polyfill.js — 旧浏览器最小兼容补丁 ============ */
"use strict";

/* 全局 DOM 快捷函数（所有模块都依赖它，必须最先定义） */
var $ = function $(s) {
  return document.querySelector(s);
};
if (!Object.entries) {
  Object.entries = function (obj) {
    return Object.keys(obj).map(function (k) {
      return [k, obj[k]];
    });
  };
}
if (!Object.values) {
  Object.values = function (obj) {
    return Object.keys(obj).map(function (k) {
      return obj[k];
    });
  };
}
if (!Array.prototype.includes) {
  Array.prototype.includes = function (search, start) {
    if (start === undefined) start = 0;
    if (start < 0) start += this.length;
    for (var i = start; i < this.length; i++) {
      if (this[i] === search) return true;
    }
    return false;
  };
}
if (!Array.prototype.find) {
  Array.prototype.find = function (fn, ctx) {
    for (var i = 0; i < this.length; i++) if (fn.call(ctx, this[i], i, this)) return this[i];
    return undefined;
  };
}
if (!Array.prototype.findIndex) {
  Array.prototype.findIndex = function (fn, ctx) {
    for (var i = 0; i < this.length; i++) if (fn.call(ctx, this[i], i, this)) return i;
    return -1;
  };
}
if (!String.prototype.startsWith) {
  String.prototype.startsWith = function (search, pos) {
    pos = pos || 0;
    return this.slice(pos, pos + search.length) === search;
  };
}
if (!Object.assign) {
  Object.assign = function (target) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (!src) continue;
      for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) target[k] = src[k];
    }
    return target;
  };
}
if (typeof NodeList !== "undefined" && NodeList.prototype && !NodeList.prototype.forEach) {
  NodeList.prototype.forEach = function (fn, ctx) {
    for (var i = 0; i < this.length; i++) fn.call(ctx, this[i], i, this);
  };
}
