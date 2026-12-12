import React, { useState, useMemo } from 'react';
import {
  Search,
  ArrowRight,
  Sparkles,
  BookOpen,
  FileSpreadsheet,
  FlaskConical,
  ClipboardList,
  Layers,
  HelpCircle,
  Instagram,
  Upload,
  MessageSquarePlus,
  Clock,
  TrendingUp,
} from 'lucide-react';
import { ResourceCard } from '../components/ResourceCard';
import { useAuth } from '../contexts/AuthContext';
import { usePageSeo } from '../lib/seo';
import {
  OWNER_PROFILE,
  RESOURCE_CATEGORIES,
  SEMESTERS,
  formatSemesterLabel,
  type AppRoute,
  type ResourceCategory,
  type StudyResource,
} from '../types';

interface HomePageProps {
  resources: StudyResource[];
  loading: boolean;
  onSearchLibrary: (query: string, semester?: number | null, category?: ResourceCategory | 'all') => void;
  onNavigate: (route: AppRoute) => void;
  onPreview: (resource: StudyResource) => void;
  onDownload: (resource: StudyResource) => void;
  onOpenDetail: (slug: string) => void;
}

const CATEGORY_ICONS: Record<ResourceCategory, React.ComponentType<{ className?: string }>> = {
  notes: BookOpen,
  pyqs: FileSpreadsheet,
  'practical-files': FlaskConical,
  assignments: ClipboardList,
  'study-materials': Layers,
  'important-questions': HelpCircle,
};

