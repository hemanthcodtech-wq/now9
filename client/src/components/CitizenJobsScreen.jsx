import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Search,
  MapPin,
  Phone,
  Mail,
  ExternalLink,
  SlidersHorizontal,
  X,
  ArrowUpDown,
  Clock,
  Eye,
  Share2
} from 'lucide-react';
import { publicService } from '../services/publicService';
import { getLanguageMeta } from '../utils/languageUtils';

const JOB_TYPE_LABELS = {
  ALL: 'All Types',
  FULL_TIME: 'Full-Time',
  PART_TIME: 'Part-Time',
  CONTRACT: 'Contract',
  INTERNSHIP: 'Internship',
  FREELANCE: 'Freelance'
};

const WORK_MODE_LABELS = {
  ALL: 'All Modes',
  ON_SITE: 'On-Site',
  REMOTE: 'Remote / WFH',
  HYBRID: 'Hybrid'
};

export default function CitizenJobsScreen({
  onBack,
  onNavigate,
  PhoneStatusBar,
  BottomNavBar
}) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalJobs, setTotalJobs] = useState(0);

  // Search, Filters & Sorting
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [jobTypeFilter, setJobTypeFilter] = useState('ALL');
  const [workModeFilter, setWorkModeFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [langFilter, setLangFilter] = useState('all'); // 'all' | 'en' | 'te'
  const [sortBy, setSortBy] = useState('newest');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [selectedJob, setSelectedJob] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);
  const listTopRef = useRef(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Debounce search query slightly for smooth typing
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadJobs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await publicService.listJobs({
        page,
        limit: 6,
        sortBy,
        ...(searchQuery ? { search: searchQuery } : {}),
        ...(jobTypeFilter !== 'ALL' ? { jobType: jobTypeFilter } : {}),
        ...(workModeFilter !== 'ALL' ? { workMode: workModeFilter } : {}),
        ...(locationFilter.trim() ? { location: locationFilter.trim() } : {}),
        ...(roleFilter.trim() ? { role: roleFilter.trim() } : {}),
        ...(langFilter !== 'all' ? { language: langFilter } : {})
      });
      setJobs(Array.isArray(res?.data) ? res.data : []);
      setTotalPages(res?.pagination?.totalPages || 1);
      setTotalJobs(res?.pagination?.total || 0);
    } catch {
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, searchQuery, jobTypeFilter, workModeFilter, locationFilter, roleFilter, langFilter]);

  useEffect(() => {
    loadJobs();
    const handler = () => loadJobs();
    window.addEventListener('now9_jobs_updated', handler);
    return () => window.removeEventListener('now9_jobs_updated', handler);
  }, [loadJobs]);

  const handleOpenJob = (job) => {
    setSelectedJob(job);
    publicService.trackJobView(job.id).catch(() => {});
  };

  const resetAllFilters = () => {
    setSearchInput('');
    setSearchQuery('');
    setJobTypeFilter('ALL');
    setWorkModeFilter('ALL');
    setLocationFilter('');
    setRoleFilter('');
    setLangFilter('all');
    setSortBy('newest');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    jobTypeFilter !== 'ALL' ||
    workModeFilter !== 'ALL' ||
    Boolean(locationFilter.trim()) ||
    Boolean(roleFilter.trim()) ||
    langFilter !== 'all';

  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-hidden bg-[#0A0A0D] text-white min-h-0">
      {PhoneStatusBar && <PhoneStatusBar />}

      {toastMessage && (
        <div className="absolute top-7 left-4 right-4 z-50 bg-[#1F1A10] border border-amber-400/80 text-amber-300 px-3 py-1.5 rounded-full text-[10px] font-bold text-center shadow-lg animate-fadeIn">
          {toastMessage}
        </div>
      )}

      {/* Header */}
      <div className="px-3 py-2 flex items-center justify-between border-b border-[#1C1C22] bg-[#0E0E12] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (selectedJob) {
                setSelectedJob(null);
              } else if (onBack) {
                onBack();
              } else if (onNavigate) {
                onNavigate('home');
              }
            }}
            className="p-1 text-gray-300 hover:text-white rounded-lg hover:bg-[#1A1A22] transition-colors cursor-pointer"
            title="Go Back"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-xs font-extrabold text-white leading-tight flex items-center gap-1.5">
              <span>{selectedJob ? 'Job Offer Details' : 'Local Jobs'}</span>
              <span className="text-[9px] text-[#F5C754] font-bold">ఉద్యోగాలు</span>
            </h2>
            <p className="text-[8px] text-gray-400 leading-none mt-0.5 truncate">
              {selectedJob
                ? `${selectedJob.role} • ${selectedJob.location}`
                : 'Verified Local Openings • AP & Telangana'}
            </p>
          </div>
        </div>

        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[8.5px] font-black shrink-0">
          {totalJobs} {totalJobs === 1 ? 'Job' : 'Jobs'}
        </span>
      </div>

      {selectedJob ? (
        /* JOB DETAIL VIEW */
        (() => {
          const jLang = getLanguageMeta(selectedJob.language, selectedJob.title);
          return (
            <div className="flex-1 min-h-0 px-3 py-3 overflow-y-auto phone-scroll touch-pan-y space-y-3 pb-6">
              <div className="rounded-2xl overflow-hidden border border-[#1E293B] bg-[#11141E]">
                {selectedJob.photoUrl && (
                  <div className="relative h-40 w-full bg-black">
                    <img
                      src={selectedJob.photoUrl}
                      alt={selectedJob.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[8px] font-black px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                        {selectedJob.role}
                      </span>
                      <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300">
                        {JOB_TYPE_LABELS[selectedJob.jobType] || selectedJob.jobType}
                      </span>
                      <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                        {WORK_MODE_LABELS[selectedJob.workMode] || selectedJob.workMode}
                      </span>
                    </div>
                    <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300">
                      {jLang.flag} {jLang.short}
                    </span>
                  </div>

                  <div>
                    <h1 className={`text-sm font-black text-white leading-snug ${jLang.isTelugu ? 'font-telugu' : ''}`}>
                      {selectedJob.title}
                    </h1>
                    {selectedJob.companyName && (
                      <p className="text-[11px] font-bold text-amber-300 mt-0.5">{selectedJob.companyName}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-[#0D1018] border border-white/5 text-[10px]">
                    <div>
                      <span className="text-[8.5px] text-gray-400 block">Salary / Pay</span>
                      <span className="font-black text-emerald-300">{selectedJob.salary || 'As per norms'}</span>
                    </div>
                    <div>
                      <span className="text-[8.5px] text-gray-400 block">Location</span>
                      <span className="font-bold text-white flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-rose-400 shrink-0" />
                        <span className="truncate">{selectedJob.location}</span>
                      </span>
                    </div>
                  </div>

                  {selectedJob.description && (
                    <div className={`pt-2 border-t border-[#1C2638] space-y-1.5 text-[10.5px] text-gray-200 leading-relaxed whitespace-pre-line ${jLang.isTelugu ? 'font-telugu' : ''}`}>
                      <span className="text-[9px] font-black text-gray-400 uppercase block">
                        {jLang.isTelugu ? 'ఉద్యోగ వివరాలు' : 'Job Description'}
                      </span>
                      <p>{selectedJob.description}</p>
                    </div>
                  )}

                  {/* Contact Information */}
                  {(selectedJob.contactPerson || selectedJob.contactPhone || selectedJob.contactEmail) && (
                    <div className="p-3 rounded-xl bg-[#0D1018] border border-amber-400/25 space-y-1.5">
                      <span className="text-[9.5px] font-black text-amber-300 block">
                        {jLang.isTelugu ? 'సంప్రదింపు వివరాలు' : 'Contact Details'}
                      </span>
                      {selectedJob.contactPerson && (
                        <p className="text-[10px] text-gray-200 font-semibold">
                          Contact: {selectedJob.contactPerson}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {selectedJob.contactPhone && (
                          <a
                            href={`tel:${selectedJob.contactPhone.replace(/[^+\d]/g, '')}`}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{selectedJob.contactPhone}</span>
                          </a>
                        )}
                        {selectedJob.contactEmail && (
                          <a
                            href={`mailto:${selectedJob.contactEmail}`}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[10px] font-bold flex items-center gap-1 truncate max-w-full"
                          >
                            <Mail className="w-3 h-3 shrink-0" />
                            <span className="truncate">{selectedJob.contactEmail}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Apply Link + Actions */}
                  <div className="pt-2 border-t border-[#1C2638] flex items-center gap-2">
                    {selectedJob.applyLink ? (
                      <a
                        href={selectedJob.applyLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-[#F8CD55] to-[#E3A336] text-black font-black text-[11px] flex items-center justify-center gap-1.5 shadow-md"
                      >
                        <span>{jLang.isTelugu ? 'దరఖాస్తు చేయండి (Apply)' : 'Apply Now'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedJob(null)}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#181C2A] border border-[#2B354D] text-gray-200 text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>{jLang.isTelugu ? 'అన్ని ఉద్యోగాలు' : 'All Jobs'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const text = `${selectedJob.title} (${selectedJob.location})\nSalary: ${selectedJob.salary || 'Negotiable'}\n${selectedJob.contactPhone || ''} ${selectedJob.applyLink || ''}`;
                        if (navigator.share) {
                          navigator.share({ title: selectedJob.title, text }).catch(() => {});
                        } else if (navigator.clipboard) {
                          navigator.clipboard.writeText(text).catch(() => {});
                        }
                        showToast('🔗 Job details copied!');
                      }}
                      className="py-2 px-3 rounded-xl bg-[#181C2A] hover:bg-[#22283B] border border-[#2B354D] text-amber-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        /* JOBS LIST WITH SEARCH, FILTER OPTIONS, SORTING & PAGINATION */
        <>
          <div className="px-3 py-2 border-b border-[#1A1A22] bg-[#0B0B10] space-y-2 shrink-0">
            {/* Search + Sort + Filter Toggle */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search job, role, city..."
                  className="w-full bg-[#151520] border border-[#272738] focus:border-amber-400 rounded-xl pl-8 pr-2.5 py-1.5 text-[10.5px] text-white outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((o) => !o)}
                className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                  filtersOpen || hasActiveFilters
                    ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                    : 'bg-[#151520] border-[#272738] text-gray-300'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Filter</span>
              </button>
            </div>

            {/* Quick Employment Type Chips + Sort */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto phone-scroll flex-1">
                {Object.entries(JOB_TYPE_LABELS).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setJobTypeFilter(k);
                      setPage(1);
                    }}
                    className={`px-2 py-0.5 rounded-full text-[8.5px] font-bold shrink-0 cursor-pointer ${
                      jobTypeFilter === k
                        ? 'bg-[#F5C754] text-black font-black'
                        : 'bg-[#16161E] text-gray-400 border border-[#23232C]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <ArrowUpDown className="w-3 h-3 text-amber-400" />
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Sort jobs"
                  className="bg-[#151520] border border-[#272738] rounded-lg px-1.5 py-0.5 text-[8.5px] text-amber-300 font-bold outline-none cursor-pointer"
                >
                  <option value="newest">Newest</option>
                  <option value="salary_high">Top Salary</option>
                  <option value="most_viewed">Most Viewed</option>
                  <option value="title_asc">A → Z</option>
                </select>
              </div>
            </div>

            {/* Expanded Filter Panel: Work Mode, Role, Location, Language */}
            {filtersOpen && (
              <div className="p-2.5 rounded-xl bg-[#12121B] border border-[#28283B] space-y-2 animate-fadeIn">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={roleFilter}
                    onChange={(e) => {
                      setRoleFilter(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Filter by Role (e.g. IT)"
                    className="bg-[#0B0B10] border border-[#28283B] rounded-lg px-2 py-1 text-[9.5px] text-white outline-none"
                  />
                  <input
                    type="text"
                    value={locationFilter}
                    onChange={(e) => {
                      setLocationFilter(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Location / State..."
                    className="bg-[#0B0B10] border border-[#28283B] rounded-lg px-2 py-1 text-[9.5px] text-white outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 flex-wrap">
                    {Object.entries(WORK_MODE_LABELS).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setWorkModeFilter(k);
                          setPage(1);
                        }}
                        className={`px-2 py-0.5 rounded-full text-[8px] font-bold cursor-pointer ${
                          workModeFilter === k ? 'bg-sky-500 text-black' : 'bg-[#191926] text-gray-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'en', label: 'EN' },
                      { id: 'te', label: 'తెలుగు' }
                    ].map((lf) => (
                      <button
                        key={lf.id}
                        type="button"
                        onClick={() => {
                          setLangFilter(lf.id);
                          setPage(1);
                        }}
                        className={`px-2 py-0.5 rounded-full text-[8px] font-bold cursor-pointer ${
                          langFilter === lf.id ? 'bg-purple-500 text-white' : 'bg-[#191926] text-gray-400'
                        }`}
                      >
                        {lf.label}
                      </button>
                    ))}
                  </div>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[9px] text-amber-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear All Filters</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Jobs List */}
          <div className="flex-1 min-h-0 px-3 py-2.5 overflow-y-auto phone-scroll touch-pan-y space-y-2.5 pb-6">
            <div ref={listTopRef} />

            {loading && jobs.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-400">Loading local job offers...</div>
            ) : jobs.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#12121A] border border-[#242434] text-center space-y-2">
                <Briefcase className="w-8 h-8 text-amber-400 mx-auto" />
                <p className="text-xs font-black text-white">No Job Offers Found</p>
                <p className="text-[10px] text-gray-400">
                  {hasActiveFilters
                    ? 'Try clearing or changing your search/filters.'
                    : 'Admin can publish local job openings in Local Job Offers.'}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-3 py-1 rounded-full bg-amber-400 text-black text-[10px] font-black cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <>
                {jobs.map((job) => {
                  const jLang = getLanguageMeta(job.language, job.title);
                  return (
                    <div
                      key={job.id}
                      onClick={() => handleOpenJob(job)}
                      className="p-3 rounded-2xl bg-[#11141E] border border-[#1E293B] hover:border-[#F5C754]/60 cursor-pointer transition-all space-y-2 shadow-sm active:scale-[0.99]"
                    >
                      {job.photoUrl && (
                        <div className="h-28 w-full rounded-xl overflow-hidden bg-black">
                          <img src={job.photoUrl} alt={job.title} className="w-full h-full object-cover" />
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-[7.5px] font-black px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                            {job.role}
                          </span>
                          <span className="text-[7.5px] font-bold px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300">
                            {JOB_TYPE_LABELS[job.jobType] || job.jobType}
                          </span>
                          <span className="text-[7.5px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                            {WORK_MODE_LABELS[job.workMode] || job.workMode}
                          </span>
                        </div>
                        <span className="text-[7px] font-bold px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300">
                          {jLang.flag} {jLang.short}
                        </span>
                      </div>

                      <div>
                        <h3 className={`text-[12px] font-black text-white leading-snug ${jLang.isTelugu ? 'font-telugu' : ''}`}>
                          {job.title}
                        </h3>
                        {job.companyName && (
                          <p className="text-[9.5px] text-amber-300/90 font-semibold mt-0.5">{job.companyName}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px]">
                        {job.salary && <span className="text-emerald-300 font-black">💰 {job.salary}</span>}
                        <span className="text-gray-300 flex items-center gap-0.5">
                          <MapPin className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                          <span>{job.location}</span>
                        </span>
                      </div>

                      {job.description && (
                        <p className={`text-[9px] text-gray-300 line-clamp-2 leading-relaxed ${jLang.isTelugu ? 'font-telugu' : ''}`}>
                          {job.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-1.5 border-t border-[#1C2638] text-[8.5px] text-gray-400">
                        <span className="flex items-center gap-2">
                          <span className="flex items-center gap-0.5">
                            <Eye className="w-2.5 h-2.5 text-amber-400" />
                            {job.views || 0}
                          </span>
                          {job.contactPhone && <span>📞 {job.contactPhone}</span>}
                        </span>
                        <span className="font-black text-[#F5C754]">
                          {jLang.isTelugu ? 'వివరాలు & దరఖాస్తు →' : 'View & Apply →'}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* Pagination Bar */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between pt-2 pb-1 px-1 text-[10px]">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        listTopRef.current?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#151520] border border-[#272738] text-white font-bold disabled:opacity-35 cursor-pointer flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>

                    <span className="text-gray-300 font-mono font-bold">
                      Page {page} / {totalPages}
                    </span>

                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(totalPages, p + 1));
                        listTopRef.current?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#151520] border border-[#272738] text-white font-bold disabled:opacity-35 cursor-pointer flex items-center gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {BottomNavBar && <BottomNavBar activeTab="jobs" onTabChange={onNavigate || onBack} />}
    </div>
  );
}
