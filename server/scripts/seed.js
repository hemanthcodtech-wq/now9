import bcrypt from 'bcrypt';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import {
  User,
  Category,
  SiteSetting,
  Survey,
  SurveyVersion,
  Poll,
  Banner,
  Notification,
  BossContestant,
  BossTask,
  BossVideo,
  NewsItem,
  Broadcast,
  VideoReel,
  Constituency
} from '../src/models/index.js';
import { ALL_AP_TELANGANA_CONSTITUENCIES } from '../src/data/apTelanganaConstituencies.js';
import { ACCOUNT_STATUS, MODERATION_STATUS, ROLES, SURVEY_STATUS } from '../src/constants/roles.js';

const DEFAULT_CATEGORIES = [
  {
    name: 'Politics',
    slug: 'politics',
    badge: 'Government & Policy',
    icon: 'Landmark',
    description: 'Surveys related to politics, government, elections, and public policy decisions.',
    featuredTopics: ['National Elections', 'Economic Reforms', 'Civic Policies', 'Public Governance'],
    displayOrder: 1,
    active: true
  },
  {
    name: 'Common Talks',
    slug: 'common-talks',
    badge: 'Lifestyle & Society',
    icon: 'MessageSquareText',
    description: 'Surveys about everyday topics, general opinions, lifestyle, and common-interest discussions.',
    featuredTopics: ['Work & Life Balance', 'Consumer Habits', 'Digital Living', 'Daily Culture'],
    displayOrder: 2,
    active: true
  },
  {
    name: 'Youth & Jobs',
    slug: 'youth-jobs',
    badge: 'Employment & Skills',
    icon: 'Users',
    description: 'Citizen discussions on youth employment, skill development, and IT expansion.',
    featuredTopics: ['IT Corridors', 'Skill Centers', 'Public Recruitment'],
    displayOrder: 3,
    active: true
  },
  {
    name: 'Agriculture',
    slug: 'agriculture',
    badge: 'Farmers & Irrigation',
    icon: 'Sprout',
    description: 'Ground reports and polls on farmer welfare, irrigation projects, and MSP.',
    featuredTopics: ['Rythu Bharosa', 'Irrigation', 'Crop Insurance'],
    displayOrder: 4,
    active: true
  }
];