export function HomePage({
  resources,
  loading,
  onSearchLibrary,
  onNavigate,
  onPreview,
  onDownload,
  onOpenDetail,
}: HomePageProps) {
  const { isAdmin } = useAuth();
  const [heroSearch, setHeroSearch] = useState('');

  usePageSeo({
    title: 'PandaSync – Your Smart Learning Universe',
    description:
      'Browse, preview, and download semester-wise notes, previous year question papers, practical files, and study smarter with PandaSync AI.',
    path: '/',
  });

  const recentlyUploaded = useMemo(() => resources.slice(0, 6), [resources]);

  const mostDownloaded = useMemo(() => {
    return [...resources]
      .filter((r) => r.downloadCount > 0)
      .sort((a, b) => b.downloadCount - a.downloadCount)
      .slice(0, 6);
  }, [resources]);

  const totalDownloads = useMemo(
    () => resources.reduce((sum, r) => sum + (r.downloadCount || 0), 0),
    [resources]
  );

  const countByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of resources) {
      map[r.category] = (map[r.category] || 0) + 1;
    }
    return map;
  }, [resources]);

  const countBySemester = useMemo(() => {
    const map: Record<number, number> = {};
    for (const r of resources) {
      map[r.semester] = (map[r.semester] || 0) + 1;
    }
    return map;
  }, [resources]);

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchLibrary(heroSearch.trim());
  };

  return (
    <div className="space-y-14">
      {/* Hero Section */}
      <section className="relative rounded-3xl overflow-hidden border border-slate-800/80 min-h-[360px] flex items-center">
        <img
          src="/src/assets/images/pandasync_hero_backdrop_1797050460085.jpg"
          alt="PandaSync architectural glass workspace backdrop"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#060A17]/95 via-[#070D21]/88 to-[#09122B]/65" />

        <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12 max-w-3xl space-y-6">
          <div className="space-y-3">
            <p className="text-sm font-medium text-blue-400">
              Welcome to PandaSync · Your Smart Learning Universe
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight leading-[1.12]">
              Organized semester notes, PYQs, and Gemini AI study tools
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Preview and download curated university PDFs without signing in, or sign in with Google to unlock PandaSync AI for PDF summarization, flashcards, quizzes, and exam answer writing.
            </p>
          </div>

          {/* Prominent Search Bar */}
          <form onSubmit={handleHeroSubmit} className="flex flex-col sm:flex-row gap-3 max-w-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={heroSearch}
                onChange={(e) => setHeroSearch(e.target.value)}
                placeholder="Search by subject, topic, semester, or paper title..."
                aria-label="Search study materials"
                className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-[#0A1124]/90 border border-slate-700/80 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-400"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-[0_8px_24px_-6px_rgba(37,99,235,0.55)]"
            >
              Explore Study Materials
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Clean Live Platform Summary */}
          <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-400">
            <span>
              <strong className="text-white font-mono tabular-nums">{resources.length}</strong> published resources
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-white font-mono tabular-nums">{totalDownloads.toLocaleString()}</strong> total downloads
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-white font-mono tabular-nums">8</strong> semesters covered
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-white font-mono tabular-nums">11</strong> Gemini AI tools
            </span>
          </div>
        </div>
      </section>

      {/* Semester-Wise Shortcuts (1st to 8th Semester) */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-white">Semester Shortcuts</h2>
            <p className="text-sm text-slate-400 mt-1">
              Jump directly to notes, question papers, and practical files for your semester.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {SEMESTERS.map((sem) => {
            const count = countBySemester[sem] || 0;
            return (
              <button
                key={sem}
                type="button"
                onClick={() => onSearchLibrary('', sem, 'all')}
                className="glass-surface glass-surface-hover rounded-2xl p-4 text-left flex flex-col justify-between gap-2 cursor-pointer"
              >
                <span className="text-xs font-mono tabular-nums text-blue-400">SEM 0{sem}</span>
                <div>
                  <p className="text-sm font-semibold text-white whitespace-nowrap">
                    {formatSemesterLabel(sem).replace(' Semester', ' Sem')}
                  </p>
                  <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                    {count} {count === 1 ? 'file' : 'files'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Notes & PYQ Categories */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-white">Browse by Category</h2>
            <p className="text-sm text-slate-400 mt-1">
              Cleanly separated academic formats from unit notes to lab records.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {RESOURCE_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id];
            const count = countByCategory[cat.id] || 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSearchLibrary('', null, cat.id)}
                className="glass-surface glass-surface-hover rounded-2xl p-5 text-left flex items-start gap-4 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-500/12 border border-blue-400/25 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-blue-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-white truncate">{cat.label}</h3>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {count}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{cat.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recently Uploaded Section */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-white flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-blue-400" />
              Recently Uploaded
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Latest published study resources sorted automatically by upload date.
            </p>
          </div>
          {resources.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="text-sm font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              View full library
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="glass-surface rounded-2xl p-5 h-48 animate-pulse" />
            ))}
          </div>
        ) : recentlyUploaded.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentlyUploaded.map((resource) => (
              <ResourceCard
                key={resource.id}
                resource={resource}
                onPreview={onPreview}
                onDownload={onDownload}
                onOpenDetail={onOpenDetail}
              />
            ))}
          </div>
        ) : (
          <div className="glass-surface rounded-2xl p-8 text-center space-y-4">
            <p className="text-base font-semibold text-white">No study PDFs published yet</p>
            <p className="text-sm text-slate-400 max-w-lg mx-auto">
              PandaSync never displays fake placeholder PDFs. As soon as the owner uploads notes, PYQs, or practical files in the Admin Dashboard, they appear here automatically.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Upload First PDF
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('request-notes')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium border border-slate-700 transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4" />
                Request Study Material
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Most Downloaded / Popular Study Materials */}
      <section className="space-y-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white flex items-center gap-2.5">
            <TrendingUp className="w-5 h-5 text-indigo-400" />
            Most Downloaded
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Rankings update automatically from real student downloads — never fabricated counts.
          </p>
        </div>

        {mostDownloaded.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {mostDownloaded.map((resource) => (
              <ResourceCard
                key={resource.id}
                resource={resource}
                onPreview={onPreview}
                onDownload={onDownload}
                onOpenDetail={onOpenDetail}
              />
            ))}
          </div>
        ) : (
          <div className="glass-surface rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white">Popular rankings populate from actual downloads</p>
              <p className="text-xs text-slate-400 mt-1">
                Once students download published PDFs from the library, the most helpful materials automatically rank here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse Library
            </button>
          </div>
        )}
      </section>

      {/* PandaSync AI Introduction Spotlight */}
      <section className="rounded-3xl overflow-hidden border border-indigo-500/25 bg-[#0A1128] grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-sm font-medium text-indigo-400 flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              PandaSync AI · Powered by Google Gemini
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white leading-tight">
              Turn any study PDF or syllabus topic into structured mastery
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Dedicated AI workspace separated cleanly from the study library. Summarize PDFs, chat directly with your notes, build flip-card decks, generate quizzes, write 5/10/15-mark exam answers, and learn in English or Hinglish.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs text-slate-300">
            <span>AI PDF Summarizer</span>
            <span>Chat With PDF</span>
            <span>AI Notes Maker</span>
            <span>AI Quiz Generator</span>
            <span>Flashcard Practice</span>
            <span>5 / 10 / 15-Mark Writer</span>
          </div>

          <div>
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-sm font-semibold transition-all cursor-pointer"
            >
              Launch PandaSync AI
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[240px]">
          <img
            src="/src/assets/images/pandasync_ai_workspace_1797050463050.jpg"
            alt="PandaSync AI geometric prism studio visual"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#0A1128] via-transparent to-transparent" />
        </div>
      </section>

      {/* About Owner Profile Section (Clean Typographic Card — No Photo) */}
      <section className="glass-surface rounded-3xl p-6 sm:p-8 lg:p-10">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-medium text-blue-400">About the Creator</p>
          <h2 className="text-2xl font-bold text-white">{OWNER_PROFILE.name}</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {OWNER_PROFILE.bio}
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-4">
            <a
              href={OWNER_PROFILE.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600/20 to-indigo-600/20 hover:from-blue-600/35 hover:to-indigo-600/35 border border-blue-400/30 text-sm font-medium text-white transition-all"
            >
              <Instagram className="w-4 h-4 text-blue-400" />
              Follow {OWNER_PROFILE.instagramHandle}
            </a>
            <button
              type="button"
              onClick={() => onNavigate('request-notes')}
              className="text-sm font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              Request missing study material →
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
