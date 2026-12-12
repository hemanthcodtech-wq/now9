import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { ClipboardList, CheckCircle2, MapPin, Clock, ChevronRight, X, Search, RefreshCw } from 'lucide-react';
import { surveyService } from '../services/surveyService';
import { constituencyService } from '../services/constituencyService';
import { getConstituencyKeyFromLocation, recordCitizenLogin } from '../data/citizenSessionStore';
import { getLanguageMeta, getLocalizedText, isTeluguContent } from '../utils/languageUtils';

export default function CitizenConstituencySurveysWidget({
  currentLocation = null,
  onLocationChange = null,
  onNotify = () => {}
}) {
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeSurvey, setActiveSurvey] = useState(null);
  const [answersMap, setAnswersMap] = useState({});
  const [submittedIds, setSubmittedIds] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('now9_submitted_const_surveys_v1') || '[]'));
    } catch {
      return new Set();
    }
  });
  const [submitting, setSubmitting] = useState(false);

  // Manual Constituency Switcher (when citizen is outside their constituency)
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [allConstituencies, setAllConstituencies] = useState([]);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerState, setPickerState] = useState('All');

  const constituencyKey = getConstituencyKeyFromLocation(currentLocation);
  const stateName = currentLocation?.state || '';

  const loadSurveys = useCallback(async () => {
    try {
      setLoading(true);
      const res = await surveyService.list({
        publicOnly: 'true',
        ...(constituencyKey ? { constituencyKey } : {}),
        ...(stateName ? { state: stateName } : {}),
        limit: 15
      });
      if (Array.isArray(res?.data)) {
        setSurveys(
          res.data.filter((s) => s.slug !== 'now9-citizen-governance-pulse' && (s.questions || []).length > 0)
        );
      }
    } catch {
      setSurveys([]);
    } finally {
      setLoading(false);
    }
  }, [constituencyKey, stateName]);

  useEffect(() => {
    loadSurveys();
  }, [loadSurveys]);

  useEffect(() => {
    if (!isSwitcherOpen || allConstituencies.length > 0) return;
    constituencyService
      .list({ limit: 350 })
      .then((res) => {
        if (res?.success && Array.isArray(res.data)) {
          setAllConstituencies(res.data);
        }
      })
      .catch(() => {});
  }, [isSwitcherOpen, allConstituencies.length]);

  const filteredConstituencies = useMemo(() => {
    return allConstituencies.filter((c) => {
      if (pickerState !== 'All' && c.state !== pickerState) return false;
      if (!pickerSearch.trim()) return true;
      const q = pickerSearch.toLowerCase();
      return (
        c.name?.toLowerCase().includes(q) ||
        c.district?.toLowerCase().includes(q) ||
        c.code?.toLowerCase().includes(q) ||
        c.locality?.toLowerCase().includes(q)
      );
    });
  }, [allConstituencies, pickerState, pickerSearch]);

  const handleManualPick = (c) => {
    const mappedLoc = {
      id: c.constituencyKey,
      constituencyKey: c.constituencyKey,
      code: c.code,
      locality: (c.locality || c.district || c.name).split(',')[0].trim(),
      city: c.district,
      district: c.district,
      assembly: c.name,
      state: c.state,
      exactAddress: `${c.name}, ${c.district}, ${c.state}`,
      parties: (c.options || [])
        .filter((o) => o.active !== false)
        .map((o) => ({
          id: o.id,
          name: o.name,
          teluguName: o.teluguName || '',
          symbol: o.symbol || '🗳️',
          color: o.color || '#F59E0B',
          isKutami: Boolean(o.isKutami)
        }))
    };
    if (onLocationChange) onLocationChange(mappedLoc);
    recordCitizenLogin({ location: mappedLoc, method: 'Manual Constituency Switch' });
    setIsSwitcherOpen(false);
    onNotify(`📍 Switched constituency to ${c.name} (${c.state})`);
  };

  const openSurveyModal = (s) => {
    setActiveSurvey(s);
    setAnswersMap({});
  };

  const toggleOption = (question, optId) => {
    setAnswersMap((prev) => {
      if (question.questionType === 'MULTIPLE_CHOICE') {
        const curr = prev[question.questionId]?.selectedOptionIds || [];
        const next = curr.includes(optId) ? curr.filter((id) => id !== optId) : [...curr, optId];
        return { ...prev, [question.questionId]: { selectedOptionIds: next } };
      }
      return { ...prev, [question.questionId]: { selectedOptionIds: [optId] } };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeSurvey) return;

    const answersPayload = (activeSurvey.questions || []).map((q) => {
      const val = answersMap[q.questionId] || {};
      if (q.questionType === 'SHORT_TEXT') {
        return { questionId: q.questionId, textAnswer: val.textAnswer || '' };
      }
      if (q.questionType === 'RATING') {
        return { questionId: q.questionId, ratingAnswer: Number(val.ratingAnswer || 5) };
      }
      return { questionId: q.questionId, selectedOptionIds: val.selectedOptionIds || [] };
    });

    try {
      setSubmitting(true);
      await surveyService.submitResponse(activeSurvey._id, {
        constituencyKey: constituencyKey || 'all-locations',
        location: {
          district: currentLocation?.district || '',
          state: currentLocation?.state || '',
          locality: currentLocation?.locality || ''
        },
        answers: answersPayload
      });

      const nextSet = new Set(submittedIds);
      nextSet.add(activeSurvey._id);
      setSubmittedIds(nextSet);
      try {
        localStorage.setItem('now9_submitted_const_surveys_v1', JSON.stringify(Array.from(nextSet)));
      } catch {}

      onNotify(`✅ Survey submitted for ${currentLocation?.assembly || constituencyKey}!`);
      setActiveSurvey(null);
      loadSurveys();
    } catch (err) {
      onNotify(`⚠️ ${err.message || 'Could not submit survey'}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-2 rounded-2xl bg-[#111118] border border-[#232334] p-3">
      {/* Header + Manual Constituency Switcher Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-xs font-black text-white flex items-center gap-1.5">
            <ClipboardList className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Constitutional Surveys</span>
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[8.5px] font-bold">
              {surveys.length} Active
            </span>
          </span>
          <p className="text-[9px] text-gray-400 truncate mt-0.5">
            Showing for <strong className="text-amber-300">{currentLocation?.assembly || constituencyKey}</strong>
            {stateName ? ` (${stateName})` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsSwitcherOpen((o) => !o)}
          className="px-2.5 py-1 rounded-full bg-[#191926] hover:bg-[#232334] border border-amber-400/40 text-amber-300 text-[9px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
        >
          <MapPin className="w-3 h-3" />
          <span>{isSwitcherOpen ? 'Close Picker' : 'Change Constituency ▾'}</span>
        </button>
      </div>

      {/* Manual Constituency Picker Drawer (when outside home location) */}
      {isSwitcherOpen && (
        <div className="p-2.5 rounded-xl bg-[#0B0B10] border border-amber-400/40 space-y-2 animate-fadeIn">
          <p className="text-[9px] text-gray-300 font-semibold">
            Outside your constituency? Manually choose any AP or Telangana constituency below:
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative flex-1 min-w-[140px]">
              <Search className="w-3 h-3 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search constituency or district..."
                className="w-full bg-[#151520] border border-[#2B2B3E] rounded-lg pl-7 pr-2 py-1 text-[10px] text-white outline-none focus:border-amber-400"
              />
            </div>
            {['All', 'Telangana', 'Andhra Pradesh'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPickerState(st)}
                className={`px-2 py-1 rounded-lg text-[9px] font-bold cursor-pointer ${
                  pickerState === st ? 'bg-amber-400 text-black' : 'bg-[#181822] text-gray-400'
                }`}
              >
                {st === 'Andhra Pradesh' ? 'AP' : st}
              </button>
            ))}
          </div>

          <div className="max-h-36 overflow-y-auto phone-scroll grid grid-cols-1 gap-1">
            {filteredConstituencies.length === 0 ? (
              <p className="text-[9.5px] text-gray-500 p-2 col-span-full text-center">Loading AP &amp; TS constituencies...</p>
            ) : (
              filteredConstituencies.map((c) => {
                const isSelected = c.constituencyKey === constituencyKey;
                return (
                  <button
                    key={c.constituencyKey}
                    type="button"
                    onClick={() => handleManualPick(c)}
                    className={`px-2 py-1.5 rounded-lg text-left text-[9.5px] border cursor-pointer truncate flex items-center justify-between ${
                      isSelected
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200 font-bold'
                        : 'bg-[#14141C] border-white/5 text-gray-200 hover:border-amber-400/40'
                    }`}
                  >
                    <span className="truncate">{c.name} ({c.district})</span>
                    <span className="text-[8px] text-gray-400 ml-1 shrink-0">{c.code}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Surveys List for Active Constituency */}
      {loading ? (
        <div className="py-3 text-center text-[10px] text-gray-400 flex items-center justify-center gap-1.5">
          <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
          <span>Loading surveys for {currentLocation?.assembly || constituencyKey}...</span>
        </div>
      ) : surveys.length === 0 ? (
        <div className="p-2.5 rounded-xl bg-[#161620] border border-white/5 text-center space-y-1">
          <p className="text-[10px] text-gray-300 font-semibold">
            No active surveys currently open for {currentLocation?.assembly || constituencyKey}.
          </p>
          <p className="text-[8.5px] text-gray-500">
            Tap &ldquo;Change Constituency ▾&rdquo; above if you want to participate in another constituency&apos;s survey.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {surveys.slice(0, 6).map((s) => {
            const done = submittedIds.has(s._id);
            const langMeta = getLanguageMeta(s.language, s.title);
            return (
              <button
                key={s._id}
                type="button"
                disabled={done}
                onClick={() => openSurveyModal(s)}
                className={`w-full text-left p-2.5 rounded-xl bg-[#161620] border transition-all flex items-center justify-between gap-2 ${
                  done
                    ? 'border-emerald-500/35 opacity-75 cursor-default'
                    : 'border-[#272738] hover:border-amber-400/60 cursor-pointer'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                    <span className="text-[8px] px-1.5 py-0.2 rounded bg-amber-400/15 text-amber-300 font-bold">
                      {langMeta.isTelugu
                        ? s.questions.length === 1
                          ? '1 ప్రశ్న'
                          : `${s.questions.length} ప్రశ్నలు`
                        : s.questions.length === 1
                          ? 'Single Question'
                          : `${s.questions.length} Questions`}
                    </span>
                    <span className="text-[7.5px] px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 font-bold">
                      {langMeta.flag} {langMeta.short}
                    </span>
                    {s.endDate && (
                      <span className="text-[8px] text-gray-400 flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" />
                        {langMeta.isTelugu ? 'ముగింపు' : 'Ends'} {new Date(s.endDate).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p className={`text-[11px] font-bold text-white truncate ${langMeta.isTelugu ? 'font-telugu' : ''}`}>
                    {s.title}
                  </p>
                  <p className="text-[8.5px] text-gray-400 flex items-center gap-1 truncate mt-0.5">
                    <MapPin className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                    <span>
                      {currentLocation?.assembly || constituencyKey} • {s.totalResponses || 0}{' '}
                      {langMeta.isTelugu ? 'స్పందనలు' : 'responses'}
                    </span>
                  </p>
                </div>
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Citizen Survey Response Modal */}
      {activeSurvey && (() => {
        const activeMeta = getLanguageMeta(activeSurvey.language, activeSurvey.title);
        const isTe = activeMeta.isTelugu;
        return (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-lg max-h-[88vh] bg-[#13131B] border border-[#2C2C40] rounded-2xl flex flex-col overflow-hidden text-white shadow-2xl"
          >
            <div className="p-3.5 border-b border-[#222232] bg-[#171722] flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h4 className={`text-xs sm:text-sm font-black truncate ${isTe ? 'font-telugu' : ''}`}>
                    {activeSurvey.title}
                  </h4>
                  <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 text-[8px] font-bold shrink-0">
                    {activeMeta.flag} {activeMeta.short}
                  </span>
                </div>
                <p className="text-[9px] text-amber-300">
                  {currentLocation?.assembly || constituencyKey} • {activeSurvey.questions.length}{' '}
                  {isTe ? 'ప్రశ్న(లు)' : 'Question(s)'}
                </p>
                {activeSurvey.description && (
                  <p className={`text-[9.5px] text-gray-300 mt-1 ${isTe ? 'font-telugu' : ''}`}>
                    {activeSurvey.description}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setActiveSurvey(null)} className="text-gray-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto phone-scroll p-3.5 space-y-3.5">
              {(activeSurvey.questions || []).map((q, qIdx) => (
                <div key={q.questionId} className="p-3 rounded-xl bg-[#181822] border border-white/10 space-y-2">
                  <p className={`text-xs font-bold text-white ${isTe ? 'font-telugu' : ''}`}>
                    {qIdx + 1}. {getLocalizedText(q.questionText, q.teluguText, activeSurvey.language)}
                  </p>

                  {q.questionType === 'SHORT_TEXT' ? (
                    <input
                      type="text"
                      required={q.required !== false}
                      value={answersMap[q.questionId]?.textAnswer || ''}
                      onChange={(e) =>
                        setAnswersMap((p) => ({ ...p, [q.questionId]: { textAnswer: e.target.value } }))
                      }
                      placeholder={isTe ? 'మీ అభిప్రాయాన్ని రాయండి...' : 'Write your opinion...'}
                      className={`w-full bg-[#101018] border border-[#2B2B3E] rounded-lg px-2.5 py-2 text-xs text-white outline-none ${
                        isTe ? 'font-telugu' : ''
                      }`}
                    />
                  ) : q.questionType === 'RATING' ? (
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() =>
                            setAnswersMap((p) => ({ ...p, [q.questionId]: { ratingAnswer: num } }))
                          }
                          className={`flex-1 py-2 rounded-lg text-xs font-black cursor-pointer ${
                            answersMap[q.questionId]?.ratingAnswer === num
                              ? 'bg-amber-400 text-black'
                              : 'bg-[#101018] text-gray-300'
                          }`}
                        >
                          {num} ★
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {(q.options || []).map((opt) => {
                        const selected = (answersMap[q.questionId]?.selectedOptionIds || []).includes(opt.optionId);
                        return (
                          <button
                            key={opt.optionId}
                            type="button"
                            onClick={() => toggleOption(q, opt.optionId)}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center justify-between ${
                              selected
                                ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                                : 'bg-[#111119] border-[#262636] text-gray-200'
                            } ${isTe || isTeluguContent(activeSurvey.language, opt.text) ? 'font-telugu' : ''}`}
                          >
                            <span className="flex items-center gap-1.5">
                              {opt.symbol && <span>{opt.symbol}</span>}
                              <span>{getLocalizedText(opt.text, opt.teluguText, activeSurvey.language)}</span>
                            </span>
                            {selected && <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="p-3.5 border-t border-[#222232] bg-[#171722]">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-black text-xs cursor-pointer disabled:opacity-50"
              >
                {submitting
                  ? isTe
                    ? 'సమర్పిస్తోంది...'
                    : 'Submitting...'
                  : isTe
                    ? 'సర్వే సమర్పించండి'
                    : 'Submit Survey Response'}
              </button>
            </div>
          </form>
        </div>
        );
      })()}
    </div>
  );
}
