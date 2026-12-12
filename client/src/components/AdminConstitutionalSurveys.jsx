import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  Plus,
  Search,
  BarChart3,
  Download,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Lock,
  Copy,
  Trash2,
  Edit3,
  BookmarkPlus,
  Library,
  MapPin,
  Clock,
  X,
  Flag,
  FileText,
  Sparkles,
  ChevronLeft,
  Calendar
} from 'lucide-react';
import { surveyService } from '../services/surveyService';
import { constituencyService } from '../services/constituencyService';
import AdminLanguageSelector from './AdminLanguageSelector';

const BASE_PATH = '/admin/constitutional-surveys';

const SURVEY_TYPES = [
  { id: 'CONSTITUENCY_SINGLE', label: 'Single Question Survey' },
  { id: 'CONSTITUENCY_MULTI', label: 'Multiple Questions Survey' },
  { id: 'PARTY_PREFERENCE', label: 'Party Option Survey' },
  { id: 'GOVERNANCE_PULSE', label: 'Governance Pulse' }
];

const QUESTION_TYPES = [
  { id: 'SINGLE_CHOICE', label: 'Single Choice' },
  { id: 'MULTIPLE_CHOICE', label: 'Multiple Choice' },
  { id: 'YES_NO', label: 'Yes / No' },
  { id: 'RATING', label: 'Rating (1-5)' },
  { id: 'SHORT_TEXT', label: 'Short Text' }
];

const CHART_COLORS = ['#F5C754', '#38BDF8', '#22C55E', '#F43F5E', '#A855F7', '#FB923C', '#14B8A6'];

