import { escapeCsvCell, sha256 } from '../../src/utils/crypto.js';
import { parsePagination, buildSafeRegex } from '../../src/utils/pagination.js';
import { validateFileMagicBytes } from '../../src/middleware/uploadMiddleware.js';
import { validateAnswersAgainstQuestions } from '../../src/services/survey.service.js';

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
});
