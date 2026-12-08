import React, { useState, useRef } from 'react';
import {
  X,
  Camera,
  Film,
  Zap,
  Sparkles,
  Radio,
  Image as ImageIcon,
  Upload,
  Link2,
  MapPin,
  Hash,
  Send,
  AlertCircle,
  CheckCircle2,
  Plus,
  Trash2,
  Youtube
} from 'lucide-react';
import { uploadFileToS3 } from '../utils/s3Upload';
import { isYouTubeStreamUrl, getYouTubeThumbnailUrl } from '../utils/streamUtils';
import { socialService } from '../services/socialService';
import { getStoredAuth } from '../services/api';

const STATUS_GRADIENTS = [
  'from-amber-500 via-rose-500 to-purple-600',
  'from-emerald-500 via-teal-600 to-cyan-600',
  'from-indigo-600 via-violet-600 to-pink-500',
  'from-rose-600 via-red-500 to-orange-500',
  'from-sky-500 via-blue-600 to-indigo-700',
  'from-zinc-900 via-amber-700 to-yellow-500'
];

const CATEGORIES = [
  { value: 'Public', label: '💬 Public' },
  { value: 'Farmers', label: '🌾 Farmers' },
  { value: 'Students', label: '🎓 Students' },
  { value: 'Women', label: '👩 Women' },
  { value: 'Civic', label: '🏙️ Civic' },
  { value: 'Workers', label: '💼 Work & Life' }
];

const QUICK_TAGS = ['#CommonTalks', '#Telangana', '#AndhraPradesh', '#CivicVoice', '#YouthJobs', '#Farmers'];

