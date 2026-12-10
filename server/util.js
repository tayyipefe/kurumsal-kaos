'use strict';

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick(arr, rng = Math.random) {
  return arr[Math.floor(rng() * arr.length)];
}

// Sorts items by a score vector (higher is better, compared left to right) and
// groups equal scores together. Returns [[a], [b, c], ...] best group first.
function rankGroups(items, scoreFn) {
  const scored = items.map((item) => ({ item, s: scoreFn(item) }));
  const cmp = (a, b) => {
    for (let i = 0; i < a.s.length; i++) {
      if (a.s[i] !== b.s[i]) return b.s[i] - a.s[i];
    }
    return 0;
  };
  scored.sort(cmp);
  const groups = [];
  for (const entry of scored) {
    const last = groups[groups.length - 1];
    if (last && cmp(last[0], entry) === 0) last.push(entry);
    else groups.push([entry]);
  }
  return groups.map((g) => g.map((e) => e.item));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

module.exports = { shuffle, pick, rankGroups, clamp };
