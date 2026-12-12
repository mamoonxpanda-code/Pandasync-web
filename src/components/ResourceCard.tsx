import React from 'react';
import { Download, Eye, FileText } from 'lucide-react';
import {
  CATEGORY_MAP,
  formatFileSize,
  formatSemesterLabel,
  type StudyResource,
} from '../types';

interface ResourceCardProps {
  resource: StudyResource;
  onPreview: (resource: StudyResource) => void;
  onDownload: (resource: StudyResource) => void;
  onOpenDetail: (slug: string) => void;
}

export function ResourceCard({
  resource,
  onPreview,
  onDownload,
  onOpenDetail,
}: ResourceCardProps) {
  const categoryLabel = CATEGORY_MAP[resource.category]?.shortLabel || resource.category;
  const uploadDate = resource.createdAt?.toDate
    ? resource.createdAt.toDate().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Recently uploaded';

  return (
    <article className="glass-surface glass-surface-hover rounded-2xl p-5 flex flex-col justify-between gap-4">
      <div className="space-y-2.5">
        {/* Clean unboxed metadata row (zero static pills) */}
        <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-slate-400">
          <span className="text-blue-400 font-medium">{categoryLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatSemesterLabel(resource.semester)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatFileSize(resource.fileSize)}</span>
        </div>

        {/* Title & Subject */}
        <div>
          <button
            type="button"
            onClick={() => onOpenDetail(resource.slug)}
            className="text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            <h3 className="text-base font-semibold text-white group-hover:text-blue-300 transition-colors line-clamp-2 leading-snug">
              {resource.title}
            </h3>
          </button>
          <p className="text-xs text-slate-300 mt-1 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="truncate">{resource.subject}</span>
          </p>
        </div>

        {resource.description && (
          <p className="text-sm text-slate-400 leading-relaxed line-clamp-2">
            {resource.description}
          </p>
        )}
      </div>

      {/* Footer divider + real stats + actions */}
      <div className="pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-3">
        <div className="text-xs text-slate-400 flex items-center gap-2 min-w-0">
          <span className="truncate">{uploadDate}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-300 whitespace-nowrap">
            {resource.downloadCount.toLocaleString()} {resource.downloadCount === 1 ? 'dl' : 'dls'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onPreview(resource)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700/90 border border-slate-700/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview
          </button>
          <button
            type="button"
            onClick={() => onDownload(resource)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
        </div>
      </div>
    </article>
  );
}
