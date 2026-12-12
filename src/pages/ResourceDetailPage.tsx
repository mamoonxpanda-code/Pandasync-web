import React, { useState } from 'react';
import { ArrowLeft, Download, Share2, Check, Sparkles, FileText, ExternalLink } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePageSeo } from '../lib/seo';
import {
  CATEGORY_MAP,
  formatFileSize,
  formatSemesterLabel,
  type AppRoute,
  type StudyResource,
} from '../types';

interface ResourceDetailPageProps {
  resource: StudyResource | null;
  loading: boolean;
  onDownload: (resource: StudyResource) => void;
  onNavigate: (route: AppRoute) => void;
  onStudyWithAi: (resource: StudyResource) => void;
}

export function ResourceDetailPage({
  resource,
  loading,
  onDownload,
  onNavigate,
  onStudyWithAi,
}: ResourceDetailPageProps) {
  const { pdfReadToken } = useAuth();
  const [copied, setCopied] = useState(false);

  usePageSeo({
    title: resource ? `${resource.title} (${resource.subject}) – PandaSync` : 'Study Resource – PandaSync',
    description: resource
      ? resource.description ||
        `Download ${resource.title} for ${resource.subject} (${formatSemesterLabel(resource.semester)}) on PandaSync.`
      : 'Browse and download study PDFs on PandaSync.',
    path: resource ? `/resource/${resource.slug}` : '/library',
    resource,
  });

  if (loading) {
    return <div className="glass-surface rounded-2xl p-8 h-96 animate-pulse" />;
  }

  if (!resource) {
    return (
      <div className="glass-surface rounded-2xl p-10 text-center space-y-4">
        <h1 className="text-xl font-semibold text-white">Study resource not found</h1>
        <p className="text-sm text-slate-400">
          This PDF may have been unpublished or removed by the owner.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Study Library
        </button>
      </div>
    );
  }

  const uploadDate = resource.createdAt?.toDate
    ? resource.createdAt.toDate().toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Published';

  const isSafeUrl =
    resource.fileUrl.startsWith('/api/pdfs/') || resource.fileUrl.startsWith('https://');
  const resolvedFileUrl =
    resource.fileUrl.startsWith('/api/pdfs/') && pdfReadToken
      ? `${resource.fileUrl}?pt=${encodeURIComponent(pdfReadToken)}`
      : resource.fileUrl;

  const handleCopyLink = () => {
    const url = `${window.location.origin}/resource/${resource.slug}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('library')}
        className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Study Library
      </button>

      {/* Resource Metadata Header */}
      <section className="glass-surface rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
          <span className="text-blue-400 font-medium">
            {CATEGORY_MAP[resource.category]?.label || resource.category}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatSemesterLabel(resource.semester)}</span>
          <span aria-hidden="true">·</span>
          <span>Uploaded {uploadDate}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {resource.downloadCount.toLocaleString()} downloads
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">{resource.title}</h1>
          <p className="text-sm text-slate-300 flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-500" />
            <span>
              {resource.subject} · {resource.fileName} ({formatFileSize(resource.fileSize)})
            </span>
          </p>
        </div>

        {resource.description && (
          <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
            {resource.description}
          </p>
        )}

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onDownload(resource)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>

          <button
            type="button"
            onClick={() => onStudyWithAi(resource)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-indigo-200 text-sm font-medium transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Summarize / Chat in PandaSync AI
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-200 text-sm font-medium transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
            {copied ? 'Link Copied' : 'Share Link'}
          </button>
        </div>
      </section>

      {/* Embedded Responsive PDF Viewer */}
      <section className="glass-surface rounded-3xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>In-Browser PDF Preview</span>
          {isSafeUrl && (
            <a
              href={resolvedFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
            >
              Open full screen
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
        {isSafeUrl ? (
          <iframe
            src={`${resolvedFileUrl}#view=FitH`}
            title={resource.title}
            className="w-full h-[72vh] border-0 bg-[#080E20]"
          />
        ) : (
          <div className="p-10 text-center text-sm text-slate-400">
            Preview unavailable for this resource URL. Use Download PDF above.
          </div>
        )}
      </section>
    </div>
  );
}
