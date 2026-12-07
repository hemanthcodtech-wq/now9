import { escapeCsvCell, sha256 } from '../../src/utils/crypto.js';
import { parsePagination, buildSafeRegex } from '../../src/utils/pagination.js';
import { validateFileMagicBytes } from '../../src/middleware/uploadMiddleware.js';
import { validateAnswersAgainstQuestions } from '../../src/services/survey.service.js';
import { LRUCache, SingleFlight, ConstituencySearchIndex, selectTopK } from '../../src/utils/dsaSearch.js';
import { isAllowedCorsOrigin } from '../../src/config/env.js';

describe('Unit Tests: Utilities & Validation', () => {
  test('escapeCsvCell neutralizes spreadsheet formula injection', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell('+123')).toBe('"\'+123"');
    expect(escapeCsvCell('-99')).toBe('"\'-99"');
    expect(escapeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(escapeCsvCell('Normal Text')).toBe('"Normal Text"');
  });

  test('sha256 produces deterministic 64-char hex digest', () => {
    const a = sha256('now9-test');
    const b = sha256('now9-test');
    expect(a).toHaveLength(64);
    expect(a).toBe(b);
  });

  test('parsePagination enforces max limit and allowlisted sort fields', () => {
    const res = parsePagination({ page: '-2', limit: '500', sort: 'hackedField' }, ['createdAt', 'title']);
    expect(res.page).toBe(1);
    expect(res.limit).toBe(100);
    expect(res.sort).toEqual({ createdAt: -1 });
  });

  test('buildSafeRegex escapes special regex metacharacters', () => {
    const regex = buildSafeRegex('telangana.*(2026)');
    expect(regex).toBeInstanceOf(RegExp);
    expect(regex.test('telangana.*(2026)')).toBe(true);
    expect(regex.test('telanganaX2026')).toBe(false);
  });

  test('validateFileMagicBytes verifies JPEG, PNG, and rejects spoofed buffers', () => {
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]);
    const textBuf = Buffer.from('not-an-image');

    expect(validateFileMagicBytes(jpegBuf, 'image/jpeg')).toBe(true);
    expect(validateFileMagicBytes(pngBuf, 'image/png')).toBe(true);
    expect(validateFileMagicBytes(textBuf, 'image/jpeg')).toBe(false);
    expect(validateFileMagicBytes(textBuf, 'image/png')).toBe(false);
  });

  test('validateAnswersAgainstQuestions catches missing required and invalid option IDs', () => {
    const questions = [
      {
        questionId: 'q1',
        questionText: 'Pick one',
        questionType: 'SINGLE_CHOICE',
        required: true,
        options: [{ optionId: 'o1', text: 'A' }, { optionId: 'o2', text: 'B' }]
      }
    ];

    expect(() => validateAnswersAgainstQuestions(questions, [], true)).toThrow();
    expect(() =>
      validateAnswersAgainstQuestions(questions, [{ questionId: 'q1', selectedOptionIds: ['bad'] }], true)
    ).toThrow();
    expect(() =>
      validateAnswersAgainstQuestions(questions, [{ questionId: 'q1', selectedOptionIds: ['o1'] }], true)
    ).not.toThrow();
  });

  test('LRUCache provides O(1) bounded eviction and TTL expiry', () => {
    const cache = new LRUCache(10);
    for (let i = 1; i <= 12; i++) {
      cache.set(`k${i}`, i, 60);
    }
    expect(cache.get('k1')).toBeNull();
    expect(cache.get('k2')).toBeNull();
    expect(cache.get('k12')).toBe(12);
    cache.clearPrefix('k1');
    expect(cache.get('k10')).toBeNull();
    expect(cache.get('k9')).toBe(9);
  });

  test('SingleFlight deduplicates concurrent identical async loaders', async () => {
    const sf = new SingleFlight();
    let calls = 0;
    const loader = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return 'ok';
    };
    const res = await Promise.all([sf.run('same', loader), sf.run('same', loader), sf.run('same', loader)]);
    expect(calls).toBe(1);
    expect(res).toEqual(['ok', 'ok', 'ok']);
  });

  test('ConstituencySearchIndex resolves O(1) keys and O(k) Trie prefix + inverted token matches', () => {
    const idx = new ConstituencySearchIndex([
      { constituencyKey: 'jubileehills', code: 'TS-061', name: 'Jubilee Hills Assembly', state: 'Telangana', district: 'Hyderabad', assemblyNumber: 61 },
      { constituencyKey: 'kaikaluru', code: 'AP-071', name: 'Kaikaluru Assembly', state: 'Andhra Pradesh', district: 'Eluru', assemblyNumber: 71 },
      { constituencyKey: 'kurnool', code: 'AP-137', name: 'Kurnool Assembly', state: 'Andhra Pradesh', district: 'Kurnool', assemblyNumber: 137 }
    ]);
    expect(idx.getByKeyOrCode('ts-061')?.name).toBe('Jubilee Hills Assembly');
    expect(idx.query({ search: 'jubi hyde' }).map((c) => c.constituencyKey)).toEqual(['jubileehills']);
    expect(idx.query({ state: 'Andhra Pradesh', search: 'kai' }).map((c) => c.constituencyKey)).toEqual(['kaikaluru']);
  });

  test('selectTopK Min-Heap returns top K highest scoring entries in O(n log k)', () => {
    const list = [{ n: 'a', v: 10 }, { n: 'b', v: 95 }, { n: 'c', v: 42 }, { n: 'd', v: 88 }, { n: 'e', v: 5 }];
    expect(selectTopK(list, 2, (x) => x.v).map((x) => x.n)).toEqual(['b', 'd']);
  });

  test('isAllowedCorsOrigin allows official NOW 9 Vercel origins and rejects untrusted origins', () => {
    expect(isAllowedCorsOrigin('https://now9-two.vercel.app')).toBe(true);
    expect(isAllowedCorsOrigin('https://now9-seven.vercel.app')).toBe(true);
    expect(isAllowedCorsOrigin('https://now9-git-main-team.vercel.app')).toBe(true);
    expect(isAllowedCorsOrigin('https://evil.example.com')).toBe(false);
  });
});
