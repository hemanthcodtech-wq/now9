import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { ACCOUNT_STATUS, ROLES } from '../src/constants/roles.js';

function getArgValue(flag) {
  const prefix = `--${flag}=`;
  const match = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : '';
}

async function seedAdmin() {
  const fullName =
    getArgValue('name') ||
    process.env.SEED_ADMIN_NAME ||
    process.env.ADMIN_NAME ||
    'NOW 9 Super Admin';

  const email = (
    getArgValue('email') ||
    process.env.SEED_ADMIN_EMAIL ||
    process.env.ADMIN_EMAIL ||
    'admin@now9.in'
  )
    .trim()
    .toLowerCase();

  const password =
    getArgValue('password') ||
    process.env.SEED_ADMIN_PASSWORD ||
    process.env.ADMIN_PASSWORD ||
    'Admin@12345';

  const mobileNumber = (
    getArgValue('mobile') ||
    process.env.SEED_ADMIN_MOBILE ||
    '9000000001'
  ).trim();

  const requestedRole = (getArgValue('role') || ROLES.SUPER_ADMIN).toUpperCase();
  const role = Object.values(ROLES).includes(requestedRole) ? requestedRole : ROLES.SUPER_ADMIN;

  if (!email || !email.includes('@')) {
    throw new Error('A valid admin email is required.');
  }
  if (!password || password.length < 8) {
    throw new Error('Admin password must be at least 8 characters long.');
  }

  await connectDatabase();
  try {
    const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
    const existing = await User.findOne({ email });

    if (existing) {
      existing.fullName = fullName;
      existing.passwordHash = passwordHash;
      existing.mobileNumber = existing.mobileNumber || mobileNumber;
      existing.role = role;
      existing.accountStatus = ACCOUNT_STATUS.ACTIVE;
      existing.emailVerified = true;
      existing.mobileVerified = true;
      existing.authProvider = 'local';
      existing.failedLoginAttempts = 0;
      existing.lockUntil = null;
      existing.passwordChangedAt = new Date();
      await existing.save();
      console.log(`Updated existing admin credentials in DB: ${email} (${role})`);
    } else {
      await User.create({
        fullName,
        email,
        mobileNumber,
        passwordHash,
        role,
        accountStatus: ACCOUNT_STATUS.ACTIVE,
        emailVerified: true,
        mobileVerified: true,
        authProvider: 'local'
      });
      console.log(`Seeded new admin credentials into DB: ${email} (${role})`);
    }
  } finally {
    await disconnectDatabase();
  }
}

seedAdmin().catch((err) => {
  console.error('Failed to seed admin credentials:', err.message);
  process.exit(1);
});
