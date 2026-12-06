import readline from 'readline';
import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { ACCOUNT_STATUS, ROLES } from '../src/constants/roles.js';

function promptQuestion(rl, query, hidden = false) {
  return new Promise((resolve) => {
    if (!hidden) {
      rl.question(query, (answer) => resolve(answer));
      return;
    }
    const stdin = process.stdin;
    const onData = (char) => {
      char = char.toString('utf8');
      if (char === '\n' || char === '\r' || char === '\u0004') {
        stdin.removeListener('data', onData);
      } else {
        process.stdout.write('*');
      }
    };
    process.stdout.write(query);
    rl.question('', (value) => {
      process.stdout.write('\n');
      resolve(value);
    });
  });
}

async function run() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const fullName = process.env.ADMIN_NAME || (await promptQuestion(rl, 'Super Admin Full Name: '));
    const email = (process.env.ADMIN_EMAIL || (await promptQuestion(rl, 'Super Admin Email: '))).trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || (await promptQuestion(rl, 'Super Admin Password (min 8 chars): ', true));

    if (!fullName || !email || !password || password.length < 8) {
      console.error('Invalid input: name, valid email, and password (8+ chars) are required.');
      process.exitCode = 1;
      return;
    }

    await connectDatabase();
    const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);

    const existing = await User.findOne({ email });
    if (existing) {
      existing.fullName = fullName;
      existing.passwordHash = passwordHash;
      existing.role = ROLES.SUPER_ADMIN;
      existing.accountStatus = ACCOUNT_STATUS.ACTIVE;
      existing.emailVerified = true;
      existing.passwordChangedAt = new Date();
      await existing.save();
      console.log(`Updated existing user ${email} as SUPER_ADMIN.`);
    } else {
      await User.create({
        fullName,
        email,
        passwordHash,
        role: ROLES.SUPER_ADMIN,
        accountStatus: ACCOUNT_STATUS.ACTIVE,
        emailVerified: true,
        authProvider: 'local'
      });
      console.log(`Created SUPER_ADMIN account for ${email}.`);
    }
  } finally {
    rl.close();
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error('Failed to create admin:', err.message);
  process.exit(1);
});