const DEFAULT_GOVERNANCE_QUESTIONS = [
  {
    questionId: 'q1',
    category: 'Priority #1',
    questionText: 'మీరు ఈ పార్టీకి ఓటు వేయడానికి ప్రధాన కారణం ఏమిటి?',
    questionType: 'SINGLE_CHOICE',
    displayOrder: 0,
    required: true,
    options: [
      { optionId: 'q1_o0', text: 'నాయకత్వంపై నమ్మకం', displayOrder: 0 },
      { optionId: 'q1_o1', text: 'అభివృద్ధి పనులు', displayOrder: 1 },
      { optionId: 'q1_o2', text: 'సంక్షేమ పథకాలు', displayOrder: 2 },
      { optionId: 'q1_o3', text: 'పార్టీ సిద్ధాంతాలు', displayOrder: 3 },
      { optionId: 'q1_o4', text: 'ఇతర కారణాలు', displayOrder: 4 }
    ]
  },
  {
    questionId: 'q2',
    category: 'Priority #2',
    questionText: 'ఈ పార్టీలో మీకు అత్యంత నచ్చిన అంశం ఏది?',
    questionType: 'SINGLE_CHOICE',
    displayOrder: 1,
    required: true,
    options: [
      { optionId: 'q2_o0', text: 'పార్టీ నాయకుడు', displayOrder: 0 },
      { optionId: 'q2_o1', text: 'గత పాలన / పనితీరు', displayOrder: 1 },
      { optionId: 'q2_o2', text: 'ప్రజలకు ఇచ్చిన హామీలు', displayOrder: 2 },
      { optionId: 'q2_o3', text: 'పార్టీ మేనిఫెస్టో', displayOrder: 3 },
      { optionId: 'q2_o4', text: 'స్థానిక అభ్యర్థి', displayOrder: 4 }
    ]
  },
  {
    questionId: 'q3',
    category: 'Priority #3',
    questionText: 'ఈ పార్టీ అధికారంలోకి వస్తే ఏ విషయంలో మార్పు వస్తుందని ఆశిస్తున్నారు?',
    questionType: 'SINGLE_CHOICE',
    displayOrder: 2,
    required: true,
    options: [
      { optionId: 'q3_o0', text: 'ఉద్యోగాలు, ఉపాధి', displayOrder: 0 },
      { optionId: 'q3_o1', text: 'ధరల నియంత్రణ', displayOrder: 1 },
      { optionId: 'q3_o2', text: 'విద్య, వైద్యం', displayOrder: 2 },
      { optionId: 'q3_o3', text: 'రైతుల సంక్షేమం', displayOrder: 3 },
      { optionId: 'q3_o4', text: 'అభివృద్ధి, మౌలిక సదుపాయాలు', displayOrder: 4 }
    ]
  },
  {
    questionId: 'q4',
    category: 'Priority #4',
    questionText: 'ఈ పార్టీపై మీకు నమ్మకం కలగడానికి ప్రధాన ఆధారం ఏమిటి?',
    questionType: 'SINGLE_CHOICE',
    displayOrder: 3,
    required: true,
    options: [
      { optionId: 'q4_o0', text: 'గతంలో చేసిన పనులు', displayOrder: 0 },
      { optionId: 'q4_o1', text: 'నాయకుల ప్రసంగాలు', displayOrder: 1 },
      { optionId: 'q4_o2', text: 'పార్టీ హామీలు', displayOrder: 2 },
      { optionId: 'q4_o3', text: 'ప్రజల నుండి వచ్చిన అభిప్రాయాలు', displayOrder: 3 },
      { optionId: 'q4_o4', text: 'నా స్వంత పరిశీలన', displayOrder: 4 }
    ]
  },
  {
    questionId: 'q5',
    category: 'Priority #5',
    questionText: 'మీ ఓటు నిర్ణయాన్ని ఎక్కువగా ప్రభావితం చేసిన అంశం ఏది?',
    questionType: 'SINGLE_CHOICE',
    displayOrder: 4,
    required: true,
    options: [
      { optionId: 'q5_o0', text: 'రాష్ట్ర / దేశ స్థాయి నాయకత్వం', displayOrder: 0 },
      { optionId: 'q5_o1', text: 'స్థానిక అభ్యర్థి', displayOrder: 1 },
      { optionId: 'q5_o2', text: 'నా ప్రాంత సమస్యలు', displayOrder: 2 },
      { optionId: 'q5_o3', text: 'కుటుంబం / స్నేహితుల అభిప్రాయాలు', displayOrder: 3 },
      { optionId: 'q5_o4', text: 'ఇతర అంశాలు', displayOrder: 4 }
    ]
  }
];

