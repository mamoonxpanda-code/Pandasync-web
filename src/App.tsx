import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Lock, ShieldAlert, LogIn, LogOut, Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { LoadingScreen, PandaLogo } from './components/PandaLogo';
import { PdfViewerModal } from './components/PdfViewerModal';
import { useResources } from './hooks/useResources';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { ResourceDetailPage } from './pages/ResourceDetailPage';
import { RequestNotesPage } from './pages/RequestNotesPage';
import { PandaSyncAiPage } from './pages/PandaSyncAiPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { PrivacyPolicyPage, TermsPage } from './pages/LegalPage';
import type { AppRoute, ResourceCategory, StudyResource } from './types';

function parsePathToRoute(pathname: string): { route: AppRoute; slug: string | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { route: 'home', slug: null };
  if (clean === '/library' || clean === '/notes') return { route: 'library', slug: null };
  if (clean === '/pyqs') return { route: 'pyqs', slug: null };
  if (clean === '/practical-files') return { route: 'practical-files', slug: null };
  if (clean === '/study-materials') return { route: 'study-materials', slug: null };
  if (clean === '/request-notes') return { route: 'request-notes', slug: null };
  if (clean === '/ai') return { route: 'ai', slug: null };
  if (clean === '/profile') return { route: 'profile', slug: null };
  if (clean === '/admin') return { route: 'admin', slug: null };
  if (clean === '/settings') return { route: 'settings', slug: null };
  if (clean === '/privacy') return { route: 'privacy', slug: null };
  if (clean === '/terms') return { route: 'terms', slug: null };
  if (clean.startsWith('/resource/')) {
    return { route: 'resource-detail', slug: decodeURIComponent(clean.slice('/resource/'.length)) };
  }
  return { route: 'home', slug: null };
}

function routeToPath(route: AppRoute, slug?: string | null): string {
  switch (route) {
    case 'home': return '/';
    case 'library': return '/library';
    case 'pyqs': return '/pyqs';
    case 'practical-files': return '/practical-files';
    case 'study-materials': return '/study-materials';
    case 'request-notes': return '/request-notes';
    case 'ai': return '/ai';
    case 'profile': return '/profile';
    case 'admin': return '/admin';
    case 'settings': return '/settings';
    case 'privacy': return '/privacy';
    case 'terms': return '/terms';
    case 'resource-detail': return `/resource/${encodeURIComponent(slug || '')}`;
    default: return '/';
  }
}

