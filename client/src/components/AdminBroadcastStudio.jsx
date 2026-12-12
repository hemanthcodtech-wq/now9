import React, { useState, useEffect, useCallback } from 'react';
import {
  Radio,
  Calendar,
  Clock,
  Film,
  Video,
  Youtube,
  Play,
  Square,
  Edit3,
  Trash2,
  MessageSquare,
  Send,
  Upload,
  CheckCircle2,
  Shield,
  Users,
  X,
  Reply,
  Globe,
  Image as ImageIcon,
  Save
} from 'lucide-react';
import {
  startLiveBroadcast,
  endLiveBroadcast,
  scheduleLiveBroadcast,
  updateLiveBroadcast,
  deleteRecordedSession,
  subscribeBroadcast,
  getActiveBroadcast,
  getScheduledBroadcasts,
  getRecordedSessions
} from '../data/liveBroadcastStore';
import { publicService } from '../services/publicService';
import { getSocketClient } from '../services/socketService';
import { uploadFileToS3 } from '../utils/s3Upload';
import { isYouTubeStreamUrl, getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from '../utils/streamUtils';
import AdminLanguageSelector from './AdminLanguageSelector';

const QUICK_TOPICS = [
  { topic: 'Breaking News Debate', title: '2026 ఎన్నికలు : ఎవరికి అవకాశాలు?' },
  { topic: 'Irrigation & Farmers', title: 'పాలమూరు-రంగారెడ్డి ఎత్తిపోతల & నీటి సమస్యలు' },
  { topic: 'Youth & Jobs', title: 'యువత ఉపాధి & జాబ్ క్యాలెండర్ హామీలు' },
  { topic: 'Public Welfare', title: 'రైతు సంక్షేమం & రుణమాఫీ అమలు' }
];

function toLocalDateTimeInput(isoOrDate) {
  const d = isoOrDate ? new Date(isoOrDate) : new Date(Date.now() + 30 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminBroadcastStudio({
  onLaunchCameraStudio,
  onSwitchToMobile,
  showToast = () => {}
}) {
  const [activeBroadcast, setActiveBroadcast] = useState(() => getActiveBroadcast());
  const [scheduledBroadcasts, setScheduledBroadcasts] = useState(() => getScheduledBroadcasts());
  const [recordedSessions, setRecordedSessions] = useState(() => getRecordedSessions());
  const [liveDuration, setLiveDuration] = useState(0);
  const [liveViewers, setLiveViewers] = useState(1);

  // Composer form (Start Now OR Schedule Future Stream) - empty inputs with clean placeholders
  const [studioMode, setStudioMode] = useState('LIVE_NOW'); // 'LIVE_NOW' | 'SCHEDULE'
  const [language, setLanguage] = useState('en'); // 'en' | 'te'
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [host, setHost] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [scheduledStartAt, setScheduledStartAt] = useState('');
  const [autoStart, setAutoStart] = useState(true);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  // Live Chat Console for active broadcast
  const [liveChatMessages, setLiveChatMessages] = useState([]);
  const [adminReplyInput, setAdminReplyInput] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);

  // Records Tab Filter & Modals
  const [recordsFilter, setRecordsFilter] = useState('ALL'); // 'ALL' | 'SCHEDULED' | 'RECORDED'
  const [endSaveModalOpen, setEndSaveModalOpen] = useState(false);
  const [endRecordingUrl, setEndRecordingUrl] = useState('');
  const [endNotes, setEndNotes] = useState('');
  const [editRecordModal, setEditRecordModal] = useState(null);
  const [chatTranscriptModal, setChatTranscriptModal] = useState(null);
  const [transcriptMessages, setTranscriptMessages] = useState([]);

  useEffect(() => {
    const unsub = subscribeBroadcast(({ activeBroadcast: ab, scheduledBroadcasts: sb, recordedSessions: rs }) => {
      if (ab) setActiveBroadcast(ab);
      if (Array.isArray(sb)) setScheduledBroadcasts(sb);
      if (Array.isArray(rs)) setRecordedSessions(rs);
    });
    return unsub;
  }, []);

  // Duration ticker when ON AIR
  useEffect(() => {
    if (!activeBroadcast?.isLive) {
      setLiveDuration(0);
      return undefined;
    }
    const tick = () => {
      const startTs = activeBroadcast.startedAt ? new Date(activeBroadcast.startedAt).getTime() : Date.now();
      setLiveDuration(Math.max(0, Math.floor((Date.now() - startTs) / 1000)));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [activeBroadcast?.isLive, activeBroadcast?.startedAt]);

  // Load persisted live chat + subscribe to real-time broadcast chat/viewers via Socket.IO
  const loadActiveChat = useCallback(async (broadcastId) => {
    if (!broadcastId || String(broadcastId).startsWith('live-')) return;
    try {
      const res = await publicService.listBroadcastChat(broadcastId);
      if (Array.isArray(res?.data)) setLiveChatMessages(res.data);
    } catch {}
  }, []);

  useEffect(() => {
    const bId = activeBroadcast?.isLive ? activeBroadcast.id : null;
    if (!bId) {
      setLiveChatMessages([]);
      return undefined;
    }
    loadActiveChat(bId);
    setLiveViewers(activeBroadcast.viewers || 1);

    const socket = getSocketClient();
    if (!socket) return undefined;

    socket.emit('subscribe:broadcast', bId);
    socket.emit('subscribe:admin');

    const onChat = (msg) => {
      if (String(msg.broadcastId) === String(bId)) {
        setLiveChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    };
    const onChatDeleted = ({ broadcastId, messageId }) => {
      if (String(broadcastId) === String(bId)) {
        setLiveChatMessages((prev) => prev.filter((m) => m.id !== messageId));
      }
    };
    const onViewers = ({ broadcastId, viewers }) => {
      if (String(broadcastId) === String(bId)) {
        setLiveViewers(viewers);
      }
    };

    socket.on('broadcast:chat', onChat);
    socket.on('broadcast:chat-deleted', onChatDeleted);
    socket.on('broadcast:viewers', onViewers);

    return () => {
      socket.emit('unsubscribe:broadcast', bId);
      socket.off('broadcast:chat', onChat);
      socket.off('broadcast:chat-deleted', onChatDeleted);
      socket.off('broadcast:viewers', onViewers);
    };
  }, [activeBroadcast?.isLive, activeBroadcast?.id, loadActiveChat]);

  const formatDuration = (sec) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleUploadAsset = async (file, folder, onSuccess) => {
    if (!file) return;
    try {
      setIsUploadingMedia(true);
      const url = await uploadFileToS3(file, folder);
      if (url) {
        onSuccess(url);
        showToast('✅ Media uploaded cleanly!');
      }
    } catch (err) {
      showToast(`⚠️ Upload failed: ${err.message}`);
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const handleSubmitStudio = async (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      showToast('⚠️ Please enter a broadcast title.');
      return;
    }

    const cleanUrl = videoUrl.trim();
    if (!cleanUrl) {
      showToast('⚠️ Please paste a YouTube Unlisted / Live Stream URL.');
      return;
    }

    const resolvedCastMode = isYouTubeStreamUrl(cleanUrl) ? 'YOUTUBE' : 'MP4';
    const resolvedThumb =
      thumbnailUrl.trim() ||
      (isYouTubeStreamUrl(cleanUrl) ? getYouTubeThumbnailUrl(cleanUrl) : '') ||
      '/assets/news_debate_studio.jpg';

    if (studioMode === 'SCHEDULE') {
      if (!scheduledStartAt) {
        showToast('⚠️ Please select scheduled date & time.');
        return;
      }
      try {
        await scheduleLiveBroadcast({
          title: cleanTitle,
          language,
          topic: topic.trim() || (language === 'te' ? 'లైవ్ న్యూస్ స్పెషల్' : 'Live News Special'),
          subtitle: subtitle.trim(),
          host: host.trim() || 'Now9 Prime Editor',
          constituency: 'Global (All Constituencies)',
          scheduledStartAt: new Date(scheduledStartAt).toISOString(),
          autoStart,
          chatEnabled,
          castMode: resolvedCastMode,
          visibilityMode: 'UNLISTED_WEBSITE',
          videoUrl: cleanUrl,
          thumbnailUrl: resolvedThumb
        });
        setTitle('');
        setTopic('');
        setSubtitle('');
        setHost('');
        setVideoUrl('');
        setThumbnailUrl('');
        setScheduledStartAt('');
        showToast('📅 Broadcast Scheduled! Slide-show card is now visible on the citizen website.');
      } catch (err) {
        showToast(`⚠️ Could not schedule: ${err.message}`);
      }
      return;
    }

    const started = startLiveBroadcast({
      title: cleanTitle,
      language,
      topic: topic.trim() || (language === 'te' ? 'లైవ్ న్యూస్ స్పెషల్' : 'Live News Special'),
      subtitle: subtitle.trim(),
      host: host.trim() || 'Now9 Prime Editor',
      constituency: 'Global (All Constituencies)',
      isGlobal: true,
      videoUrl: cleanUrl,
      thumbnailUrl: resolvedThumb,
      castMode: resolvedCastMode,
      visibilityMode: 'UNLISTED_WEBSITE',
      chatEnabled
    });
    setActiveBroadcast(started);
    setTitle('');
    setTopic('');
    setSubtitle('');
    setHost('');
    setVideoUrl('');
    setThumbnailUrl('');
    showToast('🔴 LIVE Broadcast is now ON AIR inside the website!');
  };

  const handleStartScheduledNow = (item) => {
    const started = startLiveBroadcast({
      scheduledId: item.id,
      title: item.title,
      language: item.language || 'en',
      topic: item.topic,
      subtitle: item.subtitle,
      host: item.host,
      videoUrl: item.videoUrl,
      thumbnailUrl: item.thumbnailUrl,
      castMode: item.castMode || 'YOUTUBE'
    });
    setActiveBroadcast(started);
    showToast(`🔴 Scheduled stream "${item.title}" is now LIVE!`);
  };

  const openEndAndSaveModal = () => {
    setEndRecordingUrl(activeBroadcast?.videoUrl || '');
    setEndNotes('');
    setEndSaveModalOpen(true);
  };

  const handleConfirmEndAndSave = async (e) => {
    e.preventDefault();
    await endLiveBroadcast({
      recordingUrl: endRecordingUrl.trim() || activeBroadcast?.videoUrl || '',
      notes: endNotes.trim()
    });
    setEndSaveModalOpen(false);
    showToast('⏹️ Stream ended & recording + chat transcript saved cleanly!');
  };

  const handleSendAdminChatReply = async (e) => {
    e.preventDefault();
    const targetId = activeBroadcast?.isLive ? activeBroadcast.id : chatTranscriptModal?.id;
    if (!targetId || !adminReplyInput.trim()) return;
    const text = adminReplyInput.trim();
    setAdminReplyInput('');

    try {
      const res = await publicService.postBroadcastChat(targetId, {
        message: text,
        replyToId: replyingTo?.id || null
      });
      setReplyingTo(null);
      if (res?.data) {
        if (chatTranscriptModal && String(chatTranscriptModal.id) === String(targetId)) {
          setTranscriptMessages((prev) => (prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data]));
        } else {
          setLiveChatMessages((prev) => (prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data]));
        }
      }
    } catch (err) {
      showToast(`⚠️ Chat reply failed: ${err.message}`);
    }
  };

  const handleDeleteChatMessage = async (broadcastId, messageId) => {
    try {
      await publicService.deleteBroadcastChat(broadcastId, messageId);
      setLiveChatMessages((prev) => prev.filter((m) => m.id !== messageId));
      setTranscriptMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch {}
  };

  const handleSaveEditedRecord = async (e) => {
    e.preventDefault();
    if (!editRecordModal) return;
    try {
      await updateLiveBroadcast(editRecordModal.id, {
        title: editRecordModal.title,
        language: editRecordModal.language === 'te' ? 'te' : 'en',
        topic: editRecordModal.topic,
        subtitle: editRecordModal.subtitle,
        host: editRecordModal.host,
        videoUrl: editRecordModal.videoUrl,
        recordingUrl: editRecordModal.recordingUrl,
        thumbnailUrl: editRecordModal.thumbnailUrl,
        notes: editRecordModal.notes,
        autoStart: editRecordModal.autoStart,
        chatEnabled: editRecordModal.chatEnabled,
        scheduledStartAt: editRecordModal.scheduledStartAtLocal
          ? new Date(editRecordModal.scheduledStartAtLocal).toISOString()
          : null
      });
      setEditRecordModal(null);
      showToast('✅ Broadcast record updated cleanly!');
    } catch (err) {
      showToast(`⚠️ Update failed: ${err.message}`);
    }
  };

  const openRecordChatReplay = async (rec) => {
    setChatTranscriptModal(rec);
    setTranscriptMessages([]);
    try {
      const res = await publicService.listBroadcastChat(rec.id);
      if (Array.isArray(res?.data)) setTranscriptMessages(res.data);
    } catch {}
  };

  const combinedRecords = [
    ...scheduledBroadcasts.map((s) => ({ ...s, _recordKind: 'SCHEDULED' })),
    ...recordedSessions.map((r) => ({ ...r, _recordKind: 'RECORDED' }))
  ].filter((item) => {
    if (recordsFilter === 'SCHEDULED') return item._recordKind === 'SCHEDULED';
    if (recordsFilter === 'RECORDED') return item._recordKind === 'RECORDED';
    return true;
  });

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
        <div>
          <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
            <Radio className="w-5 h-5 text-red-600 animate-pulse" />
            <span>News Live Streaming &amp; Broadcast Scheduler</span>
          </h2>
          <p className="text-xs text-gray-600 mt-0.5">
            Schedule upcoming streams, stream Unlisted YouTube / In-App Camera inside your website without redirects, reply in live chat, and archive recordings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeBroadcast?.isLive ? (
            <span className="px-3 py-1.5 rounded-full bg-red-600/15 text-red-600 border border-red-500/40 text-xs font-black flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-600 animate-ping" />
              <span>ON AIR • {liveViewers} Watching</span>
            </span>
          ) : (
            <span className="px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 text-xs font-bold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{scheduledBroadcasts.length} Scheduled • {recordedSessions.length} Recordings</span>
            </span>
          )}
        </div>
      </div>

      {/* PANEL 1: ON-AIR MONITOR + LIVE ADMIN CHAT (or GO LIVE / SCHEDULE STUDIO) */}
      <div className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-4 shadow-xl text-white">
        {activeBroadcast?.isLive ? (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-red-500/20">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black uppercase flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                    <span>ON AIR</span>
                  </span>
                  <span className="text-xs font-mono text-emerald-400 bg-black/60 px-2 py-0.5 rounded border border-emerald-500/30">
                    ⏱ {formatDuration(liveDuration)}
                  </span>
                  <span className="text-xs font-bold text-amber-300 bg-black/60 px-2.5 py-0.5 rounded border border-amber-500/30 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>{liveViewers} Citizens Live</span>
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-sky-300 font-bold">
                    {activeBroadcast.topic || 'Breaking News'}
                  </span>
                </div>
                <h3 className="text-base font-black text-white font-telugu mt-1.5">{activeBroadcast.title}</h3>
                <p className="text-xs text-gray-400">Host: {activeBroadcast.host} • Embedded Private Website Stream (No Login Needed)</p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {onSwitchToMobile && (
                  <button
                    type="button"
                    onClick={onSwitchToMobile}
                    className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-400/40 text-xs font-bold cursor-pointer"
                  >
                    Preview Citizen View 📱
                  </button>
                )}
                <button
                  type="button"
                  onClick={openEndAndSaveModal}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow-lg cursor-pointer flex items-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                  <span>End Stream &amp; Save Recording</span>
                </button>
              </div>
            </div>

            {/* Split View: Stream Monitor + Live Admin Chat Moderation/Replies */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              <div className="lg:col-span-3 rounded-xl overflow-hidden border border-red-500/30 bg-black aspect-video">
                {isYouTubeStreamUrl(activeBroadcast.videoUrl) ? (
                  <iframe
                    src={getYouTubeEmbedUrl(activeBroadcast.videoUrl, { autoplay: true, muted: true, controls: true, noCookie: true })}
                    title={activeBroadcast.title}
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                ) : (
                  <video
                    src={activeBroadcast.videoUrl || 'https://assets.mixkit.co/videos/preview/mixkit-news-anchor-talking-on-a-studio-set-41315-large.mp4'}
                    poster={activeBroadcast.thumbnailUrl || '/assets/news_debate_studio.jpg'}
                    controls
                    autoPlay
                    muted
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              {/* Real-Time Admin Chat & Reply Console */}
              <div className="lg:col-span-2 rounded-xl bg-[#13131D] border border-[#27273A] flex flex-col h-72 lg:h-auto max-h-80 overflow-hidden">
                <div className="px-3 py-2 border-b border-[#222234] flex items-center justify-between bg-[#171724]">
                  <span className="text-xs font-extrabold flex items-center gap-1.5 text-amber-300">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Live Viewer Chat ({liveChatMessages.length})</span>
                  </span>
                  <span className="text-[9px] text-emerald-400 font-bold">Auto-Saved to Archive ✓</span>
                </div>

                <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                  {liveChatMessages.length === 0 ? (
                    <p className="text-[11px] text-gray-500 text-center py-8">
                      Waiting for viewer messages. You can reply to citizens here in real time!
                    </p>
                  ) : (
                    liveChatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-2 rounded-lg text-[11px] border ${
                          msg.isAdminReply
                            ? 'bg-amber-500/15 border-amber-400/40'
                            : 'bg-[#191926] border-white/5'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={`font-black text-[10px] ${msg.isAdminReply ? 'text-amber-300' : 'text-sky-300'}`}>
                            {msg.authorName}
                            {msg.isAdminReply && ' • ADMIN'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] text-gray-500">{msg.time}</span>
                            <button
                              type="button"
                              onClick={() => setReplyingTo(msg)}
                              className="text-gray-400 hover:text-amber-300 cursor-pointer"
                              title="Reply to citizen"
                            >
                              <Reply className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteChatMessage(activeBroadcast.id, msg.id)}
                              className="text-gray-500 hover:text-red-400 cursor-pointer"
                              title="Delete message"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        {msg.replyToAuthor && (
                          <p className="text-[9px] text-amber-200/75 mt-0.5 italic">
                            Replying to {msg.replyToAuthor}: &ldquo;{msg.replyToSnippet}&rdquo;
                          </p>
                        )}
                        <p className="text-gray-100 mt-0.5">{msg.message}</p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendAdminChatReply} className="p-2 border-t border-[#222234] bg-[#161622] space-y-1.5">
                  {replyingTo && (
                    <div className="flex items-center justify-between px-2 py-1 rounded bg-amber-500/15 text-[9.5px] text-amber-300">
                      <span className="truncate">Replying to {replyingTo.authorName}</span>
                      <button type="button" onClick={() => setReplyingTo(null)} className="cursor-pointer font-bold">✕</button>
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={adminReplyInput}
                      onChange={(e) => setAdminReplyInput(e.target.value)}
                      placeholder="Reply as Now9 Studio Admin..."
                      className="flex-1 bg-[#101018] border border-[#2B2B3E] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={!adminReplyInput.trim()}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 text-black font-black text-xs disabled:opacity-40 cursor-pointer flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" />
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        ) : (
          /* SETUP FORM: GO LIVE NOW or SCHEDULE STREAM */
          <form onSubmit={handleSubmitStudio} className="space-y-4">
            {/* Mode Switcher: Go Live Now vs Schedule Live Stream */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E1E2C]">
              <div className="flex items-center gap-2 p-1 rounded-xl bg-[#161622] border border-[#262638] w-fit">
                <button
                  type="button"
                  onClick={() => setStudioMode('LIVE_NOW')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer flex items-center gap-1.5 ${
                    studioMode === 'LIVE_NOW' ? 'bg-red-600 text-white shadow' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>Go Live Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('SCHEDULE')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black cursor-pointer flex items-center gap-1.5 ${
                    studioMode === 'SCHEDULE' ? 'bg-amber-400 text-black shadow' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Schedule Live Stream</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                <Shield className="w-3 h-3" />
                <span>YouTube Unlisted = Hidden on YouTube, Plays Private Inside Website (No Login)</span>
              </div>
            </div>

            <AdminLanguageSelector
              value={language}
              onChange={setLanguage}
              label="Stream Language (Shown to Viewers)"
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="text-[11px] font-bold text-gray-300 block mb-1">
                  {language === 'te' ? 'ప్రసార శీర్షిక (Broadcast Title in Telugu) *' : 'Broadcast Title *'}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    language === 'te'
                      ? 'ఉదా. 2026 ఎన్నికలు : ప్రత్యేక లైవ్ చర్చ'
                      : 'e.g. Budget 2026 Special Townhall Live'
                  }
                  className={`w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 ${
                    language === 'te' ? 'font-telugu' : ''
                  }`}
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-300 block mb-1">Topic / Program Tag</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Breaking News Debate"
                  className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-gray-300 block mb-1">Host / Anchor</label>
                <input
                  type="text"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="e.g. Now9 Prime Editor"
                  className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[11px] font-bold text-gray-300 block mb-1">Subtitle / Description</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Short briefing shown on scheduled card & live player..."
                  className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>
            </div>

            {/* Scheduled Date & Auto-Start Options */}
            {studioMode === 'SCHEDULE' && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="text-[11px] font-bold text-amber-300 block mb-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Scheduled Start Date &amp; Time *</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledStartAt}
                    onChange={(e) => setScheduledStartAt(e.target.value)}
                    onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch {} }}
                    style={{ colorScheme: 'dark' }}
                    className="w-full bg-[#12121A] border border-amber-400/40 rounded-xl px-3 py-2 text-xs text-white outline-none cursor-pointer"
                    required
                  />
                </div>
                <div className="space-y-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoStart}
                      onChange={(e) => setAutoStart(e.target.checked)}
                      className="rounded accent-amber-400"
                    />
                    <span className="font-bold text-white">Auto-start broadcast when countdown hits zero</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={chatEnabled}
                      onChange={(e) => setChatEnabled(e.target.checked)}
                      className="rounded accent-amber-400"
                    />
                    <span className="text-gray-300">Enable Viewer Chat &amp; Pre-Show Q&amp;A</span>
                  </label>
                </div>
              </div>
            )}

            {/* YouTube / Stream URL + Cover Thumbnail S3 Upload */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-gray-300 flex items-center gap-1.5">
                  <Youtube className="w-3.5 h-3.5 text-red-500" />
                  <span>YouTube Unlisted / Live Stream URL *</span>
                </label>
                <input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://youtube.com/live/... (Set stream to UNLISTED on YouTube Studio)"
                  className="w-full bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-500 font-mono"
                  required
                />
                <p className="text-[10px] text-gray-400">
                  Set stream visibility to <strong>Unlisted</strong> on YouTube Studio so it stays hidden on YouTube while playing inside our website without login or redirects.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-gray-300 block">
                  Card Cover Image / Thumbnail (Shown on Scheduled Card)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={thumbnailUrl}
                    onChange={(e) => setThumbnailUrl(e.target.value)}
                    placeholder="Image URL (or upload S3 photo ->)"
                    className="flex-1 bg-[#12121A] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
                  />
                  <label className="px-3 py-2 rounded-xl bg-[#1D1D2B] hover:bg-[#28283B] border border-[#323246] text-amber-300 text-xs font-bold cursor-pointer flex items-center gap-1 shrink-0">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{isUploadingMedia ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadAsset(f, 'broadcasts/covers', setThumbnailUrl);
                      }}
                    />
                  </label>
                </div>
                {(thumbnailUrl || isYouTubeStreamUrl(videoUrl)) && (
                  <div className="flex items-center gap-2 p-1.5 rounded-xl bg-[#151520] border border-white/10">
                    <img
                      src={thumbnailUrl || getYouTubeThumbnailUrl(videoUrl)}
                      alt="Cover preview"
                      className="w-16 h-10 object-cover rounded-lg"
                    />
                    <span className="text-[10px] text-emerald-400 font-semibold">Cover image ready for website slideshow ✓</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Topics */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-gray-500 font-semibold">Quick Topics:</span>
              {QUICK_TOPICS.map((item) => (
                <button
                  key={item.topic}
                  type="button"
                  onClick={() => {
                    setTopic(item.topic);
                    setTitle(item.title);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#161622] hover:bg-[#202032] border border-[#282838] text-[10px] text-gray-300 hover:text-amber-300 cursor-pointer font-telugu"
                >
                  {item.topic}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                className={`px-6 py-2.5 rounded-xl font-black text-xs shadow-lg cursor-pointer flex items-center gap-2 ${
                  studioMode === 'SCHEDULE'
                    ? 'bg-amber-400 hover:bg-amber-300 text-black'
                    : 'bg-gradient-to-r from-red-600 via-rose-600 to-amber-500 text-white'
                }`}
              >
                {studioMode === 'SCHEDULE' ? <Calendar className="w-4 h-4" /> : <Radio className="w-4 h-4 animate-pulse" />}
                <span>
                  {studioMode === 'SCHEDULE' ? 'Publish Scheduled Live Card 📅' : 'Start Live Broadcast Now 🔴'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* PANEL 2: FULL SCHEDULED & RECORDED BROADCAST RECORDS MANAGER */}
      <div className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-4 shadow-xl text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1E1E2C]">
          <div>
            <h3 className="text-sm font-black flex items-center gap-2">
              <Film className="w-4 h-4 text-amber-400" />
              <span>Scheduled Streams &amp; Saved Broadcast Records ({combinedRecords.length})</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Full lifecycle ledger: start early, edit topic/schedule/cover, attach S3 MP4 recordings, review saved viewer chat, or delete.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-[#161622] p-1 rounded-xl border border-[#262638]">
            {[
              { id: 'ALL', label: 'All Records' },
              { id: 'SCHEDULED', label: `Scheduled (${scheduledBroadcasts.length})` },
              { id: 'RECORDED', label: `Recorded (${recordedSessions.length})` }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRecordsFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                  recordsFilter === f.id ? 'bg-amber-400 text-black font-black' : 'text-gray-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {combinedRecords.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-[#13131C] border border-[#222232] text-gray-400 text-xs">
            No scheduled or recorded broadcasts match this filter. Use the studio above to schedule or conduct a live broadcast.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {combinedRecords.map((rec) => {
              const isSched = rec._recordKind === 'SCHEDULED';
              return (
                <div
                  key={rec.id}
                  className="rounded-xl overflow-hidden bg-[#13131C] border border-[#242434] flex flex-col justify-between"
                >
                  <div className="relative aspect-video bg-black">
                    <img
                      src={rec.thumbnailUrl || rec.thumbnail || '/assets/news_debate_studio.jpg'}
                      alt={rec.title}
                      className="w-full h-full object-cover opacity-85"
                    />
                    <span
                      className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                        isSched ? 'bg-amber-400 text-black' : 'bg-black/80 text-emerald-400 border border-emerald-500/40'
                      }`}
                    >
                      {isSched ? '📅 SCHEDULED' : rec.recordingSaved ? '💾 SAVED RECORDING' : '🎬 ENDED'}
                    </span>
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-[8.5px] font-bold text-gray-200 flex items-center gap-1">
                      <span>{rec.language === 'te' ? '🇮🇳 తెలుగు' : '🇬🇧 EN'}</span>
                      <span>•</span>
                      <span>{rec.topic || 'News'}</span>
                    </span>
                    {!isSched && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white">
                        ⏱ {rec.duration || '00:00'}
                      </span>
                    )}
                  </div>

                  <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                    <div>
                      <h4 className="font-telugu text-xs font-bold text-white line-clamp-2">{rec.title}</h4>
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        {rec.host} • 💬 {rec.chatMessagesCount || 0} chat msgs
                      </p>
                      <p className="text-[9.5px] text-amber-300 mt-0.5">
                        {isSched && rec.scheduledStartAt
                          ? `🕒 Starts: ${new Date(rec.scheduledStartAt).toLocaleString()}`
                          : `📅 ${rec.date || 'Recorded'} • ${rec.views || '0 views'}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-[#1F1F2E] flex-wrap">
                      {isSched && !activeBroadcast?.isLive && (
                        <button
                          type="button"
                          onClick={() => handleStartScheduledNow(rec)}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-black cursor-pointer flex items-center gap-1"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Go Live</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openRecordChatReplay(rec)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>Replay &amp; Chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditRecordModal({
                            ...rec,
                            scheduledStartAtLocal: rec.scheduledStartAt ? toLocalDateTimeInput(rec.scheduledStartAt) : ''
                          })
                        }
                        className="p-1.5 rounded-lg bg-[#1D1D2B] hover:bg-[#28283B] text-sky-300 cursor-pointer"
                        title="Edit record / attach recording"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteRecordedSession(rec.id);
                          showToast('🗑️ Broadcast record deleted.');
                        }}
                        className="p-1.5 rounded-lg bg-[#1D1D2B] hover:bg-red-500/20 text-red-400 cursor-pointer ml-auto"
                        title="Delete record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* END BROADCAST & SAVE RECORDING MODAL */}
      {endSaveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmEndAndSave}
            className="w-full max-w-md rounded-2xl bg-[#13131D] border border-[#2D2D42] p-5 space-y-3 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#242436]">
              <h3 className="text-sm font-black flex items-center gap-2">
                <Save className="w-4 h-4 text-emerald-400" />
                <span>End Live Stream &amp; Save Recording</span>
              </h3>
              <button type="button" onClick={() => setEndSaveModalOpen(false)} className="text-gray-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-gray-300">
              All {liveChatMessages.length} live chat messages and admin replies are preserved automatically alongside the saved stream record.
            </p>
            <div>
              <label className="text-[11px] font-bold text-gray-300 block mb-1">
                Recording / Replay Video URL (YouTube Unlisted VOD or S3 MP4)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={endRecordingUrl}
                  onChange={(e) => setEndRecordingUrl(e.target.value)}
                  placeholder="https://youtu.be/... or S3 MP4 URL"
                  className="flex-1 bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
                <label className="px-3 py-2 rounded-xl bg-[#1F1F2E] text-amber-300 text-xs font-bold cursor-pointer flex items-center gap-1 shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploadingMedia ? '...' : 'Upload MP4'}</span>
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAsset(f, 'broadcasts/recordings', setEndRecordingUrl);
                    }}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-300 block mb-1">Editorial Summary / Archive Notes</label>
              <textarea
                rows={2}
                value={endNotes}
                onChange={(e) => setEndNotes(e.target.value)}
                placeholder="Key highlights or summary from this live broadcast..."
                className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl p-2.5 text-xs text-white resize-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEndSaveModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black cursor-pointer"
              >
                End Broadcast &amp; Save Archive
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT BROADCAST RECORD MODAL */}
      {editRecordModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditedRecord}
            className="w-full max-w-lg rounded-2xl bg-[#13131D] border border-[#2D2D42] p-5 space-y-3 text-white shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#242436]">
              <h3 className="text-sm font-black">Edit Broadcast Record</h3>
              <button type="button" onClick={() => setEditRecordModal(null)} className="text-gray-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="col-span-2">
                <AdminLanguageSelector
                  value={editRecordModal.language || 'en'}
                  onChange={(lang) => setEditRecordModal((p) => ({ ...p, language: lang }))}
                  label="Stream Language"
                  compact
                />
              </div>
              <div className="col-span-2">
                <label className="text-[10px] font-bold text-gray-400 block mb-1">Title</label>
                <input
                  type="text"
                  value={editRecordModal.title || ''}
                  onChange={(e) => setEditRecordModal((p) => ({ ...p, title: e.target.value }))}
                  className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white"
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-gray-400 block mb-1">Topic Tag</label>
                <input
                  type="text"
                  value={editRecordModal.topic || ''}
                  onChange={(e) => setEditRecordModal((p) => ({ ...p, topic: e.target.value }))}
                  className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-gray-400 block mb-1">Host</label>
                <input
                  type="text"
                  value={editRecordModal.host || ''}
                  onChange={(e) => setEditRecordModal((p) => ({ ...p, host: e.target.value }))}
                  className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              {editRecordModal.status === 'SCHEDULED' && (
                <div className="col-span-2">
                  <label className="text-[10px] font-bold text-amber-300 block mb-1">Scheduled Start Date/Time</label>
                  <input
                    type="datetime-local"
                    value={editRecordModal.scheduledStartAtLocal || ''}
                    onChange={(e) => setEditRecordModal((p) => ({ ...p, scheduledStartAtLocal: e.target.value }))}
                    onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch {} }}
                    style={{ colorScheme: 'dark' }}
                    className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white cursor-pointer"
                  />
                </div>
              )}
              <div className="col-span-2">
                <label className="text-[10px] font-bold text-gray-400 block mb-1">YouTube Unlisted / Stream URL</label>
                <input
                  type="url"
                  value={editRecordModal.videoUrl || ''}
                  onChange={(e) => setEditRecordModal((p) => ({ ...p, videoUrl: e.target.value }))}
                  className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="text-[10px] font-bold text-gray-400 block mb-1">Saved Recording Archive URL (Optional S3 MP4)</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={editRecordModal.recordingUrl || ''}
                    onChange={(e) => setEditRecordModal((p) => ({ ...p, recordingUrl: e.target.value }))}
                    className="flex-1 bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                  <label className="px-3 py-2 rounded-xl bg-[#1D1D2B] text-amber-300 text-xs font-bold cursor-pointer shrink-0">
                    Upload MP4
                    <input
                      type="file"
                      accept="video/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          handleUploadAsset(f, 'broadcasts/recordings', (url) =>
                            setEditRecordModal((p) => ({ ...p, recordingUrl: url }))
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="col-span-2">
                <label className="text-[10px] font-bold text-gray-400 block mb-1">Cover Photo URL / S3 Upload</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={editRecordModal.thumbnailUrl || ''}
                    onChange={(e) => setEditRecordModal((p) => ({ ...p, thumbnailUrl: e.target.value }))}
                    className="flex-1 bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                  <label className="px-3 py-2 rounded-xl bg-[#1D1D2B] text-amber-300 text-xs font-bold cursor-pointer shrink-0">
                    Upload Img
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          handleUploadAsset(f, 'broadcasts/covers', (url) =>
                            setEditRecordModal((p) => ({ ...p, thumbnailUrl: url }))
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="col-span-2">
                <label className="text-[10px] font-bold text-gray-400 block mb-1">Archive Notes</label>
                <textarea
                  rows={2}
                  value={editRecordModal.notes || ''}
                  onChange={(e) => setEditRecordModal((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl p-2 text-xs text-white resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditRecordModal(null)} className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-amber-400 text-black text-xs font-black cursor-pointer">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SAVED RECORDING + CHAT ARCHIVE MODAL */}
      {chatTranscriptModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[#13131D] border border-[#2D2D42] p-5 space-y-3 text-white shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-[#242436]">
              <div>
                <h3 className="text-sm font-black font-telugu">{chatTranscriptModal.title}</h3>
                <p className="text-[10px] text-gray-400">
                  {chatTranscriptModal.topic} • {chatTranscriptModal.host} • Saved Recording &amp; Chat Log
                </p>
              </div>
              <button type="button" onClick={() => setChatTranscriptModal(null)} className="text-gray-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1 min-h-0 overflow-hidden">
              <div className="aspect-video rounded-xl overflow-hidden bg-black border border-white/10">
                {isYouTubeStreamUrl(chatTranscriptModal.recordingUrl || chatTranscriptModal.videoUrl) ? (
                  <iframe
                    src={getYouTubeEmbedUrl(chatTranscriptModal.recordingUrl || chatTranscriptModal.videoUrl, {
                      autoplay: false,
                      muted: false,
                      controls: true,
                      noCookie: true
                    })}
                    title={chatTranscriptModal.title}
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                ) : (chatTranscriptModal.recordingUrl || chatTranscriptModal.videoUrl) ? (
                  <video
                    src={chatTranscriptModal.recordingUrl || chatTranscriptModal.videoUrl}
                    controls
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={chatTranscriptModal.thumbnailUrl || '/assets/news_debate_studio.jpg'}
                    alt={chatTranscriptModal.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="flex flex-col rounded-xl bg-[#0D0D14] border border-[#242436] max-h-72 overflow-hidden">
                <div className="px-3 py-2 border-b border-[#1E1E2C] text-xs font-bold text-amber-300">
                  Saved Live Chat ({transcriptMessages.length})
                </div>
                <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                  {transcriptMessages.length === 0 ? (
                    <p className="text-[11px] text-gray-500 text-center py-6">No chat messages saved for this stream.</p>
                  ) : (
                    transcriptMessages.map((m) => (
                      <div key={m.id} className="p-2 rounded-lg bg-[#161622] text-[10.5px]">
                        <div className="flex items-center justify-between">
                          <span className={`font-black ${m.isAdminReply ? 'text-amber-300' : 'text-sky-300'}`}>
                            {m.authorName} {m.isAdminReply ? '• ADMIN' : ''}
                          </span>
                          <span className="text-[9px] text-gray-500">{m.time}</span>
                        </div>
                        <p className="text-gray-200 mt-0.5">{m.message}</p>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendAdminChatReply} className="p-2 border-t border-[#1E1E2C] flex gap-1.5">
                  <input
                    type="text"
                    value={adminReplyInput}
                    onChange={(e) => setAdminReplyInput(e.target.value)}
                    placeholder="Add post-stream admin note/reply..."
                    className="flex-1 bg-[#14141F] border border-[#2B2B3E] rounded-lg px-2.5 py-1 text-[11px] text-white outline-none"
                  />
                  <button type="submit" className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[11px] font-black cursor-pointer">
                    Send
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
