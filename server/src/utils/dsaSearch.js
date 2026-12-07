/**
 * Reusable DSA utilities for NOW 9 backend:
 * 1. Bounded LRUCache with O(1) get/set/eviction and TTL support
 * 2. SingleFlight promise coalescing to deduplicate concurrent DB reads
 * 3. PrefixTrie + Inverted Token Index + Weighted Search Ranker for fast O(k) lookup
 * 4. MinHeap for O(n log k) Top-K selection
 */

class LRUNode {
  constructor(key, value, expiresAt) {
    this.key = key;
    this.value = value;
    this.expiresAt = expiresAt;
    this.prev = null;
    this.next = null;
  }
}

export class LRUCache {
  constructor(capacity = 500) {
    this.capacity = Math.max(10, capacity);
    this.map = new Map();
    this.head = new LRUNode(null, null, 0);
    this.tail = new LRUNode(null, null, 0);
    this.head.next = this.tail;
    this.tail.prev = this.head;
  }

  _removeNode(node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
    node.prev = null;
    node.next = null;
  }

  _insertFront(node) {
    node.next = this.head.next;
    node.prev = this.head;
    this.head.next.prev = node;
    this.head.next = node;
  }

  get(key) {
    const node = this.map.get(key);
    if (!node) return null;
    if (node.expiresAt && node.expiresAt < Date.now()) {
      this._removeNode(node);
      this.map.delete(key);
      return null;
    }
    this._removeNode(node);
    this._insertFront(node);
    return node.value;
  }

  set(key, value, ttlSeconds = 60) {
    const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : 0;
    const existing = this.map.get(key);
    if (existing) {
      existing.value = value;
      existing.expiresAt = expiresAt;
      this._removeNode(existing);
      this._insertFront(existing);
      return;
    }
    if (this.map.size >= this.capacity) {
      const lru = this.tail.prev;
      if (lru && lru !== this.head) {
        this._removeNode(lru);
        this.map.delete(lru.key);
      }
    }
    const node = new LRUNode(key, value, expiresAt);
    this._insertFront(node);
    this.map.set(key, node);
  }

  delete(key) {
    const existing = this.map.get(key);
    if (!existing) return false;
    this._removeNode(existing);
    this.map.delete(key);
    return true;
  }

  clearPrefix(prefix) {
    for (const key of [...this.map.keys()]) {
      if (key.startsWith(prefix)) {
        this.delete(key);
      }
    }
  }
}

export class SingleFlight {
  constructor() {
    this.inFlight = new Map();
  }

  async run(key, fn) {
    if (this.inFlight.has(key)) {
      return this.inFlight.get(key);
    }
    const promise = Promise.resolve()
      .then(fn)
      .finally(() => {
        this.inFlight.delete(key);
      });
    this.inFlight.set(key, promise);
    return promise;
  }
}

class TrieNode {
  constructor() {
    this.children = new Map();
    this.ids = new Set();
  }
}

export class ConstituencySearchIndex {
  constructor(items = []) {
    this.items = items;
    this.byKey = new Map();
    this.byCode = new Map();
    this.tokenIndex = new Map();
    this.trie = new TrieNode();
    this.searchDocs = [];
    this._build(items);
  }

  _insertTrie(word, docIdx) {
    if (!word) return;
    let node = this.trie;
    const maxLen = Math.min(word.length, 32);
    for (let i = 0; i < maxLen; i++) {
      const ch = word[i];
      let next = node.children.get(ch);
      if (!next) {
        next = new TrieNode();
        node.children.set(ch, next);
      }
      node = next;
      node.ids.add(docIdx);
    }
  }

  _collectPrefix(prefix) {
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
      if (item.constituencyKey) this.byKey.set(String(item.constituencyKey).toLowerCase(), item);
      if (item.code) this.byCode.set(String(item.code).toUpperCase(), item);

      const rawText = [
        item.name,
        item.constituencyKey,
        item.code,
        item.district,
        item.locality,
        item.parliament,
        item.pincode
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      this.searchDocs.push(rawText);

      const tokens = rawText.split(/[^a-z0-9]+/).filter(Boolean);
      for (const token of tokens) {
        this._insertTrie(token, i);
        let set = this.tokenIndex.get(token);
        if (!set) {
          set = new Set();
          this.tokenIndex.set(token, set);
        }
        set.add(i);
      }
    }
  }

  getByKeyOrCode(rawKey) {
    if (!rawKey) return null;
    const clean = String(rawKey).trim();
    return this.byKey.get(clean.toLowerCase()) || this.byCode.get(clean.toUpperCase()) || null;
  }

  query({ state, district, search } = {}) {
    let candidateIndices = null;
    const q = String(search || '').trim().toLowerCase();
    const tokens = q ? q.split(/[^a-z0-9]+/).filter(Boolean) : [];

    if (tokens.length > 0) {
      for (const tok of tokens) {
        const prefixMatches = this._collectPrefix(tok);
        const exactTokenMatches = this.tokenIndex.get(tok);
        const merged = new Set();
        if (prefixMatches) {
          for (const idx of prefixMatches) merged.add(idx);
        }
        if (exactTokenMatches) {
          for (const idx of exactTokenMatches) merged.add(idx);
        }
        if (merged.size === 0) {
          // Fallback substring scan only when prefix trie misses mid-word queries
          for (let i = 0; i < this.searchDocs.length; i++) {
            if (this.searchDocs[i].includes(tok)) merged.add(i);
          }
        }
        if (candidateIndices === null) {
          candidateIndices = merged;
        } else {
          // Set intersection in O(min(|A|, |B|))
          const nextSet = new Set();
          for (const idx of candidateIndices) {
            if (merged.has(idx)) nextSet.add(idx);
          }
          candidateIndices = nextSet;
        }
      }
    }

    const distLower = district ? String(district).trim().toLowerCase() : '';
    const stateFilter = state && state !== 'All' ? String(state) : '';
    const indices = candidateIndices ? [...candidateIndices] : this.items.map((_, idx) => idx);

    const scored = [];
    for (const idx of indices) {
      const item = this.items[idx];
      if (stateFilter && item.state !== stateFilter) continue;
      if (distLower && !String(item.district || '').toLowerCase().includes(distLower)) continue;

      let score = 0;
      if (q) {
        const keyLower = String(item.constituencyKey || '').toLowerCase();
        const codeLower = String(item.code || '').toLowerCase();
        const nameLower = String(item.name || '').toLowerCase();
        if (keyLower === q || codeLower === q) score += 100;
        else if (nameLower.startsWith(q) || codeLower.startsWith(q)) score += 60;
        else if (nameLower.includes(q)) score += 30;
        else score += 10;
      }
      scored.push({ item, score });
    }

    if (q) {
      scored.sort((a, b) => b.score - a.score || (a.item.assemblyNumber || 0) - (b.item.assemblyNumber || 0));
    }

    return scored.map((s) => s.item);
  }
}

export function selectTopK(items, k, scoreFn) {
  if (!Array.isArray(items) || k <= 0) return [];
  if (items.length <= k) {
    return [...items].sort((a, b) => scoreFn(b) - scoreFn(a));
  }
  // Binary Min-Heap of size k -> O(n log k)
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