export default function InstagramCreatorModal({
  isOpen,
  initialMode = 'POST',
  onClose,
  currentLocation = null,
  onCreated = null,
  onLiveStarted = null
}) {
  if (!isOpen) return null;

  const storedUser = getStoredAuth()?.user;
  const [mode, setMode] = useState(initialMode || 'POST');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [statusText, setStatusText] = useState('');
  const [statusBg, setStatusBg] = useState(STATUS_GRADIENTS[0]);
  const [category, setCategory] = useState('Public');
  const [authorName, setAuthorName] = useState(storedUser?.fullName || '');
  const [location, setLocation] = useState(() => {
    if (currentLocation?.locality || currentLocation?.assembly) {
      return `${currentLocation.locality || currentLocation.assembly}, ${currentLocation.city || 'Hyderabad'}`;
    }
    return 'Hyderabad, Telangana';
  });

  // Media state
  const [imageUrls, setImageUrls] = useState([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [videoFile, setVideoFile] = useState(null);
  const [liveCastMode, setLiveCastMode] = useState('IN_APP_LIVE');
  const [audioTrack, setAudioTrack] = useState('Original Audio • Common Talks');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);

  const modes = [
    { id: 'POST', label: 'Post', icon: ImageIcon },
    { id: 'REEL', label: 'Reel', icon: Film },
    { id: 'SHORT', label: 'Short', icon: Zap },
    { id: 'STATUS', label: 'Status', icon: Sparkles },
    { id: 'LIVE', label: 'Go Live', icon: Radio }
  ];

  const handleImagesPicked = async (files) => {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    setIsSubmitting(true);
    setUploadProgress(25);
    try {
      const picked = Array.from(files).slice(0, 4 - imageUrls.length);
      const uploaded = [];
      for (let i = 0; i < picked.length; i += 1) {
        const f = picked[i];
        if (!f.type.startsWith('image/')) continue;
        const url = await uploadFileToS3(f, 'social/posts', (pct) => {
          setUploadProgress(Math.round(((i + pct / 100) / picked.length) * 100));
        });
        if (url) uploaded.push(url);
      }
      if (uploaded.length > 0) {
        setImageUrls((prev) => [...prev, ...uploaded].slice(0, 4));
      }
    } catch (err) {
      setErrorMsg(err.message || 'Image upload failed');
    } finally {
      setIsSubmitting(false);
      setUploadProgress(0);
    }
  };

  const handleVideoPicked = (file) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setErrorMsg('Please choose a valid video file (MP4, MOV, WebM).');
      return;
    }
    setErrorMsg('');
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
    setVideoUrlInput('');
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    setImageUrls((prev) => [...prev, trimmed].slice(0, 4));
    setImageUrlInput('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    try {
      setIsSubmitting(true);

      if (mode === 'LIVE') {
        const streamTitle = (title || caption).trim();
        if (streamTitle.length < 2) {
          setErrorMsg('Please enter a Live Stream title.');
          setIsSubmitting(false);
          return;
        }
        if (liveCastMode === 'YOUTUBE' && !isYouTubeStreamUrl(videoUrlInput)) {
          setErrorMsg('Please enter a valid YouTube Live / Video URL.');
          setIsSubmitting(false);
          return;
        }
        const res = await socialService.startLiveStream({
          title: streamTitle,
          caption: caption.trim() || streamTitle,
          authorName: authorName.trim() || undefined,
          category,
          location,
          district: currentLocation?.district || 'Hyderabad',
          castMode: liveCastMode,
          videoUrl: liveCastMode === 'YOUTUBE' ? videoUrlInput.trim() : ''
        });
        if (onLiveStarted) onLiveStarted(res.data, liveCastMode === 'IN_APP_LIVE');
        onClose();
        return;
      }

      let finalVideoUrl = videoUrlInput.trim();
      if ((mode === 'REEL' || mode === 'SHORT' || mode === 'STATUS') && videoFile) {
        setUploadProgress(15);
        finalVideoUrl = await uploadFileToS3(videoFile, 'social/reels', (pct) => setUploadProgress(pct));
      }

      if (mode === 'POST' && imageUrls.length === 0 && !caption.trim() && !finalVideoUrl) {
        setErrorMsg('Add at least one photo or write a caption for your post.');
        setIsSubmitting(false);
        return;
      }
      if ((mode === 'REEL' || mode === 'SHORT') && !finalVideoUrl) {
        setErrorMsg(`Upload a video file or paste a YouTube URL for your ${mode.toLowerCase()}.`);
        setIsSubmitting(false);
        return;
      }
      if (mode === 'STATUS' && !statusText.trim() && imageUrls.length === 0 && !finalVideoUrl) {
        setErrorMsg('Write a status message or upload a photo/video story.');
        setIsSubmitting(false);
        return;
      }

      const thumb =
        imageUrls[0] ||
        (isYouTubeStreamUrl(finalVideoUrl) ? getYouTubeThumbnailUrl(finalVideoUrl) : '') ||
        '/assets/news_debate_studio.jpg';

      const res = await socialService.createPost({
        postType: mode,
        title: title.trim() || undefined,
        caption: caption.trim(),
        statusText: statusText.trim(),
        statusBg,
        authorName: authorName.trim() || undefined,
        category,
        location,
        district: currentLocation?.district || 'Hyderabad',
        mediaUrls: imageUrls,
        videoUrl: finalVideoUrl,
        thumbnailUrl: thumb,
        duration: mode === 'SHORT' ? '0:28' : mode === 'REEL' ? '0:50' : '',
        aspectRatio: mode === 'REEL' || mode === 'SHORT' ? '9:16' : '4:5',
        audioTrack: audioTrack.trim() || 'Original Audio • Common Talks'
      });

      if (onCreated) onCreated(res.data);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Could not publish right now');
    } finally {
      setIsSubmitting(false);
      setUploadProgress(0);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
      <div className="w-full sm:max-w-md bg-[#111117] border border-[#282838] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-white">
        {/* Top Bar */}
        <div className="px-4 py-3 border-b border-[#222230] bg-[#16161F] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-gray-400 hover:text-white px-2 py-1 rounded-lg hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-purple-500 animate-pulse" />
            <h3 className="text-xs font-black tracking-wide">Common Talks Studio</h3>
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-3 py-1 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-purple-600 text-white text-[11px] font-black disabled:opacity-50 cursor-pointer flex items-center gap-1"
          >
            {isSubmitting ? 'Posting...' : mode === 'LIVE' ? 'Go Live' : 'Share'}
            <Send className="w-3 h-3" />
          </button>
        </div>

        {/* 5-Mode Selector (Post | Reel | Short | Status | Go Live) */}
        <div className="px-3 py-2 bg-[#14141C] border-b border-[#222230] grid grid-cols-5 gap-1 shrink-0">
          {modes.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  setErrorMsg('');
                }}
                className={`py-1.5 px-1 rounded-xl flex flex-col items-center gap-0.5 text-[9.5px] font-bold transition-all cursor-pointer ${
                  active
                    ? m.id === 'LIVE'
                      ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-md'
                      : 'bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-black shadow-md'
                    : 'bg-[#1B1B26] text-gray-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto phone-scroll p-4 space-y-3.5">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-[11px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {uploadProgress > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-amber-300 font-bold">
                <span>Uploading media to cloud...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#222230] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* STATUS (24h Story) Canvas */}
          {mode === 'STATUS' && (
            <div className="space-y-2.5">
              <div className={`rounded-2xl p-5 min-h-[150px] bg-gradient-to-br ${statusBg} flex flex-col items-center justify-center text-center shadow-inner relative overflow-hidden`}>
                {imageUrls[0] ? (
                  <img src={imageUrls[0]} alt="Status preview" className="absolute inset-0 w-full h-full object-cover" />
                ) : null}
                <textarea
                  rows={3}
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  placeholder="Type your 24-hour citizen status update..."
                  className="relative z-10 w-full bg-black/25 backdrop-blur-xs rounded-xl p-2.5 text-center text-sm font-bold text-white placeholder:text-white/70 outline-none resize-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {STATUS_GRADIENTS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setStatusBg(g)}
                      className={`w-6 h-6 rounded-full bg-gradient-to-br ${g} border-2 cursor-pointer ${
                        statusBg === g ? 'border-white scale-110' : 'border-transparent opacity-70'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-[#1E1E2B] border border-[#303044] text-[10px] font-bold text-amber-300 flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                  <span>Add Photo</span>
                </button>
              </div>
            </div>
          )}

          {/* PHOTO / CAROUSEL POST Upload */}
          {mode === 'POST' && (
            <div className="space-y-2">
              {imageUrls.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {imageUrls.map((url, idx) => (
                    <div key={`${url}-${idx}`} className="relative aspect-square rounded-xl overflow-hidden bg-black border border-white/10">
                      <img src={url} alt={`Post ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#1A1A26] border border-dashed border-amber-400/50 hover:border-amber-400 text-xs font-bold text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Photos ({imageUrls.length}/4)</span>
                </button>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Or paste image URL..."
                  className="flex-1 bg-[#181822] border border-[#2A2A3B] rounded-xl px-3 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-2.5 py-1.5 rounded-xl bg-[#252536] hover:bg-[#303046] text-[10px] font-bold text-white cursor-pointer flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </div>
            </div>
          )}

          {/* REEL or SHORT Video Picker */}
          {(mode === 'REEL' || mode === 'SHORT') && (
            <div className="space-y-2.5">
              {videoPreviewUrl ? (
                <div className="relative aspect-[9/12] max-h-56 w-full rounded-2xl overflow-hidden bg-black border border-white/10">
                  <video src={videoPreviewUrl} controls muted className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setVideoFile(null);
                      setVideoPreviewUrl('');
                    }}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/75 text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="w-full py-5 rounded-2xl bg-[#191924] border border-dashed border-rose-500/50 hover:border-rose-400 flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <Film className="w-6 h-6 text-rose-400" />
                  <span className="text-xs font-extrabold text-white">
                    Choose {mode === 'SHORT' ? 'Short Clip' : 'Reel Video'} (MP4 / WebM / MOV)
                  </span>
                  <span className="text-[10px] text-gray-400">Stored directly on NOW 9 Media Cloud</span>
                </button>
              )}

              <div className="flex items-center gap-1.5 bg-[#181822] border border-[#2A2A3B] rounded-xl px-3 py-1.5">
                <Link2 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <input
                  type="url"
                  value={videoUrlInput}
                  onChange={(e) => {
                    setVideoUrlInput(e.target.value);
                    if (e.target.value) {
                      setVideoFile(null);
                      setVideoPreviewUrl('');
                    }
                  }}
                  placeholder="Or paste YouTube / Shorts / MP4 URL..."
                  className="flex-1 bg-transparent text-[11px] text-white outline-none"
                />
              </div>

              <input
                type="text"
                value={audioTrack}
                onChange={(e) => setAudioTrack(e.target.value)}
                placeholder="Audio track name..."
                className="w-full bg-[#181822] border border-[#2A2A3B] rounded-xl px-3 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
              />
            </div>
          )}

          {/* GO LIVE Stream Setup */}
          {mode === 'LIVE' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLiveCastMode('IN_APP_LIVE')}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                    liveCastMode === 'IN_APP_LIVE'
                      ? 'bg-rose-500/15 border-rose-500 text-white'
                      : 'bg-[#181822] border-[#2A2A3B] text-gray-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-rose-400">
                    <Radio className="w-3.5 h-3.5" />
                    <span>In-App Live Cam</span>
                  </div>
                  <p className="text-[9px] text-gray-400 mt-0.5">Broadcast Camera or Screen directly in Common Talks</p>
                </button>

                <button
                  type="button"
                  onClick={() => setLiveCastMode('YOUTUBE')}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                    liveCastMode === 'YOUTUBE'
                      ? 'bg-red-500/15 border-red-500 text-white'
                      : 'bg-[#181822] border-[#2A2A3B] text-gray-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-red-400">
                    <Youtube className="w-3.5 h-3.5" />
                    <span>YouTube Live Link</span>
                  </div>
                  <p className="text-[9px] text-gray-400 mt-0.5">Stream any YouTube Live URL with live citizen chat</p>
                </button>
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Live Stream Title (e.g. Ward Townhall Live Q&A)..."
                className="w-full bg-[#181822] border border-[#2A2A3B] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-rose-500"
              />

              {liveCastMode === 'YOUTUBE' && (
                <input
                  type="url"
                  value={videoUrlInput}
                  onChange={(e) => setVideoUrlInput(e.target.value)}
                  placeholder="https://youtube.com/live/..."
                  className="w-full bg-[#181822] border border-[#2A2A3B] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-red-500"
                />
              )}
            </div>
          )}

          {/* Shared Caption + Quick Hashtags */}
          {mode !== 'STATUS' && (
            <div className="space-y-1.5">
              <textarea
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={
                  mode === 'LIVE'
                    ? 'Tell viewers what your live stream is about...'
                    : 'Write an engaging caption, Telugu/English thoughts, and #hashtags...'
                }
                className="w-full bg-[#181822] border border-[#2A2A3B] rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-400 resize-none"
              />
              <div className="flex flex-wrap gap-1">
                {QUICK_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setCaption((prev) => (prev ? `${prev} ${tag}` : tag))}
                    className="px-2 py-0.5 rounded-full bg-[#1C1C28] hover:bg-[#272738] text-[9px] text-amber-300 font-semibold cursor-pointer flex items-center gap-0.5"
                  >
                    <Hash className="w-2.5 h-2.5" />
                    <span>{tag.replace('#', '')}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Category, Display Name & Location */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[9px] font-bold text-gray-400 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#181822] border border-[#2A2A3B] rounded-xl px-2.5 py-1.5 text-[11px] text-white outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[9px] font-bold text-gray-400 mb-1">Your Name</label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Citizen Voice"
                className="w-full bg-[#181822] border border-[#2A2A3B] rounded-xl px-2.5 py-1.5 text-[11px] text-white outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-[#181822] border border-[#2A2A3B] rounded-xl px-2.5 py-1.5">
            <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location / Constituency"
              className="flex-1 bg-transparent text-[11px] text-white outline-none"
            />
          </div>

          {/* Hidden File Inputs */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple={mode === 'POST'}
            onChange={(e) => handleImagesPicked(e.target.files)}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => handleVideoPicked(e.target.files?.[0])}
            className="hidden"
          />

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-rose-500 to-purple-600 text-white font-black text-xs shadow-lg cursor-pointer hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isSubmitting
                ? 'Publishing...'
                : mode === 'LIVE'
                  ? 'Start Live Broadcast Now'
                  : `Publish ${mode === 'STATUS' ? '24h Status' : mode}`}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
