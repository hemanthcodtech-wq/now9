import request from 'supertest';
import bcrypt from 'bcrypt';
import { createApp } from '../../src/app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../fixtures/testDb.js';
import { User } from '../../src/models/User.js';
import { ROLES, ACCOUNT_STATUS } from '../../src/constants/roles.js';

let app;
let adminToken;

beforeAll(async () => {
  await connectTestDb();
  app = createApp();
});

beforeEach(async () => {
  const passwordHash = await bcrypt.hash('TestPass123!', 4);
  await User.create({
    fullName: 'Super Admin',
    email: 'super@now9.in',
    passwordHash,
    role: ROLES.SUPER_ADMIN,
    accountStatus: ACCOUNT_STATUS.ACTIVE
  });

  const adminRes = await request(app)
    .post('/api/v1/auth/admin/login')
    .send({ email: 'super@now9.in', password: 'TestPass123!' });
  adminToken = adminRes.body.data.accessToken;
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

describe('Integration: NOW 9 Domain Modules, Admin Analytics, Exports & Health', () => {
  test('system health & readiness endpoints report healthy database state', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.status).toBe('ok');

    const ready = await request(app).get('/api/v1/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.database).toBe('connected');

    const corsRes = await request(app)
      .options('/api/polls')
      .set('Origin', 'https://now9-two.vercel.app')
      .set('Access-Control-Request-Method', 'GET');
    expect(corsRes.status).toBe(204);
    expect(corsRes.headers['access-control-allow-origin']).toBe('https://now9-two.vercel.app');
    expect(corsRes.headers['access-control-allow-credentials']).toBe('true');
  });

  test('news, broadcasts, videos, boss of house, ballots, and admin dashboard aggregations', async () => {
    // 1. News publish & read
    const newsRes = await request(app)
      .post('/api/v1/news')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Telangana Budget Update', category: 'Telangana', isBreaking: true });
    expect(newsRes.status).toBe(201);

    await request(app).post(`/api/v1/news/${newsRes.body.data._id}/read`).expect(200);

    // 2. Broadcast start (with YouTube Live URL) -> verify public feed -> stop -> verify archive preserves URL
    const ytLiveUrl = 'https://www.youtube.com/live/dQw4w9WgXcQ?si=now9';
    const startRes = await request(app)
      .post('/api/v1/broadcasts/start')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Prime Debate 2026', host: 'Senior Anchor', videoUrl: ytLiveUrl });
    expect(startRes.status).toBe(201);
    expect(startRes.body.data.activeBroadcast.isLive).toBe(true);
    expect(startRes.body.data.activeBroadcast.videoUrl).toBe(ytLiveUrl);

    const stopRes = await request(app)
      .post('/api/v1/broadcasts/stop')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(stopRes.status).toBe(200);
    expect(stopRes.body.data.newRecorded.status).toBe('RECORDED');
    expect(stopRes.body.data.newRecorded.videoUrl).toBe(ytLiveUrl);

    // 3. Common Talks video reel + like + comment
    const videoRes = await request(app).post('/api/v1/videos').send({
      title: 'Farmer Ground Voice',
      videoUrl: 'https://example.com/video.mp4',
      category: 'Farmers'
    });
    expect(videoRes.status).toBe(201);
    const videoId = videoRes.body.data._id;

    const likeRes = await request(app).post(`/api/v1/videos/${videoId}/like`).send({});
    expect(likeRes.status).toBe(200);
    expect(likeRes.body.data.likes).toBe(1);

    const commentRes = await request(app)
      .post(`/api/v1/videos/${videoId}/comments`)
      .send({ authorName: 'Suresh', content: 'Great perspective!' });
    expect(commentRes.status).toBe(201);

    // 4. Boss of House contestant + daily vote limit
    const contestantRes = await request(app)
      .post('/api/v1/boss/contestants')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Prerana', role: 'Actress', status: 'Nominated' });
    expect(contestantRes.status).toBe(201);

    const bossVote1 = await request(app)
      .post('/api/v1/boss/vote')
      .set('X-Device-Id', 'device-abc')
      .send({ contestantId: contestantRes.body.data.contestant.contestantCode });
    expect(bossVote1.status).toBe(201);

    const bossVote2 = await request(app)
      .post('/api/v1/boss/vote')
      .set('X-Device-Id', 'device-abc')
      .send({ contestantId: contestantRes.body.data.contestant.contestantCode });
    expect(bossVote2.status).toBe(409);

    // 5. Cast Ballot + Admin Dashboard KPIs + Export CSV & XLSX
    const ballotRes = await request(app).post('/api/v1/ballots').send({
      constituencyKey: 'jubileehills',
      constituency: 'Jubilee Hills Assembly',
      locality: 'Jubilee Hills',
      state: 'Telangana',
      partyCode: 'inc',
      partyName: 'Congress (INC)',
      answers: { 0: 0, 1: 2 }
    });
    expect(ballotRes.status).toBe(201);

    const dashRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.kpis.totalNews).toBe(1);
    expect(dashRes.body.data.kpis.totalVideos).toBe(1);
    expect(dashRes.body.data.kpis.totalBallots).toBe(1);
    expect(dashRes.body.data.kpis.totalBroadcasts).toBe(1);

    const analyticsRes = await request(app)
      .get('/api/v1/admin/analytics?range=30d')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(Array.isArray(analyticsRes.body.data.growth.ballots)).toBe(true);

    const csvExport = await request(app)
      .get('/api/v1/admin/export?format=csv&type=ballots')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvExport.status).toBe(200);
    expect(csvExport.text).toContain('Jubilee Hills Assembly');

    const xlsxExport = await request(app)
      .get('/api/v1/admin/export?format=xlsx&type=ballots')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(xlsxExport.status).toBe(200);
    expect(xlsxExport.headers['content-type']).toContain('spreadsheetml.sheet');
  });

  test('media upload fails cleanly with 503 when S3 bucket is not configured', async () => {
    const res = await request(app)
      .post('/api/v1/media/upload')
      .attach('file', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
        filename: 'test.png',
        contentType: 'image/png'
      });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('S3_NOT_CONFIGURED');
  });

  test('all 294 AP & Telangana constituencies load, admin sets options, and citizen ballot tallies accurately', async () => {
    const allRes = await request(app).get('/api/v1/constituencies?limit=350');
    expect(allRes.status).toBe(200);
    expect(allRes.body.meta.total).toBe(294);

    const apRes = await request(app).get('/api/v1/constituencies?state=Andhra+Pradesh&limit=200');
    expect(apRes.status).toBe(200);
    expect(apRes.body.meta.total).toBe(175);

    const tsRes = await request(app).get('/api/v1/constituencies?state=Telangana&limit=200');
    expect(tsRes.status).toBe(200);
    expect(tsRes.body.meta.total).toBe(119);

    const updateRes = await request(app)
      .put('/api/v1/constituencies/kaikaluru/options')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        options: [
          { id: 'custom_water', name: 'Clean Drinking Water', teluguName: 'మంచినీరు', symbol: '💧', active: true },
          { id: 'custom_roads', name: 'Drainage & Roads', teluguName: 'రోడ్లు', symbol: '🛣️', active: true }
        ]
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.adminCustomized).toBe(true);
    expect(updateRes.body.data.options).toHaveLength(2);

    const getRes = await request(app).get('/api/v1/constituencies/kaikaluru');
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.options[0].name).toBe('Clean Drinking Water');

    const ballotRes = await request(app).post('/api/v1/ballots').send({
      constituencyKey: 'kaikaluru',
      constituency: 'Kaikaluru Assembly Constituency',
      locality: 'Pedalanka, Kalidindi',
      state: 'Andhra Pradesh',
      partyCode: 'custom_water',
      partyName: 'Clean Drinking Water'
    });
    expect(ballotRes.status).toBe(201);
    expect(ballotRes.body.data.standings.constituencyVotes.kaikaluru.parties.custom_water).toBe(1);
  });
});