async function seedDemoUsers() {
  const isProdMinimal = env.NODE_ENV === 'production' && process.env.SEED_DEMO_USERS !== 'true';
  if (isProdMinimal) {
    console.log('Production mode: ensuring Super Admin account exists (skipping non-admin demo users unless SEED_DEMO_USERS=true).');
  }

  const demoAccounts = [
    {
      fullName: 'NOW 9 Super Admin',
      email: (process.env.SEED_ADMIN_EMAIL || 'admin@now9.in').trim().toLowerCase(),
      mobileNumber: '9000000001',
      password: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
      role: ROLES.SUPER_ADMIN
    },
    ...(isProdMinimal
      ? []
      : [
          {
            fullName: 'NOW 9 Moderator',
            email: 'moderator@now9.in',
            mobileNumber: '9000000002',
            password: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
            role: ROLES.ADMIN
          },
          {
            fullName: 'NOW 9 Survey Analyst',
            email: 'creator@now9.in',
            mobileNumber: '9000000003',
            password: process.env.SEED_CREATOR_PASSWORD || 'Creator@12345',
            role: ROLES.SURVEY_CREATOR
          },
          {
            fullName: 'Ramaiah Citizen',
            email: 'citizen@now9.in',
            mobileNumber: '9876543210',
            password: process.env.SEED_USER_PASSWORD || 'Citizen@12345',
            role: ROLES.USER
          }
        ])
  ];

  let superAdmin = null;
  for (const acc of demoAccounts) {
    let user = await User.findOne({ email: acc.email });
    if (!user) {
      const passwordHash = await bcrypt.hash(acc.password, env.BCRYPT_SALT_ROUNDS);
      user = await User.create({
        fullName: acc.fullName,
        email: acc.email,
        mobileNumber: acc.mobileNumber,
        passwordHash,
        role: acc.role,
        accountStatus: ACCOUNT_STATUS.ACTIVE,
        emailVerified: true,
        mobileVerified: true,
        authProvider: 'local'
      });
      console.log(`Seeded demo ${acc.role}: ${acc.email}`);
    }
    if (acc.role === ROLES.SUPER_ADMIN) {
      superAdmin = user;
    }
  }
  return superAdmin;
}

