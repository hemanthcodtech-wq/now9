import React, { useState, useEffect, useCallback } from 'react';
import {
  Film,
  Youtube,
  BarChart3,
  MessageSquare,
  Download,
  Play,
  Edit3,
  Trash2,
  Plus,
  Search,
  Upload,
  X,
  Send,
  Users,
  Clock,
  Image as ImageIcon
} from 'lucide-react';
import { publicService } from '../services/publicService';
import { uploadFileToS3 } from '../utils/s3Upload';
import {
  subscribeBroadcast,
  getRecordedSessions,
  updateLiveBroadcast,
  deleteRecordedSession
} from '../data/liveBroadcastStore';
import { isYouTubeStreamUrl, getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from '../utils/streamUtils';
import AdminLanguageSelector from './AdminLanguageSelector';

export default function AdminStreamRecordings({ showToast = () => {} }) {
  const [recordings, setRecordings] = useState(() => getRecordedSessions());
  const [analytics, setAnalytics] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Empty inputs with clean placeholders (no default values)
  const [recLanguage, setRecLanguage] = useState('en');
  const [recTitle, setRecTitle] = useState('');
  const [recTopic, setRecTopic] = useState('');
  const [recHost, setRecHost] = useState('');
  const [recUrl, setRecUrl] = useState('');
  const [recDuration, setRecDuration] = useState('');
  const [recThumb, setRecThumb] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Modals: Replay + Chat Data & Edit Recording
  const [replayModal, setReplayModal] = useState(null);
  const [replayChats, setReplayChats] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [editModal, setEditModal] = useState(null);

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await publicService.getBroadcastAnalytics();
      if (res?.data) setAnalytics(res.data);
    } catch {}
  }, []);

  useEffect(() => {
    loadAnalytics();
    const unsub = subscribeBroadcast(({ recordedSessions }) => {
      if (Array.isArray(recordedSessions)) setRecordings(recordedSessions);
      loadAnalytics();
    });
    return unsub;
  }, [loadAnalytics]);

  const handleSaveRecording = async (e) => {
    e.preventDefault();
    if (!recTitle.trim() || !recUrl.trim()) {
      showToast('⚠️ Please enter both Recording Title and YouTube / Video URL.');
      return;
    }
    try {
      setIsSaving(true);
      await publicService.saveBroadcastRecording({
        title: recTitle.trim(),
        language: recLanguage,
        topic: recTopic.trim() || undefined,
        host: recHost.trim() || undefined,
        recordingUrl: recUrl.trim(),
        thumbnailUrl:
          recThumb.trim() ||
          (isYouTubeStreamUrl(recUrl) ? getYouTubeThumbnailUrl(recUrl) : '') ||
          undefined,
        duration: recDuration.trim() || undefined,
        notes: recNotes.trim() || undefined
      });
      setRecTitle('');
      setRecTopic('');
      setRecHost('');
      setRecUrl('');
      setRecDuration('');
      setRecThumb('');
      setRecNotes('');
      await loadAnalytics();
      showToast('💾 Stream recording & YouTube link saved to archive!');
    } catch (err) {
      showToast(`⚠️ Save failed: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUploadAsset = async (file, folder, setter) => {
    if (!file) return;
    try {
      setIsUploading(true);
      const url = await uploadFileToS3(file, folder);
      if (url) {
        setter(url);
        showToast('✅ Uploaded to cloud cleanly!');
      }
    } catch (err) {
      showToast(`⚠️ Upload failed: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const openReplayAndChats = async (rec) => {
    setReplayModal(rec);
    setReplayChats([]);
    try {
      const res = await publicService.listBroadcastChat(rec.id);
      if (Array.isArray(res?.data)) setReplayChats(res.data);
    } catch {}
  };

  const handleSendArchiveReply = async (e) => {
    e.preventDefault();
    if (!replayModal || !replyText.trim()) return;
    const text = replyText.trim();
    setReplyText('');
    try {
      const res = await publicService.postBroadcastChat(replayModal.id, { message: text });
      if (res?.data) {
        setReplayChats((prev) => [...prev, res.data]);
        loadAnalytics();
      }
    } catch (err) {
      showToast(`⚠️ Reply failed: ${err.message}`);
    }
  };

  const handleExportChatCsv = (rec, chats) => {
    const headers = ['Timestamp', 'Author', 'Role', 'ReplyTo', 'Message'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = chats.map((c) => [
      esc(c.createdAt ? new Date(c.createdAt).toISOString() : c.time),
      esc(c.authorName),
      esc(c.isAdminReply ? 'ADMIN' : 'CITIZEN'),
      esc(c.replyToAuthor || ''),
      esc(c.message)
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stream-chat-${rec.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📥 Saved chat transcript exported as CSV!');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editModal) return;
    try {
      await updateLiveBroadcast(editModal.id, {
        title: editModal.title,
        language: editModal.language === 'te' ? 'te' : 'en',
        topic: editModal.topic,
        host: editModal.host,
        recordingUrl: editModal.recordingUrl,
        videoUrl: editModal.recordingUrl,
        thumbnailUrl: editModal.thumbnailUrl,
        duration: editModal.duration,
        notes: editModal.notes
      });
      setEditModal(null);
      loadAnalytics();
      showToast('✅ Stream recording updated!');
    } catch (err) {
      showToast(`⚠️ Update failed: ${err.message}`);
    }
  };

  const filteredRecordings = recordings.filter((r) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      r.title?.toLowerCase().includes(q) ||
      r.topic?.toLowerCase().includes(q) ||
      r.host?.toLowerCase().includes(q)
    );
  });

  const maxChartVal = Math.max(
    1,
    ...(analytics?.topStreams || []).map((s) => Math.max(s.viewers || 0, s.chats || 0))
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
        <div>
          <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
            <Film className="w-5 h-5 text-amber-600" />
            <span>Manage Stream Recordings, Saved Chats &amp; Analytics</span>
          </h2>
          <p className="text-xs text-gray-600 mt-0.5">
            Save YouTube stream recording links or MP4s, inspect viewer &amp; chat engagement analytics, and export saved chat transcripts.
          </p>
        </div>
      </div>

      {/* Analytics KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] text-white">
          <span className="text-[11px] text-gray-400 font-semibold flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-amber-400" />
            Archived Streams
          </span>
          <p className="text-2xl font-black text-amber-400 mt-1">{analytics?.totalRecordings ?? recordings.length}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] text-white">
          <span className="text-[11px] text-gray-400 font-semibold flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-sky-400" />
            Cumulative Peak Viewers
          </span>
          <p className="text-2xl font-black text-sky-400 mt-1">{(analytics?.totalViewers || 0).toLocaleString()}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] text-white">
          <span className="text-[11px] text-gray-400 font-semibold flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
            Saved Chat Messages
          </span>
          <p className="text-2xl font-black text-emerald-400 mt-1">{analytics?.totalChatMessages || 0}</p>
        </div>
        <div className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] text-white">
          <span className="text-[11px] text-gray-400 font-semibold flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-rose-400" />
            Admin Replies / Citizen
          </span>
          <p className="text-2xl font-black text-rose-400 mt-1">
            {analytics?.adminRepliesCount || 0} / {analytics?.citizenMessagesCount || 0}
          </p>
        </div>
      </div>

      {/* Stream Engagement Chart + Save Recording YouTube Link Form */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Form: Save YouTube / MP4 Recording Link */}
        <form
          onSubmit={handleSaveRecording}
          className="lg:col-span-3 p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-3 text-white shadow-xl"
        >
          <h3 className="text-sm font-black flex items-center gap-2">
            <Plus className="w-4 h-4 text-amber-400" />
            <span>Save Stream Recording / YouTube VOD Link</span>
          </h3>

          <AdminLanguageSelector
            value={recLanguage}
            onChange={setRecLanguage}
            label="Recording Language"
            compact
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="Recording Title *"
              className="bg-[#14141E] border border-[#2A2A3C] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              required
            />
            <input
              type="text"
              value={recTopic}
              onChange={(e) => setRecTopic(e.target.value)}
              placeholder="Topic / Program Category"
              className="bg-[#14141E] border border-[#2A2A3C] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
            <input
              type="text"
              value={recHost}
              onChange={(e) => setRecHost(e.target.value)}
              placeholder="Anchor / Host Name"
              className="bg-[#14141E] border border-[#2A2A3C] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
            <input
              type="text"
              value={recDuration}
              onChange={(e) => setRecDuration(e.target.value)}
              placeholder="Duration (e.g. 42:15)"
              className="bg-[#14141E] border border-[#2A2A3C] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex gap-2">
            <input
              type="url"
              value={recUrl}
              onChange={(e) => setRecUrl(e.target.value)}
              placeholder="Paste YouTube Unlisted/VOD URL or S3 MP4 Link *"
              className="flex-1 bg-[#14141E] border border-[#2A2A3C] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-500 font-mono"
              required
            />
            <label className="px-3 py-2 rounded-xl bg-[#1D1D2B] hover:bg-[#28283B] border border-[#323246] text-amber-300 text-xs font-bold cursor-pointer flex items-center gap-1 shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>{isUploading ? '...' : 'Upload MP4'}</span>
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => handleUploadAsset(e.target.files?.[0], 'broadcasts/recordings', setRecUrl)}
              />
            </label>
          </div>

          <div className="flex gap-2">
            <input
              type="url"
              value={recThumb}
              onChange={(e) => setRecThumb(e.target.value)}
              placeholder="Cover Photo URL (optional — auto-fills from YouTube)"
              className="flex-1 bg-[#14141E] border border-[#2A2A3C] rounded-xl px-3 py-2 text-xs text-white outline-none font-mono"
            />
            <label className="px-3 py-2 rounded-xl bg-[#1D1D2B] hover:bg-[#28283B] border border-[#323246] text-sky-300 text-xs font-bold cursor-pointer flex items-center gap-1 shrink-0">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Cover Pic</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUploadAsset(e.target.files?.[0], 'broadcasts/covers', setRecThumb)}
              />
            </label>
          </div>

          <textarea
            rows={2}
            value={recNotes}
            onChange={(e) => setRecNotes(e.target.value)}
            placeholder="Editorial summary or key takeaways from this stream..."
            className="w-full bg-[#14141E] border border-[#2A2A3C] rounded-xl p-2.5 text-xs text-white outline-none resize-none"
          />

          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs cursor-pointer disabled:opacity-50"
          >
            {isSaving ? 'Saving Recording...' : 'Save Recording & Link to Archive 💾'}
          </button>
        </form>

        {/* Chart: Top Streams Performance */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] text-white space-y-3 shadow-xl">
          <h3 className="text-sm font-black flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            <span>Stream Engagement Analysis</span>
          </h3>
          <p className="text-[10.5px] text-gray-400">Viewers (Blue) vs Saved Chats (Emerald) across recent recordings</p>

          <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
            {(!analytics?.topStreams || analytics.topStreams.length === 0) ? (
              <p className="text-xs text-gray-500 py-8 text-center">No stream analytics available yet.</p>
            ) : (
              analytics.topStreams.map((s) => (
                <div key={s.id} className="space-y-1">
                  <div className="flex justify-between text-[10.5px]">
                    <span className="font-bold text-white truncate max-w-[68%]">{s.title}</span>
                    <span className="text-gray-400 font-mono">👁 {s.viewers} • 💬 {s.chats}</span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-1.5 rounded-full bg-[#1C1C28] overflow-hidden">
                      <div
                        className="h-full bg-sky-400 rounded-full"
                        style={{ width: `${Math.max(4, (s.viewers / maxChartVal) * 100)}%` }}
                      />
                    </div>
                    <div className="h-1.5 rounded-full bg-[#1C1C28] overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 rounded-full"
                        style={{ width: `${Math.max(4, (s.chats / maxChartVal) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Saved Recordings Archive Grid */}
      <div className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-4 text-white shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1E1E2C]">
          <h3 className="text-sm font-black">Saved Recordings &amp; Chat Archives ({filteredRecordings.length})</h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search title, topic, or host..."
              className="w-full bg-[#14141E] border border-[#2A2A3C] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white outline-none"
            />
          </div>
        </div>

        {filteredRecordings.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-8">No recorded streams found.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredRecordings.map((rec) => (
              <div key={rec.id} className="rounded-xl overflow-hidden bg-[#13131C] border border-[#242434] flex flex-col justify-between">
                <div className="relative aspect-video bg-black">
                  <img
                    src={rec.thumbnailUrl || rec.thumbnail || '/assets/news_debate_studio.jpg'}
                    alt={rec.title}
                    className="w-full h-full object-cover opacity-85"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/80 text-amber-300 text-[9px] font-bold">
                    {rec.topic || 'Recorded Stream'}
                  </span>
                  <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono">
                    ⏱ {rec.duration || '00:00'}
                  </span>
                </div>
                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="font-telugu text-xs font-bold text-white line-clamp-2">{rec.title}</h4>
                    <p className="text-[10px] text-gray-400 mt-0.5">
                      {rec.host || 'Studio'} • {rec.views || '0 views'} • 💬 {rec.chatMessagesCount || 0} chats
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-[#1E1E2C]">
                    <button
                      type="button"
                      onClick={() => openReplayAndChats(rec)}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[10px] font-bold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Replay &amp; Chats</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditModal({ ...rec })}
                      className="p-1.5 rounded-lg bg-[#1D1D2B] text-sky-300 hover:bg-[#27273B] cursor-pointer"
                      title="Edit Recording"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteRecordedSession(rec.id);
                        loadAnalytics();
                        showToast('🗑️ Recording deleted');
                      }}
                      className="p-1.5 rounded-lg bg-[#1D1D2B] text-red-400 hover:bg-red-500/20 cursor-pointer"
                      title="Delete Recording"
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

      {/* Replay + Saved Chat Analytics Modal */}
      {replayModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-[#13131D] border border-[#2D2D42] p-5 space-y-3 text-white shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-[#242436]">
              <div>
                <h3 className="text-sm font-black">{replayModal.title}</h3>
                <p className="text-[10px] text-gray-400">
                  {replayModal.host} • Peak Viewers: {replayModal.peakViewers || replayModal.viewers || 0} • Chats: {replayChats.length}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportChatCsv(replayModal, replayChats)}
                  className="px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  <span>Export Chat CSV</span>
                </button>
                <button type="button" onClick={() => setReplayModal(null)} className="text-gray-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1 min-h-0 overflow-hidden">
              <div className="aspect-video rounded-xl overflow-hidden bg-black border border-white/10">
                {isYouTubeStreamUrl(replayModal.recordingUrl || replayModal.videoUrl) ? (
                  <iframe
                    src={getYouTubeEmbedUrl(replayModal.recordingUrl || replayModal.videoUrl, {
                      autoplay: false,
                      muted: false,
                      controls: true,
                      noCookie: true
                    })}
                    title={replayModal.title}
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                ) : (
                  <video
                    src={replayModal.recordingUrl || replayModal.videoUrl}
                    controls
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="flex flex-col rounded-xl bg-[#0D0D14] border border-[#242436] max-h-72 overflow-hidden">
                <div className="px-3 py-2 border-b border-[#1E1E2C] text-xs font-bold text-amber-300">
                  Saved Chat Transcript ({replayChats.length})
                </div>
                <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                  {replayChats.length === 0 ? (
                    <p className="text-[11px] text-gray-500 text-center py-6">No saved chats on this recording.</p>
                  ) : (
                    replayChats.map((c) => (
                      <div key={c.id} className="p-2 rounded-lg bg-[#161622] text-[10.5px]">
                        <div className="flex items-center justify-between">
                          <span className={`font-black ${c.isAdminReply ? 'text-amber-300' : 'text-sky-300'}`}>
                            {c.authorName} {c.isAdminReply ? '• ADMIN' : ''}
                          </span>
                          <span className="text-[9px] text-gray-500">{c.time}</span>
                        </div>
                        <p className="text-gray-200 mt-0.5">{c.message}</p>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendArchiveReply} className="p-2 border-t border-[#1E1E2C] flex gap-1.5">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Add admin follow-up reply..."
                    className="flex-1 bg-[#14141F] border border-[#2B2B3E] rounded-lg px-2.5 py-1 text-[11px] text-white outline-none"
                  />
                  <button type="submit" className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[11px] font-black cursor-pointer">
                    <Send className="w-3 h-3" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Recording Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-[#13131D] border border-[#2D2D42] p-5 space-y-3 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#242436]">
              <h3 className="text-sm font-black">Edit Stream Recording</h3>
              <button type="button" onClick={() => setEditModal(null)} className="text-gray-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <AdminLanguageSelector
              value={editModal.language || 'en'}
              onChange={(lang) => setEditModal((p) => ({ ...p, language: lang }))}
              label="Recording Language"
              compact
            />
            <input
              type="text"
              value={editModal.title || ''}
              onChange={(e) => setEditModal((p) => ({ ...p, title: e.target.value }))}
              placeholder="Recording Title"
              className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white"
              required
            />
            <input
              type="text"
              value={editModal.topic || ''}
              onChange={(e) => setEditModal((p) => ({ ...p, topic: e.target.value }))}
              placeholder="Topic"
              className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="url"
              value={editModal.recordingUrl || editModal.videoUrl || ''}
              onChange={(e) => setEditModal((p) => ({ ...p, recordingUrl: e.target.value }))}
              placeholder="YouTube VOD or MP4 URL"
              className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono"
            />
            <input
              type="text"
              value={editModal.duration || ''}
              onChange={(e) => setEditModal((p) => ({ ...p, duration: e.target.value }))}
              placeholder="Duration (e.g. 30:00)"
              className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={2}
              value={editModal.notes || ''}
              onChange={(e) => setEditModal((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Summary notes..."
              className="w-full bg-[#0D0D14] border border-[#2B2B3E] rounded-xl p-2 text-xs text-white resize-none"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditModal(null)} className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-amber-400 text-black text-xs font-black cursor-pointer">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
