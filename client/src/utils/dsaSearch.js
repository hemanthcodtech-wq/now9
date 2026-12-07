/**
 * Frontend DSA Search & Selection Utilities:
 * 1. PrefixTrie + Inverted Token Index for O(|prefix| + k) constituency search across 294 constituencies
 * 2. MinHeap O(n log k) Top-K selector for news & leaderboard highlights
 */

class TrieNode {
  constructor() {
    this.children = new Map();
    this.ids = new Set();
  }
}

export class ClientConstituencyIndex {
  constructor(items = []) {
    this.items = items;
    this.byKey = new Map();
    this.tokenIndex = new Map();
    this.trie = new TrieNode();
    this.searchTexts = [];
    this._build(items);
  }

  _insertWord(word, idx) {
    let node = this.trie;
    const limit = Math.min(word.length, 28);
    for (let i = 0; i < limit; i++) {
      const ch = word[i];
      let child = node.children.get(ch);
      if (!child) {
        child = new TrieNode();
        node.children.set(ch, child);
      }
      node = child;
      node.ids.add(idx);
    }
  }

  _lookupPrefix(prefix) {
    let node = this.trie;
    for (let i = 0; i < prefix.length; i++) {
      node = node.children.get(prefix[i]);
      if (!node) return null;
    }
    return node.ids;
  }

  _build(items) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const key = String(item.constituencyKey || item.id || '').toLowerCase();
      if (key) this.byKey.set(key, item);
      if (item.code) this.byKey.set(String(item.code).toUpperCase(), item);

      const combined = [
        item.name,
        item.assembly,
        item.locality,
        item.city,
        item.district,
        item.state,
        item.code,
        item.pincode,
        item.exactAddress,
        key
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      this.searchTexts.push(combined);

      const tokens = combined.split(/[^a-z0-9]+/).filter(Boolean);
      for (const tok of tokens) {
        this._insertWord(tok, i);
        let posting = this.tokenIndex.get(tok);
        if (!posting) {
          posting = new Set();
          this.tokenIndex.set(tok, posting);
        }
        posting.add(i);
      }
    }
  }

  getByKey(keyOrCode) {
    if (!keyOrCode) return null;
    const s = String(keyOrCode).trim();
    return this.byKey.get(s.toLowerCase()) || this.byKey.get(s.toUpperCase()) || null;
  }

  search({ query = '', regionFilter = 'All' } = {}) {
    const q = String(query || '').trim().toLowerCase();
    const tokens = q ? q.split(/[^a-z0-9]+/).filter(Boolean) : [];
    let matchedIndices = null;

    if (tokens.length > 0) {
      for (const tok of tokens) {
        const prefixSet = this._lookupPrefix(tok);
        const tokenSet = this.tokenIndex.get(tok);
        const merged = new Set();
        if (prefixSet) {
          for (const idx of prefixSet) merged.add(idx);
        }
        if (tokenSet) {
          for (const idx of tokenSet) merged.add(idx);
        }
        if (merged.size === 0) {
          for (let i = 0; i < this.searchTexts.length; i++) {
            if (this.searchTexts[i].includes(tok)) merged.add(i);
          }
        }
        if (matchedIndices === null) {
          matchedIndices = merged;
        } else {
          const nextSet = new Set();
          for (const idx of matchedIndices) {
            if (merged.has(idx)) nextSet.add(idx);
          }
          matchedIndices = nextSet;
        }
      }
    }

    const indices = matchedIndices ? [...matchedIndices] : this.items.map((_, i) => i);
    const results = [];

    for (const idx of indices) {
      const item = this.items[idx];
      if (regionFilter === 'Hyderabad') {
        const city = (item.city || '').toLowerCase();
        const dist = (item.district || '').toLowerCase();
        if (!city.includes('hyderabad') && !dist.includes('hyderabad')) continue;
      } else if (regionFilter === 'Andhra Pradesh' || regionFilter === 'AP') {
        if (!(item.state || '').toLowerCase().includes('andhra')) continue;
      } else if (regionFilter === 'Telangana' || regionFilter === 'TS') {
        if (!(item.state || '').toLowerCase().includes('telangana')) continue;
      }

      if (!q) {
        results.push(item);
        continue;
      }

      const name = (item.name || item.assembly || '').toLowerCase();
      const code = (item.code || '').toLowerCase();
      let score = 10;
      if (code === q || (item.constituencyKey || '').toLowerCase() === q) score = 100;
      else if (name.startsWith(q) || code.startsWith(q)) score = 60;
      else if (name.includes(q)) score = 30;
      results.push({ item, score });
    }

    if (q) {
      results.sort((a, b) => b.score - a.score);
      return results.map((r) => r.item);
    }
    return results;
  }
}

export function findTopKByScore(items, k, scoreFn) {
  if (!Array.isArray(items) || k <= 0) return [];
  if (items.length <= k) return [...items].sort((a, b) => scoreFn(b) - scoreFn(a));

  const heap = [];
  const swap = (i, j) => {
    const tmp = heap[i];
    heap[i] = heap[j];
    heap[j] = tmp;
  };
  const siftUp = (i) => {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].score <= heap[i].score) break;
      swap(i, p);
      i = p;
    }
  };
  const siftDown = (i) => {
    const n = heap.length;
    while (true) {
      let smallest = i;
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      if (l < n && heap[l].score < heap[smallest].score) smallest = l;
      if (r < n && heap[r].score < heap[smallest].score) smallest = r;
      if (smallest === i) break;
      swap(i, smallest);
      i = smallest;
    }
  };

  for (const item of items) {
    const score = scoreFn(item);
    if (heap.length < k) {
      heap.push({ item, score });
      siftUp(heap.length - 1);
    } else if (score > heap[0].score) {
      heap[0] = { item, score };
      siftDown(0);
    }
  }

  return heap.sort((a, b) => b.score - a.score).map((entry) => entry.item);
}
