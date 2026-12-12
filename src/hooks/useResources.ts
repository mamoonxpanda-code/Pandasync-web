import { useEffect, useState, useCallback } from 'react';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  doc,
  updateDoc,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { StudyResource } from '../types';

export function useResources(includeDrafts = false) {
  const { authReady, isAdmin, platformConfig, pdfReadToken } = useAuth();
  const [resources, setResources] = useState<StudyResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canReadLibrary = !platformConfig.sitePrivateMode || isAdmin;

  useEffect(() => {
    if (!authReady) return;
    if (!canReadLibrary) {
      setResources([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const colRef = collection(db, 'resources');
    const q = includeDrafts
      ? query(colRef, limit(200))
      : query(colRef, where('published', '==', true), limit(200));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: StudyResource[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            slug: String(data.slug || d.id),
            subject: String(data.subject || ''),
            semester: Number(data.semester || 1),
            category: data.category || 'notes',
            description: String(data.description || ''),
            fileName: String(data.fileName || 'resource.pdf'),
            fileSize: Number(data.fileSize || 0),
            fileUrl: String(data.fileUrl || ''),
            storagePath: String(data.storagePath || ''),
            published: Boolean(data.published),
            downloadCount: Number(data.downloadCount || 0),
            uploadedBy: String(data.uploadedBy || ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        items.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setResources(items);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        setError('Unable to load study resources right now.');
        try {
          handleFirestoreError(err, OperationType.LIST, 'resources');
        } catch {
          // Logged structurally
        }
      }
    );

    return unsubscribe;
  }, [authReady, canReadLibrary, includeDrafts]);

  const trackAndDownload = useCallback(
    async (resource: StudyResource) => {
      let downloadUrl =
        resource.storagePath && resource.fileUrl.startsWith('/api/pdfs/')
          ? `/api/pdfs/${encodeURIComponent(resource.storagePath)}/download?name=${encodeURIComponent(
              resource.fileName || `${resource.slug}.pdf`
            )}`
          : resource.fileUrl;

      if (downloadUrl.startsWith('/api/pdfs/') && pdfReadToken) {
        const sep = downloadUrl.includes('?') ? '&' : '?';
        downloadUrl = `${downloadUrl}${sep}pt=${encodeURIComponent(pdfReadToken)}`;
      }

      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = resource.fileName || `${resource.slug}.pdf`;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      if (resource.published && !platformConfig.sitePrivateMode) {
        try {
          await updateDoc(doc(db, 'resources', resource.id), {
            downloadCount: increment(1),
          });
        } catch (err) {
          console.warn('Download count increment failed:', err);
        }
      }
    },
    [pdfReadToken, platformConfig.sitePrivateMode]
  );

  return { resources, loading, error, trackAndDownload };
}
