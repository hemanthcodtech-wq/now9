import React from 'react';
import { Outlet } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { PhoneFrame } from '../components/NowNineReferenceScreens';
import { useAppContext } from '../context/AppContext';

export default function MobileShellLayout() {
  const {
    locationToast,
    setLocationToast,
    isFullscreen
  } = useAppContext();

  return (
    <div
      className={`w-full min-h-[100dvh] h-[100dvh] bg-[#070709] text-white flex flex-col justify-between transition-all duration-300 relative overflow-hidden ${
        isFullscreen ? 'fixed inset-0 z-50 overflow-y-auto' : ''
      }`}
    >
      {/* Background ambient gold lighting */}
      <div className="absolute top-0 left-1/3 w-96 h-96 bg-amber-500/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-96 h-96 bg-yellow-600/10 rounded-full blur-[160px] pointer-events-none" />

      {/* GPS Location Notification Alert */}
      {locationToast && (
        <div
          onClick={() => setLocationToast(null)}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 bg-[#14141B]/95 border border-amber-400/80 text-white px-3.5 py-2 rounded-2xl shadow-2xl flex items-center gap-2.5 animate-fadeIn cursor-pointer max-w-[92vw] sm:max-w-md backdrop-blur-md"
        >
          <div className="w-8 h-8 rounded-full bg-amber-500/20 border border-amber-400 text-amber-400 flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4 animate-bounce" />
          </div>
          <div className="text-left flex-1 min-w-0">
            <p className="text-xs font-bold text-[#FDE047] leading-tight truncate">{locationToast.title}</p>
            <p className="text-[10px] text-gray-300 mt-0.5 truncate">{locationToast.subtitle}</p>
          </div>
          <span className="text-[9px] text-gray-500 ml-1">✕</span>
        </div>
      )}

      {/* Main Routed Workspace */}
      <main className="flex-1 min-h-0 w-full h-full flex flex-col items-center justify-center p-0 sm:p-3 lg:p-4 z-10 overflow-hidden">
        <PhoneFrame>
          <Outlet />
        </PhoneFrame>
      </main>

      {/* Footer (Desktop Only) */}
      <footer className="hidden sm:block py-2 border-t border-white/10 text-center text-[11px] text-gray-500 bg-[#0A0A0D]">
        <p>Now Nine • Political + Community Video App • Your Vote | Your Voice Live</p>
      </footer>
    </div>
  );
}
