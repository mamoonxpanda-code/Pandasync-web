import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  collection,
  query,
  limit,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  setDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Upload,
  ShieldAlert,
  ShieldCheck,
  FileText,
  Trash2,
  Pencil,
  Eye,
  EyeOff,
  CheckCircle2,
  Loader2,
  Settings2,
  Inbox,
  X,
  Save,
  AlertCircle,
  Lock,
  KeyRound,
  Globe,
} from 'lucide-react';
import { db, appCheckConfigured, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useResources } from '../hooks/useResources';
import { usePageSeo } from '../lib/seo';
import {
  CATEGORY_MAP,
  FIELD_LIMITS,
  OWNER_PROFILE,
  RESOURCE_CATEGORIES,
  SEMESTERS,
  createSlug,
  formatFileSize,
  formatSemesterLabel,
  type GeminiModelSetting,
  type NoteRequest,
  type ResourceCategory,
  type StudyResource,
} from '../types';

type AdminTab = 'resources' | 'requests' | 'ai-settings';

export function AdminDashboardPage() {
  const {
    user,
    isAdmin,
    platformConfig,
    passcodeMode,
    adminSessionToken,
    getIdToken,
    signInWithGoogle,
    setupAdminPasscode,
    verifyAdminPasscode,
    lockAdminSession,
  } = useAuth();
  const { resources, loading: loadingResources } = useResources(true);

  const [activeTab, setActiveTab] = useState<AdminTab>('resources');
  const [requests, setRequests] = useState<NoteRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);

  // Admin Password Gate state
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passcodeSubmitting, setPasscodeSubmitting] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  // Upload form state
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [semester, setSemester] = useState<number>(1);
  const [category, setCategory] = useState<ResourceCategory>('notes');
  const [description, setDescription] = useState('');
  const [published, setPublished] = useState(true);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Edit modal state
  const [editingResource, setEditingResource] = useState<StudyResource | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // AI & Website Security Config state
  const [dailyLimitInput, setDailyLimitInput] = useState(platformConfig.dailyAiLimit);
  const [modelInput, setModelInput] = useState<GeminiModelSetting>(platformConfig.geminiModel);
  const [aiEnabledInput, setAiEnabledInput] = useState(platformConfig.aiEnabled);
  const [sitePrivateInput, setSitePrivateInput] = useState(platformConfig.sitePrivateMode);
  const [savingConfig, setSavingConfig] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  usePageSeo({
    title: 'Admin Dashboard – PandaSync',
    description:
      'Authorized owner administration console for managing PandaSync PDF resources, student requests, website access lock, and Gemini AI limits.',
    path: '/admin',
  });

  useEffect(() => {
    setDailyLimitInput(platformConfig.dailyAiLimit);
    setModelInput(platformConfig.geminiModel);
    setAiEnabledInput(platformConfig.aiEnabled);
    setSitePrivateInput(platformConfig.sitePrivateMode);
  }, [
    platformConfig.dailyAiLimit,
    platformConfig.geminiModel,
    platformConfig.aiEnabled,
    platformConfig.sitePrivateMode,
  ]);

  // Subscribe to student requests only when admin is verified and unlocked
  useEffect(() => {
    if (!isAdmin || !adminSessionToken) {
      setLoadingRequests(false);
      return;
    }
    const q = query(collection(db, 'requests'), limit(150));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: NoteRequest[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            studentName: String(data.studentName || ''),
            subject: String(data.subject || ''),
            semester: Number(data.semester || 1),
            topic: String(data.topic || ''),
            message: String(data.message || ''),
            status: data.status || 'pending',
            requesterUid: String(data.requesterUid || 'guest'),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setRequests(list);
        setLoadingRequests(false);
      },
      (err) => {
        setLoadingRequests(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'requests');
        } catch {
          // Logged structurally
        }
      }
    );
    return unsubscribe;
  }, [isAdmin, adminSessionToken]);

  const stats = useMemo(() => {
    const publishedCount = resources.filter((r) => r.published).length;
    const totalDownloads = resources.reduce((sum, r) => sum + (r.downloadCount || 0), 0);
    const pendingRequests = requests.filter((r) => r.status === 'pending').length;
    return { totalUploads: resources.length, publishedCount, totalDownloads, pendingRequests };
  }, [resources, requests]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto glass-surface rounded-3xl p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6 text-red-400" />
        </div>
        <h1 className="text-xl font-bold text-white">Authorized Owner Access Only</h1>
        <p className="text-sm text-slate-400 leading-relaxed">
          The PandaSync Admin Dashboard is protected by Google account verification, a server-hashed Admin Panel password, and Firestore security rules.
        </p>
        {!user && (
          <button
            type="button"
            onClick={signInWithGoogle}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer"
          >
            Sign in with Owner Google Account
          </button>
        )}
      </div>
    );
  }

  // Factor 2: Admin Panel Password Setup (first-run) OR Password Unlock
  if (!adminSessionToken) {
    const isFirstRunSetup = passcodeMode === 'unclaimed';

    const handlePasscodeSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setPasscodeError(null);

      if (isFirstRunSetup) {
        if (passwordInput.length < 8) {
          setPasscodeError('Choose a strong password of at least 8 characters.');
          return;
        }
        if (passwordInput !== confirmPasswordInput) {
          setPasscodeError('Passwords do not match.');
          return;
        }
        setPasscodeSubmitting(true);
        const result = await setupAdminPasscode(passwordInput);
        setPasscodeSubmitting(false);
        if (!result.ok) {
          setPasscodeError(result.error || 'Could not save password.');
        } else {
          setPasswordInput('');
          setConfirmPasswordInput('');
        }
      } else {
        if (!passwordInput) {
          setPasscodeError('Please enter your Admin Panel password.');
          return;
        }
        setPasscodeSubmitting(true);
        const result = await verifyAdminPasscode(passwordInput);
        setPasscodeSubmitting(false);
        if (!result.ok) {
          setPasscodeError(result.error || 'Incorrect Admin Panel password.');
        } else {
          setPasswordInput('');
        }
      }
    };

    return (
      <div className="max-w-md mx-auto glass-surface rounded-3xl p-7 sm:p-9 space-y-6">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center mx-auto">
            <KeyRound className="w-6 h-6 text-blue-400" />
          </div>
          <h1 className="text-xl font-bold text-white">
            {isFirstRunSetup ? 'Create Your Admin Panel Password' : 'Unlock Admin Panel'}
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isFirstRunSetup
              ? 'One-time security setup for Mamoon Raza. Your password is hashed with scrypt on the server and required alongside Google Sign-In for all admin uploads and security settings.'
              : 'Enter your Admin Panel password to unlock PDF uploads, student requests, and website access controls.'}
          </p>
        </div>

        {passcodeError && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{passcodeError}</span>
          </div>
        )}

        <form onSubmit={handlePasscodeSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-pass" className="block text-xs font-medium text-slate-300">
              {isFirstRunSetup ? 'New Admin Password (min 8 characters)' : 'Admin Panel Password'}
            </label>
            <input
              id="admin-pass"
              type="password"
              autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
              required
              minLength={isFirstRunSetup ? 8 : 1}
              maxLength={128}
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Enter strong password..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
            />
          </div>

          {isFirstRunSetup && (
            <div className="space-y-1.5">
              <label htmlFor="admin-pass-confirm" className="block text-xs font-medium text-slate-300">
                Confirm Admin Password
              </label>
              <input
                id="admin-pass-confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
                value={confirmPasswordInput}
                onChange={(e) => setConfirmPasswordInput(e.target.value)}
                placeholder="Re-enter password..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={passcodeSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {passcodeSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            {isFirstRunSetup ? 'Set Password & Unlock Admin Panel' : 'Unlock Admin Panel'}
          </button>
        </form>

        <p className="text-[11px] text-slate-500 text-center">
          Protected with server-side scrypt hashing, brute-force lockout (5 attempts / 15 min), and optional <code className="font-mono">ADMIN_PASSWORD</code> environment override.
        </p>
      </div>
    );
  }

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanTitle = title.trim().slice(0, FIELD_LIMITS.RESOURCE_TITLE_MAX);
    const cleanSubject = subject.trim().slice(0, FIELD_LIMITS.RESOURCE_SUBJECT_MAX);
    const cleanDesc = description.trim().slice(0, FIELD_LIMITS.RESOURCE_DESC_MAX);

    if (cleanTitle.length < FIELD_LIMITS.RESOURCE_TITLE_MIN) {
      setFeedback({ type: 'error', text: 'Please provide a resource title (at least 2 characters).' });
      return;
    }
    if (cleanSubject.length < FIELD_LIMITS.RESOURCE_SUBJECT_MIN) {
      setFeedback({ type: 'error', text: 'Please provide a subject name (at least 2 characters).' });
      return;
    }
    if (!pdfFile) {
      setFeedback({ type: 'error', text: 'Please select a PDF file to upload.' });
      return;
    }

    setUploading(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Authentication session expired.');

      const formData = new FormData();
      formData.append('file', pdfFile);

      const uploadRes = await fetch('/api/admin/upload-pdf', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Admin-Session': adminSessionToken,
        },
        body: formData,
      });

      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        setFeedback({ type: 'error', text: uploadData.error || 'PDF upload failed.' });
        setUploading(false);
        return;
      }

      await addDoc(collection(db, 'resources'), {
        title: cleanTitle,
        slug: createSlug(cleanTitle),
        subject: cleanSubject,
        semester: Math.max(1, Math.min(8, Number(semester) || 1)),
        category,
        description: cleanDesc,
        fileName: String(uploadData.fileName || pdfFile.name).slice(0, 255),
        fileSize: Number(uploadData.fileSize || pdfFile.size || 0),
        fileUrl: String(uploadData.fileUrl),
        storagePath: String(uploadData.storagePath),
        published,
        downloadCount: 0,
        uploadedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setTitle('');
      setSubject('');
      setDescription('');
      setPdfFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({
        type: 'success',
        text: published
          ? 'PDF uploaded and published to the Study Library.'
          : 'PDF uploaded and saved as an unpublished draft.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to upload PDF resource.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleTogglePublish = async (res: StudyResource) => {
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'resources', res.id), {
        published: !res.published,
        updatedAt: serverTimestamp(),
      });
      setFeedback({
        type: 'success',
        text: !res.published ? `"${res.title}" is now published.` : `"${res.title}" moved to drafts.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: 'Failed to update publish status.' });
      try {
        handleFirestoreError(err, OperationType.UPDATE, `resources/${res.id}`);
      } catch {}
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingResource) return;
    setEditSaving(true);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'resources', editingResource.id), {
        title: editingResource.title.trim().slice(0, FIELD_LIMITS.RESOURCE_TITLE_MAX),
        subject: editingResource.subject.trim().slice(0, FIELD_LIMITS.RESOURCE_SUBJECT_MAX),
        semester: Math.max(1, Math.min(8, Number(editingResource.semester) || 1)),
        category: editingResource.category,
        description: editingResource.description.trim().slice(0, FIELD_LIMITS.RESOURCE_DESC_MAX),
        published: editingResource.published,
        updatedAt: serverTimestamp(),
      });
      setEditingResource(null);
      setFeedback({ type: 'success', text: 'Resource details updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: 'Could not update resource details.' });
      try {
        handleFirestoreError(err, OperationType.UPDATE, `resources/${editingResource.id}`);
      } catch {}
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteResource = async (res: StudyResource) => {
    setFeedback(null);
    try {
      const token = await getIdToken();
      if (token && res.storagePath) {
        await fetch(`/api/admin/pdfs/${encodeURIComponent(res.storagePath)}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Admin-Session': adminSessionToken,
          },
        }).catch(() => {});
      }
      await deleteDoc(doc(db, 'resources', res.id));
      setFeedback({ type: 'success', text: `Deleted "${res.title}".` });
    } catch (err) {
      setFeedback({ type: 'error', text: 'Failed to delete resource.' });
      try {
        handleFirestoreError(err, OperationType.DELETE, `resources/${res.id}`);
      } catch {}
    }
  };

  const handleUpdateRequestStatus = async (reqId: string, status: NoteRequest['status']) => {
    try {
      await updateDoc(doc(db, 'requests', reqId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `requests/${reqId}`);
      } catch {}
    }
  };

  const handleDeleteRequest = async (reqId: string) => {
    try {
      await deleteDoc(doc(db, 'requests', reqId));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `requests/${reqId}`);
      } catch {}
    }
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setFeedback(null);
    const boundedLimit = Math.max(1, Math.min(500, Math.round(Number(dailyLimitInput) || 30)));
    try {
      const token = await getIdToken();
      if (token) {
        const res = await fetch('/api/admin/ai-config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Admin-Session': adminSessionToken,
          },
          body: JSON.stringify({
            dailyAiLimit: boundedLimit,
            geminiModel: modelInput,
            aiEnabled: aiEnabledInput,
            sitePrivateMode: sitePrivateInput,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setFeedback({ type: 'error', text: data.error || 'Could not update server configuration.' });
          setSavingConfig(false);
          return;
        }
      }

      await setDoc(doc(db, 'config', 'platform'), {
        dailyAiLimit: boundedLimit,
        geminiModel: modelInput,
        aiEnabled: aiEnabledInput,
        sitePrivateMode: sitePrivateInput,
        updatedAt: serverTimestamp(),
      });

      setFeedback({
        type: 'success',
        text: sitePrivateInput
          ? 'Settings saved. Website is locked to Private Owner-Only mode.'
          : 'Settings saved. Website is now Public for students worldwide.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: 'Could not save platform configuration.' });
      try {
        handleFirestoreError(err, OperationType.WRITE, 'config/platform');
      } catch {}
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Owner Admin Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            {OWNER_PROFILE.name} ({user.email}) ·{' '}
            <span className={platformConfig.sitePrivateMode ? 'text-blue-400' : 'text-emerald-400'}>
              {platformConfig.sitePrivateMode ? 'Private Owner-Only Lock Active' : 'Public Access Enabled'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={lockAdminSession}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5" />
          Lock Admin Panel
        </button>
      </div>

      {/* Real Statistics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Uploads', value: stats.totalUploads },
          { label: 'Published PDFs', value: stats.publishedCount },
          { label: 'Actual Downloads', value: stats.totalDownloads },
          { label: 'Pending Requests', value: stats.pendingRequests },
        ].map((metric) => (
          <div key={metric.label} className="glass-surface rounded-2xl p-5">
            <p className="text-xs text-slate-400">{metric.label}</p>
            <p className="text-2xl sm:text-3xl font-bold text-white font-mono tabular-nums mt-2">
              {metric.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-200'
              : 'bg-red-500/10 border border-red-500/30 text-red-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs opacity-75 hover:opacity-100 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Admin Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-3 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('resources')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'resources'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <FileText className="w-4 h-4" />
          Upload & Manage PDFs
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'requests'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Inbox className="w-4 h-4" />
          Student Requests ({requests.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ai-settings')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'ai-settings'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Settings2 className="w-4 h-4" />
          Website Lock & AI Settings
        </button>
      </div>

      {/* TAB 1: UPLOAD & MANAGE RESOURCES */}
      {activeTab === 'resources' && (
        <div className="space-y-8">
          <form onSubmit={handleUploadSubmit} className="glass-surface rounded-3xl p-6 sm:p-8 space-y-5">
            <h2 className="text-lg font-semibold text-white">Upload New Study Resource (PDF)</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Resource Title *</label>
                <input
                  type="text"
                  required
                  minLength={FIELD_LIMITS.RESOURCE_TITLE_MIN}
                  maxLength={FIELD_LIMITS.RESOURCE_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Operating Systems Complete Unit 1–5 Notes"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Subject Name *</label>
                <input
                  type="text"
                  required
                  minLength={FIELD_LIMITS.RESOURCE_SUBJECT_MIN}
                  maxLength={FIELD_LIMITS.RESOURCE_SUBJECT_MAX}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Operating Systems"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Semester *</label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white cursor-pointer"
                >
                  {SEMESTERS.map((s) => (
                    <option key={s} value={s}>
                      {formatSemesterLabel(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ResourceCategory)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white cursor-pointer"
                >
                  {RESOURCE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Short Description</label>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.RESOURCE_DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Summarize the syllabus topics, chapters, or year covered in this PDF..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500 resize-none"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#070D1F] hover:bg-slate-900 border border-slate-700 text-sm text-slate-200 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-blue-400" />
                  <span className="max-w-[220px] truncate">
                    {pdfFile ? `${pdfFile.name} (${formatFileSize(pdfFile.size)})` : 'Select PDF File (Max 25 MB)'}
                  </span>
                </button>

                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500"
                  />
                  Mark as published
                </label>
              </div>

              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploading ? 'Uploading...' : 'Upload Resource'}
              </button>
            </div>
          </form>

          {/* Uploaded Resources Table */}
          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">All Uploaded Resources</h2>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {resources.length} items
              </span>
            </div>

            {loadingResources ? (
              <div className="p-8 text-center text-sm text-slate-400">Loading resources...</div>
            ) : resources.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                No PDFs uploaded yet. Use the form above to upload your first study material.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-3 px-6 font-medium">Resource</th>
                      <th className="py-3 px-4 font-medium">Sem & Category</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Downloads</th>
                      <th className="py-3 px-6 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-sm">
                    {resources.map((res) => (
                      <tr key={res.id} className="hover:bg-slate-800/25 transition-colors">
                        <td className="py-3.5 px-6">
                          <p className="font-medium text-white">{res.title}</p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {res.subject} · {formatFileSize(res.fileSize)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-300 whitespace-nowrap">
                          <span className="font-mono tabular-nums">Sem {res.semester}</span> ·{' '}
                          {CATEGORY_MAP[res.category]?.shortLabel || res.category}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <span className={res.published ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                            {res.published ? 'Published' : 'Draft'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                          {res.downloadCount.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleTogglePublish(res)}
                              title={res.published ? 'Unpublish' : 'Publish'}
                              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              {res.published ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingResource(res)}
                              title="Edit resource"
                              className="p-2 rounded-lg text-slate-300 hover:text-blue-400 hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteResource(res)}
                              title="Delete resource"
                              className="p-2 rounded-lg text-slate-300 hover:text-red-400 hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STUDENT REQUESTS */}
      {activeTab === 'requests' && (
        <div className="glass-surface rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Student Material Requests</h2>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {requests.length} total
            </span>
          </div>

          {loadingRequests ? (
            <div className="p-8 text-center text-sm text-slate-400">Loading requests...</div>
          ) : requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              No student requests yet. Requests submitted from the Request Notes page appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/75">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="text-blue-400 font-medium">{req.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatSemesterLabel(req.semester)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{req.studentName || 'Anonymous Student'}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          req.status === 'fulfilled'
                            ? 'text-emerald-400 font-medium'
                            : req.status === 'dismissed'
                            ? 'text-slate-500'
                            : 'text-amber-400 font-medium'
                        }
                      >
                        {req.status}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-white">{req.topic}</h3>
                    {req.message && (
                      <p className="text-sm text-slate-400 leading-relaxed">{req.message}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={req.status}
                      onChange={(e) =>
                        handleUpdateRequestStatus(req.id, e.target.value as NoteRequest['status'])
                      }
                      aria-label="Update request status"
                      className="px-3 py-1.5 rounded-lg bg-[#070D1F] border border-slate-700 text-xs text-white cursor-pointer"
                    >
                      <option value="pending">Pending</option>
                      <option value="fulfilled">Fulfilled</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDeleteRequest(req.id)}
                      aria-label="Delete request"
                      className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: WEBSITE ACCESS LOCK & GEMINI AI CONFIG */}
      {activeTab === 'ai-settings' && (
        <form onSubmit={handleSaveAiConfig} className="glass-surface rounded-3xl p-6 sm:p-8 space-y-6 max-w-2xl">
          <div className="space-y-3 pb-5 border-b border-slate-800">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-400" />
              Website Access Control
            </h2>
            <p className="text-xs text-slate-400">
              Enforced across the app UI, server PDF routes, and Cloud Firestore security rules.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSitePrivateInput(true)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  sitePrivateInput
                    ? 'bg-blue-600/20 border-blue-400/50 text-white'
                    : 'bg-[#070D1F] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Lock className="w-4 h-4 text-blue-400" />
                  Private (Owner Only)
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  No one else can open the website, view PDFs, or read Firestore study resources.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSitePrivateInput(false)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                  !sitePrivateInput
                    ? 'bg-emerald-600/15 border-emerald-400/50 text-white'
                    : 'bg-[#070D1F] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Globe className="w-4 h-4 text-emerald-400" />
                  Public (Students)
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Students worldwide can browse, preview, and download published study PDFs.
                </p>
              </button>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">Gemini AI Limits & Model Configuration</h2>
            <p className="text-xs text-slate-400 mt-1">
              Pre-configured with smart automatic routing. Adjust anytime without rewriting code.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Daily AI Requests per Student (1–500)
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={dailyLimitInput}
                onChange={(e) => setDailyLimitInput(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm font-mono text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Active Gemini Model
              </label>
              <select
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value as GeminiModelSetting)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm font-mono text-white cursor-pointer"
              >
                <option value="auto">Auto — Smart Selection (Recommended)</option>
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Gemini 4 Flash)</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Ultra-Fast Lite)</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={aiEnabledInput}
              onChange={(e) => setAiEnabledInput(e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-blue-600 focus:ring-blue-500"
            />
            Enable PandaSync AI tools
          </label>

          <div className="pt-4 border-t border-slate-800 space-y-2 text-xs text-slate-400">
            <p>
              Authorized Owner Email: <span className="font-mono text-slate-200">{OWNER_PROFILE.authorizedEmail}</span>
            </p>
            <p>
              Admin Password Source:{' '}
              <span className="font-mono text-emerald-300">
                {passcodeMode === 'env'
                  ? 'Environment Secret (ADMIN_PASSWORD)'
                  : 'Server-side scrypt hash (claimed by owner)'}
              </span>
            </p>
            <p>
              Firebase App Check:{' '}
              <span className={appCheckConfigured ? 'text-emerald-400' : 'text-slate-300'}>
                {appCheckConfigured
                  ? 'Active (reCAPTCHA v3 configured)'
                  : 'Optional — set VITE_RECAPTCHA_SITE_KEY in production to activate reCAPTCHA v3'}
              </span>
            </p>
          </div>

          <button
            type="submit"
            disabled={savingConfig}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {savingConfig ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Security & AI Settings
          </button>
        </form>
      )}

      {/* Edit Resource Modal */}
      {editingResource && (
        <div
          className="fixed inset-0 z-50 bg-[#040712]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingResource(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="glass-surface rounded-3xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">Edit Resource</h3>
              <button
                type="button"
                onClick={() => setEditingResource(null)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">Title</label>
              <input
                type="text"
                required
                value={editingResource.title}
                onChange={(e) =>
                  setEditingResource({ ...editingResource, title: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#070D1F] border border-slate-800 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs text-slate-300">Subject</label>
                <input
                  type="text"
                  required
                  value={editingResource.subject}
                  onChange={(e) =>
                    setEditingResource({ ...editingResource, subject: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#070D1F] border border-slate-800 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs text-slate-300">Semester</label>
                <select
                  value={editingResource.semester}
                  onChange={(e) =>
                    setEditingResource({ ...editingResource, semester: Number(e.target.value) })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[#070D1F] border border-slate-800 text-sm text-white"
                >
                  {SEMESTERS.map((s) => (
                    <option key={s} value={s}>
                      {formatSemesterLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">Category</label>
              <select
                value={editingResource.category}
                onChange={(e) =>
                  setEditingResource({
                    ...editingResource,
                    category: e.target.value as ResourceCategory,
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#070D1F] border border-slate-800 text-sm text-white"
              >
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs text-slate-300">Description</label>
              <textarea
                rows={3}
                value={editingResource.description}
                onChange={(e) =>
                  setEditingResource({ ...editingResource, description: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[#070D1F] border border-slate-800 text-sm text-white resize-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={editingResource.published}
                onChange={(e) =>
                  setEditingResource({ ...editingResource, published: e.target.checked })
                }
              />
              Published
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingResource(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-medium text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
              >
                {editSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
