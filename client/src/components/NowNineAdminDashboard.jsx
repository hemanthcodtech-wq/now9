import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_TAB_TO_ROUTE, resolveAdminTabFromPath } from '../routes/routeConfig';
import { ClientConstituencyIndex } from '../utils/dsaSearch';
import { 
  ShieldCheck, 
  BarChart3, 
  TrendingUp, 
  Users, 
  Vote, 
  MapPin, 
  ChevronLeft, 
  ChevronRight, 
  Lock, 
  Unlock,
  CheckCircle2, 
  RefreshCw, 
  Download, 
  Filter, 
  Eye, 
  AlertCircle,
  FileText,
  Sliders,
  Menu,
  X,
  Check,
  Search,
  Radio,
  Newspaper,
  Play,
  Pause,
  Plus,
  Trash2,
  ExternalLink,
  Smartphone,
  Layers,
  Settings,
  HelpCircle,
  Clock,
  Activity,
  Globe,
  Bell,
  CheckSquare,
  XCircle,
  UserCheck,
  Share2,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Monitor,
  Square,
  Sparkles,
  RotateCcw,
  Landmark,
  LayoutDashboard,
  LogOut,
  ChevronDown,
  Pencil
} from 'lucide-react';
import LiveStreamModal from './LiveStreamModal';
import { getStoredBallotData, recordLiveBallot, resetAllBallotsToZero, syncBallotsFromServer, VOTE_CAST_EVENT } from '../data/voteStore';
import { invalidateApiGetCache } from '../services/api';
import { authService } from '../services/authService';
import { adminService } from '../services/adminService';
import { surveyService, pollService } from '../services/surveyService';
import { constituencyService } from '../services/constituencyService';
import { mediaService } from '../services/mediaService';
import { publicService } from '../services/publicService';
import { isYouTubeStreamUrl, getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from '../utils/streamUtils';
import { CONSTITUENCY_DATABASE, DEFAULT_DETECTED_LOCATION } from '../data/locationConstituencyData';
import { SURVEY_QUESTIONS } from '../data/nowNineAppFlowData';
import { 
  getActiveBroadcast, 
  getRecordedSessions, 
  startLiveBroadcast, 
  endLiveBroadcast, 
  deleteRecordedSession, 
  subscribeBroadcast 
} from '../data/liveBroadcastStore';
import { 
  getPublishedNews, 
  publishNewsItem, 
  updateNewsItem,
  deleteNewsItem, 
  subscribeNews 
} from '../data/newsStore';
import { 
  getPublishedHousemates, 
  getBossFullState,
  addHousemate, 
  updateHousemate, 
  deleteHousemate, 
  resetHousemateVotes, 
  subscribeHousemates,
  subscribeBossState,
  syncBossFromServer
} from '../data/bossStore';
import { 
  getCustomerActivities, 
  recordCustomerActivity, 
  clearCustomerActivities, 
  subscribeCustomerActivities 
} from '../data/customerActivityStore';
import { 
  getActiveCitizenSession, 
  subscribeCitizenSession, 
  recordCitizenLogin, 
  getConstituencyKeyFromLocation 
} from '../data/citizenSessionStore';
import {
  getCommonTalksVideos,
  subscribeCommonTalksVideos,
  syncCommonTalksFromServer,
  deleteCommonTalksVideo
} from '../data/commonTalksStore';

export default function NowNineAdminDashboard({ 
  onClose, 
  onSwitchToMobile,
  currentLocation = null 
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = resolveAdminTabFromPath(location.pathname);
  const setActiveTab = (tabId) => {
    navigate(ADMIN_TAB_TO_ROUTE[tabId] || ADMIN_TAB_TO_ROUTE.overview);
  };
  const [activeCitizenSession, setActiveCitizenSession] = useState(() => getActiveCitizenSession());
  const [selectedConstituencyKey, setSelectedConstituencyKey] = useState(() => {
    const saved = getActiveCitizenSession();
    if (saved?.constituencyKey) return saved.constituencyKey;
    if (currentLocation) return getConstituencyKeyFromLocation(currentLocation);
    return 'kurnool';
  });
  const [regionFilter, setRegionFilter] = useState('All'); // 'All' | 'Telangana' | 'Andhra Pradesh'
  const [searchQuery, setSearchQuery] = useState('');
  const [isEmbargoActive, setIsEmbargoActive] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Admin Authentication & Real Backend State
  const [adminUser, setAdminUser] = useState(() => {
    const sess = authService.getCurrentSession();
    return sess?.accessToken && sess?.user && ['ADMIN', 'SUPER_ADMIN'].includes(sess.user.role)
      ? sess.user
      : null;
  });
  const [adminLoginEmail, setAdminLoginEmail] = useState('');
  const [adminLoginPassword, setAdminLoginPassword] = useState('');
  const [adminLoginError, setAdminLoginError] = useState('');
  const [isAdminLoggingIn, setIsAdminLoggingIn] = useState(false);
  const [dashboardKpis, setDashboardKpis] = useState(null);
  const [adminUsersList, setAdminUsersList] = useState([]);
  const [pulseSurveyId, setPulseSurveyId] = useState(null);
  const [adminPollsList, setAdminPollsList] = useState([]);
  const [adminVotesList, setAdminVotesList] = useState([]);
  const [adminResponsesList, setAdminResponsesList] = useState([]);
  const [isCreatePollOpen, setIsCreatePollOpen] = useState(false);
  const [newPollTitle, setNewPollTitle] = useState('');
  const [newPollDescription, setNewPollDescription] = useState('');
  const [newPollConstituency, setNewPollConstituency] = useState('');
  const [newPollResultVisibility, setNewPollResultVisibility] = useState('PUBLIC');
  const [newPollPublishNow, setNewPollPublishNow] = useState(true);
  const [newPollOptions, setNewPollOptions] = useState([
    { label: '', teluguLabel: '' },
    { label: '', teluguLabel: '' }
  ]);
  const [isSubmittingPoll, setIsSubmittingPoll] = useState(false);
  const [selectedPollAnalytics, setSelectedPollAnalytics] = useState(null);
  const [dbConstituencies, setDbConstituencies] = useState([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState([]);
  const [editingConstituency, setEditingConstituency] = useState(null);
  const [draftConstOptions, setDraftConstOptions] = useState([]);
  const [isSavingConstOptions, setIsSavingConstOptions] = useState(false);

  const loadAdminBackendData = async () => {
    const sess = authService.getCurrentSession();
    if (!sess?.accessToken) {
      setAdminUser(null);
      return;
    }

    try {
      // Verify/refresh session once before issuing parallel admin requests
      const verifiedUser = await authService.getMe();
      if (!verifiedUser || !['ADMIN', 'SUPER_ADMIN'].includes(verifiedUser.role)) {
        await authService.logout().catch(() => {});
        setAdminUser(null);
        setAdminLoginError('Please sign in with an administrator account.');
        return;
      }
    } catch {
      setAdminUser(null);
      setAdminLoginError('Your admin session expired. Please sign in again.');
      return;
    }

    try {
      const [dashRes, usersRes, settingsRes, pulseRes, pollsRes, votesRes, responsesRes, constRes, auditRes] = await Promise.allSettled([
        adminService.getDashboard(),
        adminService.listUsers({ limit: 50 }),
        adminService.getSettings(),
        surveyService.getBySlug('now9-citizen-governance-pulse'),
        adminService.listPolls({ limit: 50 }),
        adminService.listVotes({ limit: 50 }),
        adminService.listResponses({ limit: 50 }),
        constituencyService.list({ limit: 350 }),
        adminService.listAuditLogs()
      ]);

      if (auditRes.status === 'fulfilled' && Array.isArray(auditRes.value?.data)) {
        setAdminAuditLogs(auditRes.value.data);
      }

      adminService
        .getSmtpStatus()
        .then((res) => {
          if (res?.data) setSmtpStatus(res.data);
        })
        .catch(() => {});

      if (constRes.status === 'fulfilled' && Array.isArray(constRes.value?.data)) {
        setDbConstituencies(constRes.value.data);
      }

      if (pollsRes.status === 'fulfilled' && Array.isArray(pollsRes.value?.data)) {
        setAdminPollsList(pollsRes.value.data);
      }
      if (votesRes.status === 'fulfilled' && Array.isArray(votesRes.value?.data)) {
        setAdminVotesList(votesRes.value.data);
      }
      if (responsesRes.status === 'fulfilled' && Array.isArray(responsesRes.value?.data)) {
        setAdminResponsesList(responsesRes.value.data);
      }

      if (dashRes.status === 'fulfilled' && dashRes.value?.data?.kpis) {
        setDashboardKpis(dashRes.value.data.kpis);
        if (Array.isArray(dashRes.value.data.recentActivities) && dashRes.value.data.recentActivities.length > 0) {
          setCustomerActivities(
            dashRes.value.data.recentActivities.map((a) => ({
              id: a.activityCode || a._id,
              type: a.type,
              title: a.title,
              detail: a.detail,
              location: a.location,
              icon: a.icon || '⚡',
              badgeColor: a.badgeColor || 'amber',
              badgeText: a.badgeText || a.type,
              timestamp: new Date(a.createdAt).getTime(),
              time: new Date(a.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }))
          );
        }
      }
      if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value?.data)) {
        setAdminUsersList(usersRes.value.data);
      }
      if (settingsRes.status === 'fulfilled' && settingsRes.value?.data) {
        setIsEmbargoActive(settingsRes.value.data.resultsEmbargoActive !== false);
      }
      if (pulseRes.status === 'fulfilled' && pulseRes.value?.data?._id) {
        const s = pulseRes.value.data;
        setPulseSurveyId(s._id);
        if (Array.isArray(s.questions) && s.questions.length > 0) {
          setSurveyQuestionsList(
            s.questions.map((q, idx) => ({
              step: idx + 1,
              id: q.questionId,
              headerLabel: `${idx + 1} of ${s.questions.length}`,
              category: q.category || `Priority #${idx + 1}`,
              question: q.questionText,
              options: (q.options || []).map((o) => o.text),
              defaultSelected: 0,
              isCustom: !!q.isCustom
            }))
          );
        }
      }
      await syncBallotsFromServer();
    } catch (err) {
      console.warn('[AdminDashboard] Failed to load backend data:', err.message);
    }
  };

  useEffect(() => {
    const syncAuth = () => {
      const sess = authService.getCurrentSession();
      const nextAdmin =
        sess?.accessToken && sess?.user && ['ADMIN', 'SUPER_ADMIN'].includes(sess.user.role)
          ? sess.user
          : null;
      setAdminUser(nextAdmin);
    };
    window.addEventListener('now9_auth_changed', syncAuth);
    return () => window.removeEventListener('now9_auth_changed', syncAuth);
  }, []);

  const adminUserId = adminUser?._id || adminUser?.id || null;

  useEffect(() => {
    if (adminUserId) {
      loadAdminBackendData();
    }
  }, [adminUserId, refreshCount]);

  const handleAdminAuthSubmit = async (e) => {
    e.preventDefault();
    setAdminLoginError('');
    setIsAdminLoggingIn(true);
    try {
      const res = await authService.adminLogin({
        email: adminLoginEmail.trim(),
        password: adminLoginPassword
      });
      setAdminLoginPassword('');
      showToast(`🛡️ Welcome, ${res.user.fullName} (${res.user.role})`);
    } catch (err) {
      setAdminLoginError(err.message || 'Invalid administrator credentials');
    } finally {
      setIsAdminLoggingIn(false);
    }
  };

  // Live Broadcast & Stream Conduct State (Synced to Citizen Website)
  const [isLiveStreamModalOpen, setIsLiveStreamModalOpen] = useState(false);
  const [liveStreamModalMode, setLiveStreamModalMode] = useState('conduct');
  const [activeBroadcast, setActiveBroadcast] = useState(() => getActiveBroadcast());
  const [recordedSessions, setRecordedSessions] = useState(() => getRecordedSessions());
  const [commonTalksVideos, setCommonTalksVideos] = useState(() => getCommonTalksVideos());
  const [customDebateTitle, setCustomDebateTitle] = useState('2026 ఎన్నికలు: ఎవరికి అవకాశాలు?');
  const [selectedDebateConstituency, setSelectedDebateConstituency] = useState('Mahabubnagar');
  const [debateHostName, setDebateHostName] = useState('Now9 Prime Editor');
  const [streamVideoUrl, setStreamVideoUrl] = useState('');
  const [broadcastCastType, setBroadcastCastType] = useState('YOUTUBE'); // 'YOUTUBE' | 'IN_APP_LIVE'
  const [previewRecordedModal, setPreviewRecordedModal] = useState(null);
  const [smtpStatus, setSmtpStatus] = useState(null);
  const [testEmailAddress, setTestEmailAddress] = useState('');
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [liveDuration, setLiveDuration] = useState(0);

  // Subscribe to live broadcast store changes
  useEffect(() => {
    const unsub = subscribeBroadcast(({ activeBroadcast: ab, recordedSessions: rs }) => {
      if (ab) setActiveBroadcast(ab);
      if (rs) setRecordedSessions(rs);
    });
    return unsub;
  }, []);

  // Subscribe to common talks video store changes
  useEffect(() => {
    const unsub = subscribeCommonTalksVideos((vids) => {
      setCommonTalksVideos(vids);
    });
    return unsub;
  }, []);

  // Duration timer for active broadcast
  useEffect(() => {
    let interval;
    if (activeBroadcast?.isLive) {
      const updateDuration = () => {
        const elapsed = Math.max(0, Math.floor((Date.now() - (activeBroadcast.startedAt || Date.now())) / 1000));
        setLiveDuration(elapsed);
      };
      updateDuration();
      interval = setInterval(updateDuration, 1000);
    } else {
      setLiveDuration(0);
    }
    return () => clearInterval(interval);
  }, [activeBroadcast?.isLive, activeBroadcast?.startedAt]);

  const formatDuration = (sec) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStartConductLive = () => {
    const isInApp = broadcastCastType === 'IN_APP_LIVE';
    const url = isInApp ? '' : streamVideoUrl.trim();
    if (!isInApp && !url) {
      showToast('⚠️ Paste a YouTube Live / Stream URL or switch to In-App Live Casting.');
      return;
    }
    const broadcast = startLiveBroadcast({
      title: customDebateTitle.trim() || '2026 ఎన్నికలు: ఎవరికి అవకాశాలు?',
      host: debateHostName.trim() || 'Now9 Prime Editor',
      constituency: 'Global (All Constituencies)',
      isGlobal: true,
      videoUrl: url,
      castMode: isInApp ? 'IN_APP_LIVE' : isYouTubeStreamUrl(url) ? 'YOUTUBE' : 'MP4'
    });
    setActiveBroadcast(broadcast);
    if (isInApp) {
      setLiveStreamModalMode('conduct');
      setIsLiveStreamModalOpen(true);
    }
    showToast(
      isInApp
        ? '🎥 In-App Camera / Screen Live Cast started! Keep studio open while streaming.'
        : isYouTubeStreamUrl(url)
          ? '🔴 YouTube Live Broadcast is now ON AIR on your website!'
          : '🔴 LIVE Broadcast is now ON AIR! Visible to ALL users across AP & Telangana.'
    );
  };

  const handleEndConductLive = () => {
    const saved = endLiveBroadcast();
    setActiveBroadcast({ isLive: false });
    setRecordedSessions(getRecordedSessions());
    showToast(`⏹️ Broadcast ended & saved to Recorded Sessions on the website!`);
  };

  const handleDeleteRecordedSession = (id) => {
    const updated = deleteRecordedSession(id);
    setRecordedSessions(updated);
    showToast('🗑️ Recorded session deleted from website.');
  };

  // Live Real-Time Voting Metrics (starts strictly at 0)
  const initialBallotData = getStoredBallotData();
  const [totalVotesCount, setTotalVotesCount] = useState(initialBallotData.count);
  const [auditStream, setAuditStream] = useState(initialBallotData.logs);
  const [liveConstituencyVotes, setLiveConstituencyVotes] = useState(initialBallotData.constituencyVotes);
  const [liveQuestionVotes, setLiveQuestionVotes] = useState(initialBallotData.questionVotes);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Real-time listener for incoming citizen votes
  useEffect(() => {
    const handleLiveVote = (e) => {
      const detail = e.detail || getStoredBallotData();
      setTotalVotesCount(detail.count ?? 0);
      if (detail.log) {
        setAuditStream(prev => [detail.log, ...prev.filter(item => item.id !== detail.log.id)].slice(0, 50));
      } else if (detail.count === 0) {
        setAuditStream([]);
      }
      if (detail.constituencyVotes) {
        setLiveConstituencyVotes(detail.constituencyVotes);
      }
      if (detail.questionVotes) {
        setLiveQuestionVotes(detail.questionVotes);
      }
    };

    const handleStorageChange = () => {
      const data = getStoredBallotData();
      setTotalVotesCount(data.count);
      setAuditStream(data.logs);
      setLiveConstituencyVotes(data.constituencyVotes);
      setLiveQuestionVotes(data.questionVotes);
    };

    window.addEventListener(VOTE_CAST_EVENT, handleLiveVote);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(VOTE_CAST_EVENT, handleLiveVote);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // Real-time synchronization: when a citizen logs in from Kurnool or any constituency in the live preview,
  // automatically update the admin dashboard view to match their constituency instantly!
  useEffect(() => {
    const unsubSession = subscribeCitizenSession((session) => {
      if (session) {
        setActiveCitizenSession(session);
        if (session.constituencyKey) {
          setSelectedConstituencyKey(session.constituencyKey);
          
          // Auto un-filter if citizen state is currently excluded by regionFilter
          const isApKey = ['kurnool', 'chandragiri', 'vijayawada', 'guntur', 'visakhapatnam', 'tirupati'].includes(session.constituencyKey);
          if (isApKey) {
            setRegionFilter(prev => prev === 'Telangana' ? 'All' : prev);
          } else {
            setRegionFilter(prev => prev === 'Andhra Pradesh' ? 'All' : prev);
          }
          
          setToastMsg(`⚡ Auto-Synced: Live citizen active in ${session.assembly || session.locality} (${session.method || 'Mobile App'})`);
          setTimeout(() => setToastMsg(null), 4500);
        }
      }
    });
    return unsubSession;
  }, []);

  // Sync if parent passes updated currentLocation
  useEffect(() => {
    if (currentLocation) {
      const key = getConstituencyKeyFromLocation(currentLocation);
      if (key) {
        setSelectedConstituencyKey(key);
      }
    }
  }, [currentLocation]);

  // Live Citizen Activity Stream State (Captures everything customers do on website)
  const [customerActivities, setCustomerActivities] = useState(() => getCustomerActivities());
  const [activityFilter, setActivityFilter] = useState('all'); // 'all' | 'vote' | 'survey' | 'boss-house' | 'live' | 'news' | 'location'
  const [activitySearch, setActivitySearch] = useState('');

  useEffect(() => {
    const unsub = subscribeCustomerActivities((updated) => {
      setCustomerActivities(updated);
    });
    return unsub;
  }, []);

  // Detailed Assembly Standings Data covering ALL Parties across AP & Telangana
  const ALL_CONSTITUENCIES = {
    kurnool: {
      id: 'kurnool',
      code: 'AP-138',
      name: 'Kurnool Assembly Constituency',
      teluguName: 'కర్నూలు శాసనసభ నియోజకవర్గం',
      locality: 'C-Camp (సి-క్యాంప్), Old City, Birla Gate',
      district: 'Kurnool',
      state: 'Andhra Pradesh',
      totalVotes: 37400,
      turnoutRate: '76.8%',
      verifiedRate: '99.8%',
      leadingParty: 'TDP (కూటమి / Kutami)',
      leadingCandidate: 'T.G. Bharath',
      margin: '+9.3% (3,478 Votes)',
      parliament: 'Kurnool Lok Sabha',
      parties: [
        { id: 'tdp', name: 'TDP (కూటమి / Kutami)', isKutami: true, telugu: 'తెలుగుదేశం పార్టీ (కూటమి)', candidate: 'T.G. Bharath (Sitting MLA / Minister)', symbol: '🚲', voteShare: 48.4, votes: 18101, color: '#EAB308', trend: '+4.1%' },
        { id: 'ysrcp', name: 'YSRCP', telugu: 'వైఎస్సార్సీపీ', candidate: 'A. Md. Imtiaz (Ex-Collector)', symbol: '🪭', voteShare: 42.1, votes: 15745, color: '#0EA5E9', trend: '-2.8%' },
        { id: 'jsp', name: 'JSP - JanaSena (కూటమి / Kutami)', telugu: 'జనసేన పార్టీ (కూటమి)', isKutami: true, candidate: 'District Alliance Contender', symbol: '🍵', voteShare: 4.6, votes: 1720, color: '#DC2626', trend: '+1.4%' },
        { id: 'bjp', name: 'BJP (కూటమి / Kutami)', telugu: 'భారతీయ జనతా పార్టీ (కూటమి)', isKutami: true, candidate: 'Kurnool City President', symbol: '🪷', voteShare: 2.2, votes: 822, color: '#FF6F00', trend: '+0.5%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Shaik Jailani Basha', symbol: '✋', voteShare: 1.5, votes: 561, color: '#10B981', trend: '-0.8%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Workers Union Nominee', symbol: '🌾', voteShare: 0.5, votes: 187, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.4, votes: 150, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others & Independents', telugu: 'ఇతరులు', candidate: 'Independent Contenders', symbol: '🗳️', voteShare: 0.3, votes: 114, color: '#64748B', trend: '-0.5%' },
      ]
    },
    chandragiri: {
      id: 'chandragiri',
      code: 'AP-166',
      name: 'Chandragiri Assembly Constituency',
      teluguName: 'చంద్రగిరి శాసనసభ నియోజకవర్గం',
      locality: 'Chandragiri, Rangampeta, Tirupati Rural',
      district: 'Tirupati',
      state: 'Andhra Pradesh',
      totalVotes: 31200,
      turnoutRate: '84.2%',
      verifiedRate: '99.5%',
      leadingParty: 'TDP (కూటమి / Kutami)',
      leadingCandidate: 'Pulivarthi Nani',
      margin: '+8.4% (2,620 Votes)',
      parliament: 'Chittoor Lok Sabha',
      parties: [
        { id: 'tdp', name: 'TDP (కూటమి / Kutami)', isKutami: true, telugu: 'తెలుగుదేశం పార్టీ (కూటమి)', candidate: 'Pulivarthi Nani (Sitting MLA)', symbol: '🚲', voteShare: 48.2, votes: 15038, color: '#EAB308', trend: '+2.8%' },
        { id: 'ysrcp', name: 'YSRCP', telugu: 'వైఎస్సార్సీపీ', candidate: 'Chevireddy Mohith Reddy', symbol: '🪭', voteShare: 42.1, votes: 13135, color: '#0EA5E9', trend: '-2.2%' },
        { id: 'jsp', name: 'JSP - JanaSena (కూటమి / Kutami)', telugu: 'జనసేన పార్టీ (కూటమి)', isKutami: true, candidate: 'Tirupati Rural Incharge', symbol: '🍵', voteShare: 4.8, votes: 1497, color: '#DC2626', trend: '+1.5%' },
        { id: 'bjp', name: 'BJP (కూటమి / Kutami)', telugu: 'భారతీయ జనతా పార్టీ (కూటమి)', isKutami: true, candidate: 'Alliance Nominee', symbol: '🪷', voteShare: 2.3, votes: 717, color: '#FF6F00', trend: '+0.4%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'K. Balaram', symbol: '✋', voteShare: 1.4, votes: 437, color: '#10B981', trend: '-0.3%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Left Contender', symbol: '🌾', voteShare: 0.5, votes: 156, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.4, votes: 125, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 0.3, votes: 95, color: '#64748B', trend: '-0.3%' },
      ]
    },
    vijayawada: {
      id: 'vijayawada',
      code: 'AP-80',
      name: 'Vijayawada Central Assembly',
      teluguName: 'విజయవాడ సెంట్రల్ అసెంబ్లీ',
      locality: 'Benz Circle, Moghalrajpuram, Governorpet',
      district: 'NTR / Krishna',
      state: 'Andhra Pradesh',
      totalVotes: 39500,
      turnoutRate: '75.6%',
      verifiedRate: '99.7%',
      leadingParty: 'TDP (కూటమి / Kutami)',
      leadingCandidate: 'Bonda Umamaheswara Rao',
      margin: '+9.4% (3,713 Votes)',
      parliament: 'Vijayawada Lok Sabha',
      parties: [
        { id: 'tdp', name: 'TDP (కూటమి / Kutami)', isKutami: true, telugu: 'తెలుగుదేశం పార్టీ (కూటమి)', candidate: 'Bonda Umamaheswara Rao', symbol: '🚲', voteShare: 47.2, votes: 18644, color: '#EAB308', trend: '+3.2%' },
        { id: 'ysrcp', name: 'YSRCP', telugu: 'వైఎస్సార్సీపీ', candidate: 'Velampalli Srinivasa Rao', symbol: '🪭', voteShare: 41.5, votes: 16392, color: '#0EA5E9', trend: '-2.5%' },
        { id: 'jsp', name: 'JSP - JanaSena (కూటమి / Kutami)', telugu: 'జనసేన పార్టీ (కూటమి)', isKutami: true, candidate: 'Pothina Mahesh / Youth Alliance', symbol: '🍵', voteShare: 5.8, votes: 2291, color: '#DC2626', trend: '+1.6%' },
        { id: 'bjp', name: 'BJP (కూటమి / Kutami)', telugu: 'భారతీయ జనతా పార్టీ (కూటమి)', isKutami: true, candidate: 'City Leader', symbol: '🪷', voteShare: 2.6, votes: 1027, color: '#FF6F00', trend: '+0.5%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'City President Nominee', symbol: '✋', voteShare: 1.8, votes: 711, color: '#10B981', trend: '-0.4%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Labor Union Nominee', symbol: '🌾', voteShare: 0.5, votes: 198, color: '#BE123C', trend: '-0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.3, votes: 118, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 0.3, votes: 119, color: '#64748B', trend: '-0.3%' },
      ]
    },
    guntur: {
      id: 'guntur',
      code: 'AP-86',
      name: 'Guntur West Assembly',
      teluguName: 'గుంటూరు పశ్చిమ శాసనసభ నియోజకవర్గం',
      locality: 'Brodipet, Arundelpet, Pattabhipuram',
      district: 'Guntur',
      state: 'Andhra Pradesh',
      totalVotes: 35500,
      turnoutRate: '78.2%',
      verifiedRate: '99.6%',
      leadingParty: 'TDP (కూటమి / Kutami)',
      leadingCandidate: 'Galla Madhavi',
      margin: '+8.2% (2,911 Votes)',
      parliament: 'Guntur Lok Sabha',
      parties: [
        { id: 'tdp', name: 'TDP (కూటమి / Kutami)', isKutami: true, telugu: 'తెలుగుదేశం పార్టీ (కూటమి)', candidate: 'Galla Madhavi (Sitting MLA)', symbol: '🚲', voteShare: 48.5, votes: 17217, color: '#EAB308', trend: '+3.1%' },
        { id: 'ysrcp', name: 'YSRCP', telugu: 'వైఎస్సార్సీపీ', candidate: 'Vidadala Rajini (Ex-Minister)', symbol: '🪭', voteShare: 41.8, votes: 14839, color: '#0EA5E9', trend: '-2.1%' },
        { id: 'jsp', name: 'JSP - JanaSena (కూటమి / Kutami)', telugu: 'జనసేన పార్టీ (కూటమి)', isKutami: true, candidate: 'Alliance Incharge', symbol: '🍵', voteShare: 4.8, votes: 1704, color: '#DC2626', trend: '+1.4%' },
        { id: 'bjp', name: 'BJP (కూటమి / Kutami)', telugu: 'భారతీయ జనతా పార్టీ (కూటమి)', isKutami: true, candidate: 'City Incharge', symbol: '🪷', voteShare: 2.3, votes: 816, color: '#FF6F00', trend: '+0.4%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Guntur INC President', symbol: '✋', voteShare: 1.6, votes: 568, color: '#10B981', trend: '-0.3%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Labor Union Nominee', symbol: '🌾', voteShare: 0.5, votes: 178, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Guntur Bahujan Nominee', symbol: '🐘', voteShare: 0.4, votes: 142, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others & Independents', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 0.5, votes: 178, color: '#64748B', trend: '-0.2%' },
      ]
    },
    visakhapatnam: {
      id: 'visakhapatnam',
      code: 'AP-20',
      name: 'Visakhapatnam East Assembly',
      teluguName: 'విశాఖపట్నం తూర్పు శాసనసభ నియోజకవర్గం',
      locality: 'Rushikonda, MVP Colony, Beach Road',
      district: 'Visakhapatnam',
      state: 'Andhra Pradesh',
      totalVotes: 47600,
      turnoutRate: '71.5%',
      verifiedRate: '99.9%',
      leadingParty: 'TDP (కూటమి / Kutami)',
      leadingCandidate: 'Velagapudi Ramakrishna Babu',
      margin: '+12.8% (6,092 Votes)',
      parliament: 'Visakhapatnam Lok Sabha',
      parties: [
        { id: 'tdp', name: 'TDP (కూటమి / Kutami)', isKutami: true, telugu: 'తెలుగుదేశం పార్టీ (కూటమి)', candidate: 'Velagapudi Ramakrishna Babu (Sitting MLA)', symbol: '🚲', voteShare: 51.4, votes: 24466, color: '#EAB308', trend: '+4.2%' },
        { id: 'ysrcp', name: 'YSRCP', telugu: 'వైఎస్సార్సీపీ', candidate: 'MVV Satyanarayana', symbol: '🪭', voteShare: 38.6, votes: 18374, color: '#0EA5E9', trend: '-2.8%' },
        { id: 'jsp', name: 'JSP - JanaSena (కూటమి / Kutami)', telugu: 'జనసేన పార్టీ (కూటమి)', isKutami: true, candidate: 'Vizag North Alliance Team', symbol: '🍵', voteShare: 5.2, votes: 2475, color: '#DC2626', trend: '+1.8%' },
        { id: 'bjp', name: 'BJP (కూటమి / Kutami)', telugu: 'భారతీయ జనతా పార్టీ (కూటమి)', isKutami: true, candidate: 'Vizag City President', symbol: '🪷', voteShare: 2.4, votes: 1142, color: '#FF6F00', trend: '+0.6%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Steel Plant Forum / INC', symbol: '✋', voteShare: 1.4, votes: 666, color: '#10B981', trend: '-0.4%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Save Vizag Steel Forum', symbol: '🌾', voteShare: 0.6, votes: 286, color: '#BE123C', trend: '+0.2%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Vizag Bahujan Nominee', symbol: '🐘', voteShare: 0.4, votes: 190, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others & Independents', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 0.4, votes: 191, color: '#64748B', trend: '-0.3%' },
      ]
    },
    tirupati: {
      id: 'tirupati',
      code: 'AP-168',
      name: 'Tirupati Assembly Constituency',
      teluguName: 'తిరుపతి శాసనసభ నియోజకవర్గం',
      locality: 'Alipiri, KT Road, Tirumala Footway',
      district: 'Tirupati',
      state: 'Andhra Pradesh',
      totalVotes: 38900,
      turnoutRate: '81.4%',
      verifiedRate: '99.7%',
      leadingParty: 'TDP (కూటమి / Kutami)',
      leadingCandidate: 'Arani Srinivasulu',
      margin: '+8.6% (3,345 Votes)',
      parliament: 'Tirupati Lok Sabha',
      parties: [
        { id: 'tdp', name: 'TDP (కూటమి / Kutami)', isKutami: true, telugu: 'తెలుగుదేశం పార్టీ (కూటమి)', candidate: 'Arani Srinivasulu (Sitting MLA)', symbol: '🚲', voteShare: 50.8, votes: 19761, color: '#EAB308', trend: '+3.5%' },
        { id: 'ysrcp', name: 'YSRCP', telugu: 'వైఎస్సార్సీపీ', candidate: 'Bhumana Abhinay Reddy', symbol: '🪭', voteShare: 42.2, votes: 16416, color: '#0EA5E9', trend: '-2.4%' },
        { id: 'jsp', name: 'JSP - JanaSena (కూటమి / Kutami)', telugu: 'జనసేన పార్టీ (కూటమి)', isKutami: true, candidate: 'Tirupati Urban Incharge', symbol: '🍵', voteShare: 4.2, votes: 1634, color: '#DC2626', trend: '+1.2%' },
        { id: 'bjp', name: 'BJP (కూటమి / Kutami)', telugu: 'భారతీయ జనతా పార్టీ (కూటమి)', isKutami: true, candidate: 'Temple City Leader', symbol: '🪷', voteShare: 1.6, votes: 622, color: '#FF6F00', trend: '+0.3%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'City Incharge', symbol: '✋', voteShare: 0.6, votes: 233, color: '#10B981', trend: '-0.2%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Pilgrim Workers Union', symbol: '🌾', voteShare: 0.6, votes: 233, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.5, votes: 194, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others & Independents', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 0.6, votes: 234, color: '#64748B', trend: '-0.3%' },
      ]
    },
    mahabubnagar: {
      id: 'mahabubnagar',
      code: 'TS-74',
      name: 'Mahabubnagar Assembly Constituency',
      teluguName: 'మహబూబ్‌నగర్ శాసనసభ నియోజకవర్గం',
      locality: 'Yenugonda (యెనుగొండ) & Mahabubnagar Urban',
      district: 'Mahabubnagar',
      state: 'Telangana',
      totalVotes: 34850,
      turnoutRate: '78.4%',
      verifiedRate: '99.8%',
      leadingParty: 'Congress (INC)',
      leadingCandidate: 'Yennam Srinivas Reddy',
      margin: '+5.4% (1,881 Votes)',
      parliament: 'Mahabubnagar Lok Sabha',
      parties: [
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Yennam Srinivas Reddy (Sitting MLA)', symbol: '✋', voteShare: 44.2, votes: 15403, color: '#0284C7', trend: '+2.8%' },
        { id: 'brs', name: 'BRS', telugu: 'భారత్ రాష్ట్ర సమితి', candidate: 'V. Srinivas Goud (Ex-Minister)', symbol: '🚗', voteShare: 38.8, votes: 13521, color: '#EC4899', trend: '-1.4%' },
        { id: 'bjp', name: 'BJP', telugu: 'బీజేపీ', candidate: 'A.P. Mithun Kumar Reddy', symbol: '🪷', voteShare: 11.5, votes: 4007, color: '#F97316', trend: '+1.1%' },
        { id: 'aimim', name: 'AIMIM', telugu: 'మజ్లిస్ (AIMIM)', candidate: 'Constituency Incharge', symbol: '🪁', voteShare: 1.8, votes: 627, color: '#059669', trend: '+0.2%' },
        { id: 'jsp', name: 'JanaSena (JSP)', telugu: 'జనసేన పార్టీ', candidate: 'Palamuru Youth President', symbol: '🍵', voteShare: 1.6, votes: 557, color: '#DC2626', trend: '+0.5%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Rythu Sangham Nominee', symbol: '🌾', voteShare: 0.8, votes: 278, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.7, votes: 244, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others & Independents', telugu: 'ఇతరులు', candidate: 'Independent Contenders', symbol: '🗳️', voteShare: 0.6, votes: 209, color: '#64748B', trend: '-0.3%' },
      ]
    },
    lbnagar: {
      id: 'lbnagar',
      code: 'TS-51',
      name: 'LB Nagar Assembly Constituency',
      teluguName: 'ఎల్బీ నగర్ శాసనసభ నియోజకవర్గం',
      locality: 'Almasguda, Badangpet, Meerpet, Saroornagar',
      district: 'Ranga Reddy',
      state: 'Telangana',
      totalVotes: 42180,
      turnoutRate: '69.2%',
      verifiedRate: '99.5%',
      leadingParty: 'Congress (INC)',
      leadingCandidate: 'Madhu Yaskhi Goud',
      margin: '+3.7% (1,560 Votes)',
      parliament: 'Chevella / Malkajgiri Lok Sabha',
      parties: [
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Madhu Yaskhi Goud (Ruling Nominee)', symbol: '✋', voteShare: 40.2, votes: 16956, color: '#0284C7', trend: '+2.1%' },
        { id: 'brs', name: 'BRS', telugu: 'భారత్ రాష్ట్ర సమితి', candidate: 'Devireddy Sudheer Reddy (Sitting MLA)', symbol: '🚗', voteShare: 36.8, votes: 15522, color: '#EC4899', trend: '-0.8%' },
        { id: 'bjp', name: 'BJP', telugu: 'బీజేపీ', candidate: 'Sama Ranga Reddy', symbol: '🪷', voteShare: 17.2, votes: 7254, color: '#F97316', trend: '+1.4%' },
        { id: 'jsp', name: 'JanaSena (JSP)', telugu: 'జనసేన పార్టీ', candidate: 'Ranga Reddy Youth Incharge', symbol: '🍵', voteShare: 2.4, votes: 1012, color: '#DC2626', trend: '+0.6%' },
        { id: 'aimim', name: 'AIMIM', telugu: 'మజ్లిస్ (AIMIM)', candidate: 'Local Contender', symbol: '🪁', voteShare: 1.6, votes: 674, color: '#059669', trend: '+0.1%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Workers Union Nominee', symbol: '🌾', voteShare: 0.7, votes: 295, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Contestant', symbol: '🐘', voteShare: 0.6, votes: 253, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others', telugu: 'ఇతరులు', candidate: 'Independent Contenders', symbol: '🗳️', voteShare: 0.5, votes: 214, color: '#64748B', trend: '-0.3%' },
      ]
    },
    jubileehills: {
      id: 'jubileehills',
      code: 'TS-61',
      name: 'Jubilee Hills Assembly Constituency',
      teluguName: 'జూబ్లీ హిల్స్ శాసనసభ నియోజకవర్గం',
      locality: 'Jubilee Hills, Film Nagar, Banjara Hills',
      district: 'Hyderabad',
      state: 'Telangana',
      totalVotes: 38920,
      turnoutRate: '64.5%',
      verifiedRate: '99.9%',
      leadingParty: 'BRS',
      leadingCandidate: 'Maganti Gopinath',
      margin: '+5.7% (2,218 Votes)',
      parliament: 'Secunderabad Lok Sabha',
      parties: [
        { id: 'brs', name: 'BRS', telugu: 'భారత్ రాష్ట్ర సమితి', candidate: 'Maganti Gopinath (Sitting MLA)', symbol: '🚗', voteShare: 39.5, votes: 15373, color: '#EC4899', trend: '+1.2%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Mohammed Azharuddin', symbol: '✋', voteShare: 35.2, votes: 13699, color: '#0284C7', trend: '+0.5%' },
        { id: 'bjp', name: 'BJP', telugu: 'బీజేపీ', candidate: 'Lankala Deepak Reddy', symbol: '🪷', voteShare: 17.5, votes: 6811, color: '#F97316', trend: '-1.0%' },
        { id: 'aimim', name: 'AIMIM', telugu: 'మజ్లిస్ (AIMIM)', candidate: 'Rashed Faraz Dildar', symbol: '🪁', voteShare: 4.8, votes: 1868, color: '#059669', trend: '-0.7%' },
        { id: 'jsp', name: 'JanaSena (JSP)', telugu: 'జనసేన పార్టీ', candidate: 'Youth Wing Candidate', symbol: '🍵', voteShare: 1.4, votes: 545, color: '#DC2626', trend: '+0.4%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Left Contender', symbol: '🌾', voteShare: 0.6, votes: 233, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.5, votes: 195, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 0.5, votes: 196, color: '#64748B', trend: '-0.4%' },
      ]
    },
    serilingampally: {
      id: 'serilingampally',
      code: 'TS-52',
      name: 'Serilingampally Assembly Constituency',
      teluguName: 'శేరిలింగంపల్లి శాసనసభ నియోజకవర్గం',
      locality: 'Gachibowli, HITEC City, Madhapur, Kondapur, Miyapur',
      district: 'Ranga Reddy',
      state: 'Telangana',
      totalVotes: 58240,
      turnoutRate: '61.8%',
      verifiedRate: '99.7%',
      leadingParty: 'BRS',
      leadingCandidate: 'Arekapudi Gandhi',
      margin: '+5.7% (3,319 Votes)',
      parliament: 'Chevella Lok Sabha',
      parties: [
        { id: 'brs', name: 'BRS', telugu: 'భారత్ రాష్ట్ర సమితి', candidate: 'Arekapudi Gandhi (Sitting MLA)', symbol: '🚗', voteShare: 42.5, votes: 24752, color: '#EC4899', trend: '+1.8%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Jagadeeshwar Goud', symbol: '✋', voteShare: 37.2, votes: 21665, color: '#0284C7', trend: '+1.1%' },
        { id: 'bjp', name: 'BJP', telugu: 'బీజేపీ', candidate: 'Ravi Kumar Yadav', symbol: '🪷', voteShare: 15.5, votes: 9027, color: '#F97316', trend: '-2.0%' },
        { id: 'jsp', name: 'JanaSena (JSP)', telugu: 'జనసేన పార్టీ', candidate: 'IT Corridor Youth Wing', symbol: '🍵', voteShare: 2.4, votes: 1397, color: '#DC2626', trend: '+0.4%' },
        { id: 'aimim', name: 'AIMIM', telugu: 'మజ్లిస్ (AIMIM)', candidate: 'Local Corporator Candidate', symbol: '🪁', voteShare: 1.0, votes: 582, color: '#059669', trend: '+0.1%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Labour Forum Nominee', symbol: '🌾', voteShare: 0.6, votes: 349, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Cyberabad Bahujan Nominee', symbol: '🐘', voteShare: 0.5, votes: 291, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 0.8, votes: 468, color: '#64748B', trend: '-0.9%' },
      ]
    },
    kukatpally: {
      id: 'kukatpally',
      code: 'TS-46',
      name: 'Kukatpally Assembly Constituency',
      teluguName: 'కూకట్‌పల్లి శాసనసభ నియోజకవర్గం',
      locality: 'KPHB Colony, Kukatpally, Moosapet',
      district: 'Medchal-Malkajgiri',
      state: 'Telangana',
      totalVotes: 43800,
      turnoutRate: '65.4%',
      verifiedRate: '99.7%',
      leadingParty: 'BRS',
      leadingCandidate: 'Madhavaram Krishna Rao',
      margin: '+9.6% (4,220 Votes)',
      parliament: 'Malkajgiri Lok Sabha',
      parties: [
        { id: 'brs', name: 'BRS', telugu: 'భారత్ రాష్ట్ర సమితి', candidate: 'Madhavaram Krishna Rao (Sitting MLA)', symbol: '🚗', voteShare: 43.8, votes: 19184, color: '#EC4899', trend: '+1.6%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Bandi Ramesh', symbol: '✋', voteShare: 34.2, votes: 14979, color: '#0284C7', trend: '+0.8%' },
        { id: 'bjp', name: 'BJP', telugu: 'బీజేపీ', candidate: 'M. Prem Kumar', symbol: '🪷', voteShare: 17.5, votes: 7665, color: '#F97316', trend: '-1.4%' },
        { id: 'jsp', name: 'JanaSena (JSP)', telugu: 'జనసేన పార్టీ', candidate: 'KPHB Colony Alliance Wing', symbol: '🍵', voteShare: 2.5, votes: 1095, color: '#DC2626', trend: '+0.5%' },
        { id: 'aimim', name: 'AIMIM', telugu: 'మజ్లిస్ (AIMIM)', candidate: 'Constituency Nominee', symbol: '🪁', voteShare: 0.8, votes: 350, color: '#059669', trend: '+0.1%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'KPHB Left Union Nominee', symbol: '🌾', voteShare: 0.6, votes: 262, color: '#BE123C', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.5, votes: 219, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others & Independents', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 1.2, votes: 527, color: '#64748B', trend: '-0.3%' },
      ]
    },
    munugode: {
      id: 'munugode',
      code: 'TS-93',
      name: 'Munugode Assembly Constituency',
      teluguName: 'మునుగోడు శాసనసభ నియోజకవర్గం',
      locality: 'Chandur, Choutuppal, Marriguda',
      district: 'Nalgonda',
      state: 'Telangana',
      totalVotes: 32150,
      turnoutRate: '86.4%',
      verifiedRate: '99.4%',
      leadingParty: 'Congress (INC)',
      leadingCandidate: 'Komatireddy Raj Gopal Reddy',
      margin: '+9.6% (3,086 Votes)',
      parliament: 'Bhongir Lok Sabha',
      parties: [
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Komatireddy Raj Gopal Reddy (Sitting MLA)', symbol: '✋', voteShare: 43.1, votes: 13856, color: '#0284C7', trend: '+3.4%' },
        { id: 'brs', name: 'BRS', telugu: 'భారత్ రాష్ట్ర సమితి', candidate: 'Kusukuntla Prabhakar Reddy', symbol: '🚗', voteShare: 33.8, votes: 10866, color: '#EC4899', trend: '-2.1%' },
        { id: 'bjp', name: 'BJP', telugu: 'బీజేపీ', candidate: 'Boora Narsaiah Goud', symbol: '🪷', voteShare: 17.8, votes: 5722, color: '#F97316', trend: '+0.8%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Left Contender', symbol: '🌾', voteShare: 3.2, votes: 1028, color: '#BE123C', trend: '+0.5%' },
        { id: 'jsp', name: 'JanaSena (JSP)', telugu: 'జనసేన పార్టీ', candidate: 'Youth Wing Nominee', symbol: '🍵', voteShare: 1.1, votes: 353, color: '#DC2626', trend: '+0.2%' },
        { id: 'aimim', name: 'AIMIM', telugu: 'మజ్లిస్ (AIMIM)', candidate: 'Nalgonda District AIMIM Incharge', symbol: '🪁', voteShare: 0.8, votes: 257, color: '#059669', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.6, votes: 193, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 1.0, votes: 325, color: '#64748B', trend: '-2.1%' },
      ]
    },
    gajwel: {
      id: 'gajwel',
      code: 'TS-40',
      name: 'Gajwel Assembly Constituency',
      teluguName: 'గజ్వేల్ శాసనసభ నియోజకవర్గం',
      locality: 'Gajwel, Toopran, Wargal',
      district: 'Siddipet',
      state: 'Telangana',
      totalVotes: 36400,
      turnoutRate: '88.1%',
      verifiedRate: '99.6%',
      leadingParty: 'BRS',
      leadingCandidate: 'K. Chandrashekar Rao',
      margin: '+12.6% (4,586 Votes)',
      parliament: 'Medak Lok Sabha',
      parties: [
        { id: 'brs', name: 'BRS', telugu: 'భారత్ రాష్ట్ర సమితి', candidate: 'K. Chandrashekar Rao (Sitting MLA)', symbol: '🚗', voteShare: 51.5, votes: 18746, color: '#EC4899', trend: '+1.5%' },
        { id: 'inc', name: 'Congress (INC)', telugu: 'కాంగ్రెస్', candidate: 'Thumkunta Narsa Reddy', symbol: '✋', voteShare: 39.2, votes: 14268, color: '#0284C7', trend: '-0.4%' },
        { id: 'bjp', name: 'BJP', telugu: 'బీజేపీ', candidate: 'Eatala Rajender', symbol: '🪷', voteShare: 6.8, votes: 2475, color: '#F97316', trend: '-1.1%' },
        { id: 'jsp', name: 'JanaSena (JSP)', telugu: 'జనసేన పార్టీ', candidate: 'Alliance Candidate', symbol: '🍵', voteShare: 1.1, votes: 400, color: '#DC2626', trend: '+0.2%' },
        { id: 'cpi', name: 'CPI / Left Front', telugu: 'సీపీఐ / వామపక్షాలు', candidate: 'Peasant Forum Contender', symbol: '🌾', voteShare: 0.7, votes: 255, color: '#BE123C', trend: '+0.1%' },
        { id: 'aimim', name: 'AIMIM', telugu: 'మజ్లిస్ (AIMIM)', candidate: 'Medak District AIMIM Incharge', symbol: '🪁', voteShare: 0.8, votes: 291, color: '#059669', trend: '+0.1%' },
        { id: 'bsp', name: 'BSP', telugu: 'బహుజన్ సమాజ్ పార్టీ', candidate: 'Bahujan Nominee', symbol: '🐘', voteShare: 0.5, votes: 182, color: '#1D4ED8', trend: '0.0%' },
        { id: 'oth', name: 'Others & Independents', telugu: 'ఇతరులు', candidate: 'Independents', symbol: '🗳️', voteShare: 0.7, votes: 256, color: '#64748B', trend: '-0.3%' },
      ]
    }
  };

  // 100% DYNAMIC REAL-TIME CONSTITUENCY COMPUTATION (MEMOIZED OVER 294 CONSTITUENCIES)
  const ALL_CONSTITUENCIES_COMPUTED = useMemo(() => {
    const sourceMap = {};
    Object.values(ALL_CONSTITUENCIES).forEach((item) => {
      sourceMap[item.id] = item;
    });
    if (Array.isArray(dbConstituencies) && dbConstituencies.length > 0) {
      dbConstituencies.forEach((c) => {
        const key = c.constituencyKey;
        const activeOpts = (c.options || []).filter((o) => o.active !== false);
        const existingFallback = sourceMap[key];
        sourceMap[key] = {
          ...(existingFallback || {}),
          id: key,
          constituencyKey: key,
          code: c.code,
          assemblyNumber: c.assemblyNumber,
          name: c.name,
          teluguName: c.teluguName || existingFallback?.teluguName || '',
          locality: c.locality || existingFallback?.locality || c.district,
          district: c.district,
          state: c.state,
          parliament: c.parliament,
          adminCustomized: Boolean(c.adminCustomized),
          parties: (activeOpts.length > 0 ? activeOpts : existingFallback?.parties || []).map((o) => ({
            id: o.id,
            name: o.name,
            telugu: o.teluguName || o.telugu || '',
            candidate: o.candidate || '',
            symbol: o.symbol || '🗳️',
            color: o.color || '#F59E0B',
            isKutami: Boolean(o.isKutami),
            active: o.active !== false
          })),
          rawOptions: c.options || []
        };
      });
    }

    const enrichedMap = {};
    Object.values(sourceMap).forEach((baseItem) => {
      const cVotes = liveConstituencyVotes[baseItem.id] || { total: 0, parties: {} };
      const totalC = cVotes.total || 0;
      const computedParties = (baseItem.parties || []).map((party) => {
        const pVotes = cVotes.parties?.[party.id] || 0;
        const pShare = totalC > 0 ? Math.round((pVotes / totalC) * 1000) / 10 : 0;
        return {
          ...party,
          votes: pVotes,
          voteShare: pShare,
          trend: pVotes > 0 ? `+${pVotes} Votes` : '0 Votes'
        };
      }).sort((a, b) => b.votes - a.votes);

      const firstP = computedParties[0];
      const secondP = computedParties[1];
      const marginText = totalC === 0
        ? '0 Votes • Waiting for first ballot'
        : firstP?.votes === secondP?.votes
          ? `Tied (${firstP?.votes || 0} Votes each)`
          : `+${Math.round(((firstP?.voteShare || 0) - (secondP?.voteShare || 0)) * 10) / 10}% (${(firstP?.votes || 0) - (secondP?.votes || 0)} Votes Lead)`;

      enrichedMap[baseItem.id] = {
        ...baseItem,
        totalVotes: totalC,
        leadingParty: totalC === 0 ? 'Awaiting First Vote' : (firstP?.name || 'N/A'),
        leadingCandidate: totalC === 0 ? 'No votes cast yet' : (firstP?.candidate || ''),
        margin: marginText,
        parties: computedParties
      };
    });
    return enrichedMap;
  }, [dbConstituencies, liveConstituencyVotes]);

  const adminConstituencyIndex = useMemo(
    () => new ClientConstituencyIndex(Object.values(ALL_CONSTITUENCIES_COMPUTED)),
    [ALL_CONSTITUENCIES_COMPUTED]
  );

  const activeConstituency =
    ALL_CONSTITUENCIES_COMPUTED[selectedConstituencyKey] ||
    ALL_CONSTITUENCIES_COMPUTED.visakhapatnam ||
    ALL_CONSTITUENCIES_COMPUTED.mahabubnagar ||
    Object.values(ALL_CONSTITUENCIES_COMPUTED)[0];

  const openEditConstituencyOptions = (constituencyObj) => {
    const src = constituencyObj.rawOptions?.length
      ? constituencyObj.rawOptions
      : (constituencyObj.parties || []).map((p, idx) => ({
          id: p.id,
          name: p.name,
          teluguName: p.telugu || p.teluguName || '',
          candidate: p.candidate || '',
          symbol: p.symbol || '🗳️',
          color: p.color || '#F59E0B',
          isKutami: Boolean(p.isKutami),
          active: p.active !== false,
          displayOrder: idx
        }));
    setEditingConstituency(constituencyObj);
    setDraftConstOptions(src.map((o) => ({ ...o })));
  };

  const handleSaveConstituencyOptions = async (e) => {
    e.preventDefault();
    if (!editingConstituency) return;
    const cleaned = draftConstOptions
      .map((o, idx) => ({
        id: (o.id || o.name).toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/(^_|_$)/g, '') || `opt_${idx}`,
        name: String(o.name || '').trim(),
        teluguName: String(o.teluguName || '').trim(),
        candidate: String(o.candidate || '').trim(),
        symbol: String(o.symbol || '🗳️').trim(),
        color: String(o.color || '#F59E0B').trim(),
        isKutami: Boolean(o.isKutami),
        active: o.active !== false,
        displayOrder: idx
      }))
      .filter((o) => o.name.length > 0);

    if (cleaned.length < 2) {
      showToast('⚠️ Please configure at least 2 voting options.');
      return;
    }

    setIsSavingConstOptions(true);
    try {
      await constituencyService.updateOptions(editingConstituency.id, cleaned);
      await loadAdminBackendData();
      window.dispatchEvent(new CustomEvent('now9_constituencies_updated', { detail: { constituencyKey: editingConstituency.id } }));
      setEditingConstituency(null);
      showToast(`✅ Voting options saved for ${editingConstituency.name}`);
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to save constituency options'}`);
    } finally {
      setIsSavingConstOptions(false);
    }
  };

  const handleCastVoterChoice = (partyName, candidateName, partyId, optIdx = 0) => {
    const constName = activeConstituency.name;
    const locality = activeConstituency.locality?.split(',')[0] || 'Yenugonda';
    recordLiveBallot({
      party: { name: partyName, candidate: candidateName, id: partyId },
      location: { assembly: constName, locality: locality, state: activeConstituency.state },
      answers: { 0: optIdx, 1: 0, 2: 0, 3: 0, 4: 0 }
    });
    showToast(`⚡ Voted ${partyName} in ${constName}! Check Sections 1, 2, 3, 4 below.`);
  };

  // Dynamic Survey Questions List (persisted in localStorage)
  const [surveyQuestionsList, setSurveyQuestionsList] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('now9_custom_questions_v1');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch (e) {}
    }
    return SURVEY_QUESTIONS || [];
  });

  const [isAddQuestionModalOpen, setIsAddQuestionModalOpen] = useState(false);
  const [newQuestionCategory, setNewQuestionCategory] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionOptions, setNewQuestionOptions] = useState([
    'చాలా బాగుంది (Very Good)',
    'మెరుగుపడాలి (Needs Improvement)',
    'అసంతృప్తికరం (Poor)',
    'స్పందించలేదు (No Opinion)'
  ]);

  const handleAddNewQuestion = (e) => {
    e.preventDefault();
    if (!newQuestionText.trim()) {
      showToast('⚠️ Please enter the question text.');
      return;
    }
    const validOptions = newQuestionOptions.filter(opt => opt.trim().length > 0);
    if (validOptions.length < 2) {
      showToast('⚠️ Please provide at least 2 voting options for the question.');
      return;
    }

    const nextStep = surveyQuestionsList.length + 1;
    const newQ = {
      step: nextStep,
      id: `q${nextStep}_${Date.now()}`,
      headerLabel: `${nextStep} of ${nextStep}`,
      category: newQuestionCategory.trim() || `Priority #${nextStep}: స్థానిక సమస్యలు (Civic Issue)`,
      question: newQuestionText.trim(),
      options: validOptions,
      defaultSelected: 0,
      isCustom: true
    };

    const nextList = [...surveyQuestionsList, newQ];
    setSurveyQuestionsList(nextList);
    try {
      localStorage.setItem('now9_custom_questions_v1', JSON.stringify(nextList));
      window.dispatchEvent(new CustomEvent('now9_questions_updated', { detail: nextList }));
    } catch (err) {}

    if (pulseSurveyId) {
      surveyService
        .addQuestion(pulseSurveyId, {
          questionId: newQ.id,
          category: newQ.category,
          questionText: newQ.question,
          questionType: 'SINGLE_CHOICE',
          isCustom: true,
          options: validOptions.map((text, idx) => ({ optionId: `${newQ.id}_o${idx}`, text, displayOrder: idx }))
        })
        .catch((err) => console.warn('[Admin] Failed to save question to DB:', err.message));
    }

    setIsAddQuestionModalOpen(false);
    setNewQuestionText('');
    setNewQuestionCategory('');
    setNewQuestionOptions([
      'చాలా బాగుంది (Very Good)',
      'మెరుగుపడాలి (Needs Improvement)',
      'అసంతృప్తికరం (Poor)',
      'స్పందించలేదు (No Opinion)'
    ]);
    showToast(`✅ Question #${nextStep} published live to Citizen Survey!`);
  };

  const handleDeleteQuestion = (qId) => {
    const nextList = surveyQuestionsList.filter(q => q.id !== qId).map((q, idx) => ({
      ...q,
      step: idx + 1,
      headerLabel: `${idx + 1} of ${surveyQuestionsList.length - 1}`
    }));
    setSurveyQuestionsList(nextList);
    try {
      localStorage.setItem('now9_custom_questions_v1', JSON.stringify(nextList));
      window.dispatchEvent(new CustomEvent('now9_questions_updated', { detail: nextList }));
    } catch (err) {}
    if (pulseSurveyId) {
      surveyService.deleteQuestion(pulseSurveyId, qId).catch(() => {});
    }
    showToast('🗑️ Custom question removed from survey.');
  };

  // Real-Time Question Analytics computed from dynamic list
  const QUESTION_ANALYTICS = surveyQuestionsList.map((q, qIdx) => {
    const qVotes = liveQuestionVotes[qIdx] || {};
    const totalQVotes = Object.values(qVotes).reduce((sum, v) => sum + v, 0);
    const optionsWithVotes = q.options.map((opt, optIdx) => {
      const votes = qVotes[optIdx] || 0;
      const percent = totalQVotes > 0 ? Math.round((votes / totalQVotes) * 1000) / 10 : 0;
      return {
        label: opt,
        votes: votes,
        percent: percent,
        color: ['#0284C7', '#EAB308', '#10B981', '#8B5CF6'][optIdx % 4]
      };
    });
    return {
      id: q.id || `q${qIdx + 1}`,
      step: qIdx + 1,
      category: q.category || `Priority #${qIdx + 1}`,
      title: q.question,
      totalSample: totalQVotes,
      options: optionsWithVotes,
      isCustom: !!q.isCustom
    };
  });

  // Boss of House (Bigg Boss Style Season Engine)
  const [bossState, setBossState] = useState(() => getBossFullState());
  const bossContestants = bossState.contestants || [];
  const bossTasks = bossState.tasks || [];
  const bossVideos = bossState.videos || [];
  const bossWinner = bossState.winner || null;

  const [newHousemateName, setNewHousemateName] = useState('');
  const [newHousemateTelugu, setNewHousemateTelugu] = useState('');
  const [newHousemateRole, setNewHousemateRole] = useState('Actress / Actor');
  const [newHousemateStatus, setNewHousemateStatus] = useState('Nominated');
  const [newHousemateAvatar, setNewHousemateAvatar] = useState('🌟');
  const [newHousemateImage, setNewHousemateImage] = useState('');
  const [newHousemateBio, setNewHousemateBio] = useState('');

  // Boss Tasks Builder State
  const [newBossTaskTitle, setNewBossTaskTitle] = useState('');
  const [newBossTaskDesc, setNewBossTaskDesc] = useState('');
  const [newBossTaskType, setNewBossTaskType] = useState('CAPTAINCY');
  const [newBossTaskPoints, setNewBossTaskPoints] = useState(25);
  const [newBossTaskImmunity, setNewBossTaskImmunity] = useState(false);
  const [newBossTaskCaptaincy, setNewBossTaskCaptaincy] = useState(true);
  const [taskWinnerSelection, setTaskWinnerSelection] = useState({});

  // Boss Video Stream Publisher State
  const [newBossVidTitle, setNewBossVidTitle] = useState('');
  const [newBossVidType, setNewBossVidType] = useState('EPISODE');
  const [newBossVidUrl, setNewBossVidUrl] = useState('');
  const [newBossVidLive, setNewBossVidLive] = useState(false);
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);

  // Admin Video Catalog Publisher State
  const [newAdminVidTitle, setNewAdminVidTitle] = useState('');
  const [newAdminVidCategory, setNewAdminVidCategory] = useState('Public');
  const [newAdminVidUrl, setNewAdminVidUrl] = useState('');
  const [newAdminVidCaption, setNewAdminVidCaption] = useState('');

  useEffect(() => {
    const unsub = subscribeBossState((nextState) => {
      setBossState(nextState);
    });
    return unsub;
  }, []);

  const uploadAdminAsset = async (file, folder, resourceType, onSuccess) => {
    if (!file) return;
    setIsUploadingAsset(true);
    try {
      const uploaded = await mediaService.uploadFile(file, {
        folder,
        resourceType,
        visibility: 'PUBLIC'
      });
      const url = uploaded?.url || uploaded?.objectKey || '';
      if (url) {
        onSuccess(url);
        showToast('✅ Media uploaded to AWS S3!');
      }
    } catch (err) {
      showToast(`⚠️ Upload failed: ${err.message || 'Check S3 config'}`);
    } finally {
      setIsUploadingAsset(false);
    }
  };

  const handleAddHousemate = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newHousemateName.trim()) {
      showToast('⚠️ Please enter the housemate name.');
      return;
    }
    const created = addHousemate({
      name: newHousemateName.trim(),
      teluguName: newHousemateTelugu.trim() || newHousemateName.trim(),
      role: newHousemateRole.trim() || 'Housemate',
      status: newHousemateStatus,
      avatar: newHousemateAvatar,
      imageUrl: newHousemateImage.trim(),
      bio: newHousemateBio.trim()
    });
    if (created) {
      setNewHousemateName('');
      setNewHousemateTelugu('');
      setNewHousemateImage('');
      setNewHousemateBio('');
      showToast(`✅ Contestant "${created.name}" added to Boss of House!`);
    }
  };

  const handleToggleHousemateStatus = (id, currentStatus) => {
    const order = ['Nominated', 'Danger Zone', 'Safe', 'Captain'];
    const idx = order.indexOf(currentStatus);
    const nextStatus = order[(idx + 1) % order.length];
    updateHousemate(id, { status: nextStatus });
    showToast(`Status updated to "${nextStatus}"`);
  };

  const handleDeleteHousemate = (id, name) => {
    deleteHousemate(id);
    showToast(`🗑️ Removed ${name} from housemates.`);
  };

  const handleResetHousemateTally = () => {
    resetHousemateVotes();
    showToast('🔄 Elimination votes reset to 0 for the new voting week!');
  };

  const handleCreateBossTask = async (e) => {
    e.preventDefault();
    if (!newBossTaskTitle.trim()) {
      showToast('⚠️ Please enter a task title.');
      return;
    }
    try {
      await publicService.createBossTask({
        title: newBossTaskTitle.trim(),
        description: newBossTaskDesc.trim(),
        taskType: newBossTaskType,
        pointsReward: Number(newBossTaskPoints) || 25,
        grantsImmunity: newBossTaskImmunity,
        grantsCaptaincy: newBossTaskCaptaincy
      });
      setNewBossTaskTitle('');
      setNewBossTaskDesc('');
      await syncBossFromServer();
      showToast('🏆 House Task created and live on Boss of House!');
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to create task'}`);
    }
  };

  const handleCompleteBossTask = async (taskId) => {
    const winnerId = taskWinnerSelection[taskId] || bossContestants.find((c) => c.status !== 'Eliminated')?.id;
    if (!winnerId) {
      showToast('⚠️ Select a winning contestant first.');
      return;
    }
    try {
      await publicService.completeBossTask(taskId, winnerId);
      await syncBossFromServer();
      showToast('🎉 Task completed & performance points awarded!');
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to complete task'}`);
    }
  };

  const handleDeleteBossTask = async (taskId) => {
    try {
      await publicService.deleteBossTask(taskId);
      await syncBossFromServer();
      showToast('🗑️ Task removed.');
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  };

  const handlePublishBossVideo = async (e) => {
    e.preventDefault();
    if (!newBossVidTitle.trim() || !newBossVidUrl.trim()) {
      showToast('⚠️ Please enter video title and stream/video URL.');
      return;
    }
    try {
      const url = newBossVidUrl.trim();
      await publicService.createBossVideo({
        title: newBossVidTitle.trim(),
        videoType: newBossVidType,
        videoUrl: url,
        thumbnailUrl: getYouTubeThumbnailUrl(url) || '/assets/news_debate_studio.jpg',
        isLive: newBossVidLive
      });
      setNewBossVidTitle('');
      setNewBossVidUrl('');
      setNewBossVidLive(false);
      await syncBossFromServer();
      showToast('📺 Boss of House video published to citizen Highlights!');
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to publish Boss video'}`);
    }
  };

  const handleEliminateContestant = async (contestantId = undefined) => {
    try {
      const res = await publicService.eliminateBossContestant({ contestantId });
      await syncBossFromServer();
      showToast(`🚪 ${res?.message || 'Contestant eliminated based on votes & performance'}`);
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to run elimination'}`);
    }
  };

  const handleCrownWinner = async (contestantId = undefined) => {
    try {
      const res = await publicService.crownBossWinner({
        contestantId,
        title: 'Boss of House Champion 2026'
      });
      await syncBossFromServer();
      showToast(res?.message || '👑 Boss of House Winner Crowned!');
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to crown winner'}`);
    }
  };

  const handlePublishAdminVideo = async (e) => {
    e.preventDefault();
    if (!newAdminVidTitle.trim() || !newAdminVidUrl.trim()) {
      showToast('⚠️ Please provide a video title and upload/paste a video URL.');
      return;
    }
    try {
      const url = newAdminVidUrl.trim();
      await publicService.createVideo({
        title: newAdminVidTitle.trim(),
        caption: newAdminVidCaption.trim() || newAdminVidTitle.trim(),
        category: newAdminVidCategory,
        videoUrl: url,
        thumbnailUrl: getYouTubeThumbnailUrl(url) || '/assets/news_debate_studio.jpg'
      });
      setNewAdminVidTitle('');
      setNewAdminVidUrl('');
      setNewAdminVidCaption('');
      invalidateApiGetCache('/videos');
      const freshVids = await syncCommonTalksFromServer();
      if (Array.isArray(freshVids)) setCommonTalksVideos(freshVids);
      await loadAdminBackendData();
      showToast('🎬 Video published! Live on Citizen Shorts & Common Talks.');
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to publish video'}`);
    }
  };

// Real-time auditStream managed via voteStore

  // Live News Management (Connected to News Store)
  const [newsFeed, setNewsFeed] = useState(() => getPublishedNews());
  const [newNewsTitle, setNewNewsTitle] = useState('');
  const [newNewsContent, setNewNewsContent] = useState('');
  const [newNewsImg, setNewNewsImg] = useState('');
  const [newNewsCategory, setNewNewsCategory] = useState('Mahabubnagar');
  const [isAddNewsQuickModalOpen, setIsAddNewsQuickModalOpen] = useState(false);
  const [quickNewsTitle, setQuickNewsTitle] = useState('');
  const [quickNewsContent, setQuickNewsContent] = useState('');
  const [quickNewsImg, setQuickNewsImg] = useState('');
  const [quickNewsCategory, setQuickNewsCategory] = useState('Almasguda');
  const [editingNewsItem, setEditingNewsItem] = useState(null);

  const handleSaveEditedNews = async (e) => {
    e.preventDefault();
    if (!editingNewsItem?.id || !editingNewsItem.title?.trim()) return;
    await updateNewsItem(editingNewsItem.id, {
      title: editingNewsItem.title.trim(),
      category: editingNewsItem.category || 'Telangana',
      summary: editingNewsItem.summary || '',
      content: editingNewsItem.content || '',
      img: editingNewsItem.img || ''
    });
    setNewsFeed(getPublishedNews());
    setEditingNewsItem(null);
    showToast('✅ News article updated & synced live!');
  };

  const handleQuickNewsSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!quickNewsTitle.trim()) {
      showToast('⚠️ Please enter a news headline.');
      return;
    }
    const published = publishNewsItem({
      title: quickNewsTitle.trim(),
      content: quickNewsContent.trim(),
      img: quickNewsImg.trim(),
      category: quickNewsCategory.trim() || 'Almasguda'
    });
    if (published) {
      setNewsFeed(getPublishedNews());
      setQuickNewsTitle('');
      setQuickNewsContent('');
      setQuickNewsImg('');
      setIsAddNewsQuickModalOpen(false);
      showToast('📰 Breaking News Alert published live to Citizen App!');
    }
  };

  useEffect(() => {
    const unsub = subscribeNews((updatedList) => {
      setNewsFeed(updatedList);
    });
    return unsub;
  }, []);

  const handleAddNews = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newNewsTitle.trim()) {
      showToast('⚠️ Please enter a news headline to publish live.');
      return;
    }
    const published = publishNewsItem({
      title: newNewsTitle.trim(),
      content: newNewsContent.trim(),
      img: newNewsImg.trim(),
      category: newNewsCategory
    });
    if (published) {
      setNewsFeed(getPublishedNews());
      setNewNewsTitle('');
      setNewNewsContent('');
      setNewNewsImg('');
      showToast('📰 Breaking News Alert published live! Now visible on Citizen Mobile App.');
    }
  };

  const handleCreateAdminPoll = async (e) => {
    e.preventDefault();
    const cleanedTitle = newPollTitle.trim();
    const cleanedOptions = newPollOptions
      .map((o, idx) => ({
        optionId: `opt_${Date.now()}_${idx}`,
        label: o.label.trim(),
        teluguLabel: o.teluguLabel.trim() || undefined,
        displayOrder: idx
      }))
      .filter((o) => o.label.length > 0);

    if (cleanedTitle.length < 3) {
      showToast('⚠️ Poll title must be at least 3 characters.');
      return;
    }
    if (cleanedOptions.length < 2) {
      showToast('⚠️ Please add at least 2 poll options.');
      return;
    }

    setIsSubmittingPoll(true);
    try {
      const created = await pollService.create({
        title: cleanedTitle,
        description: newPollDescription.trim() || undefined,
        constituencyKey: newPollConstituency || undefined,
        options: cleanedOptions,
        visibility: 'PUBLIC',
        allowAnonymous: true,
        allowMultipleSelections: false,
        resultVisibility: newPollResultVisibility,
        featured: true
      });
      const createdPoll = created?.data;
      if (createdPoll?._id && newPollPublishNow) {
        await pollService.publish(createdPoll._id);
      }
      setNewPollTitle('');
      setNewPollDescription('');
      setNewPollConstituency('');
      setNewPollOptions([
        { label: '', teluguLabel: '' },
        { label: '', teluguLabel: '' }
      ]);
      setIsCreatePollOpen(false);
      await loadAdminBackendData();
      window.dispatchEvent(new CustomEvent('now9_polls_updated'));
      showToast(newPollPublishNow ? '✅ Poll created & published live to citizens!' : '📝 Poll saved as draft.');
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to create poll'}`);
    } finally {
      setIsSubmittingPoll(false);
    }
  };

  const handlePollLifecycle = async (pollId, action) => {
    try {
      await pollService[action](pollId);
      await loadAdminBackendData();
      window.dispatchEvent(new CustomEvent('now9_polls_updated'));
      showToast(`✅ Poll ${action} action completed`);
    } catch (err) {
      showToast(`⚠️ ${err.message || `Failed to ${action} poll`}`);
    }
  };

  const handleDeleteAdminPoll = async (pollId) => {
    try {
      await pollService.remove(pollId);
      if (selectedPollAnalytics?.poll?._id === pollId) setSelectedPollAnalytics(null);
      await loadAdminBackendData();
      window.dispatchEvent(new CustomEvent('now9_polls_updated'));
      showToast('🗑️ Poll removed');
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to delete poll'}`);
    }
  };

  const handleInspectPollAnalytics = async (pollId) => {
    try {
      const res = await pollService.getAnalytics(pollId);
      setSelectedPollAnalytics(res?.data || null);
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to load poll analytics'}`);
    }
  };

  const handleExportCSV = async () => {
    try {
      const response = await adminService.exportReport('csv', 'ballots');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Now9_Election_Standings_Report_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      showToast('📥 Official MongoDB CSV Report downloaded successfully');
    } catch {
      showToast('⚠️ Unable to export report from server');
    }
  };

  // DSA Trie + Inverted Index Constituency Search (O(|prefix| + k) lookup)
  const filteredConstituenciesList = useMemo(
    () => adminConstituencyIndex.search({ query: searchQuery, regionFilter }),
    [adminConstituencyIndex, searchQuery, regionFilter]
  );

  if (!adminUser) {
    return (
      <div className="w-full min-h-screen bg-[#070709] text-white flex items-center justify-center p-4 font-sans">
        <div className="w-full max-w-md rounded-3xl bg-[#111218] border border-amber-500/40 p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-full bg-amber-500/15 border-2 border-[#F5C754] flex items-center justify-center text-[#F5C754] mx-auto">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-black text-white">NOW 9 Admin Command Center</h1>
            <p className="text-xs text-gray-400">
              Sign in with your administrator credentials to access protected analytics and platform controls.
            </p>
          </div>

          {adminLoginError && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold">
              {adminLoginError}
            </div>
          )}

          <form onSubmit={handleAdminAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-300 mb-1">Admin Email</label>
              <input
                type="email"
                autoComplete="off"
                value={adminLoginEmail}
                onChange={(e) => setAdminLoginEmail(e.target.value)}
                placeholder="Enter admin email"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#181922] border border-[#2A2C3B] text-sm text-white focus:outline-none focus:border-amber-400"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-300 mb-1">Password</label>
              <input
                type="password"
                autoComplete="new-password"
                value={adminLoginPassword}
                onChange={(e) => setAdminLoginPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#181922] border border-[#2A2C3B] text-sm text-white focus:outline-none focus:border-amber-400"
                required
              />
            </div>
            <button
              type="submit"
              disabled={isAdminLoggingIn}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#F8CD55] via-[#E3A336] to-[#C58319] text-black font-extrabold text-sm shadow-lg shadow-amber-500/20 hover:brightness-110 transition cursor-pointer disabled:opacity-60"
            >
              {isAdminLoggingIn ? 'Authenticating...' : 'Sign In to Admin Panel'}
            </button>
          </form>

          <button
            type="button"
            onClick={onSwitchToMobile || onClose}
            className="w-full py-2.5 rounded-xl bg-[#181922] border border-[#2A2C3B] text-gray-300 hover:text-white text-xs font-bold cursor-pointer"
          >
            ← Back to Citizen Mobile App
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[#F4F5F8] text-[#1E2024] flex flex-col lg:flex-row font-sans select-none antialiased">
      {/* Toast Alert */}
      {toastMsg && (
        <div className="fixed top-4 right-6 z-50 bg-[#1A160E] border-2 border-amber-400 text-amber-300 px-4 py-2.5 rounded-2xl text-xs font-bold shadow-2xl animate-fadeIn flex items-center gap-2.5 backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Mobile Slide-Out Drawer Overlay */}
      {isMobileMenuOpen && (
        <div 
          onClick={() => setIsMobileMenuOpen(false)}
          className="lg:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-xs"
        />
      )}

      {/* Left Sidebar Navigation (Matching Mockup: Dark Background, Golden Landmark Logo, Vertical Yellow Active Pill) */}
      <aside className={`
        fixed lg:sticky top-0 left-0 h-screen w-64 bg-[#131417] text-white flex flex-col justify-between shrink-0 p-4 border-r border-[#202227] z-50 transition-transform duration-300
        ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div>
          {/* Top Circular Logo & Admin Header */}
          <div className="flex flex-col items-center justify-center pt-2 pb-5 border-b border-[#202227]/80 text-center relative">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="lg:hidden absolute top-1 right-1 text-gray-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="w-14 h-14 rounded-full bg-[#1C1E24] border-2 border-[#F5C754] flex items-center justify-center text-[#F5C754] shadow-lg shadow-amber-500/10 mb-2.5">
              <Landmark className="w-7 h-7" />
            </div>
            <h2 className="text-base font-black text-white tracking-wide">
              {activeConstituency?.locality?.split(',')[0] || 'Almasguda'}
            </h2>
            <p className="text-[11px] text-gray-400 font-medium">Admin</p>
          </div>

          {/* Navigation Items (Vertical Stack) */}
          <nav className="space-y-1.5 my-5">
            {[
              { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
              { id: 'live-broadcast', label: 'Live Broadcast', icon: Radio },
              { id: 'news', label: 'Manage News', icon: Newspaper },
              { id: 'live-debates', label: 'Manage Videos', icon: Play },
              { id: 'surveys', label: 'Manage Polls', icon: BarChart3 },
              { id: 'customer-tasks', label: 'Manage Users', icon: Users },
              { id: 'constituencies', label: 'View Reports', icon: TrendingUp },
              { id: 'boss-house', label: 'Boss of House', icon: Eye },
              { id: 'settings', label: 'Settings', icon: Settings },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                    isActive
                      ? 'bg-[#F9C942] text-black font-extrabold shadow-sm'
                      : 'text-gray-400 hover:text-white hover:bg-[#1C1E24]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${
                      isActive 
                        ? 'text-black stroke-[2.5]' 
                        : tab.id === 'live-broadcast' 
                          ? (activeBroadcast?.isLive ? 'text-red-500 animate-pulse' : 'text-red-400') 
                          : 'text-gray-400'
                    }`} />
                    <span className="truncate">{tab.label}</span>
                  </div>

                  {tab.id === 'live-broadcast' && (
                    <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase flex items-center gap-1 ${
                      activeBroadcast?.isLive 
                        ? (isActive ? 'bg-black text-red-500' : 'bg-red-600 text-white animate-pulse shadow-sm shadow-red-500/50') 
                        : (isActive ? 'bg-black/20 text-black' : 'bg-[#252732] text-gray-400')
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${activeBroadcast?.isLive ? 'bg-red-500 animate-ping' : 'bg-gray-400'}`} />
                      <span>{activeBroadcast?.isLive ? 'LIVE' : 'OFF'}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Logout Button */}
        <div className="pt-4 border-t border-[#202227]/80">
          <button
            type="button"
            onClick={async () => {
              await authService.logout();
              setAdminUser(null);
              if (onSwitchToMobile) onSwitchToMobile();
              else if (onClose) onClose();
            }}
            className="w-full py-3 px-4 rounded-xl text-gray-400 hover:text-red-400 hover:bg-[#1C1E24] text-xs font-bold transition-all flex items-center gap-3 cursor-pointer"
            title="Sign out of Admin"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Right Canvas Container (Clean Light Theme #F4F5F8) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen bg-[#F4F5F8]">
        {/* Canvas Top Command Bar */}
        <header className="h-16 bg-white/95 backdrop-blur-md border-b border-gray-200/80 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 sticky top-0 z-20 shadow-2xs">
          {/* Left: Mobile Menu Toggle & 24/7 Live Ingestion Badge */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 transition cursor-pointer"
              title="Toggle Menu"
            >
              {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <span className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0" />
              <span>24/7 Live Ingestion Online</span>
            </span>
          </div>

          {/* Right: Controls & Mockup-matched Profile Pill */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Embargo Control */}
            <button
              type="button"
              onClick={() => {
                const next = !isEmbargoActive;
                setIsEmbargoActive(next);
                adminService.updateSettings({ resultsEmbargoActive: next }).catch(() => {});
                showToast(next ? '🔒 Results Embargo: LOCKED' : '⚠️ Results Embargo: OPEN');
              }}
              className={`hidden md:flex px-3 py-1.5 rounded-xl border text-xs font-bold items-center gap-1.5 transition cursor-pointer shadow-2xs ${
                isEmbargoActive
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
              }`}
              title="Toggle Public Results Visibility"
            >
              {isEmbargoActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{isEmbargoActive ? 'Results Embargo: LOCKED' : 'Results Embargo: OPEN'}</span>
            </button>

            {/* Export CSV Report */}
            <button
              type="button"
              onClick={handleExportCSV}
              className="hidden sm:flex px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 border border-gray-200 text-gray-700 text-xs font-bold items-center gap-1.5 transition cursor-pointer"
              title="Download CSV Electoral Report"
            >
              <Download className="w-3.5 h-3.5 text-gray-600" />
              <span>Export CSV</span>
            </button>

            {/* Switch to Citizen Mobile View */}
            <button
              type="button"
              onClick={onSwitchToMobile || onClose}
              className="px-3 py-1.5 rounded-xl bg-[#F9C942] hover:bg-[#F5C754] text-black font-extrabold text-xs flex items-center gap-1.5 transition shadow-2xs cursor-pointer"
              title="Return to Citizen Mobile App"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open Mobile App</span>
              <span className="sm:hidden">App</span>
            </button>

            {/* Admin Profile Pill matching mockup */}
            <div className="flex items-center gap-2 pl-2 sm:pl-3 border-l border-gray-200">
              <img
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"
                alt="Admin Avatar"
                className="w-8 h-8 rounded-full object-cover ring-2 ring-gray-200 shadow-2xs"
              />
              <span className="text-xs font-extrabold text-gray-800 hidden sm:inline">Admin</span>
              <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
            </div>
          </div>
        </header>

        {/* Content Body Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6 w-full min-w-0">

          {/* VIEW 1: DASHBOARD OVERVIEW (Exact Reference Mockup Design) */}
          {activeTab === 'overview' && (
            <div className="space-y-6 animate-fadeIn">
              
              {/* Header Title Matching Mockup: "Dashboard • Welcome back, Admin!" */}
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
                  Dashboard
                </h1>
                <p className="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
                  Welcome back, Admin!
                </p>
              </div>

              {/* 4 Pure White Metric KPI Cards (Yellow Play, Blue News, Green Users, Purple Polls) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                {/* 1. Total Videos */}
                <button
                  type="button"
                  onClick={() => setActiveTab('live-debates')}
                  className="text-left bg-white rounded-2xl p-5 border border-gray-100 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-amber-300 transition cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-[#FEF4D6] flex items-center justify-center text-[#E5A817] shadow-xs mb-3">
                    <Play className="w-5 h-5 fill-current" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-gray-500 block">Total Videos</span>
                    <span className="text-2xl sm:text-3xl font-black text-gray-900 mt-0.5 block font-mono">
                      {dashboardKpis ? dashboardKpis.totalVideos + dashboardKpis.totalBroadcasts : recordedSessions.length + (activeBroadcast?.isLive ? 1 : 0)}
                    </span>
                  </div>
                </button>

                {/* 2. Total News */}
                <button
                  type="button"
                  onClick={() => setActiveTab('news')}
                  className="text-left bg-white rounded-2xl p-5 border border-gray-100 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-blue-300 transition cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-[#EBF3FE] flex items-center justify-center text-[#2563EB] shadow-xs mb-3">
                    <Newspaper className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-gray-500 block">Total News</span>
                    <span className="text-2xl sm:text-3xl font-black text-gray-900 mt-0.5 block font-mono">
                      {dashboardKpis ? dashboardKpis.totalNews : newsFeed.length}
                    </span>
                  </div>
                </button>

                {/* 3. Total Users */}
                <button
                  type="button"
                  onClick={() => setActiveTab('customer-tasks')}
                  className="text-left bg-white rounded-2xl p-5 border border-gray-100 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-emerald-300 transition cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-[#E8F8EE] flex items-center justify-center text-[#10B981] shadow-xs mb-3">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-gray-500 block">Total Users</span>
                    <span className="text-2xl sm:text-3xl font-black text-gray-900 mt-0.5 block font-mono">
                      {dashboardKpis ? dashboardKpis.totalUsers.toLocaleString() : adminUsersList.length.toLocaleString()}
                    </span>
                  </div>
                </button>

                {/* 4. Total Polls & Votes */}
                <button
                  type="button"
                  onClick={() => setActiveTab('surveys')}
                  className="text-left bg-white rounded-2xl p-5 border border-gray-100 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-purple-300 transition cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-[#F3ECFF] flex items-center justify-center text-[#8B5CF6] shadow-xs mb-3">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-gray-500 block">Polls & Surveys</span>
                    <span className="text-2xl sm:text-3xl font-black text-gray-900 mt-0.5 block font-mono">
                      {(adminPollsList.length || dashboardKpis?.totalPolls || 0) + (dashboardKpis?.totalSurveys || 1)}
                    </span>
                    <span className="text-[11px] text-purple-600 font-bold mt-1 block">
                      {(dashboardKpis?.totalVotes || totalVotesCount).toLocaleString()} total votes
                    </span>
                  </div>
                </button>
              </div>

              {/* Lower 2-Column Section: Recent Activity (8 cols) & Quick Actions (4 cols) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                
                {/* LEFT (8 cols): Recent Activity with "View All →" */}
                <div className="lg:col-span-8 bg-white rounded-2xl p-5 sm:p-6 border border-gray-100 shadow-xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-gray-800" />
                      <h2 className="text-base font-extrabold text-gray-900">Recent Activity</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('customer-tasks')}
                      className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>View All</span>
                      <span>→</span>
                    </button>
                  </div>

                  {/* Live Recent Activity Feed from MongoDB */}
                  <div className="space-y-2.5">
                    {customerActivities.length > 0 ? (
                      customerActivities.slice(0, 5).map((act) => (
                        <div key={act.id} className="p-2.5 rounded-xl hover:bg-gray-50 transition flex items-center justify-between gap-3 border border-gray-100/80">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-lg shrink-0">
                              {act.icon || '⚡'}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                                {act.title}
                              </h3>
                              <span className="text-[11px] text-gray-500 block mt-0.5 truncate">
                                {act.detail || act.location}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-xs text-gray-400 font-medium whitespace-nowrap hidden sm:inline">
                              {act.time || 'Live'}
                            </span>
                            <span className="px-2.5 py-1 rounded-full bg-[#E8F8EE] text-[#059669] text-[11px] font-bold">
                              {act.badgeText || act.type}
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-6 text-center rounded-xl bg-gray-50 border border-dashed border-gray-200 text-xs text-gray-500">
                        No citizen activity recorded yet. Citizen votes, poll submissions, and news reads will appear here in real time.
                      </div>
                    )}
                  </div>
                </div>

                {/* RIGHT (4 cols): Quick Actions */}
                <div className="lg:col-span-4 bg-white rounded-2xl p-5 sm:p-6 border border-gray-100 shadow-xs flex flex-col justify-between space-y-4">
                  <div className="flex items-center gap-2 pb-3 border-b border-gray-100">
                    <Sparkles className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <h2 className="text-base font-extrabold text-gray-900">Quick Actions</h2>
                  </div>

                  <div className="space-y-2.5 flex-1 flex flex-col justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatePollOpen(true);
                        setActiveTab('surveys');
                      }}
                      className="w-full py-3 px-4 rounded-xl bg-[#F9C942] hover:bg-[#F5C754] text-black font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition shadow-xs cursor-pointer"
                    >
                      <BarChart3 className="w-4 h-4" />
                      <span>Create & Publish Poll</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddNewsQuickModalOpen(true)}
                      className="w-full py-3 px-4 rounded-xl bg-[#18191E] text-white hover:bg-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition shadow-xs cursor-pointer"
                    >
                      <Newspaper className="w-4 h-4" />
                      <span>Add News</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('live-broadcast')}
                      className="w-full py-3 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Radio className="w-4 h-4" />
                      <span>Live Broadcast Studio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('constituencies')}
                      className="w-full py-3 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <TrendingUp className="w-4 h-4" />
                      <span>View Constituency Reports</span>
                    </button>
                  </div>
                </div>

              </div>

              {/* Clean Live Constituency Standings Card: ALL 8 PARTIES WITH KUTAMI TAGS */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 border border-gray-100 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base sm:text-lg font-black text-gray-900">
                        {activeConstituency.name}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-mono font-bold">
                        {activeConstituency.code}
                      </span>
                      <span className="text-xs text-gray-500 font-medium">
                        • {activeConstituency.locality}, {activeConstituency.state}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 font-telugu mt-0.5">
                      {activeConstituency.teluguName}
                    </p>
                  </div>

                  {/* Filter & Selectors */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Region Filter */}
                    <div className="flex items-center bg-gray-100 p-0.5 rounded-xl text-xs font-bold">
                      {['All', 'Telangana', 'Andhra Pradesh'].map((reg) => (
                        <button
                          key={reg}
                          type="button"
                          onClick={() => setRegionFilter(reg)}
                          className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                            regionFilter === reg ? 'bg-white text-gray-900 shadow-xs font-extrabold' : 'text-gray-500 hover:text-gray-900'
                          }`}
                        >
                          {reg === 'Andhra Pradesh' ? 'AP' : reg}
                        </button>
                      ))}
                    </div>

                    {/* Constituency Selector */}
                    <select
                      value={selectedConstituencyKey}
                      onChange={(e) => setSelectedConstituencyKey(e.target.value)}
                      className="bg-gray-100 border border-gray-200 text-gray-900 text-xs font-bold rounded-xl px-2.5 py-1.5 outline-none cursor-pointer"
                    >
                      {filteredConstituenciesList.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>

                    {/* Admin: Set Constituency Voting Options */}
                    <button
                      type="button"
                      onClick={() => openEditConstituencyOptions(activeConstituency)}
                      className="px-3 py-1.5 rounded-xl bg-[#131417] hover:bg-black text-amber-300 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                      title="Configure party/candidate voting options for this constituency"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Set Options</span>
                    </button>

                    {/* Refresh Live Tallies from MongoDB */}
                    <button
                      type="button"
                      onClick={async () => {
                        await syncBallotsFromServer();
                        showToast('🔄 Live constituency tallies refreshed from database');
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                      title="Refresh ballot standings from database"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                {/* All 8 Parties in Responsive Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeConstituency.parties.map((party, rank) => (
                    <div
                      key={party.id}
                      className="p-3 rounded-xl bg-gray-50/80 border border-gray-100 hover:border-gray-300 transition space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-white border border-gray-200 flex items-center justify-center text-[10px] font-bold text-gray-700 shrink-0">
                            #{rank + 1}
                          </span>
                          <span className="text-lg shrink-0">{party.symbol}</span>
                          <div className="min-w-0 truncate">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-gray-900 text-xs sm:text-sm block truncate">
                                {party.name}
                              </span>
                              {(party.isKutami || party.name?.includes('కూటమి') || party.telugu?.includes('కూటమి')) && (
                                <span className="px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                  కూటమి (Kutami)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 ml-2">
                          <span className="text-sm font-black font-mono block" style={{ color: party.color }}>
                            {party.voteShare}%
                          </span>
                          <span className="text-[10px] text-gray-500 font-mono">
                            {party.votes.toLocaleString()} votes
                          </span>
                        </div>
                      </div>

                      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{ width: `${Math.max(party.voteShare, 1)}%`, backgroundColor: party.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* VIEW: STANDALONE LIVE CITIZEN TASKS & USER MANAGEMENT */}
          {activeTab === 'customer-tasks' && (
            <div className="space-y-6 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
                <div>
                  <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                    <Activity className="w-5 h-5 text-emerald-600" />
                    <span>Manage Users, Citizen Votes & Live Activity</span>
                  </h2>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Real-time monitor tracking registered citizens, poll votes, survey submissions, and platform interactions
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      loadAdminBackendData();
                      showToast('🔄 Refreshed users, citizen votes, and activity from MongoDB');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-gray-100 text-gray-800 border border-gray-200 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Refresh Live Data</span>
                  </button>
                </div>
              </div>

              {/* KPI Metrics on Customer Tasks */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#0F0F18] border border-[#222232]">
                  <span className="text-[10px] text-gray-400 font-bold block">Total Citizen Tasks</span>
                  <span className="text-2xl font-black text-white font-mono">{customerActivities.length}</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#0F0F18] border border-emerald-500/30">
                  <span className="text-[10px] text-emerald-400 font-bold block">Electoral Ballots</span>
                  <span className="text-2xl font-black text-emerald-300 font-mono">
                    {customerActivities.filter(a => a.type === 'vote').length}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#0F0F18] border border-amber-500/30">
                  <span className="text-[10px] text-amber-400 font-bold block">Governance Surveys</span>
                  <span className="text-2xl font-black text-amber-300 font-mono">
                    {customerActivities.filter(a => a.type === 'survey').length}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#0F0F18] border border-rose-500/30">
                  <span className="text-[10px] text-rose-400 font-bold block">Boss of House Votes</span>
                  <span className="text-2xl font-black text-rose-300 font-mono">
                    {customerActivities.filter(a => a.type === 'boss-house').length}
                  </span>
                </div>
              </div>

              {/* Search & Category Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {[
                    { id: 'all', label: 'All Tasks', icon: '⚡' },
                    { id: 'vote', label: 'Electoral Ballots', icon: '🗳️' },
                    { id: 'survey', label: 'Surveys', icon: '📊' },
                    { id: 'boss-house', label: 'Boss House', icon: '👑' },
                    { id: 'live', label: 'Live Debates', icon: '🔴' },
                    { id: 'news', label: 'News', icon: '📰' },
                    { id: 'location', label: 'GPS', icon: '📍' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setActivityFilter(f.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                        activityFilter === f.id
                          ? 'bg-emerald-500 text-black font-black shadow-md'
                          : 'bg-[#14141E] text-gray-400 hover:text-white border border-[#232332]'
                      }`}
                    >
                      <span>{f.icon}</span>
                      <span>{f.label}</span>
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={activitySearch}
                    onChange={(e) => setActivitySearch(e.target.value)}
                    placeholder="Search tasks or locality..."
                    className="pl-8 pr-3 py-1.5 rounded-xl bg-[#12121A] border border-[#222232] text-xs text-white placeholder-gray-500 outline-none focus:border-emerald-400 w-full sm:w-60"
                  />
                </div>
              </div>

              {/* Registered Users & RBAC Management */}
              <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-400" />
                    <span>Registered Users ({adminUsersList.length})</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setRefreshCount((c) => c + 1)}
                    className="px-2.5 py-1 rounded-lg bg-[#161622] border border-[#2B2B3E] text-xs font-bold text-amber-300 cursor-pointer"
                  >
                    Refresh Users
                  </button>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {adminUsersList.map((u) => (
                    <div key={u._id} className="p-3 rounded-xl bg-[#12121A] border border-[#1E1E28] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-white">{u.fullName}</span>
                        <span className="text-gray-400 ml-2">{u.email || u.mobileNumber}</span>
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">{u.role}</span>
                        <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${u.accountStatus === 'ACTIVE' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>
                          {u.accountStatus}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {u.role !== 'SUPER_ADMIN' && (
                          <>
                            <select
                              value={u.role}
                              onChange={async (e) => {
                                await adminService.updateUserRole(u._id, e.target.value);
                                showToast(`Role updated to ${e.target.value}`);
                                loadAdminBackendData();
                              }}
                              className="px-2 py-1 rounded-lg bg-[#1A1A26] border border-[#2C2C3E] text-gray-200 text-[11px] cursor-pointer"
                            >
                              <option value="USER">USER</option>
                              <option value="SURVEY_CREATOR">SURVEY_CREATOR</option>
                              <option value="ADMIN">ADMIN</option>
                            </select>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextStatus = u.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                                await adminService.updateUserStatus(u._id, nextStatus);
                                showToast(`User ${nextStatus.toLowerCase()}`);
                                loadAdminBackendData();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#1A1A26] border border-[#2C2C3E] text-gray-200 hover:text-amber-300 cursor-pointer"
                            >
                              {u.accountStatus === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminService.revokeUserSessions(u._id);
                                showToast(`Sessions revoked for ${u.fullName}`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#1A1A26] border border-[#2C2C3E] text-gray-300 hover:text-red-300 cursor-pointer"
                            >
                              Revoke Sessions
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                  {adminUsersList.length === 0 && (
                    <p className="text-xs text-gray-400">No registered user records found yet.</p>
                  )}
                </div>
              </div>

              {/* Citizen Votes & Survey Submissions from MongoDB */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                      <Vote className="w-4 h-4 text-emerald-400" />
                      <span>Citizen Poll Votes ({adminVotesList.length})</span>
                    </h3>
                    <span className="text-[10px] text-emerald-400 font-mono">MongoDB Vote Ledger</span>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {adminVotesList.map((v) => (
                      <div key={v._id} className="p-2.5 rounded-xl bg-[#12121A] border border-[#1E1E28] text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-white block truncate">{v.pollId?.title || 'Public Poll Vote'}</span>
                          <span className="text-[10px] text-gray-400 font-mono">
                            Options: {(v.selectedOptionIds || []).join(', ') || 'Recorded'} • Voter: {v.voterKey?.slice(0, 14)}...
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-500 shrink-0">
                          {v.createdAt ? new Date(v.createdAt).toLocaleDateString() : 'Live'}
                        </span>
                      </div>
                    ))}
                    {adminVotesList.length === 0 && (
                      <p className="text-xs text-gray-400">No individual poll votes recorded yet.</p>
                    )}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-400" />
                      <span>Survey Submissions ({adminResponsesList.length})</span>
                    </h3>
                    <span className="text-[10px] text-amber-400 font-mono">Governance Responses</span>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {adminResponsesList.map((r) => (
                      <div key={r._id} className="p-2.5 rounded-xl bg-[#12121A] border border-[#1E1E28] text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-white block truncate">{r.surveyId?.title || 'Citizen Governance Pulse'}</span>
                          <span className="text-[10px] text-gray-400 block truncate">
                            {r.selectedParty?.name ? `Party: ${r.selectedParty.name} • ` : ''}
                            {r.location?.locality || r.location?.assembly || 'Constituency Recorded'} ({(r.answers || []).length} answers)
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                          {r.status || 'SUBMITTED'}
                        </span>
                      </div>
                    ))}
                    {adminResponsesList.length === 0 && (
                      <p className="text-xs text-gray-400">No structured survey submissions recorded yet.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Tasks List */}
              <div className="space-y-2.5">
                {customerActivities
                  .filter(a => activityFilter === 'all' || a.type === activityFilter)
                  .filter(a => {
                    if (!activitySearch.trim()) return true;
                    const q = activitySearch.toLowerCase();
                    return a.title?.toLowerCase().includes(q) || a.detail?.toLowerCase().includes(q) || a.location?.toLowerCase().includes(q);
                  })
                  .map((act) => (
                    <div
                      key={act.id}
                      className="p-3.5 rounded-2xl bg-[#0E0E14] border border-[#222232] hover:border-emerald-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
                    >
                      <div className="flex items-start sm:items-center gap-3">
                        <span className="text-2xl p-2.5 rounded-xl bg-[#141420] border border-[#252538] shrink-0">
                          {act.icon}
                        </span>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                              act.badgeColor === 'emerald' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' :
                              act.badgeColor === 'amber' ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30' :
                              act.badgeColor === 'rose' ? 'bg-rose-500/20 text-rose-300 border border-rose-400/30' :
                              act.badgeColor === 'red' ? 'bg-red-500/20 text-red-300 border border-red-400/30' :
                              act.badgeColor === 'blue' ? 'bg-blue-500/20 text-blue-300 border border-blue-400/30' :
                              'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                            }`}>
                              {act.badgeText || act.type}
                            </span>
                            <h4 className="font-extrabold text-sm text-white">{act.title}</h4>
                            <span className="font-mono text-[10px] text-gray-500">{act.id}</span>
                          </div>
                          <p className="text-xs text-gray-300 mt-1 font-medium">{act.detail}</p>
                          <div className="flex items-center gap-2 text-[10.5px] text-gray-400 mt-1">
                            <span className="flex items-center gap-1 text-sky-400">
                              <MapPin className="w-3 h-3" />
                              {act.location}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-white/5">
                        <span className="text-[11px] font-mono font-bold text-emerald-400 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-gray-500" />
                          {act.time}
                        </span>
                        <span className="text-[9.5px] text-gray-500 font-mono">
                          {new Date(act.timestamp || Date.now()).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* VIEW 2: ALL CONSTITUENCIES STANDINGS */}
          {activeTab === 'constituencies' && (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
                <div>
                  <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                    <Vote className="w-5 h-5 text-amber-600" />
                    <span>Live Constituency Standings & Vote Shares</span>
                  </h2>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Select any constituency to inspect party-level vote counts, percentage shares, and trends
                  </p>
                </div>

                {/* Region & Search Filters */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-[#12121A] border border-[#2B2B3E] rounded-xl p-0.5 text-xs font-bold">
                    {['All', 'Telangana', 'Andhra Pradesh'].map(region => (
                      <button
                        key={region}
                        type="button"
                        onClick={() => setRegionFilter(region)}
                        className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                          regionFilter === region 
                            ? 'bg-[#F5C754] text-black font-extrabold shadow-sm' 
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        {region}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search constituency..."
                      className="bg-[#12121A] border border-[#2B2B3E] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white outline-none focus:border-amber-400 w-44"
                    />
                  </div>
                </div>
              </div>

              {/* Header count subtitle in Reports */}
              <div className="flex items-center justify-between text-xs text-gray-600 px-1">
                <span>
                  Showing <strong className="text-gray-900">{filteredConstituenciesList.length}</strong> of{' '}
                  <strong className="text-gray-900">{Object.keys(ALL_CONSTITUENCIES_COMPUTED).length}</strong> AP &amp; Telangana Constituencies stored in MongoDB
                </span>
                <span className="text-[11px] font-semibold text-amber-700">Click &ldquo;Set Options&rdquo; on any constituency to customize citizen voting choices</span>
              </div>

              {/* Grid of All Target Assemblies */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredConstituenciesList.slice(0, searchQuery.trim() ? 60 : 30).map(c => (
                  <div 
                    key={c.id}
                    className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] hover:border-amber-400/40 transition-all shadow-md relative space-y-3"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[#1E1E28] gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-extrabold text-sm text-white truncate">{c.name}</h3>
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-mono text-[9px] font-bold border border-amber-400/30">
                            {c.code}
                          </span>
                          {c.adminCustomized && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold border border-emerald-400/30">
                              Custom Options
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-gray-400 font-telugu mt-0.5 truncate">
                          {c.district} • {c.locality}
                        </p>
                      </div>

                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                        <span className="text-xs font-mono font-bold text-amber-400 block">{c.totalVotes.toLocaleString()} votes</span>
                        <button
                          type="button"
                          onClick={() => openEditConstituencyOptions(c)}
                          className="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-400/40 text-[10px] font-bold cursor-pointer"
                        >
                          ⚙️ Set Options ({(c.parties || []).length})
                        </button>
                      </div>
                    </div>

                    {/* Parties Progress Bars */}
                    <div className="space-y-2">
                      {c.parties.map(p => (
                        <div key={p.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                              <span>{p.symbol}</span>
                              <span>{p.name}</span>
                              {(p.isKutami || p.name?.includes('కూటమి') || p.telugu?.includes('కూటమి')) && (
                                <span className="px-1.5 py-0.2 rounded-full text-[8px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40">
                                  కూటమి (Kutami)
                                </span>
                              )}
                            </span>
                            <span className="font-mono font-black" style={{ color: p.color }}>
                              {p.voteShare}%
                            </span>
                          </div>
                          <div className="h-2 bg-[#1A1A24] rounded-full overflow-hidden">
                            <div 
                              className="h-full rounded-full transition-all duration-700" 
                              style={{ width: `${p.voteShare}%`, backgroundColor: p.color }}
                            ></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {/* System Audit Logs Ledger */}
              <div className="p-5 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#1E1E28]">
                  <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Platform Audit Trail ({adminAuditLogs.length} Events)</span>
                  </h3>
                  <span className="text-[10px] text-gray-400 font-mono">Immutable Admin &amp; System Actions</span>
                </div>
                {adminAuditLogs.length === 0 ? (
                  <p className="text-xs text-gray-400">No audit events recorded yet.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {adminAuditLogs.slice(0, 25).map((log) => (
                      <div key={log._id} className="p-2.5 rounded-xl bg-[#12121A] border border-[#1E1E28] flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold mr-2">
                            {log.action}
                          </span>
                          <span className="text-gray-300">{log.resourceType}</span>
                          {log.actorId?.email && (
                            <span className="text-gray-500 ml-2">by {log.actorId.email}</span>
                          )}
                        </div>
                        <span className="text-[10px] text-gray-500 font-mono shrink-0">
                          {log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Logged'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 3: MANAGE POLLS & CITIZEN GOVERNANCE SURVEY PULSE */}
          {activeTab === 'surveys' && (
            <div className="space-y-6 animate-fadeIn">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
                <div>
                  <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-amber-600" />
                    <span>Manage Polls & Citizen Governance Pulse</span>
                  </h2>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Create live citizen polls, publish/pause/close voting, inspect voter analytics, and manage governance survey questions
                  </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsCreatePollOpen((v) => !v)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#131417] hover:bg-black text-amber-300 text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>{isCreatePollOpen ? 'Hide Poll Builder' : 'Create Admin Poll'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAddQuestionModalOpen(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 hover:brightness-110 text-black text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>Add Survey Question</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="px-3 py-1.5 rounded-xl bg-[#161622] border border-[#2B2B3E] text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#1E1E2E]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Export Dataset</span>
                  </button>
                </div>
              </div>

              {/* ADMIN POLL BUILDER FORM */}
              {isCreatePollOpen && (
                <form onSubmit={handleCreateAdminPoll} className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-amber-500/40 space-y-4 shadow-xl text-white">
                  <div className="flex items-center justify-between pb-2 border-b border-[#1E1E28]">
                    <div>
                      <h3 className="text-sm font-black text-amber-300">Create New Public Poll for Citizen Voting</h3>
                      <p className="text-[11px] text-gray-400">Published polls appear immediately in the Citizen Mobile App Home & Survey screens</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1">Poll Question / Title *</label>
                      <input
                        type="text"
                        value={newPollTitle}
                        onChange={(e) => setNewPollTitle(e.target.value)}
                        placeholder="e.g. Which civic priority needs urgent funding in 2026?"
                        className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1">Description / Context</label>
                      <input
                        type="text"
                        value={newPollDescription}
                        onChange={(e) => setNewPollDescription(e.target.value)}
                        placeholder="Short citizen guidance or Telugu subtitle"
                        className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-300 block mb-1">Target Constituency (Optional)</label>
                      <input
                        type="text"
                        value={newPollConstituency}
                        onChange={(e) => setNewPollConstituency(e.target.value)}
                        placeholder="Leave blank for All Constituencies, or e.g. kurnool"
                        className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-bold text-gray-300 block mb-1">Result Visibility</label>
                        <select
                          value={newPollResultVisibility}
                          onChange={(e) => setNewPollResultVisibility(e.target.value)}
                          className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none cursor-pointer"
                        >
                          <option value="PUBLIC">Public (Immediate)</option>
                          <option value="AFTER_VOTE">After Vote</option>
                          <option value="ADMIN_ONLY">Admin Only (Embargo)</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-bold text-emerald-300 pt-5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newPollPublishNow}
                          onChange={(e) => setNewPollPublishNow(e.target.checked)}
                          className="accent-amber-400"
                        />
                        <span>Publish Immediately</span>
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-300">Poll Voting Options (Min 2)</span>
                      <button
                        type="button"
                        onClick={() => setNewPollOptions((prev) => [...prev, { label: '', teluguLabel: '' }])}
                        className="text-xs font-bold text-amber-300 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Option</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {newPollOptions.map((opt, idx) => (
                        <div key={idx} className="flex items-center gap-2 bg-[#12121A] p-2 rounded-xl border border-[#242436]">
                          <span className="text-xs font-mono text-gray-400">{idx + 1}.</span>
                          <input
                            type="text"
                            value={opt.label}
                            onChange={(e) =>
                              setNewPollOptions((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                              )
                            }
                            placeholder={`Option ${idx + 1} label`}
                            className="flex-1 bg-transparent text-xs text-white outline-none"
                            required
                          />
                          {newPollOptions.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setNewPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-gray-400 hover:text-red-400 text-xs px-1 cursor-pointer"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E1E28]">
                    <button
                      type="button"
                      onClick={() => setIsCreatePollOpen(false)}
                      className="px-4 py-2 rounded-xl bg-[#181824] text-gray-300 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingPoll}
                      className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#F8CD55] to-[#E3A336] text-black text-xs font-black cursor-pointer disabled:opacity-60"
                    >
                      {isSubmittingPoll ? 'Saving...' : 'Save & Publish Poll'}
                    </button>
                  </div>
                </form>
              )}

              {/* MONGODB PUBLIC POLLS LIST */}
              <div className="p-5 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-[#1E1E28]">
                  <div>
                    <h3 className="text-sm font-extrabold text-white">Live Admin Polls ({adminPollsList.length})</h3>
                    <p className="text-[11px] text-gray-400">Real-time vote counts synced directly from citizen votes in MongoDB</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadAdminBackendData()}
                    className="px-3 py-1 rounded-lg bg-[#181824] border border-[#2B2B3E] text-amber-300 text-xs font-bold cursor-pointer"
                  >
                    Refresh Tallies
                  </button>
                </div>

                {adminPollsList.length === 0 ? (
                  <p className="text-xs text-gray-400 py-4 text-center">No polls created yet. Click "Create Admin Poll" to launch a live vote.</p>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {adminPollsList.map((poll) => {
                      const totalPollVotes = poll.totalVotes || 0;
                      return (
                        <div key={poll._id} className="p-4 rounded-xl bg-[#12121A] border border-[#222234] space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                    poll.status === 'PUBLISHED'
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                      : poll.status === 'PAUSED'
                                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                        : 'bg-gray-500/20 text-gray-300 border border-gray-400/30'
                                  }`}
                                >
                                  {poll.status}
                                </span>
                                <span className="text-[10px] text-gray-400 font-mono">{totalPollVotes} votes</span>
                                {poll.constituencyKey && (
                                  <span className="text-[10px] text-sky-400 font-mono">#{poll.constituencyKey}</span>
                                )}
                              </div>
                              <h4 className="font-bold text-sm text-white mt-1.5">{poll.title}</h4>
                              {poll.description && <p className="text-[11px] text-gray-400 mt-0.5">{poll.description}</p>}
                            </div>
                          </div>

                          <div className="space-y-2">
                            {(poll.options || []).map((opt) => {
                              const optVotes = opt.voteCount || 0;
                              const pct = totalPollVotes > 0 ? Math.round((optVotes / totalPollVotes) * 1000) / 10 : 0;
                              return (
                                <div key={opt.optionId} className="space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="text-gray-200 truncate max-w-[72%]">{opt.label}</span>
                                    <span className="font-mono font-bold text-amber-300">
                                      {pct}% <span className="text-gray-500 font-normal">({optVotes})</span>
                                    </span>
                                  </div>
                                  <div className="h-1.5 bg-[#1C1C28] rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 rounded-full transition-all duration-500"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E1E2C] flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {poll.status === 'DRAFT' && (
                                <button
                                  type="button"
                                  onClick={() => handlePollLifecycle(poll._id, 'publish')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold cursor-pointer"
                                >
                                  Publish
                                </button>
                              )}
                              {poll.status === 'PUBLISHED' && (
                                <button
                                  type="button"
                                  onClick={() => handlePollLifecycle(poll._id, 'pause')}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-bold cursor-pointer"
                                >
                                  Pause
                                </button>
                              )}
                              {poll.status === 'PAUSED' && (
                                <button
                                  type="button"
                                  onClick={() => handlePollLifecycle(poll._id, 'resume')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold cursor-pointer"
                                >
                                  Resume
                                </button>
                              )}
                              {['PUBLISHED', 'PAUSED'].includes(poll.status) && (
                                <button
                                  type="button"
                                  onClick={() => handlePollLifecycle(poll._id, 'close')}
                                  className="px-2.5 py-1 rounded-lg bg-gray-500/20 hover:bg-gray-500/30 text-gray-200 text-[11px] font-bold cursor-pointer"
                                >
                                  Close
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleInspectPollAnalytics(poll._id)}
                                className="px-2.5 py-1 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 text-[11px] font-bold cursor-pointer"
                              >
                                Analytics
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteAdminPoll(poll._id)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                              title="Delete Poll"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedPollAnalytics && (
                  <div className="p-4 rounded-xl bg-[#161624] border border-blue-500/40 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-blue-300">
                        Poll Analytics: {selectedPollAnalytics.poll?.title} ({selectedPollAnalytics.totalVotes} total votes)
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedPollAnalytics(null)}
                        className="text-gray-400 hover:text-white cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(selectedPollAnalytics.options || []).map((o) => (
                        <div key={o.optionId} className="p-2 rounded-lg bg-[#101018] flex items-center justify-between">
                          <span className="text-gray-200">{o.label}</span>
                          <span className="font-mono font-bold text-amber-300">{o.voteCount} votes ({o.percentage}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <h3 className="text-sm font-black text-gray-900 mb-3 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-600" />
                  <span>{surveyQuestionsList.length}-Question Citizen Governance Pulse ({totalVotesCount} Respondents)</span>
                </h3>
              </div>

              {/* Questions Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {QUESTION_ANALYTICS.map((q) => (
                  <div key={q.step} className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3 relative group hover:border-amber-500/40 transition-all shadow-md">
                    <div className="flex items-center justify-between pb-1.5 border-b border-[#1E1E28]">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-[#F5C754]">{q.category}</span>
                        {q.isCustom && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[8.5px] font-bold">
                            Custom Added
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-gray-400 font-mono">Step {q.step} of {surveyQuestionsList.length}</span>
                        {q.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(q.id)}
                            className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                            title="Delete this question"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="font-bold text-xs text-white leading-snug">
                      {q.title}
                    </h3>

                    <div className="space-y-2 pt-1">
                      {q.options.map((opt, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-gray-300 truncate max-w-[75%]">{opt.label}</span>
                            <span className="font-mono font-bold text-white">
                              {opt.percent}% <span className="text-gray-500 font-normal">({opt.votes.toLocaleString()})</span>
                            </span>
                          </div>
                          <div className="h-2 bg-[#1C1C28] rounded-full overflow-hidden">
                            <div 
                              className="h-full rounded-full transition-all duration-700" 
                              style={{ width: `${opt.percent}%`, backgroundColor: opt.color }}
                            ></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {/* Inline "Add New Question" Card at the end of the grid */}
                <div 
                  onClick={() => setIsAddQuestionModalOpen(true)}
                  className="p-6 rounded-2xl bg-[#0B0B10] border-2 border-dashed border-[#26263A] hover:border-amber-400/60 flex flex-col items-center justify-center text-center cursor-pointer transition-all group min-h-[220px]"
                >
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-400/30 flex items-center justify-center text-amber-400 mb-2 group-hover:scale-110 transition-transform">
                    <Plus className="w-6 h-6 stroke-[2.5]" />
                  </div>
                  <h4 className="font-bold text-sm text-white group-hover:text-amber-300 transition-colors">
                    Add Extra Survey Question
                  </h4>
                  <p className="text-[11px] text-gray-400 max-w-xs mt-1">
                    Add Step #{surveyQuestionsList.length + 1} to the citizen voting survey with custom Telugu or English questions and voting options.
                  </p>
                </div>
              </div>

            </div>
          )}

          {/* VIEW 4A: LIVE BROADCAST STUDIO (DEDICATED LIVE CONDUCTING) */}
          {activeTab === 'live-broadcast' && (
            <div className="space-y-6 animate-fadeIn">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
                <div>
                  <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                    <Radio className="w-5 h-5 text-red-600 animate-pulse" />
                    <span>Live Broadcast Studio (ప్రత్యక్ష ప్రసారం)</span>
                  </h2>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Conduct real-time global live broadcasts appearing instantly on all citizens' mobile devices across AP & Telangana.
                  </p>
                </div>
                
                <div className="flex items-center gap-2">
                  {activeBroadcast?.isLive ? (
                    <span className="px-3 py-1.5 rounded-full bg-red-600/20 text-red-400 border border-red-500/40 text-xs font-black flex items-center gap-2 shadow-lg">
                      <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                      <span>ON AIR LIVE NOW</span>
                    </span>
                  ) : (
                    <span className="px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-bold flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                      <span>Studio Ready</span>
                    </span>
                  )}
                </div>
              </div>

              {/* MODULE: CONDUCT LIVE (లైవ్ నిర్వహించండి) */}
              <div className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-4 shadow-xl">
                <div className="flex items-center justify-between pb-2 border-b border-[#1E1E28]">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-red-600/20 text-red-400 flex items-center justify-center font-bold">
                      🔴
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-white">Conduct Live Broadcast</h3>
                      <p className="text-[11px] text-gray-400">When you start live, it appears instantly on the citizen website</p>
                    </div>
                  </div>

                  {activeBroadcast?.isLive && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] font-black uppercase flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                      <span>Live on Website</span>
                    </span>
                  )}
                </div>

                {!activeBroadcast?.isLive ? (
                  /* SETUP & START LIVE FORM */
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-bold text-gray-300 block mb-1">
                          Debate Title / Topic (చర్చా శీర్షిక)
                        </label>
                        <input
                          type="text"
                          value={customDebateTitle}
                          onChange={(e) => setCustomDebateTitle(e.target.value)}
                          placeholder="ఉదా: 2026 ఎన్నికలు : ఎవరికి అవకాశాలు?"
                          className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-500 font-telugu"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs font-bold text-gray-300 block mb-1 flex items-center justify-between">
                            <span>Broadcast Reach / Audience</span>
                            <span className="text-[9.5px] text-emerald-400 font-bold flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              All Users
                            </span>
                          </label>
                          <div className="w-full bg-[#12121A] border border-emerald-500/40 rounded-xl px-3 py-1.5 text-xs text-emerald-300 flex items-center gap-2 shadow-xs">
                            <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <div className="min-w-0">
                              <span className="font-extrabold text-white block truncate text-[11px]">
                                🌐 Visible to All Users (Global)
                              </span>
                              <span className="text-[9px] text-gray-400 block truncate">
                                Live across all AP & Telangana citizens
                              </span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="text-xs font-bold text-gray-300 block mb-1">
                            Host / Moderator
                          </label>
                          <input
                            type="text"
                            value={debateHostName}
                            onChange={(e) => setDebateHostName(e.target.value)}
                            className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Broadcast Source Mode Switcher */}
                    <div className="flex items-center gap-2 p-1 rounded-xl bg-[#12121A] border border-[#222232] w-fit">
                      <button
                        type="button"
                        onClick={() => setBroadcastCastType('YOUTUBE')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                          broadcastCastType === 'YOUTUBE'
                            ? 'bg-red-600 text-white shadow'
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        📺 YouTube / Stream URL
                      </button>
                      <button
                        type="button"
                        onClick={() => setBroadcastCastType('IN_APP_LIVE')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                          broadcastCastType === 'IN_APP_LIVE'
                            ? 'bg-amber-500 text-black shadow font-black'
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        🎥 In-App Live Casting (Camera / Screen)
                      </button>
                    </div>

                    {broadcastCastType === 'YOUTUBE' ? (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-gray-300">
                            YouTube Live / Video Stream URL (Go Live on Website)
                          </label>
                          {isYouTubeStreamUrl(streamVideoUrl) && (
                            <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-400/40 text-[10px] font-black">
                              ▶ YouTube Stream Connected ✓
                            </span>
                          )}
                        </div>
                        <input
                          type="url"
                          value={streamVideoUrl}
                          onChange={(e) => setStreamVideoUrl(e.target.value)}
                          placeholder="Paste YouTube Live / Watch / Share URL (e.g. https://www.youtube.com/live/VIDEO_ID or https://youtu.be/...)"
                          className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-500 font-mono"
                        />
                        <p className="text-[10px] text-gray-400 mt-1">
                          Supports YouTube Live (`youtube.com/live/...`), YouTube Watch/Share (`youtube.com/watch?v=...`, `youtu.be/...`), or direct MP4 URL.
                        </p>
                        {isYouTubeStreamUrl(streamVideoUrl) && (
                          <div className="mt-2 flex items-center gap-3 p-2 rounded-xl bg-[#12121A] border border-red-500/30">
                            <img
                              src={getYouTubeThumbnailUrl(streamVideoUrl)}
                              alt="YouTube Preview"
                              className="w-24 h-14 object-cover rounded-lg border border-white/10 shrink-0"
                            />
                            <div className="text-[11px] text-gray-300">
                              <span className="font-bold text-white block">Ready to embed live on Citizen Website</span>
                              <span className="text-emerald-400 text-[10px]">Clicking Go Live plays this YouTube stream in `/debate-detail` &amp; Home Live On.</span>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-[#12121A] border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="text-xs text-gray-300">
                          <span className="font-black text-amber-300 block">🎥 Live In-App WebRTC Camera / Screen Casting</span>
                          <span className="text-[11px] text-gray-400">
                            Streams your webcam or shared screen directly to citizen devices via WebRTC &amp; Socket.IO without needing YouTube.
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Quick Preset Topics */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-gray-500 font-semibold mr-1">Quick Topics:</span>
                      {[
                        '2026 ఎన్నికలు : ఎవరికి అవకాశాలు?',
                        'పాలమూరు-రంగారెడ్డి ఎత్తిపోతల & నీటి సమస్యలు',
                        'యువత ఉపాధి & జాబ్ క్యాలెండర్ హామీలు',
                        'రైతు సంక్షేమం & రుణమాఫీ అమలు'
                      ].map((topic, tIdx) => (
                        <button
                          key={tIdx}
                          type="button"
                          onClick={() => setCustomDebateTitle(topic)}
                          className="px-2.5 py-1 rounded-lg bg-[#151522] hover:bg-[#1E1E30] border border-[#262638] text-gray-300 hover:text-amber-300 text-[10px] font-telugu transition-colors cursor-pointer"
                        >
                          {topic}
                        </button>
                      ))}
                    </div>

                    {/* Start Live Action Button */}
                    <div className="pt-2 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleStartConductLive}
                        className="px-6 py-3 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-amber-500 hover:brightness-110 active:scale-95 text-white font-extrabold text-sm shadow-xl shadow-red-600/30 flex items-center gap-2 cursor-pointer transition-all border border-red-400/40"
                      >
                        <Radio className="w-5 h-5 text-white animate-pulse" />
                        <span>🔴 Start Live Broadcast (Go Live)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLiveStreamModalMode('conduct');
                          setIsLiveStreamModalOpen(true);
                        }}
                        className="px-4 py-3 rounded-xl bg-[#1A1A26] hover:bg-[#222234] border border-[#303046] text-gray-300 hover:text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <Video className="w-4 h-4 text-amber-400" />
                        <span>Launch Full WebRTC Camera Studio</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* ACTIVE LIVE BROADCASTING CARD */
                  <div className="p-4 rounded-xl bg-gradient-to-br from-red-950/40 via-[#180E12] to-[#101018] border border-red-500/50 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-red-500/20">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black uppercase flex items-center gap-1 shadow-md">
                            <span className="w-2 h-2 rounded-full bg-white animate-ping"></span>
                            <span>ON AIR</span>
                          </span>
                          <span className="text-xs font-mono text-emerald-400 bg-black/60 px-2 py-0.5 rounded border border-emerald-500/30">
                            ⏱ {formatDuration(liveDuration)}
                          </span>
                          <span className="text-xs font-bold text-amber-300 bg-black/60 px-2.5 py-0.5 rounded border border-amber-500/30">
                            👥 14,280 Citizens Watching Now
                          </span>
                        </div>
                        <h4 className="text-base font-black text-white font-telugu mt-1.5">
                          {activeBroadcast.title}
                        </h4>
                        <p className="text-xs text-gray-300">
                          Host: <strong className="text-white">{activeBroadcast.host}</strong> • Constituency: <strong className="text-amber-300">{activeBroadcast.constituency}</strong>
                        </p>
                      </div>

                      {/* End Broadcast Action */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleEndConductLive}
                          className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow-xl active:scale-95 transition-all cursor-pointer flex items-center gap-2"
                        >
                          <Square className="w-4 h-4 fill-white" />
                          <span>⏹️ End Broadcast & Save Recording</span>
                        </button>
                      </div>
                    </div>

                    {/* Live Stream Monitor Preview */}
                    <div className="rounded-xl overflow-hidden border border-red-500/30 bg-black aspect-video max-h-72 w-full">
                      {isYouTubeStreamUrl(activeBroadcast.videoUrl) ? (
                        <iframe
                          src={getYouTubeEmbedUrl(activeBroadcast.videoUrl, { autoplay: true, muted: true })}
                          title={activeBroadcast.title}
                          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <video
                          src={activeBroadcast.videoUrl || 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4'}
                          poster={activeBroadcast.thumbnail || '/assets/news_debate_studio.jpg'}
                          controls
                          autoPlay
                          muted
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>

                    {/* Live Stream Monitor Controls */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setIsMicMuted(!isMicMuted);
                            showToast(isMicMuted ? '🎙️ Host Mic Unmuted' : '🔇 Host Mic Muted');
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            isMicMuted ? 'bg-red-500/20 text-red-300 border-red-500/40' : 'bg-[#181824] text-emerald-400 border-emerald-500/40'
                          }`}
                        >
                          {isMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                          <span>{isMicMuted ? 'Mic Muted' : 'Mic Active'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setIsCameraOff(!isCameraOff);
                            showToast(isCameraOff ? '📷 Camera On' : '📷 Camera Off');
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            isCameraOff ? 'bg-red-500/20 text-red-300 border-red-500/40' : 'bg-[#181824] text-emerald-400 border-emerald-500/40'
                          }`}
                        >
                          {isCameraOff ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                          <span>{isCameraOff ? 'Camera Off' : 'Camera On'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-emerald-400 font-medium flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Visible to all citizens on website & mobile</span>
                        </span>
                        <button
                          type="button"
                          onClick={onSwitchToMobile || onClose}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-400/40 text-xs font-bold cursor-pointer transition-all"
                        >
                          View Citizen Website 📱
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 4B: MANAGE VIDEOS & RECORDED SESSIONS (NO LIVE CONDUCTING) */}
          {activeTab === 'live-debates' && (
            <div className="space-y-6 animate-fadeIn">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
                <div>
                  <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                    <Play className="w-5 h-5 text-amber-600" />
                    <span>Manage Videos & Recorded Sessions</span>
                  </h2>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Past debate recordings and video catalog watchable by citizens on the website & mobile app.
                  </p>
                </div>
                
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1.5 rounded-full bg-[#181824] text-gray-300 border border-white/10 text-xs font-bold">
                    {recordedSessions.length + commonTalksVideos.length} Videos Available
                  </span>
                </div>
              </div>

              {/* ADMIN VIDEO UPLOAD & PUBLISH FORM */}
              <form onSubmit={handlePublishAdminVideo} className="p-5 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                    <Video className="w-4 h-4 text-amber-400" />
                    <span>Upload Video (AWS S3) or Publish Stream Link</span>
                  </h3>
                  {isUploadingAsset && <span className="text-[11px] text-amber-300 animate-pulse font-bold">Uploading to S3...</span>}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={newAdminVidTitle}
                    onChange={(e) => setNewAdminVidTitle(e.target.value)}
                    placeholder="Video Title *"
                    className="bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                    required
                  />
                  <input
                    type="url"
                    value={newAdminVidUrl}
                    onChange={(e) => setNewAdminVidUrl(e.target.value)}
                    placeholder="Video / YouTube URL (or upload file ->)"
                    className="bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 font-mono"
                    required
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={newAdminVidCategory}
                      onChange={(e) => setNewAdminVidCategory(e.target.value)}
                      className="bg-[#12121A] border border-[#2B2B3E] rounded-xl px-2.5 py-2 text-xs text-white outline-none cursor-pointer"
                    >
                      <option value="Public">Public</option>
                      <option value="Farmers">Farmers</option>
                      <option value="Students">Students</option>
                      <option value="Civic">Civic</option>
                      <option value="Politics">Politics</option>
                    </select>
                    <label className="px-3 py-2 rounded-xl bg-[#1C1C28] hover:bg-[#262636] border border-[#323246] text-amber-300 text-xs font-bold cursor-pointer shrink-0">
                      <span>Upload MP4</span>
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) uploadAdminAsset(file, 'videos', 'VIDEO', setNewAdminVidUrl);
                        }}
                      />
                    </label>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#F9C942] hover:bg-[#F5C754] text-black font-extrabold text-xs cursor-pointer shrink-0"
                    >
                      Publish
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={newAdminVidCaption}
                  onChange={(e) => setNewAdminVidCaption(e.target.value)}
                  placeholder="Optional caption / description..."
                  className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                />
              </form>

              {/* RECORDED SESSIONS GRID */}
              <div className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-4 shadow-xl">
                <div className="flex items-center justify-between pb-2 border-b border-[#1E1E28]">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
                      🎬
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-white">Recorded Sessions Catalog</h3>
                      <p className="text-[11px] text-gray-400">Past debates archived for citizens to watch and replay anytime</p>
                    </div>
                  </div>

                  <span className="text-[10px] text-gray-400 font-mono">
                    {recordedSessions.length} Videos
                  </span>
                </div>

                {recordedSessions.length === 0 ? (
                  <div className="p-8 text-center rounded-xl bg-[#12121A] border border-[#222232] text-gray-400 text-xs">
                    No recorded sessions yet. Use the <strong>Live Broadcast</strong> tab in the sidebar to conduct and save sessions.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {recordedSessions.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl overflow-hidden bg-[#12121A] border border-[#20202C] hover:border-amber-500/40 transition-all flex flex-col justify-between"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-black">
                          <img
                            src={rec.thumbnail || '/assets/news_debate_studio.jpg'}
                            alt={rec.title}
                            className="w-full h-full object-cover opacity-80"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30"></div>
                          
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-amber-400 text-[8px] font-black border border-amber-400/30 uppercase">
                            RECORDED
                          </span>

                          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[9px]">
                            ⏱ {rec.duration || '25:00'}
                          </span>
                        </div>

                        <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                          <div>
                            <h4 className="font-telugu text-xs font-bold text-white line-clamp-2 leading-snug">
                              {rec.title}
                            </h4>
                            <div className="flex items-center justify-between text-[10px] text-gray-400 mt-1">
                              <span>{rec.host || 'Now9 Editor'}</span>
                              <span className="text-amber-400/90">{rec.views || '14.8K views'}</span>
                            </div>
                            <span className="text-[9px] text-gray-500 block mt-0.5">
                              📅 {rec.date || 'Recent'} • {rec.constituency}
                            </span>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-[#1C1C26] gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewRecordedModal(rec)}
                              className="flex-1 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-[11px] transition-all cursor-pointer flex items-center justify-center gap-1"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Watch Recording</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteRecordedSession(rec.id)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                              title="Delete from website"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* CITIZEN COMMON TALKS VIDEOS (INSTAGRAM-STYLE REELS) */}
              <div className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[#1E1E28] gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-rose-500/20">
                      📸
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-extrabold text-white">Common Talks • Citizen Video Reels</h3>
                        <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white text-[8px] font-black uppercase tracking-wider">
                          INSTAGRAM REELS
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-400">Citizen-uploaded video opinions, village stories, and ground reality reports</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-[#181824] text-rose-400 border border-rose-500/20 text-[10px] font-bold">
                      {commonTalksVideos.length} Citizen Reels
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#181824] text-amber-400 border border-amber-500/20 text-[10px] font-bold">
                      {commonTalksVideos.filter(v => v.isUserUpload).length} User Uploaded
                    </span>
                  </div>
                </div>

                {commonTalksVideos.length === 0 ? (
                  <div className="p-8 text-center rounded-xl bg-[#12121A] border border-[#222232] text-gray-400 text-xs">
                    No citizen video reels uploaded yet. Citizens can upload reels anytime from <strong>Common Talks</strong> on the mobile website.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {commonTalksVideos.map((vid) => (
                      <div
                        key={vid.id}
                        className="rounded-xl overflow-hidden bg-[#12121A] border border-[#20202C] hover:border-rose-500/40 transition-all flex flex-col justify-between"
                      >
                        {/* Video Thumbnail / Aspect Banner */}
                        <div className="relative aspect-video w-full overflow-hidden bg-black">
                          <img
                            src={vid.thumbnail || '/assets/news_debate_studio.jpg'}
                            alt={vid.title}
                            className="w-full h-full object-cover opacity-80"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30"></div>
                          
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white text-[8px] font-black uppercase shadow-xs">
                            {vid.category || 'REEL'}
                          </span>

                          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[9px]">
                            ⏱ {vid.duration || '0:45'}
                          </span>

                          <span className="absolute bottom-2 left-2 text-[9px] text-gray-300 flex items-center gap-1 bg-black/60 px-1.5 py-0.5 rounded">
                            <MapPin className="w-2.5 h-2.5 text-amber-400" />
                            <span className="truncate max-w-[140px]">{vid.location}</span>
                          </span>
                        </div>

                        {/* Author info & caption */}
                        <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center gap-2 mb-1.5">
                              <div className="w-6 h-6 rounded-full p-[1.5px] bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 shrink-0">
                                <div className="w-full h-full rounded-full bg-[#161620] flex items-center justify-center text-[9px] font-black text-white">
                                  {vid.author ? vid.author.charAt(0) : 'C'}
                                </div>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between">
                                  <h5 className="text-[11px] font-bold text-white truncate">{vid.author}</h5>
                                  <span className="text-[8px] text-gray-500">{vid.time}</span>
                                </div>
                                <span className="text-[8px] text-gray-400 font-mono block truncate">{vid.authorHandle}</span>
                              </div>
                            </div>

                            <h4 className="font-telugu text-xs font-bold text-white line-clamp-2 leading-snug">
                              {vid.title}
                            </h4>
                            <p className="font-telugu text-[10px] text-gray-400 mt-1 line-clamp-2">
                              {vid.caption}
                            </p>

                            <div className="flex items-center gap-3 text-[10px] text-gray-400 mt-2 pt-1 border-t border-white/5">
                              <span className="text-rose-400 font-bold">❤️ {vid.likes || 0} likes</span>
                              <span className="text-blue-400">💬 {vid.comments?.length || 0} comments</span>
                              <span className="text-amber-400/80">👁️ {vid.views || '1.2K'}</span>
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex items-center justify-between pt-2 border-t border-[#1C1C26] gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewRecordedModal({
                                title: vid.title,
                                host: vid.author,
                                constituency: vid.location,
                                duration: vid.duration,
                                views: `${vid.views || '1.2K'} views • ${vid.likes || 0} likes`,
                                videoUrl: vid.videoUrl
                              })}
                              className="flex-1 py-1.5 rounded-lg bg-gradient-to-r from-amber-500/20 to-rose-500/20 hover:from-amber-500/30 hover:to-rose-500/30 text-rose-300 font-bold text-[11px] transition-all cursor-pointer flex items-center justify-center gap-1 border border-rose-500/20"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Watch Reel</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete reel "${vid.title}"?`)) {
                                  deleteCommonTalksVideo(vid.id);
                                }
                              }}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                              title="Delete reel"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Preview Recorded Video Modal */}
              {previewRecordedModal && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="max-w-2xl w-full bg-[#12121A] border border-[#2E2E3E] rounded-2xl overflow-hidden shadow-2xl">
                    <div className="p-3 bg-[#181822] border-b border-[#242432] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-400/30">
                          RECORDED SESSION
                        </span>
                        <h4 className="text-xs font-bold text-white font-telugu truncate max-w-md">
                          {previewRecordedModal.title}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewRecordedModal(null)}
                        className="text-gray-400 hover:text-white p-1 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="aspect-video w-full bg-black relative">
                      {isYouTubeStreamUrl(previewRecordedModal.videoUrl) ? (
                        <iframe
                          src={getYouTubeEmbedUrl(previewRecordedModal.videoUrl, { autoplay: true, muted: false })}
                          title={previewRecordedModal.title}
                          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <video
                          src={previewRecordedModal.videoUrl || "https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4"}
                          poster="/assets/news_debate_studio.jpg"
                          controls
                          autoPlay
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>

                    <div className="p-3 bg-[#14141E] flex items-center justify-between text-xs text-gray-300">
                      <span>Host: <strong className="text-white">{previewRecordedModal.host}</strong> ({previewRecordedModal.constituency})</span>
                      <span className="text-amber-400">Duration: {previewRecordedModal.duration} • {previewRecordedModal.views}</span>
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* VIEW 5: NEWS & FLASH TICKER PUBLISHER */}
          {activeTab === 'news' && (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex items-center justify-between pb-3 border-b border-gray-200">
                <div>
                  <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                    <Newspaper className="w-5 h-5 text-amber-600" />
                    <span>NowNine News & Flash Ticker Publisher</span>
                  </h2>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Publish breaking stories, constituency alerts, and live ticker bulletins directly to users
                  </p>
                </div>
              </div>

              {/* Publish News Form */}
              <form onSubmit={handleAddNews} className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-sm text-white">Publish Immediate Breaking Bulletin</h3>
                  <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    Syncs Live to Citizen App
                  </span>
                </div>
                
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newNewsTitle}
                    onChange={(e) => setNewNewsTitle(e.target.value)}
                    placeholder="Enter breaking news headline (Telugu or English)..."
                    className="flex-1 bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                  />
                  <select
                    value={newNewsCategory}
                    onChange={(e) => setNewNewsCategory(e.target.value)}
                    className="bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 cursor-pointer"
                  >
                    <option value="Mahabubnagar">Mahabubnagar</option>
                    <option value="Hyderabad">Hyderabad</option>
                    <option value="Telangana">Telangana State</option>
                    <option value="Andhra Pradesh">Andhra Pradesh</option>
                    <option value="Elections 2026">Elections 2026</option>
                  </select>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F8CD55] to-[#E3A336] hover:brightness-110 active:scale-95 text-black font-extrabold text-xs shadow-lg shadow-amber-500/20 cursor-pointer transition-all shrink-0 flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-black" />
                    <span>Publish News Live</span>
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={newNewsContent}
                  onChange={(e) => setNewNewsContent(e.target.value)}
                  placeholder="Enter full news story / article details (saved to MongoDB & shown on Read Full Story)..."
                  className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 resize-none font-telugu"
                />

                {/* Cover Image Upload (S3) or Image URL */}
                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <input
                    type="url"
                    value={newNewsImg}
                    onChange={(e) => setNewNewsImg(e.target.value)}
                    placeholder="News Image URL (or click Upload Image to store on AWS S3)..."
                    className="flex-1 w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 font-mono"
                  />
                  <label className="px-4 py-2 rounded-xl bg-[#181824] hover:bg-[#222234] border border-[#2B2B3E] text-amber-300 text-xs font-bold cursor-pointer shrink-0">
                    <span>{isUploadingAsset ? 'Uploading...' : '📷 Upload News Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) uploadAdminAsset(file, 'news', 'DOCUMENT', setNewNewsImg);
                      }}
                    />
                  </label>
                  {newNewsImg && (
                    <img src={newNewsImg} alt="Preview" className="w-12 h-9 rounded-lg object-cover border border-amber-400/40 shrink-0" />
                  )}
                </div>

                {/* 1-Click Quick Suggestions */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[10px] text-gray-500 font-semibold mr-1">Quick Suggestions:</span>
                  {[
                    'మహబూబ్‌నగర్ జిల్లాలో కొత్త రహదారుల విస్తరణ పనులకు ఆమోదం',
                    '2026 ఎన్నికల స్పెషల్: తాజా నియోజకవర్గ సర్వే ఫలితాలు',
                    'యువతకు స్కిల్ డెవలప్‌మెంట్ సెంటర్ ప్రారంభం'
                  ].map((sug, sIdx) => (
                    <button
                      key={sIdx}
                      type="button"
                      onClick={() => setNewNewsTitle(sug)}
                      className="px-2.5 py-1 rounded-lg bg-[#181824] hover:bg-[#222234] border border-[#2A2A3C] text-gray-300 hover:text-amber-300 text-[10px] font-telugu transition-colors cursor-pointer"
                    >
                      + {sug}
                    </button>
                  ))}
                </div>
              </form>

              {/* Active Published Stories Table */}
              <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-sm text-white">Live News Feed Stream</h3>
                  <span className="text-[10px] text-amber-400 font-bold">{newsFeed.length} Stories Active</span>
                </div>
                <div className="space-y-2">
                  {newsFeed.map(item => (
                    <div key={item.id} className="p-3 rounded-xl bg-[#12121A] border border-[#1E1E28] flex items-center justify-between text-xs hover:border-amber-500/30 transition-colors">
                      <div className="pr-3">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold border border-amber-400/30 shrink-0">
                            {item.category || item.tag}
                          </span>
                          <span className="font-telugu font-bold text-white text-xs">{item.title}</span>
                        </div>
                        <span className="text-[10px] text-gray-500 mt-0.5 block">{item.time} • {item.reads || (item.views + ' readers')}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingNewsItem({
                              id: item.id,
                              title: item.title || '',
                              category: item.category || 'Telangana',
                              summary: item.summary || '',
                              content: item.content || item.summary || '',
                              img: item.img || ''
                            })
                          }
                          className="p-1.5 rounded-lg text-gray-300 hover:text-amber-300 hover:bg-white/5 cursor-pointer"
                          title="Edit News Article"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteNewsItem(item.id);
                            setNewsFeed(getPublishedNews());
                            showToast('🗑️ News story removed from live feed');
                          }}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-white/5 cursor-pointer"
                          title="Delete News Item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 6: BOSS OF HOUSE SEASON COMMAND CENTER */}
          {activeTab === 'boss-house' && (
            <div className="space-y-6 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
                <div>
                  <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                    <Eye className="w-5 h-5 text-amber-600" />
                    <span>Boss of House • Contestants, Tasks, Streams, Eliminations &amp; Winner</span>
                  </h2>
                  <p className="text-xs text-gray-600 mt-0.5">
                    Select housemates, assign tasks &amp; award performance points, stream episode videos, eliminate by votes &amp; performance, and crown the Boss of House title winner.
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] text-amber-900 font-mono px-2.5 py-1 rounded-full bg-amber-100 border border-amber-300 font-bold">
                    {bossContestants.filter((c) => c.status !== 'Eliminated').length} Active / {bossContestants.length} Total
                  </span>
                  <button
                    type="button"
                    onClick={() => handleEliminateContestant()}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
                  >
                    🚪 Eliminate Lowest Ranked
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCrownWinner()}
                    className="px-3 py-1.5 rounded-xl bg-[#F9C942] hover:bg-[#F5C754] text-black text-xs font-black cursor-pointer transition-colors"
                  >
                    👑 Crown Season Winner
                  </button>
                  <button
                    type="button"
                    onClick={handleResetHousemateTally}
                    className="px-3 py-1.5 rounded-xl bg-[#161622] border border-[#2B2B3E] text-amber-300 text-xs font-bold hover:bg-[#1E1E2E] cursor-pointer transition-colors"
                  >
                    Reset Votes
                  </button>
                </div>
              </div>

              {/* WINNER TITLE BANNER */}
              {bossWinner && (
                <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-[#14141E] border-2 border-amber-400 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-2xl bg-amber-400 text-black text-3xl flex items-center justify-center font-black shadow-lg overflow-hidden">
                      {bossWinner.imageUrl ? (
                        <img src={bossWinner.imageUrl} alt={bossWinner.name} className="w-full h-full object-cover" />
                      ) : (
                        bossWinner.avatar || '🏆'
                      )}
                    </div>
                    <div>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-black uppercase">
                        🏆 {bossWinner.winnerTitle || 'Boss of House Champion 2026'}
                      </span>
                      <h3 className="text-lg font-black text-gray-900 mt-1">
                        {bossWinner.name} ({bossWinner.teluguName || bossWinner.name})
                      </h3>
                      <p className="text-xs text-gray-700 font-semibold">
                        {(bossWinner.votes || 0).toLocaleString()} Public Votes • {bossWinner.taskScore || 0} Task Pts • {bossWinner.tasksWon || 0} Tasks Won
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 1. ADD CONTESTANT FORM */}
              <form onSubmit={handleAddHousemate} className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-4 shadow-xl">
                <div className="flex items-center justify-between pb-2 border-b border-[#1E1E28]">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">👥</div>
                    <div>
                      <h3 className="text-sm font-extrabold text-white">Select &amp; Add Housemate Contestant</h3>
                      <p className="text-[11px] text-gray-400">Supports photo upload (AWS S3) and nomination/captaincy selection</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-xs font-bold text-gray-300 block mb-1">Housemate Name *</label>
                    <input
                      type="text"
                      value={newHousemateName}
                      onChange={(e) => setNewHousemateName(e.target.value)}
                      placeholder="e.g. Sivaji, Prerana..."
                      className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-300 block mb-1">Telugu Name</label>
                    <input
                      type="text"
                      value={newHousemateTelugu}
                      onChange={(e) => setNewHousemateTelugu(e.target.value)}
                      placeholder="ఉదా: శివాజీ..."
                      className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 font-telugu"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-300 block mb-1">Profession / Role</label>
                    <input
                      type="text"
                      value={newHousemateRole}
                      onChange={(e) => setNewHousemateRole(e.target.value)}
                      placeholder="e.g. Actress, Anchor..."
                      className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-300 block mb-1">House Status</label>
                    <select
                      value={newHousemateStatus}
                      onChange={(e) => setNewHousemateStatus(e.target.value)}
                      className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 cursor-pointer"
                    >
                      <option value="Nominated">Nominated (Voting Open)</option>
                      <option value="Danger Zone">Danger Zone</option>
                      <option value="Safe">Safe (Immune)</option>
                      <option value="Captain">Captain of House</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={newHousemateImage}
                      onChange={(e) => setNewHousemateImage(e.target.value)}
                      placeholder="Contestant Photo URL (optional or upload ->)"
                      className="flex-1 bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                    />
                    <label className="px-3 py-2 rounded-xl bg-[#181824] border border-[#2B2B3E] text-amber-300 text-xs font-bold cursor-pointer shrink-0">
                      <span>📷 Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) uploadAdminAsset(file, 'boss-house', 'PROFILE', setNewHousemateImage);
                        }}
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={newHousemateBio}
                    onChange={(e) => setNewHousemateBio(e.target.value)}
                    placeholder="Short contestant bio / game strategy..."
                    className="bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                  />
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[#1C1C28]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs text-gray-400 font-semibold mr-1">Badge:</span>
                    {['🌟', '👑', '⚡', '🔥', '🌾', '🎭', '🎤', '💃', '🥊'].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setNewHousemateAvatar(emoji)}
                        className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center cursor-pointer ${
                          newHousemateAvatar === emoji ? 'bg-amber-500/30 border border-amber-400' : 'bg-[#181824] border border-[#28283A]'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-extrabold text-xs cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4 text-black stroke-[3]" />
                    <span>Add Contestant Live</span>
                  </button>
                </div>
              </form>

              {/* 2. TASKS & STREAMING VIDEOS BUILDERS */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* CREATE WEEKLY TASK */}
                <form onSubmit={handleCreateBossTask} className="p-5 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                  <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                    <span>🏆 Create House Task &amp; Performance Challenge</span>
                  </h3>
                  <input
                    type="text"
                    value={newBossTaskTitle}
                    onChange={(e) => setNewBossTaskTitle(e.target.value)}
                    placeholder="Task Title (e.g. Weekend Captaincy Endurance Task) *"
                    className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                    required
                  />
                  <textarea
                    rows={2}
                    value={newBossTaskDesc}
                    onChange={(e) => setNewBossTaskDesc(e.target.value)}
                    placeholder="Task rules & performance criteria..."
                    className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none resize-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newBossTaskType}
                      onChange={(e) => setNewBossTaskType(e.target.value)}
                      className="bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                    >
                      <option value="CAPTAINCY">Captaincy Task</option>
                      <option value="IMMUNITY">Immunity Task</option>
                      <option value="LUXURY_BUDGET">Luxury Budget Task</option>
                      <option value="NOMINATION">Nomination Task</option>
                      <option value="FINALE">Ticket to Finale</option>
                      <option value="DAILY">Daily Task</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={newBossTaskPoints}
                      onChange={(e) => setNewBossTaskPoints(e.target.value)}
                      placeholder="Points Reward"
                      className="bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-gray-300">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newBossTaskCaptaincy} onChange={(e) => setNewBossTaskCaptaincy(e.target.checked)} className="accent-amber-400" />
                      <span>Winner becomes Captain</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={newBossTaskImmunity} onChange={(e) => setNewBossTaskImmunity(e.target.checked)} className="accent-emerald-400" />
                      <span>Grants Safe Immunity</span>
                    </label>
                  </div>
                  <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-black font-extrabold text-xs cursor-pointer">
                    + Publish House Task
                  </button>

                  {/* Active & Completed Tasks List */}
                  <div className="space-y-2 pt-2 border-t border-[#1E1E28] max-h-60 overflow-y-auto">
                    {bossTasks.map((t) => (
                      <div key={t.id || t._id} className="p-3 rounded-xl bg-[#12121A] border border-[#1E1E2C] space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black mr-1.5">{t.taskType}</span>
                            <span className="font-bold text-white">{t.title}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteBossTask(t.id || t._id)}
                            className="text-gray-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {t.status === 'COMPLETED' ? (
                          <span className="text-[11px] text-emerald-400 font-bold block">
                            ✓ Won by {t.winnerName} (+{t.pointsReward} performance pts)
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <select
                              value={taskWinnerSelection[t.id || t._id] || bossContestants.find((c) => c.status !== 'Eliminated')?.id || ''}
                              onChange={(e) =>
                                setTaskWinnerSelection((prev) => ({ ...prev, [t.id || t._id]: e.target.value }))
                              }
                              className="flex-1 bg-[#181824] border border-[#2B2B3E] rounded-lg px-2 py-1 text-[11px] text-white"
                            >
                              {bossContestants
                                .filter((c) => c.status !== 'Eliminated')
                                .map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name} ({c.status})
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleCompleteBossTask(t.id || t._id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-extrabold text-[11px] cursor-pointer shrink-0"
                            >
                              Award Winner
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </form>

                {/* STREAM & HIGHLIGHT VIDEOS PUBLISHER */}
                <form onSubmit={handlePublishBossVideo} className="p-5 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                  <h3 className="font-extrabold text-sm text-white flex items-center gap-2">
                    <span>🎬 Stream House Videos &amp; Episode Highlights</span>
                  </h3>
                  <input
                    type="text"
                    value={newBossVidTitle}
                    onChange={(e) => setNewBossVidTitle(e.target.value)}
                    placeholder="Episode / Task Clip Title *"
                    className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                    required
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={newBossVidUrl}
                      onChange={(e) => setNewBossVidUrl(e.target.value)}
                      placeholder="YouTube Live / Watch URL or S3 Video URL *"
                      className="flex-1 bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                      required
                    />
                    <label className="px-3 py-2 rounded-xl bg-[#181824] border border-[#2B2B3E] text-amber-300 text-xs font-bold cursor-pointer shrink-0">
                      <span>Upload MP4</span>
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) uploadAdminAsset(file, 'boss-videos', 'VIDEO', setNewBossVidUrl);
                        }}
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={newBossVidType}
                      onChange={(e) => setNewBossVidType(e.target.value)}
                      className="bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                    >
                      <option value="LIVE_STREAM">24/7 Live Feed</option>
                      <option value="EPISODE">Full Episode</option>
                      <option value="TASK_CLIP">Task Highlight</option>
                      <option value="ELIMINATION">Elimination Episode</option>
                      <option value="PROMO">Weekend Promo</option>
                    </select>
                    <label className="flex items-center gap-1.5 text-xs text-red-300 font-bold cursor-pointer">
                      <input type="checkbox" checked={newBossVidLive} onChange={(e) => setNewBossVidLive(e.target.checked)} className="accent-red-500" />
                      <span>Mark as LIVE Feed</span>
                    </label>
                    <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs cursor-pointer">
                      Publish Video
                    </button>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#1E1E28] max-h-60 overflow-y-auto">
                    {bossVideos.map((v) => (
                      <div key={v.id || v._id} className="p-2.5 rounded-xl bg-[#12121A] border border-[#1E1E2C] flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {v.isLive && <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black">LIVE</span>}
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">{v.videoType}</span>
                            <span className="font-bold text-white truncate">{v.title}</span>
                          </div>
                          <span className="text-[10px] text-gray-400 font-mono truncate block mt-0.5">{v.videoUrl}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewRecordedModal({ title: v.title, host: 'Boss of House', constituency: v.videoType, duration: v.duration, views: `${v.views || 0} views`, videoUrl: v.videoUrl })}
                            className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold cursor-pointer"
                          >
                            Watch
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await publicService.deleteBossVideo(v.id || v._id);
                              await syncBossFromServer();
                            }}
                            className="p-1 text-gray-400 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </form>
              </div>

              {/* 3. HOUSEMATES PERFORMANCE & ELIMINATION LEADERBOARD */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-sm text-gray-900">Live Housemates Performance, Votes &amp; Eliminations</h3>
                  <span className="text-xs text-gray-600">Rank reflects Public Votes + Task Performance</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[...bossContestants]
                    .sort((a, b) => (b.performanceScore || b.votes || 0) - (a.performanceScore || a.votes || 0))
                    .map((c) => (
                      <div
                        key={c.id}
                        className={`p-4 rounded-2xl bg-[#0E0E14] border space-y-3 transition-all ${
                          c.isWinner
                            ? 'border-amber-400 ring-1 ring-amber-400'
                            : c.status === 'Eliminated'
                              ? 'border-red-900/50 opacity-65'
                              : 'border-[#222232] hover:border-amber-500/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-[#14141E] border border-[#242436] flex items-center justify-center text-2xl overflow-hidden shrink-0">
                              {c.imageUrl ? <img src={c.imageUrl} alt={c.name} className="w-full h-full object-cover" /> : c.avatar}
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-extrabold text-sm text-white truncate">{c.name}</h3>
                              <span className="text-[10px] text-gray-400 font-telugu block truncate">{c.teluguName || c.name} • {c.role}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleHousemateStatus(c.id, c.status)}
                              className={`px-2 py-0.5 rounded-full text-[9px] font-black cursor-pointer ${
                                c.status === 'Winner'
                                  ? 'bg-amber-400 text-black'
                                  : c.status === 'Captain'
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-400/40'
                                    : c.status === 'Safe'
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                      : c.status === 'Eliminated'
                                        ? 'bg-gray-600/30 text-gray-300 border border-gray-500/40'
                                        : 'bg-red-500/20 text-red-300 border border-red-400/40'
                              }`}
                            >
                              {c.status}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteHousemate(c.id, c.name)}
                              className="p-1 text-gray-500 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 text-center bg-[#12121A] p-2 rounded-xl border border-[#1E1E28]">
                          <div>
                            <span className="text-[9px] text-gray-400 block">Public Votes</span>
                            <span className="text-xs font-mono font-black text-white">{(c.votes || 0).toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-gray-400 block">Task Score</span>
                            <span className="text-xs font-mono font-black text-emerald-400">{c.taskScore || 0} pts</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-gray-400 block">Rank Index</span>
                            <span className="text-xs font-mono font-black text-amber-400">{c.performanceScore || 0}</span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="text-gray-400">Vote Share</span>
                            <span className="text-amber-400 font-bold">{c.percent || 0}%</span>
                          </div>
                          <div className="h-2 bg-[#1C1C28] rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 rounded-full" style={{ width: `${c.percent || 0}%` }} />
                          </div>
                        </div>

                        {c.status !== 'Eliminated' && (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleCrownWinner(c.id)}
                              className="flex-1 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-400/30 text-[10px] font-bold cursor-pointer"
                            >
                              👑 Crown Winner
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEliminateContestant(c.id)}
                              className="flex-1 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 text-[10px] font-bold cursor-pointer"
                            >
                              🚪 Eliminate
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 8: SETTINGS & RESULTS EMBARGO CONTROLS */}
          {activeTab === 'settings' && (
            <div className="space-y-5 animate-fadeIn max-w-3xl">
              <div className="pb-3 border-b border-gray-200">
                <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                  <Settings className="w-5 h-5 text-amber-600" />
                  <span>Election Controls & Platform Settings</span>
                </h2>
                <p className="text-xs text-gray-600 mt-0.5">
                  Configure results embargo, security policies, and client presentation settings
                </p>
              </div>

              {/* Embargo Control Box */}
              <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-extrabold text-sm text-white flex items-center gap-1.5">
                      <Lock className="w-4 h-4 text-amber-400" />
                      <span>Public Results Embargo (Voter Confidentiality)</span>
                    </h3>
                    <p className="text-xs text-gray-400 mt-0.5">
                      When enabled, voting standings and percentages are concealed from ordinary voters and only visible in this Admin Panel.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isEmbargoActive;
                      setIsEmbargoActive(next);
                      adminService.updateSettings({ resultsEmbargoActive: next }).catch(() => {});
                      showToast(next ? '🔒 Public Results Embargo Enabled' : '⚠️ Results Embargo Disabled');
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      isEmbargoActive
                        ? 'bg-emerald-500 text-black shadow-md shadow-emerald-500/20'
                        : 'bg-red-600 text-white shadow-md'
                    }`}
                  >
                    {isEmbargoActive ? 'EMBARGO ACTIVE ✓' : 'EMBARGO DISABLED'}
                  </button>
                </div>
              </div>

              {/* Client Demo Presentation Mode */}
              <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-extrabold text-sm text-white flex items-center gap-1.5">
                      <span>📱 Citizen Mobile App Preview</span>
                    </h3>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Switch instantly to the mobile user app to show clients how citizens cast their votes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onSwitchToMobile || onClose}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F8CD55] to-[#E3A336] text-black font-extrabold text-xs shadow-md shadow-amber-500/20 cursor-pointer"
                  >
                    Open Mobile App View
                  </button>
                </div>
              </div>

              {/* SMTP Email & Google OAuth Diagnostics */}
              <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-extrabold text-sm text-white">📧 SMTP Email Delivery &amp; Google Sign-In Status</h3>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {smtpStatus?.configured
                        ? `SMTP Host: ${smtpStatus.host}:${smtpStatus.port} (${smtpStatus.verified ? 'Verified ✓' : 'Check credentials'}) • From: ${smtpStatus.from}`
                        : 'Configure SMTP_HOST, SMTP_USER, SMTP_PASS in server env for verification & password-reset emails.'}
                    </p>
                    <p className="text-[11px] text-amber-300 mt-0.5">
                      Google Sign-In / Sign-Up: {smtpStatus?.googleOAuthConfigured ? 'Enabled ✓' : 'Set GOOGLE_CLIENT_ID in server & client env to activate'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="email"
                    value={testEmailAddress}
                    onChange={(e) => setTestEmailAddress(e.target.value)}
                    placeholder="Recipient email for SMTP test (e.g. your@gmail.com)"
                    className="flex-1 bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    disabled={isSendingTestEmail}
                    onClick={async () => {
                      setIsSendingTestEmail(true);
                      try {
                        const res = await adminService.sendTestEmail(testEmailAddress.trim() || undefined);
                        showToast(`✅ ${res?.message || 'Test email sent!'}`);
                      } catch (err) {
                        showToast(`⚠️ ${err.message || 'SMTP test failed'}`);
                      } finally {
                        setIsSendingTestEmail(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black font-extrabold text-xs cursor-pointer disabled:opacity-60"
                  >
                    {isSendingTestEmail ? 'Sending...' : 'Send Test Email'}
                  </button>
                </div>
              </div>
            </div>
          )}

        </main>
      </div>
      {/* Live Stream Studio Modal for Conducting Broadcasts */}
      <LiveStreamModal 
        isOpen={isLiveStreamModalOpen}
        onClose={() => setIsLiveStreamModalOpen(false)}
        presentDistrict={{
          districtName: 'Global Live (All Constituencies)',
          stateName: 'All AP & Telangana'
        }}
        initialMode={liveStreamModalMode}
      />

      {/* Quick Add News Modal */}
      {isAddNewsQuickModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full text-gray-900 shadow-2xl p-6 space-y-4 border border-gray-100">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Newspaper className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-gray-900">Add Breaking News</h3>
                  <p className="text-xs text-gray-500">Instantly publishes live to the Citizen Mobile App</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddNewsQuickModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1 font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleQuickNewsSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">
                  News Headline (Telugu or English) *
                </label>
                <textarea
                  rows={3}
                  value={quickNewsTitle}
                  onChange={(e) => setQuickNewsTitle(e.target.value)}
                  placeholder="e.g. అల్మాస్‌గూడలో నూతన అభివృద్ధి పనులకు శంకుస్థాపన..."
                  className="w-full bg-gray-50 border border-gray-200 focus:border-amber-400 rounded-xl p-3 text-xs text-gray-900 outline-none resize-none"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">
                  Full Article Content (Optional)
                </label>
                <textarea
                  rows={3}
                  value={quickNewsContent}
                  onChange={(e) => setQuickNewsContent(e.target.value)}
                  placeholder="Full details shown when citizens tap Read Full Story..."
                  className="w-full bg-gray-50 border border-gray-200 focus:border-amber-400 rounded-xl p-3 text-xs text-gray-900 outline-none resize-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">
                  News Cover Image URL / Upload (S3)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={quickNewsImg}
                    onChange={(e) => setQuickNewsImg(e.target.value)}
                    placeholder="Image URL (or Upload ->)"
                    className="flex-1 bg-gray-50 border border-gray-200 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-gray-900 outline-none font-mono"
                  />
                  <label className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold cursor-pointer shrink-0">
                    <span>{isUploadingAsset ? 'Uploading...' : '📷 Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) uploadAdminAsset(file, 'news', 'DOCUMENT', setQuickNewsImg);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">
                  Constituency / Locality Tag
                </label>
                <input
                  type="text"
                  value={quickNewsCategory}
                  onChange={(e) => setQuickNewsCategory(e.target.value)}
                  placeholder="e.g. Almasguda / LB Nagar"
                  className="w-full bg-gray-50 border border-gray-200 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-gray-900 outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsAddNewsQuickModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#F9C942] hover:bg-[#F5C754] text-black font-extrabold text-xs shadow-sm transition cursor-pointer"
                >
                  Publish Live 📰
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Create Poll Question Modal */}
      {isAddQuestionModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full text-gray-900 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto border border-gray-100">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-gray-900">Create Poll / Survey Question</h3>
                  <p className="text-xs text-gray-500">Step #{surveyQuestionsList.length + 1} in Citizen Survey Flow</p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setIsAddQuestionModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 text-lg font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddNewQuestion} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Category / Header Label</label>
                <input
                  type="text"
                  value={newQuestionCategory}
                  onChange={(e) => setNewQuestionCategory(e.target.value)}
                  placeholder={`e.g. Priority #${surveyQuestionsList.length + 1}: స్థానిక సమస్యలు (Civic Needs)`}
                  className="w-full bg-gray-50 border border-gray-200 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-gray-900 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">
                  Question Text (Telugu or English) *
                </label>
                <textarea
                  rows={3}
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  placeholder="e.g. మీ నియోజకవర్గంలో మహిళా రక్షణ, శాంతిభద్రతల పరిస్థితి ఎలా ఉంది?"
                  className="w-full bg-gray-50 border border-gray-200 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-gray-900 outline-none resize-none"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-700">Voting Options (Minimum 2)</label>
                  <button
                    type="button"
                    onClick={() => setNewQuestionOptions([...newQuestionOptions, `Option ${newQuestionOptions.length + 1}`])}
                    className="text-xs text-purple-600 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Option</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {newQuestionOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-mono text-gray-400 w-5 text-right">{idx + 1}.</span>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const updated = [...newQuestionOptions];
                          updated[idx] = e.target.value;
                          setNewQuestionOptions(updated);
                        }}
                        className="flex-1 bg-gray-50 border border-gray-200 focus:border-purple-400 rounded-xl px-3 py-1.5 text-xs text-gray-900 outline-none"
                        required
                      />
                      {newQuestionOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setNewQuestionOptions(newQuestionOptions.filter((_, i) => i !== idx))}
                          className="text-gray-400 hover:text-red-500 text-xs p-1"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsAddQuestionModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#F9C942] hover:bg-[#F5C754] text-black text-xs font-extrabold shadow-sm transition cursor-pointer"
                >
                  Publish Question Live 🗳️
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN CONSTITUENCY VOTING OPTIONS EDITOR MODAL */}
      {editingConstituency && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-2xl w-full text-gray-900 shadow-2xl p-6 space-y-4 border border-gray-200 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h3 className="font-black text-base text-gray-900 flex items-center gap-2">
                  <span>Configure Constituency Voting Options</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-mono">
                    {editingConstituency.code}
                  </span>
                </h3>
                <p className="text-xs text-gray-500">
                  {editingConstituency.name} ({editingConstituency.district}, {editingConstituency.state}) — citizens in this constituency see and vote on these options.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingConstituency(null)}
                className="text-gray-400 hover:text-gray-700 p-1 font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveConstituencyOptions} className="space-y-3 overflow-y-auto flex-1 pr-1">
              <div className="space-y-2">
                {draftConstOptions.map((opt, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-gray-50 border border-gray-200 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-1">
                      <input
                        type="text"
                        value={opt.symbol || ''}
                        onChange={(e) =>
                          setDraftConstOptions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, symbol: e.target.value } : item))
                          )
                        }
                        placeholder="🗳️"
                        className="w-full text-center bg-white border border-gray-200 rounded-lg py-1.5 text-sm"
                        title="Symbol"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={opt.name || ''}
                        onChange={(e) =>
                          setDraftConstOptions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                          )
                        }
                        placeholder="Option / Party Name *"
                        className="w-full bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                        required
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={opt.teluguName || ''}
                        onChange={(e) =>
                          setDraftConstOptions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, teluguName: e.target.value } : item))
                          )
                        }
                        placeholder="Telugu label"
                        className="w-full bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-telugu"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={opt.candidate || ''}
                        onChange={(e) =>
                          setDraftConstOptions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, candidate: e.target.value } : item))
                          )
                        }
                        placeholder="Candidate / Details"
                        className="w-full bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-1 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        disabled={draftConstOptions.length <= 2}
                        onClick={() => setDraftConstOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                        title="Remove option"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraftConstOptions((prev) => [
                      ...prev,
                      {
                        id: `opt_${Date.now()}`,
                        name: '',
                        teluguName: '',
                        candidate: '',
                        symbol: '🗳️',
                        color: '#F59E0B',
                        isKutami: false,
                        active: true
                      }
                    ])
                  }
                  className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Voting Option</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await constituencyService.resetOptions(editingConstituency.id);
                    if (res?.data?.options) {
                      setDraftConstOptions(res.data.options);
                      await loadAdminBackendData();
                      window.dispatchEvent(new CustomEvent('now9_constituencies_updated', { detail: { constituencyKey: editingConstituency.id } }));
                      showToast('🔄 Reset constituency options to state defaults');
                    }
                  }}
                  className="text-xs text-gray-500 hover:text-gray-800 underline font-semibold cursor-pointer"
                >
                  Reset to State Defaults
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingConstituency(null)}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingConstOptions}
                  className="px-5 py-2 rounded-xl bg-[#F9C942] hover:bg-[#F5C754] text-black text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {isSavingConstOptions ? 'Saving...' : 'Save Voting Options to Database'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit News Article Modal */}
      {editingNewsItem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-lg w-full text-gray-900 shadow-2xl p-6 space-y-4 border border-gray-200">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-black text-base text-gray-900 flex items-center gap-2">
                <Pencil className="w-4 h-4 text-amber-600" />
                <span>Edit News Article</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingNewsItem(null)}
                className="text-gray-400 hover:text-gray-700 p-1 font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveEditedNews} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Headline *</label>
                <input
                  type="text"
                  value={editingNewsItem.title}
                  onChange={(e) => setEditingNewsItem((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-telugu"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Category</label>
                  <select
                    value={editingNewsItem.category}
                    onChange={(e) => setEditingNewsItem((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="Mahabubnagar">Mahabubnagar</option>
                    <option value="Hyderabad">Hyderabad</option>
                    <option value="Telangana">Telangana State</option>
                    <option value="Andhra Pradesh">Andhra Pradesh</option>
                    <option value="Elections 2026">Elections 2026</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Image URL or Upload</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={editingNewsItem.img}
                      onChange={(e) => setEditingNewsItem((prev) => ({ ...prev, img: e.target.value }))}
                      className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-2 text-xs font-mono"
                    />
                    <label className="px-2.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold cursor-pointer shrink-0">
                      <span>S3</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            uploadAdminAsset(file, 'news', 'DOCUMENT', (url) =>
                              setEditingNewsItem((prev) => ({ ...prev, img: url }))
                            );
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Summary</label>
                <input
                  type="text"
                  value={editingNewsItem.summary}
                  onChange={(e) => setEditingNewsItem((prev) => ({ ...prev, summary: e.target.value }))}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-telugu"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Full Article Content</label>
                <textarea
                  rows={4}
                  value={editingNewsItem.content}
                  onChange={(e) => setEditingNewsItem((prev) => ({ ...prev, content: e.target.value }))}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-telugu resize-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingNewsItem(null)}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#F9C942] hover:bg-[#F5C754] text-black text-xs font-extrabold shadow-sm cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

