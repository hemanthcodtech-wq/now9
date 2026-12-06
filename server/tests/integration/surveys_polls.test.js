import request from 'supertest';
import bcrypt from 'bcrypt';
import { createApp } from '../../src/app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../fixtures/testDb.js';
import { User } from '../../src/models/User.js';
import { SiteSetting } from '../../src/models/SiteSetting.js';
import { ROLES, ACCOUNT_STATUS } from '../../src/constants/roles.js';

let app;
let adminToken;
let userToken;

beforeAll(async () => {
  await connectTestDb();
  app = createApp();
});

beforeEach(async () => {
  const passwordHash = await bcrypt.hash('TestPass123!', 4);
  await User.create([
    {
      fullName: 'Super Admin',
      email: 'super@now9.in',
      passwordHash,
      role: ROLES.SUPER_ADMIN,
      accountStatus: ACCOUNT_STATUS.ACTIVE
    },
    {
      fullName: 'Citizen Voter',
      email: 'voter@now9.in',
      passwordHash,
      role: ROLES.USER,
      accountStatus: ACCOUNT_STATUS.ACTIVE
    }
  ]);

  const adminRes = await request(app)
    .post('/api/v1/auth/admin/login')
    .send({ email: 'super@now9.in', password: 'TestPass123!' });
  adminToken = adminRes.body.data.accessToken;

  const userRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'voter@now9.in', password: 'TestPass123!' });
  userToken = userRes.body.data.accessToken;
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

describe('Integration: Surveys, Versioning, Polls & Voting', () => {
  test('survey lifecycle, immutable versioning, validation, and duplicate/idempotent submission', async () => {
    const catRes = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Politics', badge: 'Policy' });
    expect(catRes.status).toBe(201);

    const createRes = await request(app)
      .post('/api/v1/surveys')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Governance Survey 2026',
        categoryId: catRes.body.data._id,
        allowAnonymous: true,
        allowMultipleResponses: false,
        showResults: true,
        questions: [
          {
            questionId: 'q1',
            questionText: 'Top priority?',
            questionType: 'SINGLE_CHOICE',
            required: true,
            options: [
              { optionId: 'o1', text: 'Jobs' },
              { optionId: 'o2', text: 'Healthcare' }
            ]
          }
        ]
      });
    expect(createRes.status).toBe(201);
    const surveyId = createRes.body.data._id;

    // Cannot participate before publishing
    const draftSubmit = await request(app)
      .post(`/api/v1/surveys/${surveyId}/responses`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ answers: [{ questionId: 'q1', selectedOptionIds: ['o1'] }] });
    expect(draftSubmit.status).toBe(400);

    // Publish survey
    const pubRes = await request(app)
      .post(`/api/v1/surveys/${surveyId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.status).toBe('PUBLISHED');

    // Invalid option fails validation
    const invalidAns = await request(app)
      .post(`/api/v1/surveys/${surveyId}/responses`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ answers: [{ questionId: 'q1', selectedOptionIds: ['nonexistent'] }] });
    expect(invalidAns.status).toBe(422);

    // Valid submission with idempotency key
    const validAns = await request(app)
      .post(`/api/v1/surveys/${surveyId}/responses`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        idempotencyKey: 'idem-123',
        answers: [{ questionId: 'q1', selectedOptionIds: ['o1'] }]
      });
    expect(validAns.status).toBe(201);

    // Retry with same idempotencyKey returns existing response safely
    const idempotentRetry = await request(app)
      .post(`/api/v1/surveys/${surveyId}/responses`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        idempotencyKey: 'idem-123',
        answers: [{ questionId: 'q1', selectedOptionIds: ['o1'] }]
      });
    expect(idempotentRetry.status).toBe(201);
    expect(idempotentRetry.body.data._id).toBe(validAns.body.data._id);

    // Different idempotency key from same user is rejected as duplicate
    const dupSubmit = await request(app)
      .post(`/api/v1/surveys/${surveyId}/responses`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        idempotencyKey: 'idem-456',
        answers: [{ questionId: 'q1', selectedOptionIds: ['o2'] }]
      });
    expect(dupSubmit.status).toBe(409);

    // Admin analytics computes real database counts
    const analyticsRes = await request(app)
      .get(`/api/v1/surveys/${surveyId}/analytics`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.completedResponses).toBe(1);
    expect(analyticsRes.body.data.questionAnalytics[0].options[0].count).toBe(1);
  });

  test('poll atomic voting, concurrent duplicate prevention, and embargo enforcement', async () => {
    await SiteSetting.create({ key: 'default', resultsEmbargoActive: true });

    const pollRes = await request(app)
      .post('/api/v1/polls')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Best Development Focus?',
        resultVisibility: 'PUBLIC',
        options: [
          { optionId: 'opt_a', label: 'Infrastructure' },
          { optionId: 'opt_b', label: 'Education' }
        ]
      });
    expect(pollRes.status).toBe(201);
    const pollId = pollRes.body.data._id;

    await request(app)
      .post(`/api/v1/polls/${pollId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Concurrent voting attempts from same authenticated user: only 1 succeeds
    const results = await Promise.all([
      request(app)
        .post(`/api/v1/polls/${pollId}/vote`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ selectedOptionIds: ['opt_a'] }),
      request(app)
        .post(`/api/v1/polls/${pollId}/vote`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ selectedOptionIds: ['opt_a'] })
    ]);

    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);

    // Public user blocked when resultsEmbargoActive is true
    const publicResultsBlocked = await request(app).get(`/api/v1/polls/${pollId}/results`);
    expect(publicResultsBlocked.status).toBe(403);

    // Admin can still view results
    const adminResults = await request(app)
      .get(`/api/v1/polls/${pollId}/results`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminResults.status).toBe(200);
    expect(adminResults.body.data.totalVotes).toBe(1);
    expect(adminResults.body.data.options[0].votes).toBe(1);
  });
});
