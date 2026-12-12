import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase,
  MapPin,
  Phone,
  Mail,
  ExternalLink,
  Upload,
  Edit3,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  X,
  CheckCircle2,
  PauseCircle
} from 'lucide-react';
import { publicService } from '../services/publicService';
import { mediaService } from '../services/mediaService';
import { getLanguageMeta } from '../utils/languageUtils';
import AdminLanguageSelector from './AdminLanguageSelector';

const ROLE_PRESETS = [
  'IT / Software',
  'Office / Admin',
  'Delivery / Logistics',
  'Sales & Marketing',
  'Teaching / Education',
  'Healthcare',
  'Skilled Trades',
  'Customer Support',
  'Govt / Contractual'
];

const JOB_TYPES = [
  { id: 'FULL_TIME', label: 'Full-Time' },
  { id: 'PART_TIME', label: 'Part-Time' },
  { id: 'CONTRACT', label: 'Contract' },
  { id: 'INTERNSHIP', label: 'Internship' },
  { id: 'FREELANCE', label: 'Freelance' }
];

const WORK_MODES = [
  { id: 'ON_SITE', label: 'On-Site' },
  { id: 'REMOTE', label: 'Remote / WFH' },
  { id: 'HYBRID', label: 'Hybrid' }
];

export default function AdminJobOffersManager({ showToast = () => {} }) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalJobs, setTotalJobs] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [isUploading, setIsUploading] = useState(false);

  // Create / Edit Form State (empty placeholders, zero prefill)
  const [editingId, setEditingId] = useState(null);
  const [language, setLanguage] = useState('en');
  const [title, setTitle] = useState('');
  const [role, setRole] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [description, setDescription] = useState('');
  const [salary, setSalary] = useState('');
  const [location, setLocation] = useState('');
  const [state, setState] = useState('Telangana');
  const [jobType, setJobType] = useState('FULL_TIME');
  const [workMode, setWorkMode] = useState('ON_SITE');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [applyLink, setApplyLink] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadJobs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await publicService.listJobs({
        page,
        limit: 9,
        sortBy,
        includeInactive: 'true',
        ...(searchTerm.trim() ? { search: searchTerm.trim() } : {})
      });
      setJobs(Array.isArray(res?.data) ? res.data : []);
      setTotalPages(res?.pagination?.totalPages || 1);
      setTotalJobs(res?.pagination?.total || 0);
    } catch (err) {
      showToast(`⚠️ Failed loading job offers: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, searchTerm, showToast]);

  useEffect(() => {
    loadJobs();
    const handler = () => loadJobs();
    window.addEventListener('now9_jobs_updated', handler);
    return () => window.removeEventListener('now9_jobs_updated', handler);
  }, [loadJobs]);

  const resetForm = () => {
    setEditingId(null);
    setLanguage('en');
    setTitle('');
    setRole('');
    setCompanyName('');
    setDescription('');
    setSalary('');
    setLocation('');
    setState('Telangana');
    setJobType('FULL_TIME');
    setWorkMode('ON_SITE');
    setContactPerson('');
    setContactPhone('');
    setContactEmail('');
    setApplyLink('');
    setPhotoUrl('');
  };

  const handleUploadPhoto = async (file) => {
    if (!file) return;
    try {
      setIsUploading(true);
      const uploaded = await mediaService.uploadFile(file, {
        folder: 'jobs',
        resourceType: 'DOCUMENT',
        visibility: 'PUBLIC'
      });
      const url = uploaded?.url || uploaded?.objectKey || '';
      if (url) {
        setPhotoUrl(url);
        showToast('✅ Job photo uploaded!');
      }
    } catch (err) {
      showToast(`⚠️ Upload failed: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !role.trim() || !location.trim()) {
      showToast('⚠️ Job Title, Role, and Location are required.');
      return;
    }

    const payload = {
      title: title.trim(),
      role: role.trim(),
      companyName: companyName.trim(),
      description: description.trim(),
      salary: salary.trim(),
      location: location.trim(),
      state,
      jobType,
      workMode,
      contactPerson: contactPerson.trim(),
      contactPhone: contactPhone.trim(),
      contactEmail: contactEmail.trim(),
      applyLink: applyLink.trim(),
      photoUrl: photoUrl.trim(),
      language,
      isActive: true
    };

    try {
      setIsSaving(true);
      if (editingId) {
        await publicService.updateJob(editingId, payload);
        showToast('✅ Local job offer updated!');
      } else {
        await publicService.createJob(payload);
        showToast('💼 Local job offer published live to citizens!');
      }
      resetForm();
      setPage(1);
      await loadJobs();
    } catch (err) {
      showToast(`⚠️ ${err.message || 'Unable to save job offer'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditJob = (job) => {
    setEditingId(job.id);
    setLanguage(job.language === 'te' ? 'te' : 'en');
    setTitle(job.title || '');
    setRole(job.role || '');
    setCompanyName(job.companyName || '');
    setDescription(job.description || '');
    setSalary(job.salary || '');
    setLocation(job.location || '');
    setState(job.state || 'Telangana');
    setJobType(job.jobType || 'FULL_TIME');
    setWorkMode(job.workMode || 'ON_SITE');
    setContactPerson(job.contactPerson || '');
    setContactPhone(job.contactPhone || '');
    setContactEmail(job.contactEmail || '');
    setApplyLink(job.applyLink || '');
    setPhotoUrl(job.photoUrl || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-200 gap-3">
        <div>
          <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-amber-600" />
            <span>Local Job Offers Publisher</span>
          </h2>
          <p className="text-xs text-gray-600 mt-0.5">
            Post local jobs, roles, salary packages, work location types, contact info, apply links, and optional job photos directly to Citizens.
          </p>
        </div>

        <span className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black w-fit">
          {totalJobs} Local Job Offer(s)
        </span>
      </div>

      {/* Create / Edit Local Job Offer Form */}
      <form
        onSubmit={handleSubmit}
        className="p-5 rounded-2xl bg-[#0E0E14] border-2 border-[#20202E] space-y-4 text-white shadow-xl"
      >
        <div className="flex items-center justify-between pb-2 border-b border-[#1E1E2C]">
          <h3 className="text-sm font-black flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-amber-400" />
            <span>{editingId ? 'Edit Local Job Offer' : 'Publish New Local Job Offer'}</span>
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        <AdminLanguageSelector
          value={language}
          onChange={setLanguage}
          label="Job Offer Language (English / Telugu)"
        />

        {/* Row 1: Title, Role, Company */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">
              {language === 'te' ? 'ఉద్యోగ శీర్షిక (Job Title Telugu) *' : 'Job Title *'}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                language === 'te'
                  ? 'ఉదా. ఆఫీస్ అసిస్టెంట్ / డెలివరీ ఎగ్జిక్యూటివ్'
                  : 'e.g. Office Coordinator / Sales Executive'
              }
              className={`w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400 ${
                language === 'te' ? 'font-telugu' : ''
              }`}
              required
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Job Role / Category *</label>
            <input
              type="text"
              list="now9-job-role-presets"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Choose or type role (e.g. IT / Software)"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              required
            />
            <datalist id="now9-job-role-presets">
              {ROLE_PRESETS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Company / Employer Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Sri Sai Logistics / Local Business"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Row 2: Salary, Location, State, Job Type, Work Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Salary / Compensation</label>
            <input
              type="text"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              placeholder="e.g. ₹18,000 - ₹25,000 / mo"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Location (Area / City) *</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Mahabubnagar / Kukatpally"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              required
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">State</label>
            <select
              value={state}
              onChange={(e) => setState(e.target.value)}
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
            >
              <option value="Telangana">Telangana</option>
              <option value="Andhra Pradesh">Andhra Pradesh</option>
              <option value="Pan-India / Remote">Pan-India / Remote</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Employment Type</label>
            <select
              value={jobType}
              onChange={(e) => setJobType(e.target.value)}
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
            >
              {JOB_TYPES.map((jt) => (
                <option key={jt.id} value={jt.id}>
                  {jt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Location Type</label>
            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
            >
              {WORK_MODES.map((wm) => (
                <option key={wm.id} value={wm.id}>
                  {wm.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 3: Contact Details & Apply Link */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Contact Person</label>
            <input
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="e.g. HR Manager / Owner name"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Contact Phone / WhatsApp</label>
            <input
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="e.g. +91 98765 43210"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Contact Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="e.g. hiring@company.com"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-gray-300 block mb-1">Apply Link (Optional URL)</label>
            <input
              type="url"
              value={applyLink}
              onChange={(e) => setApplyLink(e.target.value)}
              placeholder="https://... (Optional direct apply link)"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
            />
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="text-[11px] font-bold text-gray-300 block mb-1">
            {language === 'te' ? 'ఉద్యోగ వివరాలు & అర్హతలు' : 'Job Description & Qualifications'}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              language === 'te'
                ? 'ఉద్యోగ బాధ్యతలు, అర్హతలు మరియు పని వేళలను తెలుగులో రాయండి...'
                : 'Responsibilities, required skills, timings, and benefits...'
            }
            className={`w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl p-3 text-xs text-white outline-none resize-none ${
              language === 'te' ? 'font-telugu' : ''
            }`}
          />
        </div>

        {/* Optional Photo Upload */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="flex-1 flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-gray-400 shrink-0" />
            <input
              type="url"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="Optional Job Poster / Photo URL (or upload image ->)"
              className="w-full bg-[#14141E] border border-[#2B2B3E] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
            />
          </div>
          <label className="px-3.5 py-2 rounded-xl bg-[#1C1C28] hover:bg-[#252535] border border-[#323246] text-amber-300 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>{isUploading ? 'Uploading...' : 'Upload Photo (Optional)'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleUploadPhoto(e.target.files?.[0])}
            />
          </label>
          {photoUrl && (
            <div className="flex items-center gap-1.5 shrink-0">
              <img src={photoUrl} alt="Job Poster" className="w-11 h-9 rounded-lg object-cover border border-amber-400/40" />
              <button
                type="button"
                onClick={() => setPhotoUrl('')}
                className="p-1 text-red-400 hover:bg-red-500/15 rounded cursor-pointer"
                title="Remove photo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F8CD55] to-[#E3A336] text-black font-black text-xs shadow-lg cursor-pointer shrink-0 disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : editingId ? 'Update Job Offer' : 'Publish Job Offer 💼'}
          </button>
        </div>
      </form>

      {/* Published Local Job Offers Manager */}
      <div className="p-5 rounded-2xl bg-[#0E0E14] border border-[#222232] text-white space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-black">Published Local Job Offers ({totalJobs})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, role, location..."
                className="bg-[#14141E] border border-[#2A2A3C] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white outline-none"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="bg-[#14141E] border border-[#2A2A3C] rounded-xl px-2.5 py-1.5 text-xs text-white outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="salary_high">Highest Salary</option>
              <option value="most_viewed">Most Viewed</option>
              <option value="title_asc">Title A–Z</option>
            </select>
          </div>
        </div>

        {loading && jobs.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">Loading local job offers...</p>
        ) : jobs.length === 0 ? (
          <p className="text-xs text-gray-400 py-8 text-center">No job offers match this filter.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {jobs.map((job) => {
              const langMeta = getLanguageMeta(job.language, job.title);
              return (
                <div
                  key={job.id}
                  className={`p-3.5 rounded-xl bg-[#14141E] border space-y-2 flex flex-col justify-between ${
                    job.isActive ? 'border-[#252538]' : 'border-red-900/40 opacity-65'
                  }`}
                >
                  <div className="space-y-1.5">
                    {job.photoUrl && (
                      <img
                        src={job.photoUrl}
                        alt={job.title}
                        className="w-full h-28 object-cover rounded-lg border border-white/10"
                      />
                    )}
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[9px] font-black">
                        {job.role}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[8.5px] font-bold">
                          {langMeta.flag} {langMeta.short}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[8.5px] font-bold">
                          {job.workMode?.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <h4 className={`text-xs font-black text-white ${langMeta.isTelugu ? 'font-telugu' : ''}`}>
                      {job.title}
                    </h4>
                    {job.companyName && (
                      <p className="text-[10px] text-gray-300 font-semibold">{job.companyName}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-gray-300">
                      {job.salary && <span className="text-emerald-300 font-bold">💰 {job.salary}</span>}
                      <span className="flex items-center gap-0.5 text-rose-300">
                        <MapPin className="w-3 h-3" />
                        {job.location}
                      </span>
                    </div>

                    <p className={`text-[10px] text-gray-400 line-clamp-2 ${langMeta.isTelugu ? 'font-telugu' : ''}`}>
                      {job.description}
                    </p>

                    <div className="text-[9.5px] text-gray-400 space-y-0.5 pt-1">
                      {job.contactPhone && (
                        <p className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-amber-400" />
                          <span>{job.contactPhone} {job.contactPerson ? `(${job.contactPerson})` : ''}</span>
                        </p>
                      )}
                      {job.contactEmail && (
                        <p className="flex items-center gap-1 truncate">
                          <Mail className="w-3 h-3 text-sky-400" />
                          <span>{job.contactEmail}</span>
                        </p>
                      )}
                      {job.applyLink && (
                        <p className="flex items-center gap-1 text-emerald-300 truncate">
                          <ExternalLink className="w-3 h-3" />
                          <span>{job.applyLink}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/10 gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await publicService.updateJob(job.id, { isActive: !job.isActive });
                        loadJobs();
                      }}
                      className={`px-2 py-1 rounded-lg text-[9.5px] font-bold flex items-center gap-1 cursor-pointer ${
                        job.isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-gray-600/30 text-gray-300'
                      }`}
                    >
                      {job.isActive ? <CheckCircle2 className="w-3 h-3" /> : <PauseCircle className="w-3 h-3" />}
                      <span>{job.isActive ? 'Active' : 'Paused'}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditJob(job)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sky-300 cursor-pointer"
                        title="Edit job offer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await publicService.deleteJob(job.id);
                          showToast('🗑️ Job offer removed.');
                          loadJobs();
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/15 text-red-400 cursor-pointer"
                        title="Delete job offer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-[#1E1E2C] text-xs">
            <span className="text-gray-400">
              Page {page} of {totalPages} ({totalJobs} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg bg-[#161622] text-white disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-lg bg-[#161622] text-white disabled:opacity-40 cursor-pointer flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
