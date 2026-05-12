/**
 * AnxietyCore — storage.js
 * Single Source of Truth (SSOT) state management module.
 *
 * Rules:
 *  - "appState_v1" is the ONE localStorage key used for all app state.
 *  - All reads go through getState().
 *  - All writes go through setState(updater).
 *  - No other code may call localStorage directly for app state.
 *
 * Dynamic / per-user sub-keys live inside state.users[username].*
 * Non-state keys (admin creds, admin session, ob_buffer, auth_ssot,
 * admin_test_mode, scroll position) are intentionally left outside this
 * module because they are ephemeral, security-sensitive, or already
 * managed by the existing SSOT guard.
 */

(function (global) {
  'use strict';

  /* ─────────────────────────────────────────────────────────────────────────
   * CONSTANTS
   * ───────────────────────────────────────────────────────────────────────── */
  var STORAGE_KEY = 'appState_v1';

  /* ─────────────────────────────────────────────────────────────────────────
   * DEFAULT STATE  (shape declaration — add new keys here, never elsewhere)
   * ───────────────────────────────────────────────────────────────────────── */
  var DEFAULT_STATE = {
    // ── Auth / session ──
    currentUser: null,         // username string or null

    // ── User registry  { [username]: { pw: hash } } ──
    users: {},

    // ── Per-user blobs  { [username]: { profile, trial, lessons, addonState } } ──
    userdata: {},

    // ── Shared (legacy single-user) blobs — kept for backward compat ──
    profile:      null,
    trialState:   null,
    lessonState:  {},

    // ── UI cursor state ──
    expandedLesson: '',
    activePhase:    'p1',

    // ── Onboarding buffer ──
    obBuffer: null,
  };

  /* ─────────────────────────────────────────────────────────────────────────
   * INTERNAL CACHE
   * ───────────────────────────────────────────────────────────────────────── */
  var _state = null;          // in-memory cache
  var _listeners = [];        // subscriber callbacks

  /* ─────────────────────────────────────────────────────────────────────────
   * SAFE JSON HELPERS
   * ───────────────────────────────────────────────────────────────────────── */
  function _parse(str, fallback) {
    try { return JSON.parse(str); } catch (e) { return fallback; }
  }

  function _serialize(obj) {
    try { return JSON.stringify(obj); } catch (e) { return null; }
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * DEEP MERGE  (loaded state merged with defaults — prevents corruption)
   * ───────────────────────────────────────────────────────────────────────── */
  function _merge(defaults, loaded) {
    if (!loaded || typeof loaded !== 'object') return Object.assign({}, defaults);
    var result = Object.assign({}, defaults);
    Object.keys(loaded).forEach(function (k) {
      var dv = defaults[k];
      var lv = loaded[k];
      if (lv !== null && typeof lv === 'object' && !Array.isArray(lv) &&
          dv !== null && typeof dv === 'object' && !Array.isArray(dv)) {
        result[k] = Object.assign({}, dv, lv);
      } else {
        result[k] = lv;
      }
    });
    return result;
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * PERSISTENCE
   * ───────────────────────────────────────────────────────────────────────── */
  function _load() {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return Object.assign({}, DEFAULT_STATE);
    var loaded = _parse(raw, null);
    return _merge(DEFAULT_STATE, loaded);
  }

  function _persist(s) {
    var serialized = _serialize(s);
    if (serialized) localStorage.setItem(STORAGE_KEY, serialized);
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * INIT  — called once on module load
   * ───────────────────────────────────────────────────────────────────────── */
  function _init() {
    _state = _load();
    _persist(_state);  // normalise on first load
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * NOTIFY
   * ───────────────────────────────────────────────────────────────────────── */
  function _notify(prevState) {
    _listeners.forEach(function (fn) {
      try { fn(_state, prevState); } catch (e) {}
    });
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * PUBLIC API
   * ───────────────────────────────────────────────────────────────────────── */

  /**
   * getState() → returns a shallow copy of the current state object.
   * Never mutate the returned object directly — use setState.
   */
  function getState() {
    return Object.assign({}, _state);
  }

  /**
   * setState(updater)
   * updater: function(currentState) → partialState  OR  plain object
   * Merges result into state, persists to localStorage, notifies subscribers.
   */
  function setState(updater) {
    var prev = Object.assign({}, _state);
    var patch = typeof updater === 'function' ? updater(_state) : updater;
    if (!patch || typeof patch !== 'object') return;
    _state = Object.assign({}, _state, patch);
    _persist(_state);
    _notify(prev);
  }

  /**
   * subscribe(fn)  — fn(newState, prevState) called after every setState.
   * Returns an unsubscribe function.
   */
  function subscribe(fn) {
    if (typeof fn !== 'function') return function () {};
    _listeners.push(fn);
    return function () {
      _listeners = _listeners.filter(function (l) { return l !== fn; });
    };
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * COLLECTION HELPERS
   * ───────────────────────────────────────────────────────────────────────── */

  /**
   * addItem(key, item)
   * state[key] must be an array. Appends item and persists.
   */
  function addItem(key, item) {
    setState(function (s) {
      var arr = Array.isArray(s[key]) ? s[key].slice() : [];
      arr.push(item);
      var patch = {};
      patch[key] = arr;
      return patch;
    });
  }

  /**
   * updateItem(key, idKey, id, newData)
   * Finds the item in state[key] where item[idKey] === id, merges newData.
   */
  function updateItem(key, idKey, id, newData) {
    setState(function (s) {
      var arr = Array.isArray(s[key]) ? s[key].slice() : [];
      var patch = {};
      patch[key] = arr.map(function (item) {
        if (item[idKey] === id) return Object.assign({}, item, newData);
        return item;
      });
      return patch;
    });
  }

  /**
   * deleteItem(key, idKey, id)
   * Removes the item from state[key] where item[idKey] === id.
   */
  function deleteItem(key, idKey, id) {
    setState(function (s) {
      var arr = Array.isArray(s[key]) ? s[key].slice() : [];
      var patch = {};
      patch[key] = arr.filter(function (item) { return item[idKey] !== id; });
      return patch;
    });
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * USERDATA HELPERS  (per-user nested state, stored inside state.userdata)
   * ───────────────────────────────────────────────────────────────────────── */

  /**
   * getUserdata(username) → { profile, trial, lessons, addonState }
   */
  function getUserdata(username) {
    if (!username) return {};
    return (_state.userdata && _state.userdata[username]) || {};
  }

  /**
   * patchUserdata(username, patch)
   * Merges patch into state.userdata[username] and persists.
   */
  function patchUserdata(username, patch) {
    if (!username || !patch) return;
    setState(function (s) {
      var ud = Object.assign({}, s.userdata);
      ud[username] = Object.assign({}, ud[username] || {}, patch);
      return { userdata: ud };
    });
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * RESET  (admin / debug use only)
   * ───────────────────────────────────────────────────────────────────────── */
  function resetState() {
    _state = Object.assign({}, DEFAULT_STATE);
    _persist(_state);
    _notify({});
  }

  /* ─────────────────────────────────────────────────────────────────────────
   * EXPORT  — attach to global so inline <script> can access AppStorage.*
   * ───────────────────────────────────────────────────────────────────────── */
  global.AppStorage = {
    /* Core API */
    getState       : getState,
    setState       : setState,
    subscribe      : subscribe,
    /* Collection helpers */
    addItem        : addItem,
    updateItem     : updateItem,
    deleteItem     : deleteItem,
    /* Userdata helpers */
    getUserdata    : getUserdata,
    patchUserdata  : patchUserdata,
    /* Reset */
    resetState     : resetState,
    /* Expose key for debugging */
    STORAGE_KEY    : STORAGE_KEY
  };

  /* ─────────────────────────────────────────────────────────────────────────
   * BOOT
   * ───────────────────────────────────────────────────────────────────────── */
  _init();

}(typeof window !== 'undefined' ? window : this));
