import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ACCOUNT_STATUS, ROLES } from '../constants/roles.js';
import { User } from '../models/User.js';
import { SiteSetting } from '../models/SiteSetting.js';
import { Category } from '../models/Category.js';
import { Show } from '../models/Show.js';
import { ShowEpisode } from '../models/ShowEpisode.js';
import { ShowEpisodePoll } from '../models/ShowEpisodePoll.js';
import { JobOffer } from '../models/JobOffer.js';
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

    // 3b. Ensure initial Shows exist in non-test environments so /shows displays live selectable programs
    if (process.env.NODE_ENV !== 'test' && (await Show.estimatedDocumentCount()) === 0) {
      const [fanShow, talkShow] = await Show.insertMany([
        {
          showCode: 'show_fan_poll_season_1',
          title: 'Now9 Star Reality • Fan Voting Show',
          subtitle: 'Watch episodes & vote live for your favourite contestants',
          description: 'Interactive reality show where viewers watch YouTube episodes and vote in live episode polls and contestant eliminations.',
          category: 'FAN_POLL_SHOW',
          subCategory: 'Fan Poll Reality',
          language: 'en',
          host: 'Now9 Entertainment Desk',
          broadcastTime: 'Sat & Sun • 9:00 PM IST',
          videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
          thumbnailUrl: 'https://img.youtube.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
          featured: true,
          status: 'ACTIVE',
          displayOrder: 1
        },
        {
          showCode: 'show_talk_interview_1',
          title: 'ప్రజా వేదిక • Special Talk Show & Interview',
          subtitle: 'In-depth leaders & civic experts interview (Watch Only)',
          description: 'Watch-only Telugu talk show and political interview special covering AP & Telangana public priorities.',
          category: 'WATCH_ONLY',
          subCategory: 'Talk Show / Interview',
          language: 'te',
          host: 'Now9 Senior Anchor',
          broadcastTime: 'Every Friday • 8:00 PM IST',
          videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
          featured: false,
          status: 'ACTIVE',
          displayOrder: 2
        }
      ]).catch(() => []);

      if (fanShow && talkShow) {
        const [fanEp] = await ShowEpisode.insertMany([
          {
            showId: fanShow._id,
            episodeCode: 'ep_fan_1',
            episodeNumber: 1,
            title: 'Episode 1: Grand Premiere & Nomination Task',
            description: 'Opening night YouTube episode — vote in the fan poll below while watching!',
            language: 'en',
            broadcastTime: 'Saturday • 9:00 PM IST',
            videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
            thumbnailUrl: 'https://img.youtube.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
            duration: '42:00',
            isLive: true
          },
          {
            showId: talkShow._id,
            episodeCode: 'ep_talk_1',
            episodeNumber: 1,
            title: 'ఎపిసోడ్ 1: రాష్ట్ర అభివృద్ధి & పౌర ప్రాధాన్యతలపై ప్రత్యేక చర్చ',
            description: 'Special interview episode — pure watch mode.',
            language: 'te',
            broadcastTime: 'Friday • 8:00 PM IST',
            videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            thumbnailUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
            duration: '35:00',
            isLive: false
          }
        ]).catch(() => []);

        if (fanEp) {
          await ShowEpisodePoll.create({
            showId: fanShow._id,
            episodeId: fanEp._id,
            question: 'Which contestant gave the best performance in Episode 1?',
            language: 'en',
            isOpen: true,
            options: [
              { optionId: 'opt_1', label: 'Vishnupriya', symbol: '🌟', votes: 0 },
              { optionId: 'opt_2', label: 'Teja', symbol: '🎭', votes: 0 },
              { optionId: 'opt_3', label: 'Gautham', symbol: '🔥', votes: 0 }
            ]
          }).catch(() => {});
        }
      }
    }

    // 3c. Seed sample Local Job Offers in non-test environments if collection is empty
    if (process.env.NODE_ENV !== 'test' && (await JobOffer.estimatedDocumentCount()) === 0) {
      await JobOffer.insertMany([
        {
          title: 'District Field Coordinator & Data Analyst',
          role: 'Office / Admin',
          companyName: 'Now9 Regional Operations',
          description: 'Manage constituency survey volunteers and verify daily field reports across Telangana districts. Basic Excel & smartphone skills required.',
          salary: '₹22,000 - ₹28,000 / month',
          salaryMin: 22000,
          location: 'Hyderabad, Telangana',
          state: 'Telangana',
          jobType: 'FULL_TIME',
          workMode: 'HYBRID',
          contactPerson: 'HR Desk',
          contactPhone: '+91 90000 11223',
          contactEmail: 'jobs@now9.in',
          applyLink: '',
          photoUrl: '',
          language: 'en',
          isActive: true
        },
        {
          title: 'డెలివరీ మరియు లాజిస్టిక్స్ పార్ట్‌నర్ (Local Delivery)',
          role: 'Delivery / Logistics',
          companyName: 'Coastal Quick Express',
          description: 'విజయవాడ మరియు గుంటూరు ప్రాంతాలలో పార్సెల్ డెలివరీ ఉద్యోగాలు. ద్విచక్ర వాహనం మరియు డ్రైవింగ్ లైసెన్స్ తప్పనిసరి.',
          salary: '₹18,000 - ₹24,000 / month',
          salaryMin: 18000,
          location: 'Vijayawada, Andhra Pradesh',
          state: 'Andhra Pradesh',
          jobType: 'FULL_TIME',
          workMode: 'ON_SITE',
          contactPerson: 'Ramesh',
          contactPhone: '+91 98480 33445',
          contactEmail: '',
          applyLink: '',
          photoUrl: '',
          language: 'te',
          isActive: true
        },
        {
          title: 'Junior React & Web Support Trainee',
          role: 'IT / Software',
          companyName: 'Deccan Digital Tech',
          description: 'Work from home internship-to-full-time opportunity for fresh graduates in AP & TS building modern web interfaces.',
          salary: '₹15,000 / month Stipend',
          salaryMin: 15000,
          location: 'Work From Home (AP & TS)',
          state: 'Telangana',
          jobType: 'INTERNSHIP',
          workMode: 'REMOTE',
          contactPerson: 'Tech Hiring',
          contactPhone: '+91 91234 56789',
          contactEmail: 'careers@deccandigital.example',
          applyLink: 'https://example.com/apply-junior-web',
          photoUrl: '',
          language: 'en',
          isActive: true
        }
      ]).catch(() => {});
    }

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
