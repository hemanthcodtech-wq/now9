import React, { useState, useEffect, useCallback } from 'react';
import {
  Tv,
  Plus,
  Edit3,
  Trash2,
  Clock,
  Youtube,
  Vote,
  Play,
  X,
  Lock,
  Unlock,
  Upload,
  Eye,
  Film,
  Users
} from 'lucide-react';
import { publicService } from '../services/publicService';
import { mediaService } from '../services/mediaService';
import { isYouTubeStreamUrl, getYouTubeThumbnailUrl } from '../utils/streamUtils';
import { getLanguageMeta } from '../utils/languageUtils';
import AdminLanguageSelector from './AdminLanguageSelector';
import ShowVideoPlayer from './ShowVideoPlayer';

export default function AdminShowsManager({
  showToast = () => {},
  contestants = [],
  renderContestantsSection = null
}) {
  const [subTab, setSubTab] = useState('shows'); // 'shows' | 'polls' | 'contestants'
  const [shows, setShows] = useState([]);
  const [episodes, setEpisodes] = useState([]);
  const [polls, setPolls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);

  // Selected show filter/workspace
  const [selectedShowId, setSelectedShowId] = useState('');
  const [previewEpisode, setPreviewEpisode] = useState(null);

  // Create / Edit Show Form
  const [editingShowId, setEditingShowId] = useState(null);
  const [showLanguage, setShowLanguage] = useState('en');
  const [showTitle, setShowTitle] = useState('');
  const [showSubtitle, setShowSubtitle] = useState('');
  const [showCategory, setShowCategory] = useState('WATCH_ONLY'); // 'WATCH_ONLY' | 'FAN_POLL_SHOW'
  const [showSubCategory, setShowSubCategory] = useState('Talk Show');
  const [showHost, setShowHost] = useState('');
  const [showBroadcastTime, setShowBroadcastTime] = useState('');
  const [showVideoUrl, setShowVideoUrl] = useState('');
  const [showThumbnailUrl, setShowThumbnailUrl] = useState('');
  const [showDescription, setShowDescription] = useState('');

  // Create / Edit Episode Form
  const [editingEpisodeId, setEditingEpisodeId] = useState(null);
  const [epLanguage, setEpLanguage] = useState('en');
  const [epNumber, setEpNumber] = useState(1);
  const [epTitle, setEpTitle] = useState('');
  const [epBroadcastTime, setEpBroadcastTime] = useState('');
  const [epVideoUrl, setEpVideoUrl] = useState('');
  const [epThumbnailUrl, setEpThumbnailUrl] = useState('');
  const [epDuration, setEpDuration] = useState('');
  const [epDescription, setEpDescription] = useState('');
  const [epIsLive, setEpIsLive] = useState(false);

  // Fan Poll Form (only for FAN_POLL_SHOW shows & episodes)
  const [pollShowId, setPollShowId] = useState('');
  const [pollEpisodeId, setPollEpisodeId] = useState('');
  const [pollLanguage, setPollLanguage] = useState('en');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  const loadShowsData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await publicService.listShows();
      const d = res?.data || {};
      const nextShows = d.shows || [];
      setShows(nextShows);
      setEpisodes(d.episodes || []);
      setPolls(d.polls || []);

      if (nextShows.length > 0) {
        setSelectedShowId((prev) =>
          prev && nextShows.some((s) => s.id === prev) ? prev : nextShows[0].id
        );
        const firstInteractive = nextShows.find((s) => s.category === 'FAN_POLL_SHOW');
        setPollShowId((prev) =>
          prev && nextShows.some((s) => s.id === prev && s.category === 'FAN_POLL_SHOW')
            ? prev
            : firstInteractive?.id || ''
        );
      }
    } catch (err) {
      showToast(`⚠️ Failed loading shows: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadShowsData();
    const handler = () => loadShowsData();
    window.addEventListener('now9_shows_updated', handler);
    return () => window.removeEventListener('now9_shows_updated', handler);
  }, [loadShowsData]);

  const handleUploadFile = async (file, folder, setter) => {
    if (!file) return;
    try {
      setIsUploading(true);
      const uploaded = await mediaService.uploadFile(file, {
        folder,
        resourceType: file.type.startsWith('video/') ? 'VIDEO' : 'DOCUMENT',
        visibility: 'PUBLIC'
      });
      const url = uploaded?.url || uploaded?.objectKey || '';
      if (url) {
        setter(url);
        showToast('✅ Uploaded cleanly!');
      }
    } catch (err) {
      showToast(`⚠️ Upload failed: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const resetShowForm = () => {
    setEditingShowId(null);
    setShowLanguage('en');
    setShowTitle('');
    setShowSubtitle('');
    setShowCategory('WATCH_ONLY');
    setShowSubCategory('Talk Show');
    setShowHost('');
    setShowBroadcastTime('');
    setShowVideoUrl('');
    setShowThumbnailUrl('');
    setShowDescription('');
  };

  const handleSaveShow = async (e) => {
    e.preventDefault();
    if (!showTitle.trim()) {
      showToast('⚠️ Please enter a Show title.');
      return;
    }
    const cleanShowYt = showVideoUrl.trim();
    const payload = {
      title: showTitle.trim(),
      subtitle: showSubtitle.trim(),
      description: showDescription.trim(),
      category: showCategory,
      subCategory:
        showSubCategory.trim() ||
        (showCategory === 'WATCH_ONLY' ? 'Talk Show / Interview' : 'Fan Poll Show'),
      language: showLanguage,
      host: showHost.trim() || 'Now9 Anchor',
      broadcastTime: showBroadcastTime.trim() || 'Sat & Sun • 8:00 PM IST',
      videoUrl: cleanShowYt,
      thumbnailUrl:
        showThumbnailUrl.trim() ||
        (isYouTubeStreamUrl(cleanShowYt) ? getYouTubeThumbnailUrl(cleanShowYt) : '') ||
        '/assets/news_debate_studio.jpg'
    };
    try {
      if (editingShowId) {
        await publicService.updateShow(editingShowId, payload);
        showToast('✅ Show updated!');
      } else {
        const res = await publicService.createShow(payload);
        if (res?.data?.id) setSelectedShowId(res.data.id);
        showToast('📺 New Show created!');
      }
      resetShowForm();
      await loadShowsData();
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  };

  const resetEpisodeForm = () => {
    setEditingEpisodeId(null);
    setEpTitle('');
    setEpBroadcastTime('');
    setEpVideoUrl('');
    setEpThumbnailUrl('');
    setEpDuration('');
    setEpDescription('');
    setEpIsLive(false);
  };

  const handleSaveEpisode = async (e) => {
    e.preventDefault();
    if (!selectedShowId) {
      showToast('⚠️ Create or select a Show first before adding episodes.');
      return;
    }
    if (!epTitle.trim() || !epVideoUrl.trim()) {
      showToast('⚠️ Enter episode title and YouTube Unlisted / Video URL.');
      return;
    }
    const cleanUrl = epVideoUrl.trim();
    const payload = {
      episodeNumber: Number(epNumber) || 1,
      title: epTitle.trim(),
      description: epDescription.trim(),
      language: epLanguage,
      broadcastTime: epBroadcastTime.trim(),
      videoUrl: cleanUrl,
      thumbnailUrl:
        epThumbnailUrl.trim() ||
        (isYouTubeStreamUrl(cleanUrl) ? getYouTubeThumbnailUrl(cleanUrl) : '') ||
        '/assets/news_debate_studio.jpg',
      duration: epDuration.trim() || '24:00',
      isLive: epIsLive
    };

    try {
      if (editingEpisodeId) {
        await publicService.updateShowEpisode(editingEpisodeId, payload);
        showToast('✅ Episode updated!');
      } else {
        await publicService.createShowEpisode(selectedShowId, payload);
        setEpNumber((n) => Number(n) + 1);
        showToast('🎬 Episode published to Show!');
      }
      resetEpisodeForm();
      await loadShowsData();
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  };

  const handleCreateFanPoll = async (e) => {
    e.preventDefault();
    if (!pollShowId) {
      showToast('⚠️ Select a Fan Poll Show first.');
      return;
    }
    const cleanedOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleanedOpts.length < 2) {
      showToast('⚠️ Enter poll question and at least 2 options.');
      return;
    }
    try {
      await publicService.createShowPoll(pollShowId, {
        episodeId: pollEpisodeId || null,
        question: pollQuestion.trim(),
        language: pollLanguage,
        isOpen: true,
        options: cleanedOpts.map((label, idx) => ({
          optionId: `opt_${Date.now()}_${idx}`,
          label
        }))
      });
      setPollQuestion('');
      setPollOptions(['', '']);
      await loadShowsData();
      showToast('🗳️ Episode Fan Poll published live via Socket.IO!');
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  };

  const activeShow = shows.find((s) => s.id === selectedShowId) || null;
  const activeShowEpisodes = episodes.filter((e) => e.showId === selectedShowId);
  const fanPollShows = shows.filter((s) => s.category === 'FAN_POLL_SHOW');
  const selectedPollShowEpisodes = episodes.filter((e) => e.showId === pollShowId);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
        <div>
          <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
            <Tv className="w-5 h-5 text-amber-600" />
            <span>Shows, Episodes &amp; Fan Polls Studio</span>
          </h2>
          <p className="text-xs text-gray-600 mt-0.5">
            Create <strong>Talk Shows / Interviews (Watch Only)</strong> &amp; <strong>Fan Poll Shows</strong>, upload YouTube Unlisted episodes with broadcast times, and manage live episode fan polls &amp; contestants.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#0E0E14] p-1 rounded-xl border border-[#222232] w-fit">
          {[
            { id: 'shows', label: `📺 Shows & Episodes (${shows.length})` },
            { id: 'polls', label: `🗳️ Episode Polls (${polls.length})` },
            { id: 'contestants', label: `👑 Contestants & Tasks (${contestants.length})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                subTab === t.id ? 'bg-amber-400 text-black font-black' : 'text-gray-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: SHOWS & EPISODES */}
      {subTab === 'shows' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* CREATE / EDIT SHOW FORM */}
            <form
              onSubmit={handleSaveShow}
              className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-3 text-white shadow-xl"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#1E1E2C]">
                <h3 className="text-sm font-black flex items-center gap-2">
                  <Tv className="w-4 h-4 text-amber-400" />
                  <span>{editingShowId ? 'Edit Show Details' : 'Create New Show'}</span>
                </h3>
                {editingShowId && (
                  <button
                    type="button"
                    onClick={resetShowForm}
                    className="text-xs text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <AdminLanguageSelector
                value={showLanguage}
                onChange={setShowLanguage}
                label="Show Display Language"
                compact
              />

              {/* Two Categories Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCategory('WATCH_ONLY');
                    if (showSubCategory === 'Fan Poll Show' || !showSubCategory) {
                      setShowSubCategory('Talk Show');
                    }
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    showCategory === 'WATCH_ONLY'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#14141E] border-[#262638] text-gray-400'
                  }`}
                >
                  <div className="text-xs font-black flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    <span>Talk Show / Interview</span>
                  </div>
                  <p className="text-[10px] opacity-80 mt-0.5">
                    Watch Only • No viewer polls or interaction
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCategory('FAN_POLL_SHOW');
                    if (showSubCategory === 'Talk Show' || !showSubCategory) {
                      setShowSubCategory('Fan Poll Show');
                    }
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    showCategory === 'FAN_POLL_SHOW'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#14141E] border-[#262638] text-gray-400'
                  }`}
                >
                  <div className="text-xs font-black flex items-center gap-1.5">
                    <Vote className="w-3.5 h-3.5" />
                    <span>Fan Poll &amp; Voting Show</span>
                  </div>
                  <p className="text-[10px] opacity-80 mt-0.5">
                    Viewers watch + vote on Episode Polls &amp; Contestants
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={showTitle}
                  onChange={(e) => setShowTitle(e.target.value)}
                  placeholder={showLanguage === 'te' ? 'షో పేరు తెలుగులో *' : 'Show Title *'}
                  className={`bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 ${
                    showLanguage === 'te' ? 'font-telugu' : ''
                  }`}
                  required
                />
                <input
                  type="text"
                  value={showSubCategory}
                  onChange={(e) => setShowSubCategory(e.target.value)}
                  placeholder={
                    showCategory === 'WATCH_ONLY'
                      ? 'Format (e.g. Talk Show, Celebrity Interview)'
                      : 'Format (e.g. Bigg House, Talent Fan Poll)'
                  }
                  className="bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="text"
                  value={showHost}
                  onChange={(e) => setShowHost(e.target.value)}
                  placeholder="Host / Anchor Name"
                  className="bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="text"
                  value={showBroadcastTime}
                  onChange={(e) => setShowBroadcastTime(e.target.value)}
                  placeholder="Broadcast Time (e.g. Sat-Sun 9:00 PM IST)"
                  className="bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              <div>
                <label className="text-[10.5px] font-bold text-gray-300 flex items-center gap-1.5 mb-1">
                  <Youtube className="w-3.5 h-3.5 text-red-500" />
                  <span>Show Main YouTube Link (Unlisted / Public / Live URL)</span>
                </label>
                <input
                  type="url"
                  value={showVideoUrl}
                  onChange={(e) => setShowVideoUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=... or https://youtu.be/... (Auto-loads YouTube thumbnail)"
                  className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-red-400"
                />
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  value={showThumbnailUrl}
                  onChange={(e) => setShowThumbnailUrl(e.target.value)}
                  placeholder="Cover Poster URL (optional — auto-fills from YouTube link)"
                  className="flex-1 bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
                />
                <label className="px-3 py-2 rounded-xl bg-[#1D1D2B] hover:bg-[#28283B] border border-[#323246] text-amber-300 text-xs font-bold cursor-pointer shrink-0 flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploading ? '...' : 'Cover'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadFile(e.target.files?.[0], 'shows/posters', setShowThumbnailUrl)}
                  />
                </label>
              </div>

              <textarea
                rows={2}
                value={showDescription}
                onChange={(e) => setShowDescription(e.target.value)}
                placeholder={showLanguage === 'te' ? 'షో వివరాలు...' : 'Show description shown to viewers...'}
                className={`w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl p-2.5 text-xs text-white outline-none resize-none ${
                  showLanguage === 'te' ? 'font-telugu' : ''
                }`}
              />

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs cursor-pointer"
              >
                {editingShowId ? 'Update Show' : '+ Publish Show'}
              </button>
            </form>

            {/* ADD / EDIT EPISODE FORM */}
            <form
              onSubmit={handleSaveEpisode}
              className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-3 text-white shadow-xl"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#1E1E2C]">
                <h3 className="text-sm font-black flex items-center gap-2">
                  <Film className="w-4 h-4 text-sky-400" />
                  <span>{editingEpisodeId ? 'Edit Episode' : 'Add Episode (YouTube Unlisted / Video)'}</span>
                </h3>
                {editingEpisodeId && (
                  <button
                    type="button"
                    onClick={resetEpisodeForm}
                    className="text-xs text-gray-400 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div>
                <label className="text-[10.5px] font-bold text-gray-300 block mb-1">Target Show *</label>
                <select
                  value={selectedShowId}
                  onChange={(e) => setSelectedShowId(e.target.value)}
                  className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                  required
                >
                  {shows.length === 0 && <option value="">-- Create a Show first --</option>}
                  {shows.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.category === 'WATCH_ONLY' ? 'Watch Only' : 'Fan Poll Show'})
                    </option>
                  ))}
                </select>
              </div>

              <AdminLanguageSelector
                value={epLanguage}
                onChange={setEpLanguage}
                label="Episode Language"
                compact
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="number"
                  min={1}
                  value={epNumber}
                  onChange={(e) => setEpNumber(e.target.value)}
                  placeholder="Ep #"
                  className="bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="text"
                  value={epTitle}
                  onChange={(e) => setEpTitle(e.target.value)}
                  placeholder={epLanguage === 'te' ? 'ఎపిసోడ్ పేరు *' : 'Episode Title *'}
                  className={`sm:col-span-2 bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 ${
                    epLanguage === 'te' ? 'font-telugu' : ''
                  }`}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={epBroadcastTime}
                  onChange={(e) => setEpBroadcastTime(e.target.value)}
                  placeholder="Broadcast Time (e.g. Fri 8:30 PM)"
                  className="bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="text"
                  value={epDuration}
                  onChange={(e) => setEpDuration(e.target.value)}
                  placeholder="Duration (e.g. 45:00)"
                  className="bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              <div>
                <label className="text-[10.5px] font-bold text-gray-300 flex items-center gap-1.5 mb-1">
                  <Youtube className="w-3.5 h-3.5 text-red-500" />
                  <span>Episode YouTube Link (Unlisted / Watch / Live URL) *</span>
                </label>
                <input
                  type="url"
                  value={epVideoUrl}
                  onChange={(e) => setEpVideoUrl(e.target.value)}
                  placeholder="https://youtu.be/... or https://youtube.com/watch?v=... (Plays inside app)"
                  className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-red-400"
                  required
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-bold text-red-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={epIsLive}
                    onChange={(e) => setEpIsLive(e.target.checked)}
                    className="accent-red-500"
                  />
                  <span>Mark as LIVE Episode</span>
                </label>

                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-black font-black text-xs cursor-pointer"
                >
                  {editingEpisodeId ? 'Save Episode' : '+ Add Episode'}
                </button>
              </div>
            </form>
          </div>

          {/* SHOWS CATALOG CARDS */}
          <div className="p-5 rounded-2xl bg-[#0E0E14] border border-[#222232] text-white space-y-4">
            <h3 className="text-sm font-black">All Shows Catalog ({shows.length})</h3>
            {loading && shows.length === 0 ? (
              <p className="text-xs text-gray-400">Loading shows...</p>
            ) : shows.length === 0 ? (
              <p className="text-xs text-gray-400 py-4 text-center">
                No shows created yet. Use the form above to add a Talk Show / Interview or Fan Poll Show.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {shows.map((s) => {
                  const sLang = getLanguageMeta(s.language, s.title);
                  const epCount = episodes.filter((e) => e.showId === s.id).length;
                  const isSel = selectedShowId === s.id;
                  return (
                    <div
                      key={s.id}
                      onClick={() => setSelectedShowId(s.id)}
                      className={`rounded-xl overflow-hidden bg-[#14141E] border cursor-pointer transition-all flex flex-col justify-between ${
                        isSel ? 'border-amber-400 ring-1 ring-amber-400/50' : 'border-[#252536] hover:border-amber-400/40'
                      }`}
                    >
                      <div className="relative h-32 bg-black">
                        <img
                          src={s.thumbnailUrl || '/assets/news_debate_studio.jpg'}
                          alt={s.title}
                          className="w-full h-full object-cover opacity-80"
                        />
                        <div className="absolute top-2 left-2 flex gap-1 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                              s.category === 'WATCH_ONLY'
                                ? 'bg-sky-500 text-black'
                                : 'bg-amber-400 text-black'
                            }`}
                          >
                            {s.category === 'WATCH_ONLY' ? '📺 Watch Only' : '🗳️ Fan Poll Show'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-black/75 text-purple-200 text-[9px] font-bold">
                            {sLang.flag} {sLang.short}
                          </span>
                        </div>
                      </div>

                      <div className="p-3 space-y-1.5">
                        <h4 className={`text-xs font-black text-white truncate ${sLang.isTelugu ? 'font-telugu' : ''}`}>
                          {s.title}
                        </h4>
                        <p className="text-[10px] text-amber-300 flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className="truncate">{s.broadcastTime || 'Scheduled'}</span>
                        </p>
                        <p className="text-[10px] text-gray-400">
                          Host: {s.host} • {epCount} Episode(s)
                        </p>

                        <div className="flex items-center justify-between pt-2 border-t border-white/10">
                          <span className="text-[9.5px] font-bold text-gray-300">{s.subCategory}</span>
                          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingShowId(s.id);
                                setShowLanguage(s.language || 'en');
                                setShowTitle(s.title || '');
                                setShowSubtitle(s.subtitle || '');
                                setShowCategory(s.category || 'WATCH_ONLY');
                                setShowSubCategory(s.subCategory || '');
                                setShowHost(s.host || '');
                                setShowBroadcastTime(s.broadcastTime || '');
                                setShowVideoUrl(s.videoUrl || '');
                                setShowThumbnailUrl(s.thumbnailUrl || '');
                                setShowDescription(s.description || '');
                              }}
                              className="p-1 text-sky-300 hover:bg-white/10 rounded cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await publicService.deleteShow(s.id);
                                showToast('🗑️ Show deleted.');
                                loadShowsData();
                              }}
                              className="p-1 text-red-400 hover:bg-red-500/15 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* EPISODES LIST FOR SELECTED SHOW */}
          {activeShow && (
            <div className="p-5 rounded-2xl bg-[#0E0E14] border border-[#222232] text-white space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black">
                  Episodes for: <span className="text-amber-300">{activeShow.title}</span> ({activeShowEpisodes.length})
                </h3>
                <span className="text-[10px] text-gray-400">{activeShow.broadcastTime}</span>
              </div>

              {activeShowEpisodes.length === 0 ? (
                <p className="text-xs text-gray-400 py-4 text-center">
                  No episodes uploaded yet for this show.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeShowEpisodes.map((ep) => {
                    const eLang = getLanguageMeta(ep.language, ep.title);
                    return (
                      <div key={ep.id} className="p-3 rounded-xl bg-[#14141E] border border-[#252536] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[9px] font-black">
                            EP #{ep.episodeNumber}
                          </span>
                          <span className="text-[9px] text-purple-300 font-bold">
                            {eLang.flag} {eLang.short}
                          </span>
                        </div>
                        <h4 className={`text-xs font-bold text-white line-clamp-1 ${eLang.isTelugu ? 'font-telugu' : ''}`}>
                          {ep.title}
                        </h4>
                        <p className="text-[10px] text-gray-400 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-400" />
                          <span>{ep.broadcastTime || activeShow.broadcastTime}</span>
                        </p>
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setPreviewEpisode(ep)}
                            className="flex-1 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>Watch Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEpisodeId(ep.id);
                              setSelectedShowId(ep.showId);
                              setEpLanguage(ep.language || 'en');
                              setEpNumber(ep.episodeNumber || 1);
                              setEpTitle(ep.title || '');
                              setEpBroadcastTime(ep.broadcastTime || '');
                              setEpVideoUrl(ep.videoUrl || '');
                              setEpThumbnailUrl(ep.thumbnailUrl || '');
                              setEpDuration(ep.duration || '');
                              setEpIsLive(Boolean(ep.isLive));
                            }}
                            className="p-1.5 rounded-lg bg-white/5 text-sky-300 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await publicService.deleteShowEpisode(ep.id);
                              showToast('🗑️ Episode deleted.');
                              loadShowsData();
                            }}
                            className="p-1.5 rounded-lg bg-white/5 text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EPISODE FAN POLLS (FAN_POLL_SHOW ONLY) */}
      {subTab === 'polls' && (
        <div className="space-y-5">
          {fanPollShows.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#0E0E14] border border-[#222232] text-center text-white space-y-2">
              <Vote className="w-8 h-8 text-amber-400 mx-auto" />
              <p className="text-sm font-black">No Fan Poll Shows Created Yet</p>
              <p className="text-xs text-gray-400">
                Create a show with category <strong>&ldquo;Fan Poll &amp; Voting Show&rdquo;</strong> first. Watch-Only Talk Shows/Interviews do not accept viewer polls.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* CREATE EPISODE FAN POLL FORM */}
              <form
                onSubmit={handleCreateFanPoll}
                className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-3 text-white shadow-xl"
              >
                <h3 className="text-sm font-black flex items-center gap-2">
                  <Vote className="w-4 h-4 text-amber-400" />
                  <span>Add Fan Poll Question to Episode</span>
                </h3>

                <AdminLanguageSelector
                  value={pollLanguage}
                  onChange={setPollLanguage}
                  label="Poll Question Language"
                  compact
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10.5px] font-bold text-gray-300 block mb-1">Fan Poll Show *</label>
                    <select
                      value={pollShowId}
                      onChange={(e) => {
                        setPollShowId(e.target.value);
                        setPollEpisodeId('');
                      }}
                      className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white"
                    >
                      {fanPollShows.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-gray-300 block mb-1">Specific Episode (Optional)</label>
                    <select
                      value={pollEpisodeId}
                      onChange={(e) => setPollEpisodeId(e.target.value)}
                      className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="">Show-Wide Poll (All Episodes)</option>
                      {selectedPollShowEpisodes.map((ep) => (
                        <option key={ep.id} value={ep.id}>
                          Ep #{ep.episodeNumber}: {ep.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder={
                    pollLanguage === 'te'
                      ? 'ఎపిసోడ్ అభిమాన ప్రశ్న తెలుగులో రాయండి *'
                      : 'Enter fan poll question for viewers (e.g. Who performed best?) *'
                  }
                  className={`w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 ${
                    pollLanguage === 'te' ? 'font-telugu' : ''
                  }`}
                  required
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-[11px] font-bold text-gray-300">Poll Voting Options (Min 2)</span>
                    <div className="flex items-center gap-2">
                      {contestants.filter((c) => c.status !== 'Eliminated').length >= 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPollOptions(
                              contestants
                                .filter((c) => c.status !== 'Eliminated')
                                .map((c) => (pollLanguage === 'te' ? (c.teluguName || c.name) : c.name))
                            )
                          }
                          className="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                        >
                          <Users className="w-3 h-3" />
                          <span>Load Contestants</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPollOptions((p) => [...p, ''])}
                        className="text-xs font-bold text-amber-300 cursor-pointer"
                      >
                        + Add Option
                      </button>
                    </div>
                  </div>

                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) =>
                          setPollOptions((p) => p.map((x, i) => (i === idx ? e.target.value : x)))
                        }
                        placeholder={pollLanguage === 'te' ? `ఎంపిక ${idx + 1}` : `Option ${idx + 1}`}
                        className={`flex-1 bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-1.5 text-xs text-white ${
                          pollLanguage === 'te' ? 'font-telugu' : ''
                        }`}
                        required
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setPollOptions((p) => p.filter((_, i) => i !== idx))}
                          className="p-1.5 text-red-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs cursor-pointer"
                >
                  + Publish Fan Poll Live
                </button>
              </form>

              {/* LIVE FAN POLLS RESULTS LIST */}
              <div className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-3 text-white shadow-xl max-h-[540px] overflow-y-auto">
                <h3 className="text-sm font-black">Live Episode Polls ({polls.length})</h3>
                {polls.length === 0 ? (
                  <p className="text-xs text-gray-400 py-8 text-center">No episode fan polls created yet.</p>
                ) : (
                  polls.map((p) => {
                    const sObj = shows.find((s) => s.id === p.showId);
                    const eObj = episodes.find((e) => e.id === p.episodeId);
                    const pLang = getLanguageMeta(p.language, p.question);
                    return (
                      <div key={p.id} className="p-3 rounded-xl bg-[#14141E] border border-[#252536] space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[9px] text-amber-300 font-bold block">
                              {sObj?.title || 'Show'} {eObj ? `• Ep #${eObj.episodeNumber}` : '• Show Poll'} • {pLang.flag} {pLang.short}
                            </span>
                            <h4 className={`text-xs font-black text-white mt-0.5 ${pLang.isTelugu ? 'font-telugu' : ''}`}>
                              {p.question}
                            </h4>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                await publicService.updateShowPoll(p.id, { isOpen: !p.isOpen });
                                loadShowsData();
                              }}
                              className={`px-2 py-0.5 rounded text-[9px] font-bold cursor-pointer flex items-center gap-1 ${
                                p.isOpen ? 'bg-emerald-500/20 text-emerald-300' : 'bg-gray-600/30 text-gray-300'
                              }`}
                            >
                              {p.isOpen ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                              <span>{p.isOpen ? 'Open' : 'Closed'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await publicService.deleteShowPoll(p.id);
                                loadShowsData();
                              }}
                              className="p-1 text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          {(p.options || []).map((opt) => (
                            <div key={opt.optionId} className="text-[10px]">
                              <div className="flex justify-between">
                                <span className={pLang.isTelugu ? 'font-telugu' : ''}>{opt.label}</span>
                                <span className="font-mono text-amber-300">
                                  {opt.votes || 0} ({opt.percent || 0}%)
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[#0B0B10] overflow-hidden mt-0.5">
                                <div
                                  className="h-full bg-amber-400 rounded-full"
                                  style={{ width: `${opt.percent || 0}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="text-[9.5px] text-gray-400 font-mono">Total Votes: {p.totalVotes || 0}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CONTESTANTS, TASKS & ELIMINATIONS */}
      {subTab === 'contestants' && renderContestantsSection && renderContestantsSection()}

      {/* PREVIEW EPISODE MODAL */}
      {previewEpisode && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-[#13131D] border border-[#2D2D42] p-4 space-y-3 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black truncate">{previewEpisode.title}</h3>
              <button type="button" onClick={() => setPreviewEpisode(null)} className="text-gray-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <ShowVideoPlayer
              videoUrl={previewEpisode.videoUrl}
              thumbnailUrl={previewEpisode.thumbnailUrl}
              title={previewEpisode.title}
              language={previewEpisode.language}
              broadcastTime={previewEpisode.broadcastTime}
              isLive={previewEpisode.isLive}
            />
          </div>
        </div>
      )}
    </div>
  );
}
