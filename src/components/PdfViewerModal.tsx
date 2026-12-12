import React, { useState, useEffect } from 'react';
import { Download, ExternalLink, Loader2, AlertCircle, X, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  CATEGORY_MAP,
  formatFileSize,
  formatSemesterLabel,
  type StudyResource,
} from '../types';

interface PdfViewerModalProps {
  resource: StudyResource | null;
  onClose: () => void;
  onDownload: (resource: StudyResource) => void;
  onStudyWithAi?: (resource: StudyResource) => void;
}

export function PdfViewerModal({
  resource,
  onClose,
  onDownload,
  onStudyWithAi,
}: PdfViewerModalProps) {
  const { pdfReadToken } = useAuth();
  const [iframeLoading, setIframeLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    setIframeLoading(true);
    setLoadFailed(false);
  }, [resource?.id]);

  useEffect(() => {
    if (!resource) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resource, onClose]);

  if (!resource) return null;

  const isSafeUrl =
    resource.fileUrl.startsWith('/api/pdfs/') ||
    resource.fileUrl.startsWith('https://');

  const resolvedFileUrl =
    resource.fileUrl.startsWith('/api/pdfs/') && pdfReadToken
      ? `${resource.fileUrl}?pt=${encodeURIComponent(pdfReadToken)}`
      : resource.fileUrl;

  const previewSrc = isSafeUrl ? `${resolvedFileUrl}#view=FitH` : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040712]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${resource.title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[88vh] glass-surface rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-white truncate">
              {resource.title}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {resource.subject} · {formatSemesterLabel(resource.semester)} ·{' '}
              {CATEGORY_MAP[resource.category]?.shortLabel || resource.category} ·{' '}
              <span className="font-mono tabular-nums">{formatFileSize(resource.fileSize)}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onStudyWithAi && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStudyWithAi(resource);
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-indigo-200 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Open in AI
              </button>
            )}
            <button
              type="button"
              onClick={() => onDownload(resource)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Viewport */}
        <div className="relative flex-1 bg-[#080E20]">
          {iframeLoading && !loadFailed && isSafeUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-400 z-10 pointer-events-none">
              <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
              <p className="text-sm">Loading PDF preview...</p>
            </div>
          )}

          {!isSafeUrl || loadFailed ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center max-w-md mx-auto">
              <AlertCircle className="w-10 h-10 text-amber-400 mb-3" />
              <h3 className="text-base font-semibold text-white mb-1">
                In-browser PDF preview unavailable
              </h3>
              <p className="text-sm text-slate-400 mb-5">
                Your browser or mobile device may block embedded PDF frames. Download the PDF directly to read it seamlessly.
              </p>
              <button
                type="button"
                onClick={() => onDownload(resource)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </button>
            </div>
          ) : (
            <iframe
              src={previewSrc}
              title={resource.title}
              className="w-full h-full border-0"
              onLoad={() => setIframeLoading(false)}
              onError={() => {
                setIframeLoading(false);
                setLoadFailed(true);
              }}
            />
          )}
        </div>

        {/* Mobile helper bar */}
        <div className="px-5 py-2.5 border-t border-slate-800/90 flex items-center justify-between text-xs text-slate-400">
          <span className="truncate">{resource.fileName}</span>
          {isSafeUrl && (
            <a
              href={resolvedFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0 ml-3"
            >
              Open direct PDF
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
