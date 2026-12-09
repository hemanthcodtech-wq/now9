import React, { useState, useEffect } from 'react';
import { Calendar, Clock, ChevronLeft, ChevronRight, Radio, Play } from 'lucide-react';
import { getLanguageMeta } from '../utils/languageUtils';

function formatCountdown(targetIso, nowMs) {
  if (!targetIso) return 'Upcoming';
  const diffSec = Math.floor((new Date(targetIso).getTime() - nowMs) / 1000);
  if (diffSec <= 0) return 'Starting Live Now...';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  return `${String(hours).padStart(2, '0')}h : ${String(mins).padStart(2, '0')}m : ${String(secs).padStart(2, '0')}s`;
}

export default function ScheduledStreamsCarousel({
  scheduledBroadcasts = [],
  onSelectStream = () => {},
  onScheduleDue = null
}) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!scheduledBroadcasts || scheduledBroadcasts.length === 0) return undefined;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [scheduledBroadcasts.length]);

  useEffect(() => {
    if (scheduledBroadcasts.length <= 1) return undefined;
    const auto = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % scheduledBroadcasts.length);
    }, 5500);
    return () => clearInterval(auto);
  }, [scheduledBroadcasts.length]);

  // Trigger instant sync if countdown hits 0
  useEffect(() => {
    if (!onScheduleDue || scheduledBroadcasts.length === 0) return;
    const anyDue = scheduledBroadcasts.some(
      (s) => s.scheduledStartAt && s.autoStart !== false && new Date(s.scheduledStartAt).getTime() <= nowMs
    );
    if (anyDue) onScheduleDue();
  }, [nowMs, scheduledBroadcasts, onScheduleDue]);

  if (!scheduledBroadcasts || scheduledBroadcasts.length === 0) return null;

  const safeIdx = slideIdx % scheduledBroadcasts.length;
  const item = scheduledBroadcasts[safeIdx];
  const langMeta = getLanguageMeta(item.language, item.title);
  const countdownText = formatCountdown(item.scheduledStartAt, nowMs);
  const isDue = item.scheduledStartAt && new Date(item.scheduledStartAt).getTime() <= nowMs;

  return (
    <div className="rounded-2xl overflow-hidden bg-[#12121A] border border-amber-400/40 shadow-lg relative group">
      {/* Slide Photo + Overlay */}
      <div
        onClick={() => onSelectStream(item)}
        className="relative h-32 w-full bg-black overflow-hidden cursor-pointer"
      >
        <img
          src={item.thumbnailUrl || item.thumbnail || '/assets/news_debate_studio.jpg'}
          alt={item.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090D] via-[#09090D]/55 to-black/30" />

        {/* Top Badges: Topic + Language + Countdown */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-amber-400 text-black text-[8px] font-black uppercase tracking-wide flex items-center gap-1 shadow">
              <Calendar className="w-2.5 h-2.5" />
              <span className="truncate max-w-[110px]">{item.topic || (langMeta.isTelugu ? 'షెడ్యూల్డ్ లైవ్' : 'Scheduled Live')}</span>
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-black/80 text-purple-200 border border-purple-400/40 text-[7.5px] font-bold shrink-0">
              {langMeta.flag} {langMeta.short}
            </span>
          </div>

          <span
            className={`px-2 py-0.5 rounded-full text-[8px] font-black font-mono flex items-center gap-1 shadow ${
              isDue
                ? 'bg-red-600 text-white animate-pulse'
                : 'bg-black/80 text-amber-300 border border-amber-400/40'
            }`}
          >
            <Clock className="w-2.5 h-2.5" />
            <span>{countdownText}</span>
          </span>
        </div>

        {/* Slide Arrows when multiple scheduled streams */}
        {scheduledBroadcasts.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSlideIdx((prev) => (prev - 1 + scheduledBroadcasts.length) % scheduledBroadcasts.length);
              }}
              className="absolute left-1.5 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
              aria-label="Previous scheduled broadcast"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSlideIdx((prev) => (prev + 1) % scheduledBroadcasts.length);
              }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
              aria-label="Next scheduled broadcast"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </>
        )}

        {/* Bottom Caption Overlay */}
        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h4 className={`text-[11px] font-black text-white line-clamp-1 ${langMeta.isTelugu ? 'font-telugu' : ''}`}>
              {item.title}
            </h4>
            <p className="text-[8.5px] text-gray-300 truncate">
              {item.host || 'Now9 Prime Desk'} •{' '}
              {item.scheduledStartAt
                ? new Date(item.scheduledStartAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })
                : 'Soon'}
            </p>
          </div>
          <span className="px-2 py-1 rounded-full bg-gradient-to-r from-amber-400 to-rose-500 text-white text-[8.5px] font-black shrink-0 flex items-center gap-1 shadow">
            {isDue ? <Radio className="w-2.5 h-2.5 animate-ping" /> : <Play className="w-2.5 h-2.5 fill-current" />}
            <span>{isDue ? 'Watch Live' : 'Preview & Chat'}</span>
          </span>
        </div>
      </div>

      {/* Dot indicators */}
      {scheduledBroadcasts.length > 1 && (
        <div className="px-2.5 py-1 bg-[#0E0E15] flex items-center justify-between">
          <span className="text-[8px] text-gray-400 font-semibold">
            Upcoming Stream {safeIdx + 1} of {scheduledBroadcasts.length}
          </span>
          <div className="flex items-center gap-1">
            {scheduledBroadcasts.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === safeIdx ? 'w-4 bg-amber-400' : 'w-1.5 bg-white/25'
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
