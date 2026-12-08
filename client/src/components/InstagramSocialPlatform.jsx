import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Plus,
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  Play,
  Volume2,
  VolumeX,
  Radio,
  Film,
  Zap,
  Compass,
  User,
  Home,
  Search,
  MapPin,
  CheckCircle2,
  MoreHorizontal,
  Trash2,
  Camera,
  Monitor,
  Video,
  Send,
  X,
  Eye,
  Music2,
  Sparkles,
  UserPlus,
  UserCheck,
  ExternalLink
} from 'lucide-react';
import { socialService } from '../services/socialService';
import { getSocketClient } from '../services/socketService';
import { getStoredAuth } from '../services/api';
import { isYouTubeStreamUrl, getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from '../utils/streamUtils';
import InstagramCreatorModal from './InstagramCreatorModal';

const CATEGORIES = [
  { id: 'All', label: 'All' },
  { id: 'Farmers', label: '🌾 Farmers' },
  { id: 'Students', label: '🎓 Students' },
  { id: 'Women', label: '👩 Women' },
  { id: 'Civic', label: '🏙️ Civic' },
  { id: 'Workers', label: '💼 Work' }
];

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

export default function InstagramSocialPlatform({
  PhoneStatusBar,
  BottomNavBar,
  onBack,
  onNavigate,
  currentLocation = null
}) {
  const storedUser = getStoredAuth()?.user;
  const myHandle = `@${(storedUser?.fullName || 'citizen').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'reels' | 'shorts' | 'live' | 'explore' | 'profile'
  const [category, setCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [liveStreams, setLiveStreams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Media interactions
  const [playingId, setPlayingId] = useState(null);
  const [mutedMap, setMutedMap] = useState({});
  const [carouselIdxMap, setCarouselIdxMap] = useState({});
  const [heartBurstId, setHeartBurstId] = useState(null);
  const [activeReelIdx, setActiveReelIdx] = useState(0);

  // Overlays & Modals
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorMode, setCreatorMode] = useState('POST');
  const [activeStoryGroupIdx, setActiveStoryGroupIdx] = useState(null);
  const [activeStorySlideIdx, setActiveStorySlideIdx] = useState(0);

  const [commentPost, setCommentPost] = useState(null);
  const [commentsList, setCommentsList] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);

  const [profileHandle, setProfileHandle] = useState(myHandle);
  const [profileData, setProfileData] = useState(null);
  const [profileSubTab, setProfileSubTab] = useState('posts'); // 'posts' | 'reels' | 'saved'
  const [savedPosts, setSavedPosts] = useState([]);

  // Live Stream Room (Viewer + Broadcaster)
  const [activeLiveRoom, setActiveLiveRoom] = useState(null);
  const [isHostingLive, setIsHostingLive] = useState(false);

  const lastTapRef = useRef({ id: null, time: 0 });

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }, []);

  // Debounce search query
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 280);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadFeedAndStories = useCallback(async () => {
    try {
      setLoading(true);
      const feedTab = activeTab === 'profile' ? 'feed' : activeTab;
      const [feedRes, storiesRes, liveRes] = await Promise.all([
        socialService.getFeed({
          tab: feedTab,
          category,
          search: debouncedSearch,
          limit: 24
        }),
        socialService.getStories(),
        socialService.getActiveLive()
      ]);
      if (Array.isArray(feedRes?.data)) setPosts(feedRes.data);
      if (Array.isArray(storiesRes?.data)) setStories(storiesRes.data);
      if (Array.isArray(liveRes?.data)) setLiveStreams(liveRes.data);
    } catch (err) {
      console.warn('[InstagramSocial] Load warning:', err.message);
    } finally {
      setLoading(false);
    }
  }, [activeTab, category, debouncedSearch]);

  useEffect(() => {
    loadFeedAndStories();
  }, [loadFeedAndStories]);

  // Load Creator Profile + Saved Collection when switching to profile tab
  const loadProfile = useCallback(async (targetHandle) => {
    try {
      const [profRes, savedRes] = await Promise.all([
        socialService.getCreatorProfile(targetHandle),
        socialService.getFeed({ tab: 'saved', limit: 30 })
      ]);
      if (profRes?.data) setProfileData(profRes.data);
      if (Array.isArray(savedRes?.data)) setSavedPosts(savedRes.data);
    } catch {}
  }, []);

  useEffect(() => {
    if (activeTab === 'profile') {
      loadProfile(profileHandle);
    }
  }, [activeTab, profileHandle, loadProfile]);

  // Real-time Socket.IO social subscriptions
  useEffect(() => {
    const socket = getSocketClient();
    if (!socket) return;

    const refresh = () => loadFeedAndStories();
    const onLiked = ({ id, likesCount }) => {
      setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, likesCount } : p)));
    };
    const onNewComment = ({ postId, commentsCount, ...comment }) => {
      if (typeof commentsCount === 'number') {
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, commentsCount } : p)));
      }
      setCommentPost((curr) => {
        if (curr?.id === postId) {
          setCommentsList((prev) => (prev.some((c) => c.id === comment.id) ? prev : [...prev, comment]));
        }
        return curr;
      });
    };

    socket.on('social:new-post', refresh);
    socket.on('social:new-story', refresh);
    socket.on('social:live-started', refresh);
    socket.on('social:live-ended', refresh);
    socket.on('social:post-deleted', refresh);
    socket.on('video:uploaded', refresh);
    socket.on('social:post-liked', onLiked);
    socket.on('social:new-comment', onNewComment);

    return () => {
      socket.off('social:new-post', refresh);
      socket.off('social:new-story', refresh);
      socket.off('social:live-started', refresh);
      socket.off('social:live-ended', refresh);
      socket.off('social:post-deleted', refresh);
      socket.off('video:uploaded', refresh);
      socket.off('social:post-liked', onLiked);
      socket.off('social:new-comment', onNewComment);
    };
  }, [loadFeedAndStories]);

  const handleToggleLike = async (post) => {
    const optimisticLiked = !post.hasLiked;
    const optimisticCount = Math.max(0, (post.likesCount || 0) + (optimisticLiked ? 1 : -1));
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, hasLiked: optimisticLiked, likesCount: optimisticCount } : p))
    );
    try {
      const res = await socialService.toggleLike(post.id);
      if (res?.data) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === post.id ? { ...p, hasLiked: res.data.hasLiked, likesCount: res.data.likesCount } : p
          )
        );
      }
    } catch {}
  };

  const handleMediaTap = (post) => {
    const now = Date.now();
    if (lastTapRef.current.id === post.id && now - lastTapRef.current.time < 300) {
      // Double-tap Instagram heart!
      if (!post.hasLiked) handleToggleLike(post);
      setHeartBurstId(post.id);
      setTimeout(() => setHeartBurstId(null), 650);
      lastTapRef.current = { id: null, time: 0 };
      return;
    }
    lastTapRef.current = { id: post.id, time: now };

    if (post.postType === 'LIVE' && post.isLive) {
      setActiveLiveRoom(post);
      setIsHostingLive(false);
      return;
    }

    if (post.videoUrl && !isYouTubeStreamUrl(post.videoUrl)) {
      const nextPlaying = playingId === post.id ? null : post.id;
      setPlayingId(nextPlaying);
      if (nextPlaying) socialService.trackView(post.id);
    }
  };

  const handleToggleSave = async (post) => {
    const nextSaved = !post.hasSaved;
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, hasSaved: nextSaved } : p)));
    showToast(nextSaved ? '🔖 Saved to your collection' : 'Removed from Saved');
    try {
      await socialService.toggleSave(post.id);
    } catch {}
  };

  const handleShare = (post) => {
    const shareUrl = `${window.location.origin}/common-people?post=${post.id}`;
    if (navigator.share) {
      navigator.share({ title: post.title || 'Common Talks', text: post.caption, url: shareUrl }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    socialService.trackShare(post.id);
    showToast('🔗 Link copied to share!');
  };

  const handleFollowToggle = async (authorHandle, authorName) => {
    try {
      const res = await socialService.toggleFollow({ targetHandle: authorHandle, targetName: authorName });
      const nextFollow = res?.data?.isFollowing;
      setPosts((prev) =>
        prev.map((p) => (p.authorHandle === authorHandle ? { ...p, isFollowing: nextFollow } : p))
      );
      if (profileData && profileData.authorHandle === authorHandle) {
        setProfileData((prev) => ({
          ...prev,
          isFollowing: nextFollow,
          followersCount: res?.data?.followersCount ?? prev.followersCount
        }));
      }
      showToast(nextFollow ? `Following ${authorHandle}` : `Unfollowed ${authorHandle}`);
    } catch {}
  };

  const handleOpenComments = async (post) => {
    setCommentPost(post);
    setReplyTarget(null);
    setCommentsList([]);
    try {
      const res = await socialService.listComments(post.id);
      if (Array.isArray(res?.data)) setCommentsList(res.data);
    } catch {}
  };

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !commentPost) return;
    const text = commentText.trim();
    setCommentText('');
    try {
      const res = await socialService.addComment(commentPost.id, {
        authorName: storedUser?.fullName || undefined,
        content: text,
        parentCommentId: replyTarget?.id || null
      });
      if (res?.data) {
        setCommentsList((prev) => (prev.some((c) => c.id === res.data.id) ? prev : [...prev, res.data]));
        setPosts((prev) =>
          prev.map((p) =>
            p.id === commentPost.id ? { ...p, commentsCount: res.data.commentsCount ?? (p.commentsCount || 0) + 1 } : p
          )
        );
      }
      setReplyTarget(null);
    } catch (err) {
      showToast(err.message || 'Could not post comment');
    }
  };

  const handleDeletePost = async (post) => {
    try {
      await socialService.deletePost(post.id);
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      showToast('🗑️ Post removed');
    } catch (err) {
      showToast(err.message || 'Delete failed');
    }
  };

  const openCreatorProfile = (handle) => {
    setProfileHandle(handle || myHandle);
    setActiveTab('profile');
  };

  const reelPosts = posts.filter((p) => p.videoUrl && (p.postType === 'REEL' || p.postType === 'SHORT'));
  const shortPosts = posts.filter((p) => p.postType === 'SHORT' || (p.videoUrl && p.duration && /^0:[0-5]\d/.test(p.duration)));

  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-hidden bg-[#09090D] text-white min-h-0">
      <PhoneStatusBar />

      {toast && (
        <div className="absolute top-8 left-4 right-4 z-50 bg-[#1B1710]/95 border border-amber-400/80 text-amber-200 px-3 py-1.5 rounded-full text-[10px] font-bold text-center shadow-xl animate-fadeIn">
          {toast}
        </div>
      )}

      {/* Instagram Top Bar */}
      <div className="px-3 py-2 flex items-center justify-between border-b border-[#1D1D26] bg-[#0D0D12] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack || (() => onNavigate('home'))}
            className="p-1 text-gray-300 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
            title="Back"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-xs font-black tracking-tight flex items-center gap-1.5">
              <span className="bg-gradient-to-r from-amber-300 via-rose-400 to-purple-400 bg-clip-text text-transparent">
                Common Talks
              </span>
              {liveStreams.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('live')}
                  className="px-1.5 py-0.5 rounded-full bg-red-600 text-[7px] font-black uppercase text-white animate-pulse cursor-pointer"
                >
                  {liveStreams.length} LIVE
                </button>
              )}
            </h2>
            <p className="text-[8px] text-gray-400 leading-none">Statuses • Live • Reels • Shorts • Posts</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCreatorMode('LIVE');
              setCreatorOpen(true);
            }}
            className="px-2 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-400 text-[9px] font-black flex items-center gap-1 cursor-pointer hover:bg-red-600/30"
          >
            <Radio className="w-3 h-3" />
            <span>Live</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreatorMode('POST');
              setCreatorOpen(true);
            }}
            className="px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-purple-600 text-white text-[9px] font-black flex items-center gap-1 cursor-pointer hover:brightness-110 shadow-md"
          >
            <Plus className="w-3 h-3" />
            <span>Create</span>
          </button>
        </div>
      </div>

      {/* Stories / 24h Status + Active Live Rings Carousel (visible on Feed & Live) */}
      {(activeTab === 'feed' || activeTab === 'live') && (
        <div className="px-3 py-2 bg-[#0B0B10] border-b border-[#181822] flex items-center gap-3 overflow-x-auto phone-scroll shrink-0">
          {/* Add Your 24h Status */}
          <button
            type="button"
            onClick={() => {
              setCreatorMode('STATUS');
              setCreatorOpen(true);
            }}
            className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
          >
            <div className="w-12 h-12 rounded-full p-0.5 bg-gradient-to-tr from-amber-400 via-rose-500 to-purple-600 relative">
              <div className="w-full h-full rounded-full bg-[#13131A] flex items-center justify-center text-xs font-black text-amber-300">
                {(storedUser?.fullName || 'You').charAt(0).toUpperCase()}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 text-black border-2 border-[#0B0B10] flex items-center justify-center font-black text-[10px]">
                +
              </span>
            </div>
            <span className="text-[8px] font-bold text-amber-300 max-w-[54px] truncate">Your Status</span>
          </button>

          {/* Active Citizen Live Stream Rings */}
          {liveStreams.map((live) => (
            <button
              key={live.id}
              type="button"
              onClick={() => {
                setActiveLiveRoom(live);
                setIsHostingLive(false);
              }}
              className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full p-0.5 bg-gradient-to-tr from-red-500 via-rose-500 to-amber-400 animate-pulse relative">
                <div className="w-full h-full rounded-full bg-[#190D12] flex items-center justify-center font-black text-xs text-white">
                  {live.authorName?.charAt(0) || 'L'}
                </div>
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0 rounded bg-red-600 text-[7px] font-black uppercase text-white border border-[#0B0B10]">
                  LIVE
                </span>
              </div>
              <span className="text-[8px] font-bold text-rose-300 max-w-[54px] truncate">{live.authorName}</span>
            </button>
          ))}

          {/* Active 24h Status Creator Rings */}
          {stories.map((group, idx) => (
            <button
              key={group.authorHandle}
              type="button"
              onClick={() => {
                setActiveStoryGroupIdx(idx);
                setActiveStorySlideIdx(0);
              }}
              className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600">
                <div className="w-full h-full rounded-full bg-[#13131B] border-2 border-[#0B0B10] flex items-center justify-center font-black text-xs text-white overflow-hidden">
                  {group.slides?.[0]?.mediaUrl ? (
                    <img src={group.slides[0].mediaUrl} alt={group.authorName} className="w-full h-full object-cover" />
                  ) : (
                    <span>{group.authorName?.charAt(0) || 'C'}</span>
                  )}
                </div>
              </div>
              <span className="text-[8px] font-semibold text-gray-300 max-w-[54px] truncate">{group.authorName}</span>
            </button>
          ))}
        </div>
      )}

      {/* Instagram Sub-Navigation Strip (Feed | Reels | Shorts | Live | Explore | Profile) */}
      <div className="px-2 py-1 bg-[#0C0C11] border-b border-[#191922] grid grid-cols-6 gap-1 shrink-0">
        {[
          { id: 'feed', label: 'Feed', icon: Home },
          { id: 'reels', label: 'Reels', icon: Film },
          { id: 'shorts', label: 'Shorts', icon: Zap },
          { id: 'live', label: 'Live', icon: Radio },
          { id: 'explore', label: 'Explore', icon: Compass },
          { id: 'profile', label: 'Profile', icon: User }
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id === 'profile') setProfileHandle(myHandle);
                setActiveTab(t.id);
              }}
              className={`py-1 rounded-lg flex flex-col items-center gap-0.5 text-[8px] font-bold transition-all cursor-pointer ${
                active ? 'text-amber-400 bg-amber-400/10 border border-amber-400/25' : 'text-gray-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Category Chips (on Feed & Explore) */}
      {(activeTab === 'feed' || activeTab === 'explore') && (
        <div className="px-3 py-1.5 bg-[#09090D] border-b border-[#171720] flex items-center gap-1.5 overflow-x-auto phone-scroll shrink-0">
          {activeTab === 'explore' && (
            <div className="flex items-center gap-1.5 bg-[#15151E] border border-[#252536] rounded-full px-2.5 py-1 min-w-[140px]">
              <Search className="w-3 h-3 text-gray-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search #tags, users..."
                className="bg-transparent text-[10px] text-white outline-none w-full"
              />
            </div>
          )}
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 cursor-pointer ${
                category === c.id
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-black'
                  : 'bg-[#15151D] text-gray-400 border border-[#242430] hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {/* MAIN SCROLLABLE VIEWPORT */}
      <div className="flex-1 min-h-0 overflow-y-auto phone-scroll pb-14">
        {loading && posts.length === 0 ? (
          <div className="p-6 space-y-4">
            {[1, 2].map((s) => (
              <div key={s} className="rounded-2xl bg-[#121218] border border-white/5 p-3 space-y-3 animate-pulse">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-white/10" />
                  <div className="h-3 w-28 rounded bg-white/10" />
                </div>
                <div className="aspect-[4/3] w-full rounded-xl bg-white/5" />
              </div>
            ))}
          </div>
        ) : activeTab === 'reels' ? (
          /* VERTICAL INSTAGRAM REELS VIEWER */
          <div className="h-full flex flex-col">
            {reelPosts.length === 0 ? (
              <EmptyState
                icon={Film}
                title="No Reels yet"
                subtitle="Share the first citizen Reel in this category!"
                ctaLabel="+ Upload Reel"
                onCta={() => {
                  setCreatorMode('REEL');
                  setCreatorOpen(true);
                }}
              />
            ) : (
              (() => {
                const safeIdx = Math.min(activeReelIdx, reelPosts.length - 1);
                const reel = reelPosts[safeIdx];
                const isMuted = mutedMap[reel.id] ?? true;
                return (
                  <div className="relative flex-1 min-h-[420px] bg-black overflow-hidden">
                    {isYouTubeStreamUrl(reel.videoUrl) ? (
                      <iframe
                        src={getYouTubeEmbedUrl(reel.videoUrl, { autoplay: true, muted: isMuted, controls: true })}
                        title={reel.title}
                        referrerPolicy="strict-origin-when-cross-origin"
                        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <video
                        key={reel.id}
                        src={reel.videoUrl}
                        autoPlay
                        loop
                        playsInline
                        muted={isMuted}
                        poster={reel.thumbnailUrl || '/assets/news_debate_studio.jpg'}
                        onClick={() => handleMediaTap(reel)}
                        className="w-full h-full object-cover"
                      />
                    )}

                    {/* Right-Side Instagram Reels Action Rail */}
                    <div className="absolute right-2.5 bottom-16 z-20 flex flex-col items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(reel)}
                        className="flex flex-col items-center gap-0.5 cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center">
                          <Heart className={`w-5 h-5 ${reel.hasLiked ? 'text-rose-500 fill-rose-500' : 'text-white'}`} />
                        </div>
                        <span className="text-[9px] font-bold">{reel.likesCount || 0}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenComments(reel)}
                        className="flex flex-col items-center gap-0.5 cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center">
                          <MessageCircle className="w-5 h-5 text-white" />
                        </div>
                        <span className="text-[9px] font-bold">{reel.commentsCount || 0}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShare(reel)}
                        className="flex flex-col items-center gap-0.5 cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center">
                          <Share2 className="w-4 h-4 text-white" />
                        </div>
                        <span className="text-[9px] font-bold">{reel.sharesCount || 0}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSave(reel)}
                        className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center cursor-pointer"
                      >
                        <Bookmark className={`w-4 h-4 ${reel.hasSaved ? 'text-amber-400 fill-amber-400' : 'text-white'}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setMutedMap((p) => ({ ...p, [reel.id]: !isMuted }))}
                        className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center cursor-pointer"
                      >
                        {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                      </button>
                    </div>

                    {/* Up / Down Reel Switcher */}
                    <div className="absolute right-2.5 top-3 z-20 flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={safeIdx === 0}
                        onClick={() => setActiveReelIdx((i) => Math.max(0, i - 1))}
                        className="p-1.5 rounded-full bg-black/60 text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={safeIdx >= reelPosts.length - 1}
                        onClick={() => setActiveReelIdx((i) => Math.min(reelPosts.length - 1, i + 1))}
                        className="p-1.5 rounded-full bg-black/60 text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Bottom Creator & Caption Overlay */}
                    <div className="absolute bottom-0 inset-x-0 p-3 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-auto pr-14">
                      <div className="flex items-center gap-2 mb-1">
                        <button
                          type="button"
                          onClick={() => openCreatorProfile(reel.authorHandle)}
                          className="flex items-center gap-1.5 text-left cursor-pointer"
                        >
                          <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-amber-400 to-rose-500 flex items-center justify-center text-xs font-black text-black">
                            {reel.authorName?.charAt(0)}
                          </div>
                          <span className="text-xs font-black text-white">{reel.authorHandle}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFollowToggle(reel.authorHandle, reel.authorName)}
                          className={`px-2 py-0.5 rounded-full text-[9px] font-bold border cursor-pointer ${
                            reel.isFollowing
                              ? 'border-white/40 text-white bg-white/10'
                              : 'border-amber-400 text-amber-300 bg-amber-500/10'
                          }`}
                        >
                          {reel.isFollowing ? 'Following' : 'Follow'}
                        </button>
                      </div>
                      <p className="text-[11px] text-gray-100 line-clamp-2">{reel.caption || reel.title}</p>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[9px] text-amber-300">
                        <Music2 className="w-3 h-3" />
                        <span className="truncate">{reel.audioTrack || 'Original Audio • Common Talks'}</span>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        ) : activeTab === 'shorts' ? (
          /* SHORTS 2-COLUMN VERTICAL GRID */
          <div className="p-3 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Citizen Shorts (Under 60s)</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreatorMode('SHORT');
                  setCreatorOpen(true);
                }}
                className="text-[10px] font-bold text-amber-400 cursor-pointer"
              >
                + Post Short
              </button>
            </div>
            {shortPosts.length === 0 ? (
              <EmptyState
                icon={Zap}
                title="No Shorts uploaded yet"
                subtitle="Post a quick 15–60s ground update or citizen opinion!"
                ctaLabel="+ Upload Short"
                onCta={() => {
                  setCreatorMode('SHORT');
                  setCreatorOpen(true);
                }}
              />
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {shortPosts.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => {
                      const idx = reelPosts.findIndex((r) => r.id === s.id);
                      if (idx >= 0) {
                        setActiveReelIdx(idx);
                        setActiveTab('reels');
                      } else {
                        setPlayingId(playingId === s.id ? null : s.id);
                      }
                    }}
                    className="relative aspect-[9/14] rounded-2xl overflow-hidden bg-[#14141C] border border-[#252534] cursor-pointer group"
                  >
                    {playingId === s.id && s.videoUrl && !isYouTubeStreamUrl(s.videoUrl) ? (
                      <video src={s.videoUrl} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                    ) : (
                      <img
                        src={s.thumbnailUrl || getYouTubeThumbnailUrl(s.videoUrl) || '/assets/news_debate_studio.jpg'}
                        alt={s.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[8px] font-bold text-amber-300 flex items-center gap-0.5">
                      <Zap className="w-2.5 h-2.5" />
                      <span>{s.duration || '0:30'}</span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/95 via-black/50 to-transparent">
                      <p className="text-[10px] font-bold text-white line-clamp-2">{s.title || s.caption}</p>
                      <div className="flex items-center justify-between text-[8.5px] text-gray-300 mt-1">
                        <span className="truncate">{s.authorHandle}</span>
                        <span>❤️ {s.likesCount || 0}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'live' ? (
          /* CITIZEN LIVE STREAMS HUB */
          <div className="p-3 space-y-3">
            <div className="rounded-2xl p-3.5 bg-gradient-to-r from-rose-600/25 via-red-600/20 to-amber-500/20 border border-rose-500/40 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-rose-400 animate-pulse" />
                  <span>Go Live to Common Talks</span>
                </h3>
                <p className="text-[9.5px] text-gray-300 mt-0.5">
                  Stream directly using your camera, screen, or YouTube Live with real-time chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatorMode('LIVE');
                  setCreatorOpen(true);
                }}
                className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-500 text-white text-[10px] font-black shrink-0 cursor-pointer shadow-lg"
              >
                + Go Live
              </button>
            </div>

            {liveStreams.length === 0 ? (
              <EmptyState
                icon={Radio}
                title="No Citizen Live Streams Right Now"
                subtitle="Tap Go Live above to start a real-time townhall or ground report!"
                ctaLabel="Start Live Stream"
                onCta={() => {
                  setCreatorMode('LIVE');
                  setCreatorOpen(true);
                }}
              />
            ) : (
              <div className="space-y-3">
                {liveStreams.map((live) => (
                  <div
                    key={live.id}
                    onClick={() => {
                      setActiveLiveRoom(live);
                      setIsHostingLive(false);
                    }}
                    className="rounded-2xl overflow-hidden bg-[#14141C] border border-rose-500/35 cursor-pointer hover:border-rose-400 transition-all"
                  >
                    <div className="relative aspect-video bg-black">
                      <img
                        src={live.thumbnailUrl || getYouTubeThumbnailUrl(live.videoUrl) || '/assets/news_debate_studio.jpg'}
                        alt={live.title}
                        className="w-full h-full object-cover opacity-80"
                      />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-red-600 text-[9px] font-black text-white animate-pulse">
                          ● LIVE
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-black/70 text-[9px] font-bold text-white flex items-center gap-1">
                          <Eye className="w-2.5 h-2.5 text-amber-300" />
                          {live.liveViewersCount || 1} watching
                        </span>
                      </div>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="px-4 py-1.5 rounded-full bg-black/70 border border-white/20 text-xs font-black text-white flex items-center gap-1.5">
                          <Play className="w-3.5 h-3.5 fill-current text-rose-400" />
                          <span>Join Live Stream</span>
                        </div>
                      </div>
                    </div>
                    <div className="p-2.5 flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-black text-white">{live.title}</h4>
                        <p className="text-[9.5px] text-gray-400">
                          {live.authorName} ({live.authorHandle}) • {live.location}
                        </p>
                      </div>
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 font-bold">
                        {live.castMode === 'YOUTUBE' ? 'YouTube Live' : 'In-App Live'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'explore' ? (
          /* TOP-K RANKED INSTAGRAM EXPLORE GRID */
          <div className="p-2">
            {posts.length === 0 ? (
              <EmptyState
                icon={Compass}
                title="Nothing matched your search"
                subtitle="Try another keyword or explore All Talks."
                ctaLabel="Reset Filters"
                onCta={() => {
                  setCategory('All');
                  setSearchQuery('');
                }}
              />
            ) : (
              <div className="grid grid-cols-3 gap-1">
                {posts.map((item) => {
                  const thumb =
                    item.mediaUrls?.[0] ||
                    item.thumbnailUrl ||
                    getYouTubeThumbnailUrl(item.videoUrl) ||
                    '/assets/news_debate_studio.jpg';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.videoUrl) {
                          const idx = reelPosts.findIndex((r) => r.id === item.id);
                          if (idx >= 0) setActiveReelIdx(idx);
                          setActiveTab('reels');
                        } else {
                          openCreatorProfile(item.authorHandle);
                        }
                      }}
                      className="relative aspect-square bg-[#15151E] overflow-hidden cursor-pointer group"
                    >
                      <img src={thumb} alt={item.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      <div className="absolute top-1 right-1 px-1 py-0.5 rounded bg-black/70 text-[8px] font-bold text-white">
                        {item.postType === 'REEL' ? '🎬' : item.postType === 'SHORT' ? '⚡' : item.mediaUrls?.length > 1 ? '🗂️' : '📷'}
                      </div>
                      <div className="absolute bottom-1 left-1 text-[8px] font-bold text-white drop-shadow">
                        ❤️ {item.likesCount || 0}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'profile' ? (
          /* INSTAGRAM CREATOR PROFILE VIEW */
          <div className="p-3 space-y-3">
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-rose-500 to-purple-600 shrink-0">
                <div className="w-full h-full rounded-full bg-[#15151E] border-2 border-[#09090D] flex items-center justify-center text-xl font-black text-amber-300">
                  {(profileData?.authorName || profileHandle.replace('@', '')).charAt(0).toUpperCase()}
                </div>
              </div>
              <div className="flex-1 grid grid-cols-3 text-center">
                <div>
                  <p className="text-sm font-black">{profileData?.postsCount ?? 0}</p>
                  <p className="text-[9px] text-gray-400">Posts</p>
                </div>
                <div>
                  <p className="text-sm font-black">{profileData?.followersCount ?? 0}</p>
                  <p className="text-[9px] text-gray-400">Followers</p>
                </div>
                <div>
                  <p className="text-sm font-black">{profileData?.totalLikes ?? 0}</p>
                  <p className="text-[9px] text-gray-400">Likes</p>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-black flex items-center gap-1">
                <span>{profileData?.authorName || profileHandle.replace('@', '')}</span>
                {profileData?.isVerified && <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />}
              </h3>
              <p className="text-[10px] text-amber-300 font-semibold">
                {profileData?.authorHandle || profileHandle} • {profileData?.authorRole || 'Citizen Creator'}
              </p>
              <p className="text-[9.5px] text-gray-400 mt-0.5 flex items-center gap-1">
                <MapPin className="w-2.5 h-2.5 text-rose-400" />
                <span>{profileData?.location || 'Telangana & Andhra Pradesh'}</span>
              </p>
            </div>

            <div className="flex gap-2">
              {profileHandle !== myHandle ? (
                <button
                  type="button"
                  onClick={() => handleFollowToggle(profileHandle, profileData?.authorName)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-black cursor-pointer flex items-center justify-center gap-1 ${
                    profileData?.isFollowing
                      ? 'bg-[#1B1B26] border border-[#2C2C3C] text-white'
                      : 'bg-gradient-to-r from-amber-400 to-rose-500 text-white'
                  }`}
                >
                  {profileData?.isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                  <span>{profileData?.isFollowing ? 'Following' : 'Follow'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCreatorMode('POST');
                    setCreatorOpen(true);
                  }}
                  className="flex-1 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 text-white text-xs font-black cursor-pointer"
                >
                  + Share New Post / Reel
                </button>
              )}
            </div>

            {/* Profile Segmented Grid (Posts | Reels | Saved) */}
            <div className="grid grid-cols-3 border-y border-[#1E1E28] text-[10px] font-bold">
              {[
                { id: 'posts', label: 'Posts' },
                { id: 'reels', label: 'Reels & Shorts' },
                { id: 'saved', label: `Saved (${savedPosts.length})` }
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setProfileSubTab(s.id)}
                  className={`py-2 cursor-pointer border-b-2 ${
                    profileSubTab === s.id ? 'border-amber-400 text-amber-300' : 'border-transparent text-gray-500'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(profileSubTab === 'saved'
                ? savedPosts
                : profileSubTab === 'reels'
                  ? (profileData?.posts || []).filter((p) => p.postType === 'REEL' || p.postType === 'SHORT')
                  : profileData?.posts || []
              ).map((item) => {
                const thumb =
                  item.mediaUrls?.[0] ||
                  item.thumbnailUrl ||
                  getYouTubeThumbnailUrl(item.videoUrl) ||
                  '/assets/news_debate_studio.jpg';
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (item.videoUrl) {
                        setActiveTab('reels');
                      } else {
                        setActiveTab('feed');
                      }
                    }}
                    className="relative aspect-square bg-[#15151E] overflow-hidden cursor-pointer"
                  >
                    <img src={thumb} alt={item.title} className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 left-1 text-[8px] font-bold bg-black/60 px-1 rounded">
                      ❤️ {item.likesCount || 0}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* HOME INSTAGRAM FEED (Posts, Carousels, Reels, Shorts, Live cards) */
          <div className="px-2 sm:px-3 py-2.5 space-y-4">
            {posts.length === 0 ? (
              <EmptyState
                icon={Camera}
                title="No Posts in this Feed Yet"
                subtitle="Be the first citizen to share a Photo, Reel, Short, or 24h Status!"
                ctaLabel="+ Create Post"
                onCta={() => {
                  setCreatorMode('POST');
                  setCreatorOpen(true);
                }}
              />
            ) : (
              posts.map((post) => {
                const isPlaying = playingId === post.id;
                const isMuted = mutedMap[post.id] ?? true;
                const mediaList = post.mediaUrls?.length > 0 ? post.mediaUrls : [];
                const cIdx = carouselIdxMap[post.id] || 0;
                const hasVideo = Boolean(post.videoUrl);

                return (
                  <article
                    key={post.id}
                    className="rounded-2xl overflow-hidden bg-[#121218] border border-[#20202C] shadow-lg"
                  >
                    {/* Post Header */}
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openCreatorProfile(post.authorHandle)}
                        className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                      >
                        <div className="w-8 h-8 rounded-full p-0.5 bg-gradient-to-tr from-amber-400 via-rose-500 to-purple-600 shrink-0">
                          <div className="w-full h-full rounded-full bg-[#121218] flex items-center justify-center font-black text-xs text-white">
                            {post.authorName?.charAt(0) || 'C'}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] font-black text-white truncate">{post.authorName}</span>
                            {post.isVerified && <CheckCircle2 className="w-3 h-3 text-sky-400 shrink-0" />}
                            <span className="text-[8px] px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 font-bold">
                              {post.postType}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-[8px] text-gray-400 truncate">
                            <MapPin className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                            <span className="truncate">{post.location}</span>
                            <span>•</span>
                            <span>{post.timeLabel || 'Recently'}</span>
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {post.authorHandle !== myHandle && (
                          <button
                            type="button"
                            onClick={() => handleFollowToggle(post.authorHandle, post.authorName)}
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold cursor-pointer ${
                              post.isFollowing
                                ? 'bg-white/10 text-gray-200'
                                : 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                            }`}
                          >
                            {post.isFollowing ? 'Following' : 'Follow'}
                          </button>
                        )}
                        {post.canDelete ? (
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post)}
                            className="p-1 text-gray-400 hover:text-red-400 cursor-pointer"
                            title="Delete Post"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleShare(post)}
                            className="p-1 text-gray-400 hover:text-white cursor-pointer"
                            title="Share"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Post Media Viewport (YouTube | MP4 Video | Photo Carousel | Live Banner) */}
                    {(hasVideo || mediaList.length > 0 || post.isLive) && (
                      <div
                        onClick={() => handleMediaTap(post)}
                        className="relative aspect-[4/3] sm:aspect-video w-full bg-black overflow-hidden cursor-pointer select-none"
                      >
                        {post.isLive ? (
                          <>
                            <img
                              src={post.thumbnailUrl || '/assets/news_debate_studio.jpg'}
                              alt={post.title}
                              className="w-full h-full object-cover opacity-85"
                            />
                            <div className="absolute inset-0 bg-black/35 flex flex-col items-center justify-center gap-1.5">
                              <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-[10px] font-black text-white animate-pulse">
                                ● LIVE STREAMING NOW
                              </span>
                              <span className="px-3 py-1 rounded-full bg-black/75 border border-white/20 text-[10px] font-bold text-white">
                                Tap to Watch Live Stream & Chat →
                              </span>
                            </div>
                          </>
                        ) : hasVideo ? (
                          isYouTubeStreamUrl(post.videoUrl) ? (
                            <iframe
                              src={getYouTubeEmbedUrl(post.videoUrl, { autoplay: isPlaying, muted: isMuted, controls: true })}
                              title={post.title}
                              referrerPolicy="strict-origin-when-cross-origin"
                              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                              allowFullScreen
                              className="w-full h-full border-0"
                            />
                          ) : (
                            <>
                              <video
                                src={post.videoUrl}
                                autoPlay={isPlaying}
                                playsInline
                                loop
                                muted={isMuted}
                                poster={post.thumbnailUrl || '/assets/news_debate_studio.jpg'}
                                className="w-full h-full object-cover"
                              />
                              {!isPlaying && (
                                <div className="absolute inset-0 bg-black/30 flex items-center justify-center pointer-events-none">
                                  <div className="w-12 h-12 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center border border-white/20">
                                    <Play className="w-5 h-5 fill-current text-amber-400 ml-0.5" />
                                  </div>
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMutedMap((prev) => ({ ...prev, [post.id]: !isMuted }));
                                }}
                                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/65 text-white cursor-pointer"
                              >
                                {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                              </button>
                            </>
                          )
                        ) : (
                          <>
                            <img
                              src={mediaList[cIdx] || mediaList[0]}
                              alt={post.title || 'Citizen post'}
                              className="w-full h-full object-cover"
                            />
                            {mediaList.length > 1 && (
                              <>
                                {cIdx > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCarouselIdxMap((p) => ({ ...p, [post.id]: cIdx - 1 }));
                                    }}
                                    className="absolute left-2 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/65 text-white cursor-pointer"
                                  >
                                    <ChevronLeft className="w-4 h-4" />
                                  </button>
                                )}
                                {cIdx < mediaList.length - 1 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCarouselIdxMap((p) => ({ ...p, [post.id]: cIdx + 1 }));
                                    }}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/65 text-white cursor-pointer"
                                  >
                                    <ChevronRight className="w-4 h-4" />
                                  </button>
                                )}
                                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                                  {mediaList.map((_, idx) => (
                                    <span
                                      key={idx}
                                      className={`w-1.5 h-1.5 rounded-full ${idx === cIdx ? 'bg-amber-400' : 'bg-white/40'}`}
                                    />
                                  ))}
                                </div>
                              </>
                            )}
                          </>
                        )}

                        {/* Double-tap heart animation */}
                        {heartBurstId === post.id && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <Heart className="w-16 h-16 text-rose-500 fill-rose-500 animate-ping" />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3.5">
                          <button
                            type="button"
                            onClick={() => handleToggleLike(post)}
                            className="cursor-pointer active:scale-125 transition-transform"
                          >
                            <Heart className={`w-5 h-5 ${post.hasLiked ? 'text-rose-500 fill-rose-500' : 'text-gray-200 hover:text-rose-400'}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenComments(post)}
                            className="cursor-pointer text-gray-200 hover:text-white"
                          >
                            <MessageCircle className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShare(post)}
                            className="cursor-pointer text-gray-200 hover:text-white"
                          >
                            <Share2 className="w-4.5 h-4.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleSave(post)}
                          className="cursor-pointer"
                        >
                          <Bookmark className={`w-5 h-5 ${post.hasSaved ? 'text-amber-400 fill-amber-400' : 'text-gray-300 hover:text-white'}`} />
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[10px] font-black text-white">
                        <span>{post.likesCount || 0} likes</span>
                        <span className="text-[9px] text-gray-400 font-medium">{post.viewsCount || 0} views</span>
                      </div>

                      <div className="text-[10.5px] leading-relaxed">
                        <button
                          type="button"
                          onClick={() => openCreatorProfile(post.authorHandle)}
                          className="font-extrabold text-white mr-1.5 cursor-pointer hover:text-amber-300"
                        >
                          {post.authorName}
                        </button>
                        <span className="text-gray-200 font-telugu">{post.caption || post.title}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenComments(post)}
                        className="text-[9.5px] text-gray-400 hover:text-gray-200 cursor-pointer"
                      >
                        View all {post.commentsCount || 0} comments • Add reply...
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* 24h Instagram Story / Status Fullscreen Viewer */}
      {activeStoryGroupIdx !== null && stories[activeStoryGroupIdx] && (
        <StoryStatusViewer
          group={stories[activeStoryGroupIdx]}
          slideIdx={activeStorySlideIdx}
          onClose={() => setActiveStoryGroupIdx(null)}
          onNext={() => {
            const slides = stories[activeStoryGroupIdx]?.slides || [];
            if (activeStorySlideIdx < slides.length - 1) {
              setActiveStorySlideIdx((i) => i + 1);
            } else if (activeStoryGroupIdx < stories.length - 1) {
              setActiveStoryGroupIdx((g) => g + 1);
              setActiveStorySlideIdx(0);
            } else {
              setActiveStoryGroupIdx(null);
            }
          }}
          onPrev={() => {
            if (activeStorySlideIdx > 0) {
              setActiveStorySlideIdx((i) => i - 1);
            } else if (activeStoryGroupIdx > 0) {
              const prevGroup = stories[activeStoryGroupIdx - 1];
              setActiveStoryGroupIdx((g) => g - 1);
              setActiveStorySlideIdx(Math.max(0, (prevGroup?.slides?.length || 1) - 1));
            }
          }}
          onOpenProfile={(handle) => {
            setActiveStoryGroupIdx(null);
            openCreatorProfile(handle);
          }}
          onReplySuccess={(msg) => showToast(msg)}
        />
      )}

      {/* Citizen Live Stream Room (Broadcaster & Viewer with WebRTC + Socket Frames + Live Chat) */}
      {activeLiveRoom && (
        <CitizenLiveRoomOverlay
          stream={activeLiveRoom}
          isHost={isHostingLive}
          displayName={storedUser?.fullName || 'Citizen'}
          onClose={async (endedStreamId) => {
            if (endedStreamId) {
              await socialService.endLiveStream(endedStreamId).catch(() => {});
            }
            setActiveLiveRoom(null);
            setIsHostingLive(false);
            loadFeedAndStories();
          }}
        />
      )}

      {/* Threaded Comments Drawer */}
      {commentPost && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-xs flex flex-col justify-end animate-fadeIn">
          <div className="bg-[#13131B] border-t border-[#262638] rounded-t-3xl max-h-[72vh] flex flex-col overflow-hidden text-white">
            <div className="p-3 border-b border-[#222230] flex items-center justify-between bg-[#181822]">
              <h3 className="text-xs font-black flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-amber-400" />
                <span>Comments • {commentPost.authorName}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCommentPost(null)}
                className="p-1 text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto phone-scroll p-3 space-y-2.5">
              {commentsList.length === 0 ? (
                <p className="text-[10.5px] text-gray-400 text-center py-6">
                  No comments yet. Start the discussion!
                </p>
              ) : (
                commentsList.map((c) => (
                  <div
                    key={c.id}
                    className={`flex items-start gap-2 bg-[#181824] p-2 rounded-xl border border-white/5 ${
                      c.parentCommentId ? 'ml-6 border-l-2 border-l-amber-400/50' : ''
                    }`}
                  >
                    <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-300 flex items-center justify-center font-bold text-[9px] shrink-0">
                      {(c.user || 'C').charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] font-bold text-amber-300">{c.user}</span>
                        <span className="text-[7.5px] text-gray-500">{c.time}</span>
                      </div>
                      <p className="font-telugu text-[10px] text-gray-100 mt-0.5">{c.text}</p>
                      <button
                        type="button"
                        onClick={() => setReplyTarget(c)}
                        className="text-[8.5px] text-gray-400 hover:text-amber-300 mt-1 cursor-pointer font-semibold"
                      >
                        Reply
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSubmitComment} className="p-2.5 border-t border-[#222230] bg-[#161622] space-y-1.5">
              {replyTarget && (
                <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-amber-500/10 text-[9px] text-amber-300">
                  <span>Replying to {replyTarget.user}</span>
                  <button type="button" onClick={() => setReplyTarget(null)} className="cursor-pointer">
                    ✕
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 bg-[#101018] border border-[#2B2B3E] rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={!commentText.trim()}
                  className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-extrabold text-xs disabled:opacity-40 cursor-pointer"
                >
                  Post
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unified Instagram Creator Studio Modal */}
      <InstagramCreatorModal
        isOpen={creatorOpen}
        initialMode={creatorMode}
        onClose={() => setCreatorOpen(false)}
        currentLocation={currentLocation}
        onCreated={(created) => {
          showToast(`🎉 ${created?.postType || 'Post'} published to Common Talks!`);
          loadFeedAndStories();
        }}
        onLiveStarted={(liveDoc, openHostRoom) => {
          loadFeedAndStories();
          if (openHostRoom) {
            setActiveLiveRoom(liveDoc);
            setIsHostingLive(true);
          } else {
            showToast('🔴 YouTube Live linked to Common Talks!');
            setActiveTab('live');
          }
        }}
      />

      <BottomNavBar activeTab="home" onTabChange={onNavigate} />
    </div>
  );
}

function EmptyState({ icon: Icon, title, subtitle, ctaLabel, onCta }) {
  return (
    <div className="py-12 px-6 text-center space-y-2.5">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-[#181824] border border-white/10 flex items-center justify-center text-amber-400">
        <Icon className="w-6 h-6" />
      </div>
      <h4 className="text-xs font-black text-white">{title}</h4>
      <p className="text-[10px] text-gray-400 max-w-xs mx-auto">{subtitle}</p>
      {ctaLabel && (
        <button
          type="button"
          onClick={onCta}
          className="px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-purple-600 text-white text-[10px] font-black cursor-pointer"
        >
          {ctaLabel}
        </button>
      )}
    </div>
  );
}

function StoryStatusViewer({ group, slideIdx, onClose, onNext, onPrev, onOpenProfile, onReplySuccess }) {
  const slides = group?.slides || [];
  const slide = slides[slideIdx] || slides[0];
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    if (!slide?.id) return;
    socialService.trackView(slide.id);
    const timer = setTimeout(onNext, 6000);
    return () => clearTimeout(timer);
  }, [slide?.id, onNext]);

  if (!slide) return null;

  const sendQuickEmoji = async (emoji) => {
    await socialService.addComment(slide.id, { content: emoji }).catch(() => {});
    onReplySuccess(`Reacted ${emoji} to ${group.authorName}'s status`);
  };

  const sendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    await socialService.addComment(slide.id, { content: replyText.trim() }).catch(() => {});
    setReplyText('');
    onReplySuccess(`Reply sent to ${group.authorName}`);
  };

  return (
    <div className="absolute inset-0 z-50 bg-black flex flex-col justify-between text-white">
      {/* Progress Bars */}
      <div className="p-3 space-y-2 bg-gradient-to-b from-black/80 to-transparent z-20">
        <div className="flex gap-1">
          {slides.map((s, i) => (
            <div key={s.id} className="flex-1 h-0.5 rounded-full bg-white/30 overflow-hidden">
              <div className={`h-full bg-white ${i <= slideIdx ? 'w-full' : 'w-0'}`} />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onOpenProfile(group.authorHandle)}
            className="flex items-center gap-2 cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-amber-400 text-black flex items-center justify-center text-xs font-black">
              {group.authorName?.charAt(0)}
            </div>
            <div className="text-left">
              <p className="text-[11px] font-black">{group.authorName}</p>
              <p className="text-[8.5px] text-gray-300">{slide.timeLabel || 'Today'} • {group.location}</p>
            </div>
          </button>
          <button type="button" onClick={onClose} className="p-1.5 text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Story Canvas */}
      <div className={`flex-1 relative flex items-center justify-center px-6 bg-gradient-to-br ${slide.statusBg || 'from-amber-500 via-rose-500 to-purple-600'}`}>
        {slide.videoUrl ? (
          <video src={slide.videoUrl} autoPlay loop playsInline className="absolute inset-0 w-full h-full object-cover" />
        ) : slide.mediaUrl ? (
          <img src={slide.mediaUrl} alt="Status" className="absolute inset-0 w-full h-full object-cover" />
        ) : null}

        {slide.statusText && (
          <div className="relative z-10 p-4 rounded-2xl bg-black/35 backdrop-blur-xs text-center max-w-xs">
            <p className="text-sm font-black leading-relaxed">{slide.statusText}</p>
          </div>
        )}

        {/* Left / Right Tap Areas */}
        <button type="button" onClick={onPrev} className="absolute inset-y-0 left-0 w-1/3 z-10 cursor-pointer" aria-label="Previous story" />
        <button type="button" onClick={onNext} className="absolute inset-y-0 right-0 w-1/3 z-10 cursor-pointer" aria-label="Next story" />
      </div>

      {/* Quick Emoji + Reply Footer */}
      <div className="p-3 bg-gradient-to-t from-black/90 to-transparent space-y-2 z-20">
        <div className="flex justify-center gap-3 text-lg">
          {['❤️', '🔥', '👏', '🌾', '🙌'].map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => sendQuickEmoji(em)}
              className="hover:scale-125 transition-transform cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
        <form onSubmit={sendReply} className="flex gap-2">
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={`Reply to ${group.authorName}...`}
            className="flex-1 bg-white/10 border border-white/20 rounded-full px-3 py-1.5 text-xs text-white outline-none"
          />
          <button type="submit" className="px-3 py-1.5 rounded-full bg-amber-400 text-black text-xs font-black cursor-pointer">
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}

function CitizenLiveRoomOverlay({ stream, isHost, displayName, onClose }) {
  const roomId = stream.liveRoomId || stream.id;
  const videoRef = useRef(null);
  const viewerVideoRef = useRef(null);
  const canvasRef = useRef(null);
  const localStreamRef = useRef(null);
  const frameIntervalRef = useRef(null);
  const peersRef = useRef(new Map());

  const [sourceMode, setSourceMode] = useState('camera');
  const [castingActive, setCastingActive] = useState(false);
  const [fallbackFrame, setFallbackFrame] = useState('');
  const [hasWebRtcStream, setHasWebRtcStream] = useState(false);
  const [viewerCount, setViewerCount] = useState(stream.liveViewersCount || 1);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [floatingHearts, setFloatingHearts] = useState([]);

  const stopBroadcastTracks = useCallback(() => {
    if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    const socket = getSocketClient();
    if (socket && isHost) socket.emit('social:live-caster-stop', { roomId });
  }, [isHost, roomId]);

  const startHostMedia = useCallback(
    async (mode = 'camera') => {
      try {
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
        }
        const mediaStream =
          mode === 'screen' && navigator.mediaDevices?.getDisplayMedia
            ? await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 24 }, audio: true })
            : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });

        localStreamRef.current = mediaStream;
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          videoRef.current.play().catch(() => {});
        }
        setSourceMode(mode);
        setCastingActive(true);

        const socket = getSocketClient();
        if (socket) {
          socket.emit('social:live-caster-start', { roomId });
          if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
          frameIntervalRef.current = setInterval(() => {
            const vid = videoRef.current;
            const cvs = canvasRef.current;
            if (!vid || !cvs || vid.readyState < 2) return;
            cvs.width = 480;
            cvs.height = 270;
            cvs.getContext('2d').drawImage(vid, 0, 0, cvs.width, cvs.height);
            socket.emit('social:live-frame', { roomId, imageData: cvs.toDataURL('image/jpeg', 0.52) });
          }, 800);
        }
      } catch (err) {
        console.warn('[LiveHost] Media capture unavailable:', err.message);
      }
    },
    [roomId]
  );

  useEffect(() => {
    const socket = getSocketClient();
    if (!socket) return;

    socket.emit('social:live-join', { roomId });

    const onViewers = ({ roomId: r, viewers }) => {
      if (r === roomId) setViewerCount(viewers);
    };
    const onChat = (msg) => {
      if (msg.roomId === roomId) setChatMessages((prev) => [...prev.slice(-30), msg]);
    };
    const onReaction = (r) => {
      setFloatingHearts((prev) => [...prev.slice(-10), r]);
      setTimeout(() => {
        setFloatingHearts((prev) => prev.filter((item) => item.id !== r.id));
      }, 1500);
    };
    const onFrame = ({ roomId: r, imageData }) => {
      if (r === roomId && !hasWebRtcStream) setFallbackFrame(imageData);
    };
    const onViewerJoined = async ({ roomId: r, viewerSocketId }) => {
      if (!isHost || r !== roomId || !localStreamRef.current) return;
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      peersRef.current.set(viewerSocketId, pc);
      localStreamRef.current.getTracks().forEach((tr) => pc.addTrack(tr, localStreamRef.current));
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socket.emit('social:live-ice', { roomId, targetSocketId: viewerSocketId, candidate: ev.candidate });
        }
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('social:live-offer', { roomId, targetSocketId: viewerSocketId, sdp: offer });
    };
    const onOffer = async ({ roomId: r, fromSocketId, sdp }) => {
      if (isHost || r !== roomId) return;
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      peersRef.current.set(fromSocketId, pc);
      pc.ontrack = (ev) => {
        if (viewerVideoRef.current && ev.streams?.[0]) {
          viewerVideoRef.current.srcObject = ev.streams[0];
          viewerVideoRef.current.play().catch(() => {});
          setHasWebRtcStream(true);
        }
      };
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socket.emit('social:live-ice', { roomId, targetSocketId: fromSocketId, candidate: ev.candidate });
        }
      };
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('social:live-answer', { roomId, targetSocketId: fromSocketId, sdp: answer });
    };
    const onAnswer = async ({ fromSocketId, sdp }) => {
      const pc = peersRef.current.get(fromSocketId);
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(sdp)).catch(() => {});
    };
    const onIce = async ({ fromSocketId, candidate }) => {
      const pc = peersRef.current.get(fromSocketId);
      if (pc && candidate) await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    };

    socket.on('social:live-viewers', onViewers);
    socket.on('social:live-chat', onChat);
    socket.on('social:live-reaction', onReaction);
    socket.on('social:live-frame', onFrame);
    socket.on('social:live-viewer-joined', onViewerJoined);
    socket.on('social:live-offer', onOffer);
    socket.on('social:live-answer', onAnswer);
    socket.on('social:live-ice', onIce);

    if (isHost && stream.castMode === 'IN_APP_LIVE') {
      startHostMedia('camera');
    }

    return () => {
      socket.emit('social:live-leave', { roomId });
      socket.off('social:live-viewers', onViewers);
      socket.off('social:live-chat', onChat);
      socket.off('social:live-reaction', onReaction);
      socket.off('social:live-frame', onFrame);
      socket.off('social:live-viewer-joined', onViewerJoined);
      socket.off('social:live-offer', onOffer);
      socket.off('social:live-answer', onAnswer);
      socket.off('social:live-ice', onIce);
      if (isHost) stopBroadcastTracks();
    };
  }, [roomId, isHost, stream.castMode, startHostMedia, stopBroadcastTracks, hasWebRtcStream]);

  const sendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    getSocketClient()?.emit('social:live-chat', { roomId, author: displayName, text: chatInput.trim() });
    setChatInput('');
  };

  const sendHeart = (emoji = '❤️') => {
    getSocketClient()?.emit('social:live-reaction', { roomId, emoji });
  };

  return (
    <div className="absolute inset-0 z-50 bg-black flex flex-col justify-between text-white">
      <canvas ref={canvasRef} className="hidden" />

      {/* Top Live Bar */}
      <div className="p-3 bg-gradient-to-b from-black/85 to-transparent flex items-center justify-between z-20">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-full bg-red-600 text-[9px] font-black animate-pulse">LIVE</span>
          <span className="px-2 py-0.5 rounded-full bg-black/60 text-[9px] font-bold flex items-center gap-1">
            <Eye className="w-3 h-3 text-amber-300" />
            {viewerCount}
          </span>
          <span className="text-[11px] font-black truncate">{stream.title}</span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isHost) stopBroadcastTracks();
            onClose(isHost ? stream.id : null);
          }}
          className={`px-2.5 py-1 rounded-full text-[9.5px] font-black cursor-pointer ${
            isHost ? 'bg-red-600 text-white' : 'bg-white/15 text-white'
          }`}
        >
          {isHost ? 'End Live' : 'Leave'}
        </button>
      </div>

      {/* Live Video Surface */}
      <div className="flex-1 relative bg-[#0A0A0F] overflow-hidden flex items-center justify-center">
        {stream.castMode === 'YOUTUBE' && isYouTubeStreamUrl(stream.videoUrl) ? (
          <>
            <iframe
              src={getYouTubeEmbedUrl(stream.videoUrl, { autoplay: true, muted: false, controls: true })}
              title={stream.title}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="w-full h-full border-0"
            />
            <a
              href={stream.videoUrl}
              target="_blank"
              rel="noreferrer"
              className="absolute top-3 right-3 px-2 py-1 rounded-full bg-black/75 text-[9px] text-amber-300 flex items-center gap-1"
            >
              <span>YouTube</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </>
        ) : isHost ? (
          <>
            <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
            <div className="absolute top-2 right-2 flex gap-1.5 z-20">
              <button
                type="button"
                onClick={() => startHostMedia('camera')}
                className={`px-2 py-1 rounded-lg text-[9px] font-bold flex items-center gap-1 cursor-pointer ${
                  sourceMode === 'camera' && castingActive ? 'bg-emerald-600 text-white' : 'bg-black/70 text-gray-200'
                }`}
              >
                <Video className="w-3 h-3" />
                <span>Camera</span>
              </button>
              <button
                type="button"
                onClick={() => startHostMedia('screen')}
                className={`px-2 py-1 rounded-lg text-[9px] font-bold flex items-center gap-1 cursor-pointer ${
                  sourceMode === 'screen' && castingActive ? 'bg-emerald-600 text-white' : 'bg-black/70 text-gray-200'
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span>Screen</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <video
              ref={viewerVideoRef}
              playsInline
              autoPlay
              className={`w-full h-full object-cover ${hasWebRtcStream ? '' : 'hidden'}`}
            />
            {!hasWebRtcStream && fallbackFrame ? (
              <img src={fallbackFrame} alt="Live stream frame" className="w-full h-full object-cover" />
            ) : !hasWebRtcStream ? (
              <div className="text-center px-6 space-y-1.5">
                <Radio className="w-8 h-8 text-rose-500 animate-pulse mx-auto" />
                <p className="text-xs font-bold">Connecting to {stream.authorName}'s live feed...</p>
                <p className="text-[10px] text-gray-400">Live audio/video & real-time comments synced via Socket.IO</p>
              </div>
            ) : null}
          </>
        )}

        {/* Floating Live Emoji Reactions */}
        <div className="absolute right-4 bottom-24 flex flex-col gap-1 pointer-events-none">
          {floatingHearts.map((h) => (
            <span key={h.id} className="text-2xl animate-bounce">
              {h.emoji}
            </span>
          ))}
        </div>
      </div>

      {/* Live Chat + Heart Reaction Bar */}
      <div className="p-2.5 bg-gradient-to-t from-black via-black/90 to-transparent space-y-2 z-20">
        <div className="max-h-28 overflow-y-auto phone-scroll space-y-1">
          {chatMessages.map((m) => (
            <div key={m.id} className="text-[10px] bg-white/10 backdrop-blur-xs rounded-lg px-2 py-1 w-fit max-w-full">
              <span className="font-black text-amber-300 mr-1">{m.author}:</span>
              <span className="text-white">{m.text}</span>
            </div>
          ))}
        </div>
        <form onSubmit={sendChat} className="flex items-center gap-1.5">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Say something live..."
            className="flex-1 bg-white/10 border border-white/20 rounded-full px-3 py-1.5 text-xs text-white outline-none"
          />
          <button type="submit" className="p-2 rounded-full bg-amber-400 text-black cursor-pointer">
            <Send className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => sendHeart('❤️')}
            className="p-2 rounded-full bg-rose-600/80 text-white cursor-pointer active:scale-125 transition-transform"
          >
            <Heart className="w-3.5 h-3.5 fill-current" />
          </button>
        </form>
      </div>
    </div>
  );
}