async function run() {
  await connectDatabase();

  const superAdmin = await seedDemoUsers();

  // 1. Default site settings (idempotent)
  await SiteSetting.updateOne(
    { key: 'default' },
    {
      $setOnInsert: {
        key: 'default',
        siteName: 'NOW 9',
        resultsEmbargoActive: true,
        announcements: [
          {
            id: 'ann-1',
            title: '2026 Governance Pulse Live',
            message: 'Share your constituency priorities across Telangana & Andhra Pradesh.',
            active: true,
            createdAt: new Date()
          }
        ]
      }
    },
    { upsert: true }
  );

  // 2. Default categories
  for (const cat of DEFAULT_CATEGORIES) {
    await Category.updateOne({ slug: cat.slug }, { $setOnInsert: cat }, { upsert: true });
  }
  const politicsCat = await Category.findOne({ slug: 'politics' }).lean();
  const commonCat = await Category.findOne({ slug: 'common-talks' }).lean();

  // 3. Surveys (idempotent)
  const surveysToSeed = [
    {
      title: 'Now9 Citizen Governance Pulse 2026',
      slug: 'now9-citizen-governance-pulse',
      description: '5-Step Policy & Governance Opinion Survey across Telangana & Andhra Pradesh.',
      shortDescription: 'Share your political & governance priorities.',
      categoryId: politicsCat?._id || null,
      createdBy: superAdmin?._id || null,
      surveyType: 'GOVERNANCE_PULSE',
      questions: DEFAULT_GOVERNANCE_QUESTIONS,
      currentVersion: 1,
      visibility: 'PUBLIC',
      allowAnonymous: true,
      allowMultipleResponses: true,
      showResults: false,
      featured: true,
      status: SURVEY_STATUS.PUBLISHED,
      publishedAt: new Date()
    },
    {
      title: 'Telangana & AP Civic Priorities Survey 2026',
      slug: 'telangana-ap-civic-priorities-2026',
      description: 'Share your view on employment, healthcare, infrastructure, and farmer welfare.',
      shortDescription: 'Rate top state development priorities.',
      categoryId: politicsCat?._id || null,
      createdBy: superAdmin?._id || null,
      surveyType: 'POLITICAL',
      questions: [
        {
          questionId: 'civic_q1',
          questionText: 'Which public sector requires the highest priority investment in 2026?',
          questionType: 'SINGLE_CHOICE',
          displayOrder: 0,
          required: true,
          options: [
            { optionId: 'civic_o1', text: 'Youth Jobs & Skill Centers', displayOrder: 0 },
            { optionId: 'civic_o2', text: 'Healthcare & Hospitals', displayOrder: 1 },
            { optionId: 'civic_o3', text: 'Farmer Irrigation & Subsidies', displayOrder: 2 },
            { optionId: 'civic_o4', text: 'Roads, Metro & Urban Transit', displayOrder: 3 }
          ]
        }
      ],
      currentVersion: 1,
      visibility: 'PUBLIC',
      allowAnonymous: true,
      allowMultipleResponses: false,
      showResults: true,
      featured: true,
      status: SURVEY_STATUS.PUBLISHED,
      publishedAt: new Date()
    },
    {
      title: 'Digital Wellness & Everyday Lifestyle Pulse',
      slug: 'digital-wellness-lifestyle-pulse',
      description: 'How everyday citizens balance work, family, and digital media consumption.',
      shortDescription: 'Common Talks lifestyle survey.',
      categoryId: commonCat?._id || null,
      createdBy: superAdmin?._id || null,
      surveyType: 'COMMON_TALKS',
      questions: [
        {
          questionId: 'life_q1',
          questionText: 'What is your preferred work arrangement?',
          questionType: 'SINGLE_CHOICE',
          displayOrder: 0,
          required: true,
          options: [
            { optionId: 'life_o1', text: 'Hybrid (2-3 days office)', displayOrder: 0 },
            { optionId: 'life_o2', text: 'Fully Remote', displayOrder: 1 },
            { optionId: 'life_o3', text: 'In-Office', displayOrder: 2 }
          ]
        }
      ],
      currentVersion: 1,
      visibility: 'PUBLIC',
      allowAnonymous: true,
      allowMultipleResponses: false,
      showResults: true,
      featured: false,
      status: SURVEY_STATUS.PUBLISHED,
      publishedAt: new Date()
    }
  ];

  for (const sData of surveysToSeed) {
    const existing = await Survey.findOne({ slug: sData.slug });
    if (!existing) {
      const created = await Survey.create(sData);
      await SurveyVersion.create({
        surveyId: created._id,
        version: 1,
        questionSnapshot: created.questions,
        settingsSnapshot: { allowAnonymous: created.allowAnonymous, showResults: created.showResults },
        createdBy: superAdmin?._id || null,
        publishedAt: new Date()
      });
    }
  }

  // 4. Polls (idempotent)
  const pollsToSeed = [
    {
      title: 'ఈ వారం బెస్ట్ ఎంటర్‌టైనర్ ఎవరు? (Boss Housemate Poll)',
      slug: 'boss-house-weekly-entertainer',
      description: 'Vote for the standout performer inside the Boss of House this week.',
      categoryId: commonCat?._id || null,
      createdBy: superAdmin?._id || null,
      options: [
        { optionId: 'bh_opt_1', label: 'Sivaji', teluguLabel: 'శివాజీ', displayOrder: 0 },
        { optionId: 'bh_opt_2', label: 'Pallavi Prashanth', teluguLabel: 'పల్లవి ప్రశాంత్', displayOrder: 1 },
        { optionId: 'bh_opt_3', label: 'Prince Yawar', teluguLabel: 'ప్రిన్స్ యావర్', displayOrder: 2 }
      ],
      allowAnonymous: true,
      resultVisibility: 'PUBLIC',
      featured: true,
      status: SURVEY_STATUS.PUBLISHED,
      publishedAt: new Date()
    },
    {
      title: 'Most Urgent Civic Upgrade Needed in Your Area?',
      slug: 'urgent-civic-upgrade-2026',
      description: 'Public quick poll on local municipal priorities.',
      categoryId: politicsCat?._id || null,
      createdBy: superAdmin?._id || null,
      options: [
        { optionId: 'cu_1', label: 'Stormwater Drainage & Roads', displayOrder: 0 },
        { optionId: 'cu_2', label: 'Drinking Water Supply', displayOrder: 1 },
        { optionId: 'cu_3', label: 'Public Parks & Streetlights', displayOrder: 2 }
      ],
      allowAnonymous: true,
      resultVisibility: 'PUBLIC',
      featured: true,
      status: SURVEY_STATUS.PUBLISHED,
      publishedAt: new Date()
    }
  ];

  for (const pData of pollsToSeed) {
    await Poll.updateOne({ slug: pData.slug }, { $setOnInsert: pData }, { upsert: true });
  }

  // 5. Boss of House Contestants
  if ((await BossContestant.countDocuments()) === 0) {
    await BossContestant.insertMany([
      { contestantCode: 'h1', name: 'Prerana', teluguName: 'ప్రేరణ', role: 'Actress', status: 'Safe', avatar: '👑', votes: 0, isNominated: false, displayOrder: 1 },
      { contestantCode: 'h2', name: 'Nikhil', teluguName: 'నిఖిల్', role: 'YouTuber', status: 'Safe', avatar: '⚡', votes: 0, isNominated: false, displayOrder: 2 },
      { contestantCode: 'h3', name: 'Vishnupriya', teluguName: 'విష్ణుప్రియ', role: 'Anchor', status: 'Nominated', avatar: '🌟', votes: 0, isNominated: true, displayOrder: 3 },
      { contestantCode: 'h4', name: 'Gautham', teluguName: 'గౌతమ్', role: 'Doctor/Actor', status: 'Danger Zone', avatar: '🔥', votes: 0, isNominated: true, displayOrder: 4 },
      { contestantCode: 'h5', name: 'Teja', teluguName: 'తేజ', role: 'Content Creator', status: 'Nominated', avatar: '🎭', votes: 0, isNominated: true, displayOrder: 5 }
    ]);
  }

  if ((await BossTask.countDocuments()) === 0) {
    await BossTask.insertMany([
      {
        taskCode: 'btask_seed_1',
        title: 'Captaincy Endurance Challenge (కెప్టెన్సీ టాస్క్)',
        teluguTitle: 'ఇంటి కెప్టెన్సీ కోసం ప్రత్యేక టాస్క్',
        description: 'Top performers compete in the weekend endurance & strategy task to earn Captaincy + Immunity.',
        taskType: 'CAPTAINCY',
        weekNumber: 1,
        pointsReward: 30,
        grantsCaptaincy: true,
        status: 'ACTIVE',
        participantCodes: ['h1', 'h2', 'h3', 'h4', 'h5']
      },
      {
        taskCode: 'btask_seed_2',
        title: 'Luxury Budget Team Debate Task',
        teluguTitle: 'లగ్జరీ బడ్జెట్ టాస్క్',
        description: 'Housemates perform secret alliance & public persuasion challenges for weekly ration.',
        taskType: 'LUXURY_BUDGET',
        weekNumber: 1,
        pointsReward: 20,
        grantsImmunity: false,
        status: 'ACTIVE',
        participantCodes: ['h1', 'h3', 'h4']
      }
    ]);
  }

  if ((await BossVideo.countDocuments()) === 0) {
    await BossVideo.insertMany([
      {
        videoCode: 'bvid_seed_1',
        title: '🔥 Captaincy Task High-Voltage Clash & Highlights',
        description: 'Watch top moments from this week captaincy battle inside the house.',
        videoType: 'TASK_CLIP',
        videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4',
        thumbnailUrl: '/assets/news_debate_studio.jpg',
        duration: '03:45',
        isLive: false,
        views: 1240,
        weekNumber: 1
      },
      {
        videoCode: 'bvid_seed_2',
        title: '🎬 Weekend Special: Elimination Countdown & Public Verdict',
        description: 'Exclusive weekend house briefing and nomination standings review.',
        videoType: 'EPISODE',
        videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4',
        thumbnailUrl: '/assets/youth_speaker_mic.jpg',
        duration: '05:10',
        isLive: false,
        views: 980,
        weekNumber: 1
      }
    ]);
  }

  // 6. News Items (with full article content stored in MongoDB)
  const seededNewsItems = [
    {
      tag: 'Breaking',
      tagColor: 'bg-red-500/20 text-red-400 border-red-500/30',
      title: '2026 తెలంగాణ ఎన్నికల కార్యాచరణ: పార్టీల ముమ్మర సన్నాహాలు',
      summary: 'రాష్ట్రవ్యాప్తంగా రాజకీయ సమీకరణాలు వేడెక్కాయి. అన్ని ప్రధాన పార్టీలు క్షేత్రస్థాయిలో ప్రచారానికి రంగం సిద్ధం చేస్తున్నాయి.',
      content:
        'తెలంగాణ వ్యాప్తంగా 119 అసెంబ్లీ నియోజకవర్గాల్లో ప్రధాన రాజకీయ పార్టీలు బూత్ స్థాయి సమీక్షలు, ప్రజా అభిప్రాయ సేకరణ మరియు అభ్యర్థుల ఎంపికపై వేగం పెంచాయి. నిరుద్యోగ భృతి, రైతు భరోసా, తాగునీటి సరఫరా మరియు పట్టణ మౌలిక వసతులు ఈసారి ప్రధాన ప్రచార అంశాలుగా నిలుస్తున్నాయి. స్థానిక నాయకులతో పాటు యువజన విభాగాలు ఇంటింటి ప్రచారానికి ప్రణాళికలు సిద్ధం చేస్తున్నాయని పార్టీ వర్గాలు వెల్లడించాయి.',
      category: 'Elections 2026',
      district: 'Hyderabad',
      state: 'Telangana',
      source: 'NowNine Political Desk',
      thumbnailUrl: '/assets/news_debate_studio.jpg',
      isBreaking: true
    },
    {
      tag: 'Development',
      tagColor: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
      title: 'హైదరాబాద్ మెట్రో ఫేజ్-2 కి కేబినెట్ ఆమోదం - 5 కొత్త కారిడార్లు',
      summary: 'రూ. 24,000 కోట్ల అంచనా వ్యయంతో విమానాశ్రయ ఎక్స్‌ప్రెస్ మార్గంతో సహా శంషాబాద్, ఓల్డ్ సిటీ మార్గాల్లో విస్తరణ పనులకు ఆమోదం.',
      content:
        'హైదరాబాద్ నగరంలో పెరుగుతున్న ట్రాఫిక్ రద్దీని దృష్టిలో ఉంచుకుని మెట్రో రైల్ ఫేజ్-2 విస్తరణకు రాష్ట్ర మంత్రివర్గం ఆమోదం తెలిపింది. మొత్తం 76.4 కిలోమీటర్ల మేర ఐదు కీలక కారిడార్లలో కొత్త లైన్లు నిర్మించనున్నారు. ఎల్బీ నగర్–హయాత్ నగర్, మైలార్‌దేవ్‌పల్లి–శంషాబాద్ ఎయిర్‌పోర్ట్, ఓల్డ్ సిటీ ఎంజీబీఎస్–చాంద్రాయణగుట్ట మార్గాలు ఇందులో ప్రధానమైనవి. పనులు పూర్తయితే రోజువారీ ప్రయాణికులకు ప్రయాణ సమయం గణనీయంగా తగ్గనుంది.',
      category: 'Hyderabad',
      district: 'Hyderabad',
      state: 'Telangana',
      source: 'Civic Infrastructure',
      thumbnailUrl: '/assets/hyderabad_it.jpg',
      isBreaking: false
    },
    {
      tag: 'Welfare',
      tagColor: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
      title: 'మహబూబ్‌నగర్: పాలమూరు-రంగారెడ్డి ఎత్తిపోతల ప్రాజెక్టుపై సమీక్ష',
      summary: 'నీటి విడుదల మరియు స్థానిక ఆయకట్టు రైతులకు సాగునీటి సరఫరాపై ఉన్నతాధికారులతో సమీక్ష సమావేశం.',
      content:
        'మహబూబ్‌నగర్ జిల్లాలోని పాలమూరు–రంగారెడ్డి ఎత్తిపోతల పథకం ప్యాకేజీ పనుల పురోగతిపై నీటిపారుదల శాఖ అధికారులు సమగ్ర సమీక్ష నిర్వహించారు. ఉమ్మడి పాలమూరు జిల్లాలోని చెరువులను నింపడం ద్వారా ఖరీఫ్ మరియు రబీ పంటలకు నీటి భరోసా కల్పించడమే లక్ష్యంగా కాల్వల మరమ్మతులు త్వరితగతిన పూర్తి చేయాలని ఆదేశించారు. రైతు సంఘాల ప్రతినిధులు త్రాగునీరు, సాగునీటి విడుదలపై తమ సూచనలను అధికారులకు అందించారు.',
      category: 'Mahabubnagar',
      district: 'Mahabubnagar',
      state: 'Telangana',
      source: 'District Reporter',
      thumbnailUrl: '/assets/farmer_portrait.jpg',
      isBreaking: false
    },
    {
      tag: 'Andhra Pradesh',
      tagColor: 'bg-sky-500/20 text-sky-400 border-sky-500/30',
      title: 'ఏపీలో పింఛన్ల పంపిణీ: ఇంటింటికీ చేరిన ప్రభుత్వ సంక్షేమం',
      summary: 'రాష్ట్రవ్యాప్తంగా సామాజిక భద్రతా పింఛన్ల పంపిణీ మొదటి రోజే 95% పైగా పూర్తి.',
      content:
        'ఆంధ్రప్రదేశ్‌లోని అన్ని జిల్లాలు మరియు 175 అసెంబ్లీ నియోజకవర్గాల్లో సామాజిక భద్రతా పింఛన్ల పంపిణీ పారదర్శకంగా సాగుతోంది. వృద్ధులు, వితంతువులు, దివ్యాంగులకు గ్రామ, వార్డు సచివాలయ సిబ్బంది ఉదయం నుంచే ఇంటింటికీ వెళ్లి నగదు అందించారు. కృష్ణా, ఏలూరు, కర్నూలు, విశాఖపట్నం జిల్లాల్లో మొదటి రోజే 95 శాతానికి పైగా లబ్ధిదారులకు పింఛన్లు అందినట్లు పంచాయతీరాజ్ శాఖ నివేదించింది.',
      category: 'Andhra Pradesh',
      district: 'Vijayawada',
      state: 'Andhra Pradesh',
      source: 'Andhra Bureau',
      thumbnailUrl: '/assets/youth_speaker_mic.jpg',
      isBreaking: false
    }
  ];

  for (const nItem of seededNewsItems) {
    const existing = await NewsItem.findOne({ title: nItem.title });
    if (!existing) {
      await NewsItem.create(nItem);
    } else if (!existing.content) {
      existing.content = nItem.content;
      existing.district = existing.district || nItem.district;
      await existing.save();
    }
  }

  // 7. Broadcasts
  if ((await Broadcast.countDocuments()) === 0) {
    await Broadcast.insertMany([
      {
        title: '2026 ఎన్నికలు: ప్రజా తీర్పు & లైవ్ చర్చ',
        subtitle: 'Now9 ప్రత్యక్ష ప్రసారం • AP & తెలంగాణ నియోజకవర్గాల లైవ్ ప్రజాభిప్రాయం',
        host: 'Now9 Prime Editor & Senior Analysts',
        constituency: 'Global (All Constituencies)',
        isLive: true,
        status: 'LIVE',
        viewers: 1420,
        thumbnailUrl: '/assets/news_debate_studio.jpg',
        videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4'
      },
      {
        title: 'పాలమూరు ప్రాజెక్ట్ & ఉపాధి అవకాశాలు - ప్రత్యేక విశ్లేషణ',
        subtitle: 'Recorded Debate Session',
        host: 'Now9 Senior Editor',
        constituency: 'Mahabubnagar',
        isLive: false,
        status: 'RECORDED',
        duration: '28:40',
        viewers: 840,
        thumbnailUrl: '/assets/farmer_portrait.jpg',
        videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4'
      }
    ]);
  }

  // 8. Common Talks Video Reels
  if ((await VideoReel.countDocuments()) === 0) {
    await VideoReel.insertMany([
      {
        title: 'రైతు రుణమాఫీ & విత్తనాల సబ్సిడీ - గ్రౌండ్ రియాలిటీ',
        caption: 'మా గ్రామంలో రైతులకు రుణమాఫీ అమలు ఎలా జరుగుతోందో నిజాలు చెబుతున్నాను. #Farmers #Now9',
        authorName: 'రామయ్య (Ramaiah)',
        authorHandle: '@ramaiah_farmer',
        role: 'Farmer',
        category: 'Farmers',
        topic: '🌾 Farmers & Agriculture',
        location: 'Mahabubnagar, Telangana',
        district: 'Mahabubnagar',
        duration: '1:15',
        videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4',
        thumbnailUrl: '/assets/farmer_portrait.jpg',
        isUserUpload: false,
        moderationStatus: MODERATION_STATUS.APPROVED
      },
      {
        title: 'హైదరాబాద్‌లో యువతకు ఐటీ జాబ్స్ & స్కిల్ సెంటర్లు',
        caption: 'కాలేజ్ పూర్తి చేసిన ఫ్రెషర్స్‌కి నైపుణ్య శిక్షణ చాలా అవసరం. #YouthVoice #HyderabadIT #Now9',
        authorName: 'స్నేహ (Sneha Reddy)',
        authorHandle: '@sneha_tech',
        role: 'Student',
        category: 'Students',
        topic: '🎓 Youth & Employment',
        location: 'Jubilee Hills, Hyderabad',
        district: 'Hyderabad',
        duration: '0:58',
        videoUrl: 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4',
        thumbnailUrl: '/assets/youth_speaker_mic.jpg',
        isUserUpload: false,
        moderationStatus: MODERATION_STATUS.APPROVED
      }
    ]);
  }

  // 9. Banners & Public Notifications
  if ((await Banner.countDocuments()) === 0) {
    await Banner.insertMany([
      {
        title: 'NOW 9 Citizen Governance Pulse 2026',
        subtitle: 'Voice your constituency priorities anonymously',
        image: '/assets/now9_banner.png',
        placement: 'HOME_HERO',
        displayOrder: 1,
        active: true
      }
    ]);
  }

  if ((await Notification.countDocuments({ isBroadcast: true })) === 0) {
    await Notification.insertMany([
      {
        isBroadcast: true,
        title: 'Live Debate: 2026 ఎన్నికలు - ఎవరికి అవకాశాలు?',
        message: 'Join the live studio discussion on Telangana & AP priorities.',
        notificationType: 'LIVE_BROADCAST',
        resourceType: 'BROADCAST'
      },
      {
        isBroadcast: true,
        title: 'Political Survey Open Now',
        message: 'Cast your vote on local governance and development.',
        notificationType: 'SURVEY_PUBLISHED',
        resourceType: 'SURVEY'
      }
    ]);
  }

  // 10. Seed ALL 294 Andhra Pradesh (175) & Telangana (119) Assembly Constituencies
  for (const c of ALL_AP_TELANGANA_CONSTITUENCIES) {
    const existing = await Constituency.findOne({ constituencyKey: c.constituencyKey }).lean();
    if (!existing) {
      await Constituency.create(c);
    } else if (!existing.adminCustomized) {
      await Constituency.updateOne(
        { _id: existing._id },
        {
          $set: {
            code: c.code,
            assemblyNumber: c.assemblyNumber,
            name: c.name,
            teluguName: c.teluguName,
            state: c.state,
            district: c.district,
            parliament: c.parliament,
            locality: c.locality || existing.locality,
            pincode: c.pincode || existing.pincode,
            reservedCategory: c.reservedCategory,
            options: existing.options?.length ? existing.options : c.options
          }
        }
      );
    }
  }
  console.log(`Seeded/verified ${ALL_AP_TELANGANA_CONSTITUENCIES.length} AP & Telangana Assembly Constituencies.`);

  console.log('Seed initialization completed successfully.');
  await disconnectDatabase();
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
