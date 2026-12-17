/*
 * Bramblewing - top 5 scores, kept in the browser's localStorage.
 * Storage is passed in so the tests can use a plain object.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Bramblewing = root.Bramblewing || {};
    root.Bramblewing.scores = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KEY = 'bramblewing.topScores.v1';
  const MAX = 5;

  function cleanName(name) {
    const s = String(name || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    return s || '---';
  }

  function isValid(e) {
    return e && typeof e.score === 'number' && isFinite(e.score) && e.score >= 0;
  }

  function sortScores(list) {
    return list
      .filter(isValid)
      .map((e) => ({
        name: cleanName(e.name),
        score: Math.floor(e.score),
        level: Math.max(1, Math.floor(Number(e.level) || 1)),
        date: typeof e.date === 'string' ? e.date : '',
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX);
  }

  function load(storage) {
    try {
      const raw = storage && storage.getItem(KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? sortScores(parsed) : [];
    } catch (err) {
      return [];
    }
  }

  function save(storage, list) {
    try {
      if (storage) storage.setItem(KEY, JSON.stringify(sortScores(list)));
      return true;
    } catch (err) {
      return false;
    }
  }

  function qualifies(list, score) {
    if (!(score > 0)) return false;
    const sorted = sortScores(list);
    return sorted.length < MAX || score > sorted[sorted.length - 1].score;
  }

  // Returns { list, rank } where rank is the 0-based place of the new entry, or -1.
  function insert(list, entry) {
    const marked = Object.assign({}, entry, { _new: true });
    const all = list.map((e) => Object.assign({}, e)).concat([marked]);
    all.sort((a, b) => b.score - a.score);
    const rank = all.findIndex((e) => e._new);
    const kept = all.slice(0, MAX);
    return { list: sortScores(kept), rank: rank < MAX ? rank : -1 };
  }

  function today(d) {
    d = d || new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  return { KEY, MAX, load, save, qualifies, insert, sortScores, cleanName, today };
});
