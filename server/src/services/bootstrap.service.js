import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ACCOUNT_STATUS, ROLES } from '../constants/roles.js';
import { User } from '../models/User.js';
import { SiteSetting } from '../models/SiteSetting.js';
import { Category } from '../models/Category.js';
import { ensureConstituenciesSeeded } from '../controllers/constituency.controller.js';

export async function ensureBootstrapData() {
  try {
    // 1. Ensure default SiteSetting exists
    await SiteSetting.updateOne(
      { key: 'default' },
      {
        $setOnInsert: {
          key: 'default',
          siteName: 'NOW 9',
          resultsEmbargoActive: true
        }
      },
      { upsert: true }
    );

    // 2. Ensure default Categories exist
    if ((await Category.estimatedDocumentCount()) === 0) {
      await Category.insertMany(
        [
          { name: 'Politics', slug: 'politics', badge: 'Government & Policy', icon: 'Landmark', displayOrder: 1, active: true },
          { name: 'Common Talks', slug: 'common-talks', badge: 'Lifestyle & Society', icon: 'MessageSquareText', displayOrder: 2, active: true },
          { name: 'Youth & Jobs', slug: 'youth-jobs', badge: 'Employment & Skills', icon: 'Users', displayOrder: 3, active: true },
          { name: 'Agriculture', slug: 'agriculture', badge: 'Farmers & Irrigation', icon: 'Sprout', displayOrder: 4, active: true }
        ],
        { ordered: false }
      ).catch(() => {});
    }

    // 3. Ensure all 294 AP & Telangana Constituencies exist
    await ensureConstituenciesSeeded();

    // 4. Ensure at least one SUPER_ADMIN exists in production/development so Admin Panel is accessible
    const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@now9.in').trim().toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';

    const existingAdminCount = await User.countDocuments({
      role: { $in: [ROLES.SUPER_ADMIN, ROLES.ADMIN] },
      accountStatus: ACCOUNT_STATUS.ACTIVE
    });

    if (existingAdminCount === 0 || process.env.SEED_DEMO_USERS === 'true') {
      const existing = await User.findOne({ email: adminEmail });
      if (!existing) {
        const passwordHash = await bcrypt.hash(adminPassword, env.BCRYPT_SALT_ROUNDS);
        await User.create({
          fullName: 'NOW 9 Super Admin',
          email: adminEmail,
          mobileNumber: '9000000001',
          passwordHash,
          role: ROLES.SUPER_ADMIN,
          accountStatus: ACCOUNT_STATUS.ACTIVE,
          emailVerified: true,
          mobileVerified: true,
          authProvider: 'local'
        });
        logger.info('Bootstrapped Super Admin account', { email: adminEmail });
      }
    }
  } catch (err) {
    logger.warn('Bootstrap check encountered non-fatal error', { error: err.message });
  }
}
