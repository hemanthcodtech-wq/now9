import request from 'supertest';
import bcrypt from 'bcrypt';
import { createApp } from '../../src/app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from '../fixtures/testDb.js';
import { User } from '../../src/models/User.js';
import { ROLES, ACCOUNT_STATUS } from '../../src/constants/roles.js';

let app;

beforeAll(async () => {
  await connectTestDb();
  app = createApp();
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

describe('Integration: Authentication & RBAC', () => {
  test('registers user with USER role even if role field is spoofed, and rejects duplicate email', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Aarav Rao',
      email: 'aarav@example.com',
      password: 'Password123!',
      role: 'SUPER_ADMIN'
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe(ROLES.USER);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();

    const dup = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Aarav Clone',
      email: 'aarav@example.com',
      password: 'Password123!'
    });
    expect(dup.status).toBe(409);
  });

  test('login, /auth/me, refresh rotation, and reuse detection revokes token family', async () => {
    await request(app).post('/api/v1/auth/register').send({
      fullName: 'Meera Nair',
      email: 'meera@example.com',
      password: 'Password123!'
    });

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'meera@example.com',
      password: 'WrongPassword!'
    });
    expect(badLogin.status).toBe(401);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'meera@example.com',
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);
    const { accessToken, refreshToken: rt1 } = loginRes.body.data;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('meera@example.com');

    // Rotate refresh token rt1 -> rt2
    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 });
    expect(refreshRes.status).toBe(200);
    const rt2 = refreshRes.body.data.refreshToken;
    expect(rt2).not.toBe(rt1);

    // Reuse detection: presenting old rt1 again must fail and revoke rt2's family
    const reuseRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 });
    expect(reuseRes.status).toBe(401);

    const revokedRt2 = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt2 });
    expect(revokedRt2.status).toBe(401);
  });

  test('prevents non-admin login to /auth/admin/login and blocks privilege escalation', async () => {
    const passwordHash = await bcrypt.hash('AdminPass123!', 4);
    const [regularUser, adminUser] = await User.create([
      {
        fullName: 'Regular Citizen',
        email: 'citizen@example.com',
        passwordHash,
        role: ROLES.USER,
        accountStatus: ACCOUNT_STATUS.ACTIVE
      },
      {
        fullName: 'Platform Admin',
        email: 'admin@example.com',
        passwordHash,
        role: ROLES.ADMIN,
        accountStatus: ACCOUNT_STATUS.ACTIVE
      }
    ]);

    const userAdminAttempt = await request(app).post('/api/v1/auth/admin/login').send({
      email: 'citizen@example.com',
      password: 'AdminPass123!'
    });
    expect(userAdminAttempt.status).toBe(403);

    const adminLogin = await request(app).post('/api/v1/auth/admin/login').send({
      email: 'admin@example.com',
      password: 'AdminPass123!'
    });
    expect(adminLogin.status).toBe(200);
    const adminToken = adminLogin.body.data.accessToken;

    // Regular ADMIN cannot elevate a user to SUPER_ADMIN
    const escalate = await request(app)
      .patch(`/api/v1/admin/users/${regularUser._id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: ROLES.SUPER_ADMIN });
    expect(escalate.status).toBe(403);

    // Suspended user is blocked immediately
    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${regularUser._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus: ACCOUNT_STATUS.SUSPENDED });
    expect(suspendRes.status).toBe(200);

    const suspendedLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'citizen@example.com',
      password: 'AdminPass123!'
    });
    expect(suspendedLogin.status).toBe(403);
  });
});
