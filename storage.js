(function () {
  'use strict';

  function safeRead(fn, fallback) {
    try {
      return fn();
    } catch (err) {
      return fallback;
    }
  }

  function safeWrite(fn) {
    try {
      fn();
      return true;
    } catch (err) {
      return false;
    }
  }

  window.PharmaStore = {
    getItem: function (key) {
      return safeRead(function () { return window.localStorage.getItem(key); }, null);
    },
    setItem: function (key, value) {
      return safeWrite(function () { window.localStorage.setItem(key, String(value)); });
    },
    removeItem: function (key) {
      return safeWrite(function () { window.localStorage.removeItem(key); });
    },
    key: function (index) {
      return safeRead(function () { return window.localStorage.key(index); }, null);
    },
    length: function () {
      return safeRead(function () { return window.localStorage.length; }, 0);
    },
    getJSON: function (key, fallback) {
      return safeRead(function () {
        var raw = window.localStorage.getItem(key);
        if (!raw) return fallback;
        var parsed = JSON.parse(raw);
        return parsed == null ? fallback : parsed;
      }, fallback);
    },
    setJSON: function (key, value) {
      return safeWrite(function () { window.localStorage.setItem(key, JSON.stringify(value)); });
    }
  };
})();
