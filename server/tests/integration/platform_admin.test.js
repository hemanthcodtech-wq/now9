import request from 'supertest';
import bcrypt from 'bcrypt';
import { createApp } from '../../src/app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../fixtures/testDb.js';
import { User } from '../../src/models/User.js';
import { ROLES, ACCOUNT_STATUS } from '../../src/constants/roles.js';
import { ensureBootstrapData } from '../../src/services/bootstrap.service.js';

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

    const home = await request(app).get('/api/v1/public/home');
    expect(home.status).toBe(200);
    expect(home.body.data).toHaveProperty('scheduledBroadcasts');
    expect(home.body.data).toHaveProperty('statistics');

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

    const ballotRes = await request(app)
      .post('/api/v1/ballots')
      .set('X-Device-Id', 'voter-device-kaikaluru')
      .send({
        constituencyKey: 'kaikaluru',
        constituency: 'Kaikaluru Assembly Constituency',
        locality: 'Pedalanka, Kalidindi',
        state: 'Andhra Pradesh',
        partyCode: 'custom_water',
        partyName: 'Clean Drinking Water'
      });
    expect(ballotRes.status).toBe(201);
    expect(ballotRes.body.data.standings.constituencyVotes.kaikaluru.parties.custom_water).toBe(1);

    // Attempting to change vote in the same constituency must be rejected with 409
    const changeBallotRes = await request(app)
      .post('/api/v1/ballots')
      .set('X-Device-Id', 'voter-device-kaikaluru')
      .send({
        constituencyKey: 'kaikaluru',
        constituency: 'Kaikaluru Assembly Constituency',
        partyCode: 'custom_roads',
        partyName: 'Drainage & Roads'
      });
    expect(changeBallotRes.status).toBe(409);

    const myBallotRes = await request(app)
      .get('/api/v1/ballots/my-vote?constituencyKey=kaikaluru')
      .set('X-Device-Id', 'voter-device-kaikaluru');
    expect(myBallotRes.status).toBe(200);
    expect(myBallotRes.body.data.voted).toBe(true);
    expect(myBallotRes.body.data.ballot.partyCode).toBe('custom_water');
  });

  it('bootstraps SUPER_ADMIN in production mode on empty DB and allows admin login', async () => {
    await clearTestDb();
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await ensureBootstrapData();
      const loginRes = await request(app)
        .post('/api/v1/auth/admin/login')
        .send({ email: 'admin@now9.in', password: 'Admin@12345' });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data.user.role).toBe(ROLES.SUPER_ADMIN);
      expect(loginRes.body.data.accessToken).toBeTruthy();
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it('runs complete Boss of House lifecycle: contestants, tasks, streams, votes, elimination, winner & admin news upload', async () => {
    // 1. Admin creates 2 Boss contestants
    const c1Res = await request(app)
      .post('/api/v1/boss/contestants')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contestantCode: 'c_arjun',
        name: 'Arjun',
        role: 'Actor',
        imageUrl: 'https://cdn.example.com/arjun.jpg',
        bio: 'Top task performer',
        status: 'Safe'
      });
    expect(c1Res.status).toBe(201);
    const c1Id = c1Res.body.data.contestant._id;

    const c2Res = await request(app)
      .post('/api/v1/boss/contestants')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contestantCode: 'c_divya',
        name: 'Divya',
        role: 'Anchor',
        status: 'Nominated'
      });
    expect(c2Res.status).toBe(201);
    const c2Id = c2Res.body.data.contestant._id;

    // 2. Admin creates a Captaincy task & awards Arjun
    const taskRes = await request(app)
      .post('/api/v1/boss/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Mega Captaincy Endurance Task',
        taskType: 'CAPTAINCY',
        weekNumber: 3,
        pointsReward: 30,
        grantsCaptaincy: true,
        participantCodes: ['c_arjun', 'c_divya']
      });
    expect(taskRes.status).toBe(201);
    const taskId = taskRes.body.data.task._id;

    const completeRes = await request(app)
      .post(`/api/v1/boss/tasks/${taskId}/complete`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ winnerContestantId: c1Id });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.task.winnerName).toBe('Arjun');
    const updatedArjun = completeRes.body.data.contestants.find((c) => String(c.dbId) === String(c1Id));
    expect(updatedArjun.taskScore).toBe(30);
    expect(updatedArjun.status).toBe('Captain');

    // 3. Admin publishes a Boss live stream video
    const videoRes = await request(app)
      .post('/api/v1/boss/videos')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Live House Task Arena Feed',
        videoType: 'LIVE_STREAM',
        videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        isLive: true,
        weekNumber: 3
      });
    expect(videoRes.status).toBe(201);

    // 4. Citizen casts public vote for Arjun and cannot change vote to Divya
    const voteRes = await request(app)
      .post('/api/v1/boss/vote')
      .set('X-Device-Id', 'boss-voter-1')
      .send({ contestantId: c1Id });
    expect(voteRes.status).toBe(201);

    const changeBossVoteRes = await request(app)
      .post('/api/v1/boss/vote')
      .set('X-Device-Id', 'boss-voter-1')
      .send({ contestantId: c2Id });
    expect(changeBossVoteRes.status).toBe(409);

    const myBossVoteRes = await request(app)
      .get('/api/v1/boss/my-vote')
      .set('X-Device-Id', 'boss-voter-1');
    expect(myBossVoteRes.status).toBe(200);
    expect(myBossVoteRes.body.data.voted).toBe(true);
    expect(myBossVoteRes.body.data.vote.dbId).toBe(c1Id);

    // 5. Admin eliminates lowest-ranked contestant (Divya)
    const elimRes = await request(app)
      .post('/api/v1/boss/eliminate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ weekNumber: 3 });
    expect(elimRes.status).toBe(200);
    expect(elimRes.body.data.eliminated._id).toBe(c2Id);
    expect(elimRes.body.data.eliminated.status).toBe('Eliminated');

    // 6. Admin crowns Arjun as Boss of House Winner
    const crownRes = await request(app)
      .post('/api/v1/boss/crown-winner')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ contestantId: c1Id, title: 'Boss of House Season 1 Champion' });
    expect(crownRes.status).toBe(200);
    expect(crownRes.body.data.winner.name).toBe('Arjun');
    expect(crownRes.body.data.winner.isWinner).toBe(true);
    expect(crownRes.body.data.winner.winnerTitle).toBe('Boss of House Season 1 Champion');

    // 7. Verify consolidated state endpoint
    const stateRes = await request(app).get('/api/v1/boss/state');
    expect(stateRes.status).toBe(200);
    expect(stateRes.body.data.winner.name).toBe('Arjun');
    expect(stateRes.body.data.tasks).toHaveLength(1);
    expect(stateRes.body.data.videos).toHaveLength(1);
    expect(stateRes.body.data.seasonStats.eliminatedCount).toBe(1);

    // 8. Admin publishes a news article with image thumbnailUrl and full content, then edits it
    const newsRes = await request(app)
      .post('/api/v1/news')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Arjun Crowned Boss of House Champion',
        category: 'Entertainment',
        summary: 'Grand finale concludes with record citizen votes.',
        content: 'Full investigative finale report covering weekly tasks and public voting totals.',
        author: 'NOW 9 Desk',
        thumbnailUrl: 'https://cdn.example.com/news-finale.jpg'
      });
    expect(newsRes.status).toBe(201);
    expect(newsRes.body.data.thumbnailUrl).toBe('https://cdn.example.com/news-finale.jpg');

    const editNewsRes = await request(app)
      .patch(`/api/v1/news/${newsRes.body.data._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Arjun Officially Crowned Season 1 Winner',
        category: 'Telangana',
        content: 'Updated full report after press meet.'
      });
    expect(editNewsRes.status).toBe(200);
    expect(editNewsRes.body.data.title).toBe('Arjun Officially Crowned Season 1 Winner');
    expect(editNewsRes.body.data.category).toBe('Telangana');

    // 9. Admin starts In-App Live Casting broadcast & checks Auth/SMTP config endpoints
    const castRes = await request(app)
      .post('/api/v1/broadcasts/start')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'In-App Studio Live', host: 'Editor', castMode: 'IN_APP_LIVE' });
    expect(castRes.status).toBe(201);
    expect(castRes.body.data.activeBroadcast.castMode).toBe('IN_APP_LIVE');

    const authCfgRes = await request(app).get('/api/v1/auth/config');
    expect(authCfgRes.status).toBe(200);
    expect(typeof authCfgRes.body.data.googleEnabled).toBe('boolean');

    const smtpRes = await request(app)
      .get('/api/v1/admin/smtp/status')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(smtpRes.status).toBe(200);
    expect(typeof smtpRes.body.data.configured).toBe('boolean');
  });

  it('supports complete Instagram social platform: posts, reels, shorts, 24h statuses, live streams, follow, comments, saves & Top-K explore', async () => {
    const postRes = await request(app)
      .post('/api/v1/social/posts')
      .set('X-Device-Id', 'citizen-social-1')
      .send({
        postType: 'POST',
        title: 'Clean Canal Initiative',
        caption: 'Citizens cleaned up the local lake bund #Civic #Hyderabad',
        authorName: 'Kiranmai',
        authorHandle: '@kiran_civic',
        category: 'Civic',
        mediaUrls: ['https://cdn.example.com/canal.jpg']
      });
    expect(postRes.status).toBe(201);
    const postId = postRes.body.data.id;

    const reelRes = await request(app)
      .post('/api/v1/social/posts')
      .set('X-Device-Id', 'citizen-social-1')
      .send({
        postType: 'REEL',
        caption: 'Farmers market tour #Farmers',
        authorName: 'Raju',
        authorHandle: '@raju_farm',
        category: 'Farmers',
        videoUrl: 'https://youtu.be/dQw4w9WgXcQ'
      });
    expect(reelRes.status).toBe(201);

    const storyRes = await request(app)
      .post('/api/v1/social/posts')
      .set('X-Device-Id', 'citizen-social-1')
      .send({
        postType: 'STATUS',
        statusText: 'Live from Warangal Station!',
        statusBg: 'from-amber-500 to-rose-500',
        authorName: 'Kiranmai',
        authorHandle: '@kiran_civic'
      });
    expect(storyRes.status).toBe(201);

    // 24h grouped stories
    const storiesList = await request(app).get('/api/v1/social/stories');
    expect(storiesList.status).toBe(200);
    expect(storiesList.body.data.length).toBeGreaterThanOrEqual(1);
    expect(storiesList.body.data[0].slides.length).toBeGreaterThanOrEqual(1);

    // Like, save, comment, follow, profile & explore Top-K
    const likeRes = await request(app)
      .post(`/api/v1/social/posts/${postId}/like`)
      .set('X-Device-Id', 'citizen-social-2');
    expect(likeRes.status).toBe(200);
    expect(likeRes.body.data.hasLiked).toBe(true);
    expect(likeRes.body.data.likesCount).toBe(1);

    const saveRes = await request(app)
      .post(`/api/v1/social/posts/${postId}/save`)
      .set('X-Device-Id', 'citizen-social-2');
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.hasSaved).toBe(true);

    const savedFeed = await request(app)
      .get('/api/v1/social/feed?tab=saved')
      .set('X-Device-Id', 'citizen-social-2');
    expect(savedFeed.status).toBe(200);
    expect(savedFeed.body.data.some((p) => p.id === postId)).toBe(true);

    const commentRes = await request(app)
      .post(`/api/v1/social/posts/${postId}/comments`)
      .set('X-Device-Id', 'citizen-social-2')
      .send({ authorName: 'Sita', content: 'Great civic effort!' });
    expect(commentRes.status).toBe(201);
    expect(commentRes.body.data.commentsCount).toBe(1);

    const followRes = await request(app)
      .post('/api/v1/social/follow')
      .set('X-Device-Id', 'citizen-social-2')
      .send({ targetHandle: '@kiran_civic', targetName: 'Kiranmai' });
    expect(followRes.status).toBe(200);
    expect(followRes.body.data.isFollowing).toBe(true);

    const followingFeed = await request(app)
      .get('/api/v1/social/feed?tab=following')
      .set('X-Device-Id', 'citizen-social-2');
    expect(followingFeed.status).toBe(200);
    expect(followingFeed.body.data.some((p) => p.authorHandle === '@kiran_civic')).toBe(true);

    const profileRes = await request(app)
      .get('/api/v1/social/profile/@kiran_civic')
      .set('X-Device-Id', 'citizen-social-2');
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.followersCount).toBe(1);
    expect(profileRes.body.data.isFollowing).toBe(true);

    const exploreRes = await request(app).get('/api/v1/social/feed?tab=explore&search=Hyderabad');
    expect(exploreRes.status).toBe(200);
    expect(exploreRes.body.data.some((p) => p.id === postId)).toBe(true);

    // Live Stream start, fetch, and end
    const startLive = await request(app)
      .post('/api/v1/social/live/start')
      .set('X-Device-Id', 'citizen-social-1')
      .send({ title: 'Townhall Live Stream', authorName: 'Kiranmai', castMode: 'IN_APP_LIVE' });
    expect(startLive.status).toBe(201);
    const liveId = startLive.body.data.id;

    const liveList = await request(app).get('/api/v1/social/live');
    expect(liveList.status).toBe(200);
    expect(liveList.body.data.some((l) => l.id === liveId && l.isLive)).toBe(true);

    const endLive = await request(app)
      .post(`/api/v1/social/live/${liveId}/end`)
      .set('X-Device-Id', 'citizen-social-1');
    expect(endLive.status).toBe(200);
    expect(endLive.body.data.isLive).toBe(false);

    // Owner deletes post
    const delRes = await request(app)
      .delete(`/api/v1/social/posts/${postId}`)
      .set('X-Device-Id', 'citizen-social-1');
    expect(delRes.status).toBe(200);
  });

  it('handles full broadcast scheduler, YouTube unlisted stream, guest live chat, admin replies, auto-start & recording archive CRUD', async () => {
    const futureTime = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const schedRes = await request(app)
      .post('/api/v1/broadcasts/schedule')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Assembly Budget Live Q&A',
        topic: 'Budget 2026 Special',
        host: 'Now9 Senior Anchor',
        scheduledStartAt: futureTime,
        videoUrl: 'https://www.youtube.com/live/dQw4w9WgXcQ',
        thumbnailUrl: 'https://cdn.example.com/budget-cover.jpg',
        visibilityMode: 'UNLISTED_WEBSITE',
        autoStart: true
      });
    expect(schedRes.status).toBe(201);
    const schedId = schedRes.body.data.id;
    expect(schedRes.body.data.status).toBe('SCHEDULED');
    expect(schedRes.body.data.topic).toBe('Budget 2026 Special');

    // Public list shows scheduled card
    const list1 = await request(app).get('/api/v1/broadcasts');
    expect(list1.status).toBe(200);
    expect(list1.body.data.scheduledBroadcasts.some((b) => b.id === schedId)).toBe(true);

    // Admin edits scheduled stream start time to past so auto-activation promotes it LIVE
    const pastTime = new Date(Date.now() - 5000).toISOString();
    const patchRes = await request(app)
      .patch(`/api/v1/broadcasts/${schedId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Assembly Budget Live Q&A (Updated)',
        scheduledStartAt: pastTime
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.title).toBe('Assembly Budget Live Q&A (Updated)');

    // Fetching broadcasts automatically activates due scheduled stream
    const list2 = await request(app).get('/api/v1/broadcasts');
    expect(list2.status).toBe(200);
    expect(list2.body.data.activeBroadcast.isLive).toBe(true);
    expect(list2.body.data.activeBroadcast.id).toBe(schedId);

    // Citizen guest posts live chat without login
    const citizenChatRes = await request(app)
      .post(`/api/v1/broadcasts/${schedId}/chat`)
      .set('X-Device-Id', 'guest-viewer-1')
      .send({ authorName: 'Ramesh Viewer', message: 'What about irrigation allocation?' });
    expect(citizenChatRes.status).toBe(201);
    expect(citizenChatRes.body.data.isAdminReply).toBe(false);
    const citizenMsgId = citizenChatRes.body.data.id;

    // Admin replies while stream is live
    const adminReplyRes = await request(app)
      .post(`/api/v1/broadcasts/${schedId}/chat`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        message: 'Anchor is addressing irrigation projects in Segment 2 right now!',
        replyToId: citizenMsgId
      });
    expect(adminReplyRes.status).toBe(201);
    expect(adminReplyRes.body.data.isAdminReply).toBe(true);
    expect(adminReplyRes.body.data.replyToAuthor).toBe('Ramesh Viewer');

    // End live broadcast & save recording URL + archive notes
    const endRes = await request(app)
      .post(`/api/v1/broadcasts/${schedId}/end`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        recordingUrl: 'https://cdn.example.com/recordings/budget-2026.mp4',
        notes: 'Full Q&A saved for replay.'
      });
    expect(endRes.status).toBe(200);
    expect(endRes.body.data.newRecorded.status).toBe('RECORDED');
    expect(endRes.body.data.newRecorded.recordingSaved).toBe(true);
    expect(endRes.body.data.newRecorded.recordingUrl).toBe('https://cdn.example.com/recordings/budget-2026.mp4');

    // Chat transcript & admin replies persist after stream ends
    const savedChatRes = await request(app).get(`/api/v1/broadcasts/${schedId}/chat`);
    expect(savedChatRes.status).toBe(200);
    expect(savedChatRes.body.data.length).toBe(2);
    expect(savedChatRes.body.data.some((m) => m.isAdminReply && m.replyToAuthor === 'Ramesh Viewer')).toBe(true);

    // Admin deletes saved record & verifies chat cleanup
    const delBroadcast = await request(app)
      .delete(`/api/v1/broadcasts/${schedId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delBroadcast.status).toBe(200);
  });

  it('supports Stream Recordings archive & analytics plus Constitutional Surveys with AP/TS targeting, time periods, reusable templates & decision conclusions', async () => {
    // 1. Direct Stream Recording save & analytics
    const recRes = await request(app)
      .post('/api/v1/broadcasts/recordings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Special Budget Analysis Replay',
        topic: 'Budget',
        host: 'Editor',
        recordingUrl: 'https://youtu.be/dQw4w9WgXcQ',
        duration: '24:30',
        notes: 'Archived replay stream'
      });
    expect(recRes.status).toBe(201);
    expect(recRes.body.data.recordingSaved).toBe(true);

    const bAnalytics = await request(app)
      .get('/api/v1/broadcasts/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bAnalytics.status).toBe(200);
    expect(bAnalytics.body.data.totalRecordings).toBeGreaterThanOrEqual(1);

    // 2. Reusable Question Template creation & retrieval
    const tplRes = await request(app)
      .post('/api/v1/surveys/templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        questionText: 'Preferred Party in Constituency?',
        category: 'Party Preference',
        questionType: 'SINGLE_CHOICE',
        isPartyOptionQuestion: true,
        options: [
          { optionId: 'p1', text: 'TDP (Kutami)', symbol: '🚲' },
          { optionId: 'p2', text: 'YSRCP', symbol: '🌀' }
        ]
      });
    expect(tplRes.status).toBe(201);

    const tplList = await request(app)
      .get('/api/v1/surveys/templates')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(tplList.status).toBe(200);
    expect(tplList.body.data.some((t) => t.questionText === 'Preferred Party in Constituency?')).toBe(true);

    // 3. Targeted Constitutional Survey with Time Period & Selected Constituencies
    const startWindow = new Date(Date.now() - 60000).toISOString();
    const endWindow = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    const survRes = await request(app)
      .post('/api/v1/surveys')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Kaikaluru Party Preference Poll',
        surveyType: 'PARTY_PREFERENCE',
        startDate: startWindow,
        endDate: endWindow,
        showResults: true,
        targetAudience: {
          scope: 'SELECTED_CONSTITUENCIES',
          constituencyKeys: ['kaikaluru']
        },
        questions: [
          {
            questionId: 'q_party',
            questionText: 'Preferred Party in Kaikaluru?',
            questionType: 'SINGLE_CHOICE',
            options: [
              { optionId: 'opt_tdp', text: 'TDP (Kutami)' },
              { optionId: 'opt_ysr', text: 'YSRCP' }
            ]
          }
        ]
      });
    expect(survRes.status).toBe(201);
    const surveyId = survRes.body.data._id;

    const pubRes = await request(app)
      .post(`/api/v1/surveys/${surveyId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pubRes.status).toBe(200);

    // Targeted constituency sees survey; other constituency does not
    const listTarget = await request(app).get('/api/v1/surveys?publicOnly=true&constituencyKey=kaikaluru');
    expect(listTarget.status).toBe(200);
    expect(listTarget.body.data.some((s) => s._id === surveyId)).toBe(true);

    const listOther = await request(app).get('/api/v1/surveys?publicOnly=true&constituencyKey=kurnool');
    expect(listOther.status).toBe(200);
    expect(listOther.body.data.some((s) => s._id === surveyId)).toBe(false);

    // Citizen from non-targeted constituency blocked on direct submit
    const wrongSubmit = await request(app)
      .post(`/api/v1/surveys/${surveyId}/responses`)
      .set('X-Device-Id', 'citizen-other')
      .send({
        constituencyKey: 'kurnool',
        answers: [{ questionId: 'q_party', selectedOptionIds: ['opt_tdp'] }]
      });
    expect(wrongSubmit.status).toBe(403);

    // Citizen from targeted constituency submits cleanly
    const okSubmit = await request(app)
      .post(`/api/v1/surveys/${surveyId}/responses`)
      .set('X-Device-Id', 'citizen-kaikaluru')
      .send({
        constituencyKey: 'kaikaluru',
        answers: [{ questionId: 'q_party', selectedOptionIds: ['opt_tdp'] }]
      });
    expect(okSubmit.status).toBe(201);

    // Analytics includes constituencyBreakdown; Admin saves executive decision
    const analyticsRes = await request(app)
      .get(`/api/v1/surveys/${surveyId}/analytics`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.completedResponses).toBe(1);
    expect(analyticsRes.body.data.constituencyBreakdown[0].constituencyKey).toBe('kaikaluru');

    const decRes = await request(app)
      .post(`/api/v1/surveys/${surveyId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decisionSummary: 'Strong Kutami sentiment observed in Kaikaluru.',
        conclusionStatus: 'CONCLUDED'
      });
    expect(decRes.status).toBe(200);
    expect(decRes.body.data.conclusionStatus).toBe('CONCLUDED');

    // Active vs Inactive filter check after pausing
    await request(app).post(`/api/v1/surveys/${surveyId}/pause`).set('Authorization', `Bearer ${adminToken}`);
    const inactiveList = await request(app)
      .get('/api/v1/surveys?activeState=inactive')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(inactiveList.body.data.some((s) => s._id === surveyId)).toBe(true);
  });

  it('supports Shows & Episodes (Watch-Only Talk Shows vs Fan Poll Shows), YouTube unlisted episodes & immutable fan poll voting', async () => {
    // 1. Create a Watch-Only Talk Show (Telugu)
    const talkShowRes = await request(app)
      .post('/api/v1/shows')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'ప్రజా వేదిక ప్రత్యేక ఇంటర్వ్యూ',
        category: 'WATCH_ONLY',
        subCategory: 'Celebrity Interview',
        language: 'te',
        host: 'Srinivas',
        broadcastTime: 'Every Friday 8:00 PM IST'
      });
    expect(talkShowRes.status).toBe(201);
    const talkShowId = talkShowRes.body.data.id;

    // Adding fan poll to WATCH_ONLY talk show must be rejected
    const blockedPollRes = await request(app)
      .post(`/api/v1/shows/${talkShowId}/polls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        question: 'Should fail on watch-only?',
        options: [{ label: 'Yes' }, { label: 'No' }]
      });
    expect(blockedPollRes.status).toBe(400);

    // Add YouTube Unlisted Episode to Talk Show
    const talkEpRes = await request(app)
      .post(`/api/v1/shows/${talkShowId}/episodes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        episodeNumber: 1,
        title: 'ఎపిసోడ్ 1: రాష్ట్ర అభివృద్ధి చర్చ',
        language: 'te',
        broadcastTime: 'Fri 8:00 PM',
        videoUrl: 'https://youtu.be/dQw4w9WgXcQ'
      });
    expect(talkEpRes.status).toBe(201);
    expect(talkEpRes.body.data.thumbnailUrl).toContain('img.youtube.com/vi/dQw4w9WgXcQ');

    // 2. Create a Fan Poll Reality Show (English)
    const pollShowRes = await request(app)
      .post('/api/v1/shows')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Now9 Star Challenge',
        category: 'FAN_POLL_SHOW',
        subCategory: 'Fan Poll Reality',
        language: 'en',
        host: 'Anchor Ravi',
        broadcastTime: 'Sat & Sun 9:00 PM IST'
      });
    expect(pollShowRes.status).toBe(201);
    const pollShowId = pollShowRes.body.data.id;

    const epRes = await request(app)
      .post(`/api/v1/shows/${pollShowId}/episodes`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        episodeNumber: 5,
        title: 'Episode 5: Captaincy Clash',
        language: 'en',
        broadcastTime: 'Sunday 9:00 PM IST',
        videoUrl: 'https://youtu.be/aqz-KE-bpKQ',
        isLive: true
      });
    expect(epRes.status).toBe(201);
    const epId = epRes.body.data.id;

    // Add Episode Fan Poll
    const createPollRes = await request(app)
      .post(`/api/v1/shows/${pollShowId}/polls`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        episodeId: epId,
        question: 'Who won your heart in Episode 5?',
        language: 'en',
        options: [
          { optionId: 'opt_a', label: 'Contestant A' },
          { optionId: 'opt_b', label: 'Contestant B' }
        ]
      });
    expect(createPollRes.status).toBe(201);
    const pollId = createPollRes.body.data.id;

    // Citizen votes once on the episode poll
    const voteRes = await request(app)
      .post(`/api/v1/shows/polls/${pollId}/vote`)
      .set('X-Device-Id', 'citizen-show-viewer-1')
      .send({ optionId: 'opt_a' });
    expect(voteRes.status).toBe(201);
    expect(voteRes.body.data.poll.totalVotes).toBe(1);
    expect(voteRes.body.data.poll.options[0].percent).toBe(100);

    // Repeat vote by same viewer is blocked (409 Conflict)
    const repeatVoteRes = await request(app)
      .post(`/api/v1/shows/polls/${pollId}/vote`)
      .set('X-Device-Id', 'citizen-show-viewer-1')
      .send({ optionId: 'opt_b' });
    expect(repeatVoteRes.status).toBe(409);

    // Public listShows returns both shows, episodes, polls, and viewer's locked vote
    const listRes = await request(app)
      .get('/api/v1/shows')
      .set('X-Device-Id', 'citizen-show-viewer-1');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.shows.length).toBeGreaterThanOrEqual(2);
    expect(listRes.body.data.myVotes[pollId]).toBe('opt_a');
  });

  it('manages Local Job Offers lifecycle: create, filter, sort, paginate, update, view count & delete', async () => {
    const job1Res = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Digital Marketing Executive',
        role: 'Marketing',
        companyName: 'Amaravati Tech Solutions',
        description: 'Manage local social campaigns across AP constituencies.',
        salary: '28,000 / month',
        location: 'Vijayawada',
        state: 'Andhra Pradesh',
        jobType: 'FULL_TIME',
        workMode: 'HYBRID',
        contactPerson: 'Srinivas Rao',
        contactPhone: '+91 9848011223',
        contactEmail: 'hr@amaravatitech.in',
        applyLink: 'https://amaravatitech.in/apply',
        photoUrl: 'https://cdn.example.com/job-poster.jpg',
        language: 'en'
      });
    expect(job1Res.status).toBe(201);
    expect(job1Res.body.data.salaryMin).toBe(28000);
    const job1Id = job1Res.body.data.id;

    const job2Res = await request(app)
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'ఫీల్డ్ రిపోర్టర్ ఉద్యోగం',
        role: 'Field Reporter',
        companyName: 'Now9 Regional Bureau',
        description: 'మండల స్థాయిలో స్థానిక వార్తలు & వీడియో కవరేజ్.',
        salary: '18,000 / month',
        location: 'Karimnagar',
        state: 'Telangana',
        jobType: 'PART_TIME',
        workMode: 'ON_SITE',
        contactPhone: '+91 9000012345',
        language: 'te'
      });
    expect(job2Res.status).toBe(201);
    const job2Id = job2Res.body.data.id;

    // Filter by jobType=PART_TIME & language=te
    const teFilterRes = await request(app).get('/api/v1/jobs?jobType=PART_TIME&language=te');
    expect(teFilterRes.status).toBe(200);
    expect(teFilterRes.body.data.length).toBe(1);
    expect(teFilterRes.body.data[0].id).toBe(job2Id);

    // Sort by salary_high with pagination limit=1
    const page1Res = await request(app).get('/api/v1/jobs?sortBy=salary_high&page=1&limit=1');
    expect(page1Res.status).toBe(200);
    expect(page1Res.body.data[0].id).toBe(job1Id);
    expect(page1Res.body.meta.total).toBeGreaterThanOrEqual(2);
    expect(page1Res.body.meta.hasNextPage).toBe(true);

    // Track view increment
    const viewRes = await request(app).post(`/api/v1/jobs/${job1Id}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.body.data.views).toBe(1);

    // Admin updates salary & pauses job
    const patchRes = await request(app)
      .patch(`/api/v1/jobs/${job1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ salary: '35,000 / month', isActive: false });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.salaryMin).toBe(35000);
    expect(patchRes.body.data.isActive).toBe(false);

    // Public list hides paused job, admin list with includeInactive=true returns it
    const publicActiveRes = await request(app).get('/api/v1/jobs');
    expect(publicActiveRes.body.data.some((j) => j.id === job1Id)).toBe(false);

    const adminAllRes = await request(app)
      .get('/api/v1/jobs?includeInactive=true')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAllRes.body.data.some((j) => j.id === job1Id)).toBe(true);

    // Admin deletes job2
    const delRes = await request(app)
      .delete(`/api/v1/jobs/${job2Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
  });
});
