const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 12;

export function parsePagination(query = {}, allowedSortFields = ['createdAt'], defaultSort = '-createdAt') {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const rawLimit = parseInt(query.limit, 10) || DEFAULT_LIMIT;
  const limit = Math.min(MAX_LIMIT, Math.max(1, rawLimit));
  const skip = (page - 1) * limit;

  let sortObj = { createdAt: -1 };
  const sortParam = typeof query.sort === 'string' ? query.sort.trim() : '';

  if (sortParam === 'latest' || sortParam === 'newest') {
    sortObj = { createdAt: -1 };
  } else if (sortParam === 'oldest') {
    sortObj = { createdAt: 1 };
  } else if (sortParam === 'popular' || sortParam === 'trending') {
    sortObj = allowedSortFields.includes('totalVotes')
      ? { totalVotes: -1, createdAt: -1 }
      : allowedSortFields.includes('views')
        ? { views: -1, createdAt: -1 }
        : { createdAt: -1 };
  } else if (sortParam) {
    const desc = sortParam.startsWith('-');
    const field = desc ? sortParam.slice(1) : sortParam;
    if (allowedSortFields.includes(field)) {
      sortObj = { [field]: desc ? -1 : 1 };
    }
  } else if (defaultSort) {
    const desc = defaultSort.startsWith('-');
    const field = desc ? defaultSort.slice(1) : defaultSort;
    sortObj = { [field]: desc ? -1 : 1 };
  }

  return { page, limit, skip, sort: sortObj };
}

export function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildSafeRegex(search, maxLen = 80) {
  if (!search || typeof search !== 'string') return null;
  const trimmed = search.trim().slice(0, maxLen);
  if (!trimmed) return null;
  return new RegExp(escapeRegex(trimmed), 'i');
}

export function parseDateRange(query = {}) {
  const { range, startDate, endDate } = query;
  const now = new Date();
  let start = null;
  let end = null;

  if (range === 'today') {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
  } else if (range === 'yesterday') {
    start = new Date(now);
    start.setDate(start.getDate() - 1);
    start.setHours(0, 0, 0, 0);
    end = new Date(start);
    end.setHours(23, 59, 59, 999);
  } else if (range === '7d' || range === 'last7days') {
    start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (range === '30d' || range === 'last30days') {
    start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (range === 'current_month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (range === 'previous_month') {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  } else if (range === 'current_year') {
    start = new Date(now.getFullYear(), 0, 1);
  } else {
    if (startDate && !Number.isNaN(Date.parse(startDate))) {
      start = new Date(startDate);
    }
    if (endDate && !Number.isNaN(Date.parse(endDate))) {
      end = new Date(endDate);
    }
  }

  if (!start && !end) return null;
  const filter = {};
  if (start) filter.$gte = start;
  if (end) filter.$lte = end;
  return filter;
}
