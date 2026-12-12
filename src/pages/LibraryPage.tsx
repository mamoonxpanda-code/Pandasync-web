import React, { useMemo, useState, useEffect } from 'react';
import { Search, SlidersHorizontal, MessageSquarePlus, Upload, X } from 'lucide-react';
import { ResourceCard } from '../components/ResourceCard';
import { useAuth } from '../contexts/AuthContext';
import { usePageSeo } from '../lib/seo';
import {
  CATEGORY_MAP,
  RESOURCE_CATEGORIES,
  SEMESTERS,
  formatSemesterLabel,
  type AppRoute,
  type ResourceCategory,
  type StudyResource,
} from '../types';

interface LibraryPageProps {
  resources: StudyResource[];
  loading: boolean;
  lockedCategory?: ResourceCategory | null;
  initialQuery?: string;
  initialSemester?: number | null;
  initialCategory?: ResourceCategory | 'all';
  onPreview: (resource: StudyResource) => void;
  onDownload: (resource: StudyResource) => void;
  onOpenDetail: (slug: string) => void;
  onNavigate: (route: AppRoute) => void;
}

type SortOption = 'newest' | 'most-downloaded' | 'title-asc';

export function LibraryPage({
  resources,
  loading,
  lockedCategory = null,
  initialQuery = '',
  initialSemester = null,
  initialCategory = 'all',
  onPreview,
  onDownload,
  onOpenDetail,
  onNavigate,
}: LibraryPageProps) {
  const { isAdmin } = useAuth();
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedSemester, setSelectedSemester] = useState<number | null>(initialSemester);
  const [selectedCategory, setSelectedCategory] = useState<ResourceCategory | 'all'>(
    lockedCategory || initialCategory
  );
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  useEffect(() => {
    setSelectedCategory(lockedCategory || initialCategory);
  }, [lockedCategory, initialCategory]);

  useEffect(() => {
    if (initialQuery) setSearchQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setSelectedSemester(initialSemester);
  }, [initialSemester]);

  const pageTitle = lockedCategory
    ? CATEGORY_MAP[lockedCategory].label
    : 'Study Library';

  const pageDescription = lockedCategory
    ? CATEGORY_MAP[lockedCategory].description
    : 'Search, filter by semester 1–8, preview, and download notes, PYQs, practical files, assignments, and important questions.';

  usePageSeo({
    title: `${pageTitle} – PandaSync`,
    description: pageDescription,
    path: lockedCategory ? `/${lockedCategory}` : '/library',
  });

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = resources.filter((r) => {
      if (lockedCategory && r.category !== lockedCategory) return false;
      if (!lockedCategory && selectedCategory !== 'all' && r.category !== selectedCategory) return false;
      if (selectedSemester !== null && r.semester !== selectedSemester) return false;
      if (q) {
        const haystack = [
          r.title,
          r.subject,
          r.description,
          r.category,
          CATEGORY_MAP[r.category]?.label || '',
          `semester ${r.semester}`,
          `sem ${r.semester}`,
          formatSemesterLabel(r.semester),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'most-downloaded') {
      list.sort((a, b) => b.downloadCount - a.downloadCount);
    } else if (sortBy === 'title-asc') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    }

    return list;
  }, [resources, lockedCategory, selectedCategory, selectedSemester, searchQuery, sortBy]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedSemester !== null ||
    (!lockedCategory && selectedCategory !== 'all');

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">{pageTitle}</h1>
          <p className="text-sm text-slate-400 mt-1.5 max-w-2xl">{pageDescription}</p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
          Showing {filteredResources.length} of {resources.length} resources
        </div>
      </div>

      {/* Search + Sort Bar */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by subject, topic, title, semester, or category..."
              aria-label="Filter study resources"
              className="w-full pl-10 pr-10 py-3 rounded-xl bg-[#0B1226] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-slate-500 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort resources"
              className="px-3.5 py-3 rounded-xl bg-[#0B1226] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-slate-200 cursor-pointer"
            >
              <option value="newest">Newest First</option>
              <option value="most-downloaded">Most Downloaded</option>
              <option value="title-asc">Title (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Interactive Category Tabs (when not locked to a dedicated nav page) */}
        {!lockedCategory && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0B1226] text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              All Categories
            </button>
            {RESOURCE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#0B1226] text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>
        )}

        {/* Fast Semester 1–8 Segmented Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedSemester(null)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedSemester === null
                ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-400/40'
                : 'bg-[#0B1226] text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            All Semesters
          </button>
          {SEMESTERS.map((sem) => (
            <button
              key={sem}
              type="button"
              onClick={() => setSelectedSemester(sem)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedSemester === sem
                  ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-400/40'
                  : 'bg-[#0B1226] text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              Sem {sem}
            </button>
          ))}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedSemester(null);
                if (!lockedCategory) setSelectedCategory('all');
              }}
              className="ml-auto px-3 py-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="glass-surface rounded-2xl p-5 h-48 animate-pulse" />
          ))}
        </div>
      ) : filteredResources.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredResources.map((resource) => (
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
        <div className="glass-surface rounded-2xl p-10 text-center space-y-4">
          <h2 className="text-lg font-semibold text-white">
            {hasActiveFilters ? 'No matching study materials found' : 'No files uploaded in this section yet'}
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {hasActiveFilters
              ? 'Try clearing one of your filters or search by a broader subject name. You can also request missing notes directly from the owner.'
              : 'When the owner publishes PDFs in this category, students worldwide will be able to preview and download them immediately.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedSemester(null);
                  if (!lockedCategory) setSelectedCategory('all');
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-white transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('request-notes')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4" />
              Request Missing Notes
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/35 border border-indigo-400/35 text-sm font-medium text-indigo-200 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Upload PDF in Admin
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