function PrivateOwnerGate() {
  const { user, signingIn, authError, signInWithGoogle, signOut, clearAuthError } = useAuth();

  return (
    <div className="min-h-screen bg-[#060A17] text-slate-100 flex items-center justify-center p-6">
      <div className="glass-surface rounded-3xl max-w-md w-full p-8 sm:p-10 text-center space-y-6">
        <div className="flex justify-center">
          <PandaLogo size="lg" />
        </div>

        <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center mx-auto">
          {user ? (
            <ShieldAlert className="w-6 h-6 text-red-400" />
          ) : (
            <Lock className="w-6 h-6 text-blue-400" />
          )}
        </div>

        {user ? (
          <div className="space-y-3">
            <h1 className="text-xl font-bold text-white">Access Restricted</h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              PandaSync is currently locked in <strong className="text-slate-200">Private Owner-Only Mode</strong>. The signed-in account ({user.email}) is not authorized to open this website.
            </p>
            <button
              type="button"
              onClick={signOut}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold border border-slate-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out & Switch Account
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-white">Private Owner Access</h1>
              <p className="text-sm text-slate-400 leading-relaxed">
                This website is protected and accessible only to the authorized owner. Sign in with your verified owner Google account to open PandaSync.
              </p>
            </div>

            {authError && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-2 text-left">
                <span>{authError}</span>
                <button type="button" onClick={clearAuthError} className="underline shrink-0 cursor-pointer">
                  Dismiss
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 text-white text-sm font-semibold transition-all cursor-pointer"
            >
              {signingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              Owner Sign In with Google
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function PandaSyncAppShell() {
  const { authReady, isAdmin, platformConfig } = useAuth();
  const { resources, loading: loadingResources, trackAndDownload } = useResources(false);

  const initial = parsePathToRoute(window.location.pathname);
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [detailSlug, setDetailSlug] = useState<string | null>(initial.slug);

  const [libraryFilterState, setLibraryFilterState] = useState<{
    query: string;
    semester: number | null;
    category: ResourceCategory | 'all';
  }>({ query: '', semester: null, category: 'all' });

  const [previewResource, setPreviewResource] = useState<StudyResource | null>(null);
  const [aiPreselectedResource, setAiPreselectedResource] = useState<StudyResource | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      const parsed = parsePathToRoute(window.location.pathname);
      setRoute(parsed.route);
      setDetailSlug(parsed.slug);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, slug?: string | null) => {
    const nextPath = routeToPath(nextRoute, slug);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(nextRoute);
    setDetailSlug(slug || null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSearchLibrary = useCallback(
    (q: string, sem: number | null = null, cat: ResourceCategory | 'all' = 'all') => {
      setLibraryFilterState({ query: q, semester: sem, category: cat });
      navigate('library');
    },
    [navigate]
  );

  const handleOpenDetail = useCallback(
    (slug: string) => {
      navigate('resource-detail', slug);
    },
    [navigate]
  );

  const handleStudyWithAi = useCallback(
    (res: StudyResource) => {
      setAiPreselectedResource(res);
      navigate('ai');
    },
    [navigate]
  );

  const activeDetailResource = useMemo(() => {
    if (!detailSlug) return null;
    return resources.find((r) => r.slug === detailSlug || r.id === detailSlug) || null;
  }, [resources, detailSlug]);

  if (!authReady) {
    return <LoadingScreen />;
  }

  // Private Owner-Only Website Gate: block everyone except verified authorized owner
  if (platformConfig.sitePrivateMode && !isAdmin) {
    return <PrivateOwnerGate />;
  }

  return (
    <Layout activeRoute={route} onNavigate={(r) => navigate(r)}>
      {route === 'home' && (
        <HomePage
          resources={resources}
          loading={loadingResources}
          onSearchLibrary={handleSearchLibrary}
          onNavigate={(r) => navigate(r)}
          onPreview={setPreviewResource}
          onDownload={trackAndDownload}
          onOpenDetail={handleOpenDetail}
        />
      )}

      {route === 'library' && (
        <LibraryPage
          resources={resources}
          loading={loadingResources}
          initialQuery={libraryFilterState.query}
          initialSemester={libraryFilterState.semester}
          initialCategory={libraryFilterState.category}
          onPreview={setPreviewResource}
          onDownload={trackAndDownload}
          onOpenDetail={handleOpenDetail}
          onNavigate={(r) => navigate(r)}
        />
      )}

      {route === 'pyqs' && (
        <LibraryPage
          resources={resources}
          loading={loadingResources}
          lockedCategory="pyqs"
          onPreview={setPreviewResource}
          onDownload={trackAndDownload}
          onOpenDetail={handleOpenDetail}
          onNavigate={(r) => navigate(r)}
        />
      )}

      {route === 'practical-files' && (
        <LibraryPage
          resources={resources}
          loading={loadingResources}
          lockedCategory="practical-files"
          onPreview={setPreviewResource}
          onDownload={trackAndDownload}
          onOpenDetail={handleOpenDetail}
          onNavigate={(r) => navigate(r)}
        />
      )}

      {route === 'study-materials' && (
        <LibraryPage
          resources={resources}
          loading={loadingResources}
          lockedCategory="study-materials"
          onPreview={setPreviewResource}
          onDownload={trackAndDownload}
          onOpenDetail={handleOpenDetail}
          onNavigate={(r) => navigate(r)}
        />
      )}

      {route === 'resource-detail' && (
        <ResourceDetailPage
          resource={activeDetailResource}
          loading={loadingResources}
          onDownload={trackAndDownload}
          onNavigate={(r) => navigate(r)}
          onStudyWithAi={handleStudyWithAi}
        />
      )}

      {route === 'request-notes' && <RequestNotesPage />}

      {route === 'ai' && (
        <PandaSyncAiPage
          resources={resources}
          preselectedResource={aiPreselectedResource}
          onClearPreselectedResource={() => setAiPreselectedResource(null)}
        />
      )}

      {route === 'profile' && <ProfilePage onNavigate={(r) => navigate(r)} />}
      {route === 'admin' && <AdminDashboardPage />}
      {route === 'settings' && <SettingsPage onNavigate={(r) => navigate(r)} />}
      {route === 'privacy' && <PrivacyPolicyPage />}
      {route === 'terms' && <TermsPage />}

      <PdfViewerModal
        resource={previewResource}
        onClose={() => setPreviewResource(null)}
        onDownload={trackAndDownload}
        onStudyWithAi={handleStudyWithAi}
      />
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PandaSyncAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
