import React from 'react';
import { Globe } from 'lucide-react';

/**
 * Reusable English / Telugu Language Selector for all Admin input forms
 * (Surveys, Polls, Live Streams, Stream Recordings, Videos, News, Boss Tasks/Videos).
 */
export default function AdminLanguageSelector({
  value = 'en',
  onChange = () => {},
  variant = 'dark',
  label = 'Display Language for Users',
  compact = false
}) {
  const isLight = variant === 'light';
  const normalized = value === 'te' ? 'te' : 'en';

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      } ${
        isLight
          ? 'bg-amber-50/70 border-amber-200 text-gray-800'
          : 'bg-[#151521] border-[#29293D] text-white'
      }`}
    >
      <div className="flex items-center gap-1.5">
        <Globe className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
        <span className={`font-bold ${compact ? 'text-[10.5px]' : 'text-[11px]'}`}>
          {label}:
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        {[
          { code: 'en', title: 'English', badge: 'EN' },
          { code: 'te', title: 'తెలుగు (Telugu)', badge: 'TE' }
        ].map((opt) => {
          const active = normalized === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => onChange(opt.code)}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer flex items-center gap-1 ${
                active
                  ? 'bg-[#F9C942] text-black shadow-sm'
                  : isLight
                  ? 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'
                  : 'bg-[#1D1D2C] border border-[#2F2F45] text-gray-300 hover:text-white'
              }`}
            >
              <span>{opt.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