function toLocalDT(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseSurveySubRoute(pathname = '') {
  const clean = pathname.replace(/\/+$/, '');
  if (clean === `${BASE_PATH}/create`) return { view: 'create', surveyId: null };
  const editMatch = clean.match(new RegExp(`^${BASE_PATH}/([^/]+)/edit$`));
  if (editMatch) return { view: 'edit', surveyId: editMatch[1] };
  const analyticsMatch = clean.match(new RegExp(`^${BASE_PATH}/([^/]+)/analytics$`));
  if (analyticsMatch) return { view: 'analytics', surveyId: analyticsMatch[1] };
  return { view: 'list', surveyId: null };
}

export default function AdminConstitutionalSurveys({ showToast = () => {} }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { view: routeView, surveyId: routeSurveyId } = parseSurveySubRoute(location.pathname);

  const [surveys, setSurveys] = useState([]);
  const [constituencies, setConstituencies] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);

  const [statusTab, setStatusTab] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE'
  const [searchTerm, setSearchTerm] = useState('');

  // Create / Edit Workspace State (clean placeholders, zero defaults)
  const [language, setLanguage] = useState('en'); // 'en' | 'te'
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [surveyType, setSurveyType] = useState('CONSTITUENCY_SINGLE');
  const [scope, setScope] = useState('ALL'); // 'ALL' | 'STATE' | 'SELECTED_CONSTITUENCIES'
  const [selectedStates, setSelectedStates] = useState([]);
  const [selectedConstituencyKeys, setSelectedConstituencyKeys] = useState([]);
  const [constSearch, setConstSearch] = useState('');
  const [constRegion, setConstRegion] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [questions, setQuestions] = useState([]);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Add New Constituency Inline Panel State
  const [showAddConstituency, setShowAddConstituency] = useState(false);
  const [newConstName, setNewConstName] = useState('');
  const [newConstTeluguName, setNewConstTeluguName] = useState('');
  const [newConstState, setNewConstState] = useState('Telangana');
  const [newConstDistrict, setNewConstDistrict] = useState('');
  const [newConstCode, setNewConstCode] = useState('');
  const [newConstLocality, setNewConstLocality] = useState('');
  const [isAddingConstituency, setIsAddingConstituency] = useState(false);

  const startDateInputRef = useRef(null);
  const endDateInputRef = useRef(null);

  const openNativeDateTimePicker = (inputEl) => {
    if (!inputEl) return;
    try {
      if (typeof inputEl.showPicker === 'function') {
        inputEl.showPicker();
      } else {
        inputEl.focus();
        inputEl.click();
      }
    } catch {
      inputEl.focus();
    }
  };

  // Analytics & Decision State
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [decisionInput, setDecisionInput] = useState('');
  const [savingDecision, setSavingDecision] = useState(false);

  const showToastRef = useRef(showToast);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const constituenciesLoadedRef = useRef(false);
  const initializedRouteKeyRef = useRef('');

  const createEmptyQuestion = () => ({
    questionId: `q_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    questionText: '',
    teluguText: '',
    questionType: 'SINGLE_CHOICE',
    required: true,
    options: [
      { optionId: `opt_1_${Date.now()}`, text: '' },
      { optionId: `opt_2_${Date.now() + 1}`, text: '' }
    ]
  });

  const loadAllData = useCallback(async () => {
    try {
      setLoading(true);
      const [sRes, cRes, tRes] = await Promise.all([
        surveyService.list({
          limit: 100,
          ...(statusTab === 'ACTIVE' ? { activeState: 'active' } : statusTab === 'INACTIVE' ? { activeState: 'inactive' } : {})
        }),
        constituenciesLoadedRef.current ? Promise.resolve(null) : constituencyService.list(),
        surveyService.listTemplates()
      ]);
      if (Array.isArray(sRes?.data)) setSurveys(sRes.data);
      if (Array.isArray(cRes?.data)) {
        setConstituencies(cRes.data);
        constituenciesLoadedRef.current = true;
      }
      if (Array.isArray(tRes?.data)) setTemplates(tRes.data);
    } catch (err) {
      showToastRef.current(`⚠️ Failed loading surveys: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [statusTab]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  // Synchronize workspace state cleanly ONLY when URL sub-route actually changes (never wipe form on parent re-renders)
  useEffect(() => {
    const routeKey = `${routeView}:${routeSurveyId || ''}`;
    if (initializedRouteKeyRef.current === routeKey) return;
    initializedRouteKeyRef.current = routeKey;

    if (routeView === 'create') {
      setLanguage('en');
      setTitle('');
      setDescription('');
      setSurveyType('CONSTITUENCY_SINGLE');
      setScope('ALL');
      setSelectedStates([]);
      setSelectedConstituencyKeys([]);
      setConstSearch('');
      setStartDate('');
      setEndDate('');
      setPublishImmediately(true);
      setQuestions([createEmptyQuestion()]);
      setTemplatePickerOpen(false);
    } else if (routeView === 'edit' && routeSurveyId) {
      surveyService
        .getById(routeSurveyId)
        .then((res) => {
          const s = res?.data;
          if (!s) return;
          setLanguage(s.language === 'te' ? 'te' : 'en');
          setTitle(s.title || '');
          setDescription(s.description || '');
          setSurveyType(s.surveyType || 'CONSTITUENCY_MULTI');
          setScope(s.targetAudience?.scope || 'ALL');
          setSelectedStates(s.targetAudience?.states || []);
          setSelectedConstituencyKeys(s.targetAudience?.constituencyKeys || []);
          setStartDate(toLocalDT(s.startDate));
          setEndDate(toLocalDT(s.endDate));
          setPublishImmediately(s.status === 'PUBLISHED');
          setQuestions(
            (s.questions || []).length > 0
              ? JSON.parse(JSON.stringify(s.questions))
              : [createEmptyQuestion()]
          );
          setTemplatePickerOpen(false);
        })
        .catch((err) => showToastRef.current(`⚠️ ${err.message}`));
    } else if (routeView === 'analytics' && routeSurveyId) {
      setAnalyticsLoading(true);
      surveyService
        .getAnalytics(routeSurveyId)
        .then((res) => {
          setAnalyticsData(res.data || null);
          setDecisionInput(res.data?.decisionSummary || '');
        })
        .catch((err) => showToastRef.current(`⚠️ Could not load analytics: ${err.message}`))
        .finally(() => setAnalyticsLoading(false));
    }
  }, [routeView, routeSurveyId]);

  const filteredConstituencies = useMemo(() => {
    return constituencies.filter((c) => {
      if (constRegion !== 'All' && c.state !== constRegion) return false;
      if (!constSearch.trim()) return true;
      const q = constSearch.toLowerCase();
      return (
        c.name?.toLowerCase().includes(q) ||
        c.district?.toLowerCase().includes(q) ||
        c.code?.toLowerCase().includes(q)
      );
    });
  }, [constituencies, constRegion, constSearch]);

  const handleCreateConstituency = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (newConstName.trim().length < 2 || newConstDistrict.trim().length < 2) {
      showToastRef.current('⚠️ Enter constituency name and district (at least 2 characters).');
      return;
    }
    try {
      setIsAddingConstituency(true);
      const res = await constituencyService.create({
        name: newConstName.trim(),
        teluguName: newConstTeluguName.trim(),
        state: newConstState,
        district: newConstDistrict.trim(),
        ...(newConstCode.trim() ? { code: newConstCode.trim().toUpperCase() } : {}),
        locality: newConstLocality.trim()
      });
      const created = res?.data;
      if (created) {
        setConstituencies((prev) => [created, ...prev.filter((x) => x.constituencyKey !== created.constituencyKey)]);
        setScope('SELECTED_CONSTITUENCIES');
        setSelectedConstituencyKeys((prev) =>
          prev.includes(created.constituencyKey) ? prev : [created.constituencyKey, ...prev]
        );
        window.dispatchEvent(new CustomEvent('now9_constituencies_updated', { detail: { constituencyKey: created.constituencyKey } }));
        showToastRef.current(`✅ Added & selected constituency: ${created.name} (${created.code})`);
      }
      setNewConstName('');
      setNewConstTeluguName('');
      setNewConstDistrict('');
      setNewConstCode('');
      setNewConstLocality('');
      setShowAddConstituency(false);
    } catch (err) {
      showToastRef.current(`⚠️ ${err.message || 'Could not add constituency'}`);
    } finally {
      setIsAddingConstituency(false);
    }
  };

  const handleLoadAdminPartyOptions = (qIndex) => {
    const targetKey = selectedConstituencyKeys[0] || constituencies[0]?.constituencyKey;
    const matched = constituencies.find((c) => c.constituencyKey === targetKey) || constituencies[0];
    const sourceOpts = matched?.options?.filter((o) => o.active !== false) || [];
    if (sourceOpts.length === 0) {
      showToast('⚠️ No admin-set party options found yet for this constituency.');
      return;
    }
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex
          ? {
              ...q,
              questionType: 'SINGLE_CHOICE',
              options: sourceOpts.map((o, oIdx) => {
                const teluguOpt = o.telugu || o.teluguName || '';
                return {
                  optionId: `party_${o.optionId || oIdx + 1}`,
                  text: language === 'te' ? (teluguOpt || o.name) : o.name,
                  teluguText: teluguOpt,
                  symbol: o.symbol || '🗳️',
                  color: o.color || CHART_COLORS[oIdx % CHART_COLORS.length],
                  displayOrder: oIdx
                };
              })
            }
          : q
      )
    );
    showToast(`🏛️ Loaded ${sourceOpts.length} party options from ${matched.name}!`);
  };

  const handleSaveQuestionAsTemplate = async (q) => {
    if (!q.questionText.trim()) {
      showToast('⚠️ Enter question text before saving to reusable bank.');
      return;
    }
    const cleanOpts = (q.options || [])
      .filter((o) => o.text?.trim())
      .map((o, i) => ({
        text: o.text.trim(),
        teluguText: o.teluguText || '',
        symbol: o.symbol || '',
        color: o.color || '#F5C754',
        displayOrder: i
      }));
    try {
      const res = await surveyService.createTemplate({
        questionText: q.questionText.trim(),
        teluguText: q.teluguText || (language === 'te' ? q.questionText.trim() : ''),
        language,
        category: surveyType === 'PARTY_PREFERENCE' ? 'Party Preference' : 'Constituency',
        questionType: QUESTION_TYPES.some((qt) => qt.id === q.questionType) ? q.questionType : 'SINGLE_CHOICE',
        options: cleanOpts,
        isPartyOptionQuestion: surveyType === 'PARTY_PREFERENCE'
      });
      if (res?.data) {
        setTemplates((prev) => [res.data, ...prev]);
        showToast('💾 Question & options saved for reuse across surveys!');
      }
    } catch (err) {
      showToast(`⚠️ Could not save template: ${err.message}`);
    }
  };

  const handleInsertTemplate = (tpl) => {
    const newQ = {
      questionId: `q_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      questionText: tpl.questionText,
      teluguText: tpl.teluguText || '',
      questionType: tpl.questionType || 'SINGLE_CHOICE',
      required: true,
      options: (tpl.options || []).map((o, idx) => ({
        optionId: `opt_${Date.now()}_${idx}`,
        text: o.text,
        teluguText: o.teluguText || '',
        symbol: o.symbol || '',
        color: o.color || CHART_COLORS[idx % CHART_COLORS.length]
      }))
    };

    setQuestions((prev) => {
      if (surveyType === 'CONSTITUENCY_SINGLE') return [newQ];
      const hasBlank = prev.length === 1 && !prev[0].questionText.trim();
      return hasBlank ? [newQ] : [...prev, newQ];
    });
    setTemplatePickerOpen(false);
    showToast('➕ Inserted saved question into survey!');
  };

  const handleSaveSurvey = async (e) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      showToast('⚠️ Survey title must be at least 3 characters.');
      return;
    }

    if (scope === 'SELECTED_CONSTITUENCIES' && selectedConstituencyKeys.length === 0) {
      showToast('⚠️ Select at least one AP or Telangana constituency.');
      return;
    }
    if (scope === 'STATE' && selectedStates.length === 0) {
      showToast('⚠️ Select Andhra Pradesh and/or Telangana.');
      return;
    }

    let sanitizedQuestions;
    try {
      sanitizedQuestions = questions
        .filter((q) => q.questionText.trim())
        .map((q, qIdx) => {
          let opts = (q.options || [])
            .filter((o) => o.text?.trim())
            .map((o, oIdx) => ({
              optionId: o.optionId || `opt_${qIdx + 1}_${oIdx + 1}`,
              text: o.text.trim(),
              teluguText: o.teluguText || '',
              symbol: o.symbol || '',
              color: o.color || CHART_COLORS[oIdx % CHART_COLORS.length],
              displayOrder: oIdx
            }));

          if (q.questionType === 'YES_NO' && opts.length === 0) {
            opts =
              language === 'te'
                ? [
                    { optionId: `yes_${qIdx}`, text: 'అవును', teluguText: 'అవును', displayOrder: 0 },
                    { optionId: `no_${qIdx}`, text: 'కాదు', teluguText: 'కాదు', displayOrder: 1 }
                  ]
                : [
                    { optionId: `yes_${qIdx}`, text: 'Yes', teluguText: 'అవును', displayOrder: 0 },
                    { optionId: `no_${qIdx}`, text: 'No', teluguText: 'కాదు', displayOrder: 1 }
                  ];
          }
          if (['SINGLE_CHOICE', 'MULTIPLE_CHOICE'].includes(q.questionType) && opts.length < 2) {
            throw new Error(`Question ${qIdx + 1} needs at least 2 answer options.`);
          }

          return {
            questionId: q.questionId || `q_${qIdx + 1}`,
            questionText: q.questionText.trim(),
            teluguText: q.teluguText || '',
            questionType: q.questionType,
            required: q.required !== false,
            displayOrder: qIdx,
            options: opts
          };
        });
    } catch (validationErr) {
      showToast(`⚠️ ${validationErr.message}`);
      return;
    }

    if (sanitizedQuestions.length === 0) {
      showToast('⚠️ Add at least one valid question.');
      return;
    }

    try {
      setIsSaving(true);
      const payload = {
        title: title.trim(),
        language,
        description: description.trim(),
        surveyType:
          sanitizedQuestions.length === 1 && surveyType === 'CONSTITUENCY_MULTI'
            ? 'CONSTITUENCY_SINGLE'
            : surveyType,
        visibility: 'PUBLIC',
        showResults: true,
        allowAnonymous: true,
        startDate: startDate ? new Date(startDate).toISOString() : null,
        endDate: endDate ? new Date(endDate).toISOString() : null,
        targetAudience: {
          scope,
          states: scope === 'STATE' ? selectedStates : [],
          constituencyKeys: scope === 'SELECTED_CONSTITUENCIES' ? selectedConstituencyKeys : []
        },
        questions: sanitizedQuestions
      };

      if (routeView === 'edit' && routeSurveyId) {
        const res = await surveyService.update(routeSurveyId, payload);
        if (publishImmediately && res.data.status === 'DRAFT') {
          await surveyService.publish(res.data._id);
        }
      } else {
        const res = await surveyService.create(payload);
        if (publishImmediately) {
          await surveyService.publish(res.data._id);
        }
      }

      await loadAllData();
      showToast(publishImmediately ? '✅ Constitutional Survey Published Live!' : '💾 Constitutional Survey Saved as Draft!');
      navigate(BASE_PATH);
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Could not save survey'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDecision = async (e) => {
    e.preventDefault();
    if (!analyticsData || !decisionInput.trim()) return;
    try {
      setSavingDecision(true);
      await surveyService.saveDecision(analyticsData.surveyId, {
        decisionSummary: decisionInput.trim(),
        conclusionStatus: 'CONCLUDED'
      });
      setAnalyticsData((prev) => ({
        ...prev,
        decisionSummary: decisionInput.trim(),
        conclusionStatus: 'CONCLUDED'
      }));
      await loadAllData();
      showToast('🏛️ Decision conclusion recorded on survey report!');
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    } finally {
      setSavingDecision(false);
    }
  };

  const handleExportSurveyCsv = async (surveyId, titleText) => {
    try {
      const resp = await surveyService.exportCsv(surveyId);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `constitutional-survey-${String(titleText || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('📥 Survey responses CSV exported!');
    } catch (err) {
      showToast(`⚠️ Export failed: ${err.message}`);
    }
  };

  const handleExportSummaryReport = (analytics) => {
    const lines = [
      `NOW 9 CONSTITUTIONAL SURVEY EXECUTIVE REPORT`,
      `Title,${JSON.stringify(analytics.title || '')}`,
      `Status,${analytics.status}`,
      `Total Responses,${analytics.completedResponses}`,
      `Completion Rate,${analytics.completionRate}%`,
      `Conclusion Status,${analytics.conclusionStatus}`,
      `Decision Summary,${JSON.stringify(analytics.decisionSummary || 'Pending')}`,
      ``,
      `CONSTITUENCY BREAKDOWN`,
      `Constituency,Responses,Share %`,
      ...(analytics.constituencyBreakdown || []).map((c) => `${c.constituencyKey},${c.count},${c.percent}%`),
      ``,
      `QUESTION ANALYTICS`
    ];
    for (const q of analytics.questionAnalytics || []) {
      lines.push(`Question,${JSON.stringify(q.questionText)}`);
      lines.push(`Option,Votes,Percent %`);
      for (const o of q.options || []) {
        lines.push(`${JSON.stringify(o.text)},${o.count},${o.percent}%`);
      }
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `executive-report-${analytics.surveyId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📊 Executive Summary Report CSV downloaded!');
  };

  const visibleSurveys = surveys.filter((s) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return s.title?.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q);
  });

  // Top Header + Route Sub-Navigation Tabs
  const renderTopSubNav = () => (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
      <div>
        <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-amber-600" />
          <span>Constitutional &amp; Constituency Surveys (AP &amp; Telangana)</span>
        </h2>
        <p className="text-xs text-gray-600 mt-0.5">
          Separate routes for creating surveys, analyzing constituency charts, saving decisions &amp; downloading CSV reports.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate(BASE_PATH)}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
            routeView === 'list'
              ? 'bg-[#131417] text-amber-400 border-amber-400/50'
              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
          }`}
        >
          All Surveys ({surveys.length})
        </button>
        <button
          type="button"
          onClick={() => navigate(`${BASE_PATH}/create`)}
          className={`px-4 py-2 rounded-xl font-black text-xs shadow-sm cursor-pointer flex items-center gap-1.5 ${
            routeView === 'create'
              ? 'bg-[#131417] text-amber-400 border border-amber-400'
              : 'bg-[#F9C942] hover:bg-[#F5C754] text-black'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>Create Survey</span>
        </button>
      </div>
    </div>
  );

  // =========================================================================
  // ROUTE 2: /admin/constitutional-surveys/create & /admin/constitutional-surveys/:id/edit
  // =========================================================================
  if (routeView === 'create' || routeView === 'edit') {
    return (
      <div className="space-y-5 animate-fadeIn">
        {renderTopSubNav()}

        <div className="rounded-2xl bg-[#111118] border border-[#2C2C40] text-white shadow-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#222232] bg-[#161622] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(BASE_PATH)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
                title="Back to All Surveys"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-black">
                {routeView === 'edit' ? 'Edit Constitutional Survey' : 'Create New Constitutional Survey'}
              </h3>
            </div>
            <span className="text-[10px] font-mono text-gray-400">{location.pathname}</span>
          </div>

          <form onSubmit={handleSaveSurvey} className="p-5 space-y-5">
            <AdminLanguageSelector
              value={language}
              onChange={setLanguage}
              label="Survey Questions & Options Language"
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="text-[11px] font-bold text-gray-300 block mb-1">
                  {language === 'te' ? 'సర్వే శీర్షిక (Survey Title Telugu) *' : 'Survey Title *'}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    language === 'te'
                      ? 'సర్వే శీర్షికను తెలుగులో నమోదు చేయండి (ఉదా. అసెంబ్లీ ప్రజాభిప్రాయ సర్వే)'
                      : 'Enter survey title (e.g. Assembly Pre-Election Mood Survey)'
                  }
                  className={`w-full bg-[#171722] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 ${
                    language === 'te' ? 'font-telugu' : ''
                  }`}
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-300 block mb-1">Survey Type *</label>
                <select
                  value={surveyType}
                  onChange={(e) => setSurveyType(e.target.value)}
                  className="w-full bg-[#171722] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  {SURVEY_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                language === 'te'
                  ? 'పౌరులకు చూపించే వివరాలు మరియు సూచనలు తెలుగులో...'
                  : 'Brief instructions or purpose shown to citizens...'
              }
              className={`w-full bg-[#171722] border border-[#2B2B3E] rounded-xl p-2.5 text-xs text-white outline-none resize-none ${
                language === 'te' ? 'font-telugu' : ''
              }`}
            />

            {/* Active Time Period */}
            <div className="p-3.5 rounded-xl bg-[#161622] border border-[#262638] grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-[10.5px] font-bold text-amber-300 block mb-1">Active From (Start Time)</label>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={startDateInputRef}
                    type="datetime-local"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    onClick={(e) => openNativeDateTimePicker(e.currentTarget)}
                    style={{ colorScheme: 'dark' }}
                    className="flex-1 min-w-0 bg-[#101018] border border-[#2B2B3E] focus:border-amber-400 rounded-xl px-2.5 py-1.5 text-xs text-white cursor-pointer outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => openNativeDateTimePicker(startDateInputRef.current)}
                    className="p-2 rounded-xl bg-[#101018] border border-amber-400/40 text-amber-400 hover:bg-amber-400/15 cursor-pointer shrink-0"
                    title="Open calendar & time picker"
                  >
                    <Calendar className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="text-[10.5px] font-bold text-amber-300 block mb-1">Active Until (End Time)</label>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={endDateInputRef}
                    type="datetime-local"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    onClick={(e) => openNativeDateTimePicker(e.currentTarget)}
                    style={{ colorScheme: 'dark' }}
                    className="flex-1 min-w-0 bg-[#101018] border border-[#2B2B3E] focus:border-amber-400 rounded-xl px-2.5 py-1.5 text-xs text-white cursor-pointer outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => openNativeDateTimePicker(endDateInputRef.current)}
                    className="p-2 rounded-xl bg-[#101018] border border-amber-400/40 text-amber-400 hover:bg-amber-400/15 cursor-pointer shrink-0"
                    title="Open calendar & time picker"
                  >
                    <Calendar className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer pb-1.5">
                <input
                  type="checkbox"
                  checked={publishImmediately}
                  onChange={(e) => setPublishImmediately(e.target.checked)}
                  className="accent-amber-400"
                />
                <span className="font-bold text-emerald-300">Publish Active Immediately</span>
              </label>
            </div>

            {/* Constituency Targeting */}
            <div className="p-4 rounded-xl bg-[#161622] border border-[#262638] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-black text-white flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  <span>Constituency Targeting ({constituencies.length} AP &amp; TS Constituencies Loaded)</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'ALL', label: 'All AP & TS' },
                    { id: 'STATE', label: 'By State' },
                    { id: 'SELECTED_CONSTITUENCIES', label: 'Selected Constituencies' }
                  ].map((sOpt) => (
                    <button
                      key={sOpt.id}
                      type="button"
                      onClick={() => setScope(sOpt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                        scope === sOpt.id ? 'bg-amber-400 text-black font-black' : 'bg-[#1D1D2B] text-gray-300'
                      }`}
                    >
                      {sOpt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowAddConstituency((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer flex items-center gap-1 border ${
                      showAddConstituency
                        ? 'bg-emerald-400 text-black border-emerald-400 font-black'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40 hover:bg-emerald-500/30'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add New Constituency</span>
                  </button>
                </div>
              </div>

              {showAddConstituency && (
                <div className="p-3.5 rounded-xl bg-[#101018] border border-emerald-500/40 space-y-2.5 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-emerald-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Add New Assembly Constituency</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddConstituency(false)}
                      className="text-gray-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newConstName}
                      onChange={(e) => setNewConstName(e.target.value)}
                      placeholder="Constituency Name *"
                      className="bg-[#171722] border border-[#2B2B3E] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-400"
                    />
                    <input
                      type="text"
                      value={newConstDistrict}
                      onChange={(e) => setNewConstDistrict(e.target.value)}
                      placeholder="District Name *"
                      className="bg-[#171722] border border-[#2B2B3E] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-400"
                    />
                    <select
                      value={newConstState}
                      onChange={(e) => setNewConstState(e.target.value)}
                      className="bg-[#171722] border border-[#2B2B3E] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                    >
                      <option value="Telangana">Telangana</option>
                      <option value="Andhra Pradesh">Andhra Pradesh</option>
                    </select>
                    <input
                      type="text"
                      value={newConstCode}
                      onChange={(e) => setNewConstCode(e.target.value)}
                      placeholder="Code (optional, e.g. TS-120)"
                      className="bg-[#171722] border border-[#2B2B3E] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      value={newConstLocality}
                      onChange={(e) => setNewConstLocality(e.target.value)}
                      placeholder="Mandals / Areas (optional)"
                      className="bg-[#171722] border border-[#2B2B3E] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      value={newConstTeluguName}
                      onChange={(e) => setNewConstTeluguName(e.target.value)}
                      placeholder="Telugu Name (optional)"
                      className="bg-[#171722] border border-[#2B2B3E] rounded-lg px-2.5 py-1.5 text-xs text-white font-telugu outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddConstituency(false)}
                      className="px-3 py-1.5 rounded-lg bg-[#1C1C28] text-gray-300 text-[11px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isAddingConstituency}
                      onClick={handleCreateConstituency}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-black cursor-pointer disabled:opacity-50"
                    >
                      {isAddingConstituency ? 'Saving...' : 'Save & Select Constituency'}
                    </button>
                  </div>
                </div>
              )}

              {scope === 'STATE' && (
                <div className="flex gap-3">
                  {['Andhra Pradesh', 'Telangana'].map((st) => {
                    const active = selectedStates.includes(st);
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setSelectedStates((prev) =>
                            prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
                          )
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-[#101018] border-[#2A2A3B] text-gray-400'
                        }`}
                      >
                        {active ? '✓ ' : ''}{st}
                      </button>
                    );
                  })}
                </div>
              )}

              {scope === 'SELECTED_CONSTITUENCIES' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={constSearch}
                      onChange={(e) => setConstSearch(e.target.value)}
                      placeholder="Search any AP or Telangana constituency..."
                      className="flex-1 min-w-[180px] bg-[#101018] border border-[#2B2B3E] rounded-lg px-2.5 py-1 text-xs text-white"
                    />
                    {['All', 'Telangana', 'Andhra Pradesh'].map((rg) => (
                      <button
                        key={rg}
                        type="button"
                        onClick={() => setConstRegion(rg)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          constRegion === rg ? 'bg-sky-500 text-black' : 'bg-[#1D1D2B] text-gray-400'
                        }`}
                      >
                        {rg}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedConstituencyKeys(filteredConstituencies.map((c) => c.constituencyKey))
                      }
                      className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold cursor-pointer"
                    >
                      Select Filtered ({filteredConstituencies.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedConstituencyKeys([])}
                      className="px-2 py-1 rounded-lg bg-red-500/15 text-red-300 text-[10px] font-bold cursor-pointer"
                    >
                      Clear ({selectedConstituencyKeys.length})
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 p-2 rounded-xl bg-[#101018] border border-[#242434]">
                    {filteredConstituencies.map((c) => {
                      const checked = selectedConstituencyKeys.includes(c.constituencyKey);
                      return (
                        <button
                          key={c.constituencyKey}
                          type="button"
                          onClick={() =>
                            setSelectedConstituencyKeys((prev) =>
                              checked ? prev.filter((k) => k !== c.constituencyKey) : [...prev, c.constituencyKey]
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-left text-[10px] font-semibold truncate cursor-pointer border ${
                            checked
                              ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                              : 'bg-[#161622] border-transparent text-gray-300 hover:border-white/15'
                          }`}
                        >
                          {checked ? '✓ ' : ''}{c.name} ({c.code})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Questions Builder + Pre-Saved Reusable Questions Bank */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-white">
                  Survey Questions ({questions.length})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTemplatePickerOpen((o) => !o)}
                    className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                  >
                    <Library className="w-3.5 h-3.5" />
                    <span>Pick Pre-Saved Question ({templates.length})</span>
                  </button>
                  {surveyType !== 'CONSTITUENCY_SINGLE' && (
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => [...prev, createEmptyQuestion()])}
                      className="px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-300 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Question</span>
                    </button>
                  )}
                </div>
              </div>

              {templatePickerOpen && (
                <div className="p-3.5 rounded-xl bg-[#161B26] border border-sky-500/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-sky-300">
                      Reusable Saved Questions Bank (Click to insert into survey)
                    </span>
                    <button type="button" onClick={() => setTemplatePickerOpen(false)} className="text-gray-400 cursor-pointer text-xs">
                      Close
                    </button>
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-2">
                    {templates.map((tpl) => (
                      <div
                        key={tpl._id}
                        className="p-2.5 rounded-xl bg-[#101018] border border-white/10 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">
                            {tpl.category} • {tpl.questionType}
                          </span>
                          <p className="text-xs font-bold text-white mt-1">{tpl.questionText}</p>
                          <p className="text-[10px] text-gray-400 truncate">
                            Options: {(tpl.options || []).map((o) => o.text).join(' • ') || 'Open Text'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleInsertTemplate(tpl)}
                            className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[10px] font-black cursor-pointer"
                          >
                            + Insert
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await surveyService.deleteTemplate(tpl._id);
                              setTemplates((prev) => prev.filter((x) => x._id !== tpl._id));
                            }}
                            className="p-1 text-red-400 cursor-pointer"
                            title="Delete saved template"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {questions.map((q, qIdx) => (
                <div key={q.questionId} className="p-4 rounded-xl bg-[#161622] border border-[#28283B] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-amber-300">Question #{qIdx + 1}</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleLoadAdminPartyOptions(qIdx)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Flag className="w-3 h-3" />
                        <span>Load Admin Party Options</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveQuestionAsTemplate(q)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                        <span>Save for Reuse</span>
                      </button>
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))}
                          className="p-1 text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={q.questionText}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, idx) => (idx === qIdx ? { ...item, questionText: e.target.value } : item))
                        )
                      }
                      placeholder={
                        language === 'te'
                          ? 'సర్వే ప్రశ్నను తెలుగులో నమోదు చేయండి *'
                          : 'Enter survey question text *'
                      }
                      className={`sm:col-span-2 bg-[#101018] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white ${
                        language === 'te' ? 'font-telugu' : ''
                      }`}
                      required
                    />
                    <select
                      value={q.questionType}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item, idx) => (idx === qIdx ? { ...item, questionType: e.target.value } : item))
                        )
                      }
                      className="bg-[#101018] border border-[#2B2B3E] rounded-xl px-2.5 py-2 text-xs text-white"
                    >
                      {QUESTION_TYPES.map((qt) => (
                        <option key={qt.id} value={qt.id}>{qt.label}</option>
                      ))}
                    </select>
                  </div>

                  {['SINGLE_CHOICE', 'MULTIPLE_CHOICE'].includes(q.questionType) && (
                    <div className="space-y-2 pl-2 border-l-2 border-amber-400/30">
                      {(q.options || []).map((opt, oIdx) => (
                        <div key={opt.optionId || oIdx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) =>
                              setQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx
                                    ? {
                                        ...item,
                                        options: item.options.map((o, oi) =>
                                          oi === oIdx ? { ...o, text: e.target.value } : o
                                        )
                                      }
                                    : item
                                )
                              )
                            }
                            placeholder={language === 'te' ? `ఎంపిక ${oIdx + 1}` : `Option ${oIdx + 1}`}
                            className={`flex-1 bg-[#101018] border border-[#2B2B3E] rounded-lg px-2.5 py-1.5 text-xs text-white ${
                              language === 'te' ? 'font-telugu' : ''
                            }`}
                          />
                          {(q.options || []).length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx
                                      ? { ...item, options: item.options.filter((_, oi) => oi !== oIdx) }
                                      : item
                                  )
                                )
                              }
                              className="p-1 text-red-400 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx
                                ? {
                                    ...item,
                                    options: [
                                      ...(item.options || []),
                                      { optionId: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, text: '' }
                                    ]
                                  }
                                : item
                            )
                          )
                        }
                        className="text-[10.5px] font-bold text-amber-300 cursor-pointer"
                      >
                        + Add Option
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#222232]">
              <button
                type="button"
                onClick={() => navigate(BASE_PATH)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2 rounded-xl bg-[#F9C942] text-black font-black text-xs cursor-pointer disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : routeView === 'edit' ? 'Update Survey' : 'Save & Publish Survey'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ROUTE 3: /admin/constitutional-surveys/:surveyId/analytics
  // =========================================================================
  if (routeView === 'analytics') {
    return (
      <div className="space-y-5 animate-fadeIn">
        {renderTopSubNav()}

        <div className="rounded-2xl bg-[#111118] border border-[#2C2C40] text-white shadow-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#222232] bg-[#161622] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(BASE_PATH)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div>
                <h3 className="text-sm font-black">{analyticsData?.title || 'Survey Analytics & Reports'}</h3>
                <p className="text-[10px] text-gray-400">
                  Route: {location.pathname} • Interactive Charts • Constituency Breakdown • Exports
                </p>
              </div>
            </div>

            {analyticsData && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleExportSurveyCsv(analyticsData.surveyId, analyticsData.title)}
                  className="px-3 py-1.5 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/30 text-xs font-bold cursor-pointer flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Responses CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportSummaryReport(analyticsData)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs font-bold cursor-pointer flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Executive Report CSV</span>
                </button>
              </div>
            )}
          </div>

          {analyticsLoading || !analyticsData ? (
            <div className="p-10 text-center text-xs text-gray-400">Loading survey analytics &amp; charts...</div>
          ) : (
            <div className="p-5 space-y-5">
              {/* Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#161622] border border-white/10">
                  <span className="text-[10px] text-gray-400">Total Completed</span>
                  <p className="text-2xl font-black text-amber-400 mt-0.5">{analyticsData.completedResponses}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#161622] border border-white/10">
                  <span className="text-[10px] text-gray-400">Completion Rate</span>
                  <p className="text-2xl font-black text-emerald-400 mt-0.5">{analyticsData.completionRate}%</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#161622] border border-white/10">
                  <span className="text-[10px] text-gray-400">Constituencies Covered</span>
                  <p className="text-2xl font-black text-sky-400 mt-0.5">{(analyticsData.constituencyBreakdown || []).length}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#161622] border border-white/10">
                  <span className="text-[10px] text-gray-400">Survey Status</span>
                  <p className="text-base font-black text-white mt-1.5">{analyticsData.status}</p>
                </div>
              </div>

              {/* Question-by-Question Bar Charts */}
              <div className="space-y-3">
                <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider">Question Option Analytics Charts</h4>
                {(analyticsData.questionAnalytics || []).map((q, idx) => (
                  <div key={q.questionId} className="p-4 rounded-xl bg-[#161622] border border-[#262638] space-y-2.5">
                    <p className="text-xs font-bold text-white">Q{idx + 1}. {q.questionText}</p>
                    <div className="space-y-2">
                      {(q.options || []).map((opt, oIdx) => (
                        <div key={opt.optionId} className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-semibold text-gray-200">{opt.text}</span>
                            <span className="font-mono text-amber-300 font-bold">{opt.count} ({opt.percent}%)</span>
                          </div>
                          <div className="h-2.5 rounded-full bg-[#0E0E14] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.max(2, opt.percent)}%`,
                                backgroundColor: CHART_COLORS[oIdx % CHART_COLORS.length]
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Constituency Breakdown + Daily Trend */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#161622] border border-[#262638] space-y-2">
                  <h4 className="text-xs font-black text-sky-300">Constituency Participation Chart</h4>
                  {(analyticsData.constituencyBreakdown || []).length === 0 ? (
                    <p className="text-[11px] text-gray-500">No constituency-tagged responses yet.</p>
                  ) : (
                    analyticsData.constituencyBreakdown.map((c) => (
                      <div key={c.constituencyKey} className="space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="capitalize font-bold">{c.constituencyKey}</span>
                          <span className="text-sky-300 font-mono">{c.count} ({c.percent}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#0E0E14]">
                          <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.max(4, c.percent)}%` }} />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#161622] border border-[#262638] space-y-2">
                  <h4 className="text-xs font-black text-emerald-300">Daily Response Trend</h4>
                  {(analyticsData.dailyTrend || []).length === 0 ? (
                    <p className="text-[11px] text-gray-500">No submissions recorded yet.</p>
                  ) : (
                    analyticsData.dailyTrend.map((d) => (
                      <div key={d.date} className="flex justify-between text-[11px] bg-[#101018] px-3 py-1.5 rounded-lg">
                        <span className="font-mono text-gray-300">{d.date}</span>
                        <span className="font-black text-emerald-400">{d.count} responses</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Admin Decision Conclusion Form */}
              <form onSubmit={handleSaveDecision} className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Executive Decision Conclusion Based on Survey Report</span>
                  </h4>
                  <span className="text-[10px] font-bold text-gray-300">
                    {analyticsData.conclusionStatus === 'CONCLUDED' ? 'Status: Concluded ✓' : 'Status: Pending'}
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={decisionInput}
                  onChange={(e) => setDecisionInput(e.target.value)}
                  placeholder="Write final analytical decision/takeaway concluded from these constituency survey results..."
                  className="w-full bg-[#0E0E14] border border-amber-400/35 rounded-xl p-2.5 text-xs text-white outline-none resize-none"
                  required
                />
                <button
                  type="submit"
                  disabled={savingDecision}
                  className="px-4 py-2 rounded-xl bg-amber-400 text-black font-black text-xs cursor-pointer"
                >
                  {savingDecision ? 'Saving...' : 'Save Decision Conclusion'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // ROUTE 1 (DEFAULT): /admin/constitutional-surveys
  // =========================================================================
  return (
    <div className="space-y-6 animate-fadeIn">
      {renderTopSubNav()}

      {/* Active / Inactive Filter Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#0E0E14] p-1 rounded-xl border border-[#222232] w-fit">
          {[
            { id: 'ALL', label: 'All Surveys' },
            { id: 'ACTIVE', label: 'Active Surveys' },
            { id: 'INACTIVE', label: 'Inactive / Closed / Draft' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                statusTab === t.id ? 'bg-amber-400 text-black font-black' : 'text-gray-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search surveys..."
            className="w-full bg-white border border-gray-300 rounded-xl pl-8 pr-3 py-2 text-xs text-gray-900 outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Surveys List */}
      {loading && visibleSurveys.length === 0 ? (
        <div className="p-8 text-center text-xs text-gray-500">Loading constituency surveys...</div>
      ) : visibleSurveys.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-[#0E0E14] border border-[#222232] text-white space-y-3">
          <ClipboardList className="w-8 h-8 text-amber-400 mx-auto" />
          <p className="text-sm font-black">No Constitutional Surveys Found</p>
          <p className="text-xs text-gray-400">
            Create a single-question, multi-question, or party-option constituency survey with active scheduling.
          </p>
          <button
            type="button"
            onClick={() => navigate(`${BASE_PATH}/create`)}
            className="px-4 py-2 rounded-xl bg-amber-400 text-black text-xs font-black cursor-pointer"
          >
            + Create First Survey
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleSurveys.map((s) => {
            const targetLabel =
              s.targetAudience?.scope === 'SELECTED_CONSTITUENCIES'
                ? `${s.targetAudience?.constituencyKeys?.length || 0} Selected Constituencies`
                : s.targetAudience?.scope === 'STATE'
                  ? (s.targetAudience?.states || []).join(' & ')
                  : 'All 294 AP & TS Constituencies';

            return (
              <div
                key={s._id}
                className="p-4 rounded-2xl bg-[#0E0E14] border border-[#222232] text-white space-y-3 shadow-lg flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                          s.isCurrentlyOpen
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-gray-700/60 text-gray-300 border border-white/10'
                        }`}
                      >
                        {s.isCurrentlyOpen ? '● ACTIVE NOW' : s.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[9px] font-bold">
                        {s.surveyType || 'SURVEY'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-400/30 text-[9px] font-bold">
                        {s.language === 'te' ? '🇮🇳 తెలుగు' : '🇬🇧 EN'}
                      </span>
                      {s.conclusionStatus === 'CONCLUDED' && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[9px] font-bold">
                          Decision Concluded ✓
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono font-bold text-amber-400 shrink-0">
                      {s.totalResponses || 0} responses
                    </span>
                  </div>

                  <h3 className="text-sm font-black text-white">{s.title}</h3>
                  {s.description && <p className="text-[11px] text-gray-400 line-clamp-2">{s.description}</p>}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-gray-300 pt-1">
                    <span className="flex items-center gap-1 text-sky-300">
                      <MapPin className="w-3 h-3" />
                      {targetLabel}
                    </span>
                    <span className="flex items-center gap-1">
                      <FileText className="w-3 h-3 text-amber-400" />
                      {(s.questions || []).length} Question(s)
                    </span>
                    {(s.startDate || s.endDate) && (
                      <span className="flex items-center gap-1 text-emerald-300">
                        <Clock className="w-3 h-3" />
                        {s.startDate ? new Date(s.startDate).toLocaleDateString() : 'Now'} →{' '}
                        {s.endDate ? new Date(s.endDate).toLocaleDateString() : 'Open'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[#1E1E2C]">
                  <button
                    type="button"
                    onClick={() => navigate(`${BASE_PATH}/${s._id}/analytics`)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-black text-[10px] font-black cursor-pointer flex items-center gap-1"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Analysis &amp; Reports</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportSurveyCsv(s._id, s.title)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    <span>CSV</span>
                  </button>

                  {s.status === 'DRAFT' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await surveyService.publish(s._id);
                        loadAllData();
                        showToast('🚀 Survey published live!');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                    >
                      <PlayCircle className="w-3 h-3" />
                      <span>Activate</span>
                    </button>
                  )}

                  {s.status === 'PUBLISHED' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await surveyService.pause(s._id);
                        loadAllData();
                        showToast('⏸️ Survey set to inactive/paused.');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-orange-500/20 text-orange-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                    >
                      <PauseCircle className="w-3 h-3" />
                      <span>Pause</span>
                    </button>
                  )}

                  {s.status === 'PAUSED' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await surveyService.resume(s._id);
                        loadAllData();
                        showToast('▶️ Survey resumed active!');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                    >
                      <PlayCircle className="w-3 h-3" />
                      <span>Resume</span>
                    </button>
                  )}

                  {(s.status === 'PUBLISHED' || s.status === 'PAUSED') && (
                    <button
                      type="button"
                      onClick={async () => {
                        await surveyService.close(s._id);
                        loadAllData();
                        showToast('🔒 Survey closed.');
                      }}
                      className="p-1.5 rounded-lg bg-[#1A1A26] text-gray-300 hover:text-white cursor-pointer"
                      title="Close Survey"
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate(`${BASE_PATH}/${s._id}/edit`)}
                    className="p-1.5 rounded-lg bg-[#1A1A26] text-sky-300 cursor-pointer"
                    title="Edit Survey"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await surveyService.duplicate(s._id);
                      loadAllData();
                      showToast('📋 Survey duplicated as new draft!');
                    }}
                    className="p-1.5 rounded-lg bg-[#1A1A26] text-amber-300 cursor-pointer"
                    title="Duplicate Survey"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await surveyService.remove(s._id);
                      loadAllData();
                      showToast('🗑️ Survey removed.');
                    }}
                    className="p-1.5 rounded-lg bg-[#1A1A26] text-red-400 cursor-pointer ml-auto"
                    title="Delete Survey"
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
  );
}
