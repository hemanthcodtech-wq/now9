import React, { useState, useRef, useEffect } from 'react';
import { Maximize2, Minimize2, RotateCw, X, Radio, Clock } from 'lucide-react';
import { isYouTubeStreamUrl, getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from '../utils/streamUtils';
import { getLanguageMeta } from '../utils/languageUtils';

export default function ShowVideoPlayer({
  videoUrl = '',
  thumbnailUrl = '',
  title = '',
  language = 'en',
  broadcastTime = '',
  isLive = false,
  autoplay = false,
  className = ''
}) {
  const containerRef = useRef(null);
  const [isNativeFs, setIsNativeFs] = useState(false);
  const [isRotatedTheater, setIsRotatedTheater] = useState(false);
  const [rotate90Deg, setRotate90Deg] = useState(true);

  const isYt = isYouTubeStreamUrl(videoUrl);
  const resolvedThumb = thumbnailUrl || getYouTubeThumbnailUrl(videoUrl) || '/assets/news_debate_studio.jpg';
  const langMeta = getLanguageMeta(language, title);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      setIsNativeFs(active);
      if (!active) {
        try {
          window.screen?.orientation?.unlock?.();
        } catch {}
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const handleToggleNativeFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        if (window.screen?.orientation?.lock) {
          window.screen.orientation.lock('landscape').catch(() => {});
        }
      } else {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    } catch {
      // Fallback to rotated theater modal when fullscreen API is restricted
      setIsRotatedTheater(true);
    }
  };

  const handleToggleRotateTheater = async () => {
    const next = !isRotatedTheater;
    setIsRotatedTheater(next);
    if (next && typeof window !== 'undefined') {
      // On narrow mobile screens default to 90deg CSS landscape rotation; on wider screens fill landscape viewport
      setRotate90Deg(window.innerWidth < 768);
      if (window.screen?.orientation?.lock) {
        window.screen.orientation.lock('landscape').catch(() => {});
      }
    } else if (!next) {
      try {
        window.screen?.orientation?.unlock?.();
      } catch {}
    }
  };

  const renderMediaElement = (forceAutoplay = false) => {
    if (!videoUrl) {
      return (
        <div className="w-full h-full relative bg-black flex items-center justify-center">
          <img src={resolvedThumb} alt={title} className="w-full h-full object-cover opacity-70" />
          <span className="absolute px-3 py-1 rounded-full bg-black/80 border border-amber-400/40 text-amber-300 text-xs font-bold">
            No Episode Video Linked
          </span>
        </div>
      );
    }

    if (isYt) {
      return (
        <iframe
          key={`${videoUrl}_${forceAutoplay ? 'fs' : 'inline'}`}
          src={getYouTubeEmbedUrl(videoUrl, {
            autoplay: forceAutoplay || autoplay,
            muted: false,
            controls: true,
            noCookie: true
          })}
          title={title || 'Now9 Show Video'}
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="w-full h-full border-0"
        />
      );
    }

    return (
      <video
        key={videoUrl}
        src={videoUrl}
        poster={resolvedThumb}
        controls
        playsInline
        autoPlay={forceAutoplay || autoplay}
        className="w-full h-full object-contain bg-black"
      />
    );
  };

  return (
    <>
      <div
        ref={containerRef}
        className={`relative w-full aspect-video bg-black rounded-xl overflow-hidden border border-white/10 group ${className}`}
      >
        {renderMediaElement(false)}

        {/* Top Left Live & Language Badges */}
        <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5 pointer-events-none">
          {isLive && (
            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[8px] font-black uppercase flex items-center gap-1 shadow">
              <Radio className="w-2.5 h-2.5 animate-ping" />
              <span>LIVE</span>
            </span>
          )}
          <span className="px-1.5 py-0.5 rounded-full bg-black/75 border border-purple-400/40 text-purple-200 text-[8px] font-bold">
            {langMeta.flag} {langMeta.short}
          </span>
          {broadcastTime && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-amber-400/30 text-amber-300 text-[8px] font-bold">
              <Clock className="w-2.5 h-2.5" />
              <span>{broadcastTime}</span>
            </span>
          )}
        </div>

        {/* Top Right Fullscreen & Rotate Landscape Controls */}
        <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleRotateTheater}
            className="px-2 py-1 rounded-lg bg-black/80 hover:bg-amber-400 text-amber-300 hover:text-black border border-amber-400/40 text-[9px] font-black flex items-center gap-1 shadow-md transition-colors cursor-pointer"
            title="Rotate & Fullscreen Landscape View"
          >
            <RotateCw className="w-3 h-3" />
            <span>Rotate / Full</span>
          </button>
          <button
            type="button"
            onClick={handleToggleNativeFullscreen}
            className="p-1.5 rounded-lg bg-black/80 hover:bg-white hover:text-black text-white border border-white/25 shadow-md transition-colors cursor-pointer"
            title={isNativeFs ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isNativeFs ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Fullscreen + Landscape Rotate Modal Overlay (works cleanly on mobile portrait & desktop) */}
      {isRotatedTheater && (
        <div className="fixed inset-0 z-[90] bg-black flex items-center justify-center overflow-hidden">
          <div
            className={`relative bg-black flex flex-col transition-all duration-300 ${
              rotate90Deg
                ? 'w-[100dvh] h-[100dvw] rotate-90 origin-center'
                : 'w-full h-full'
            }`}
          >
            {/* Overlay Controls Bar */}
            <div className="px-3 py-2 bg-black/85 border-b border-white/10 flex items-center justify-between gap-2 z-20 shrink-0">
              <div className="min-w-0 flex items-center gap-2">
                {isLive && (
                  <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[9px] font-black shrink-0">
                    LIVE
                  </span>
                )}
                <h4 className={`text-xs font-bold text-white truncate ${langMeta.isTelugu ? 'font-telugu' : ''}`}>
                  {title}
                </h4>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setRotate90Deg((r) => !r)}
                  className="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400 text-amber-300 hover:text-black border border-amber-400/40 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>{rotate90Deg ? 'Normal Landscape' : 'Rotate 90°'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleRotateTheater}
                  className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[10px] font-black flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* Maximized Player Frame */}
            <div className="flex-1 min-h-0 w-full bg-black">
              {renderMediaElement(true)}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
