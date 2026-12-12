import React, { useState } from 'react';
import {
  Home,
  BookOpen,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  MessageSquarePlus,
  Sparkles,
  UserCircle,
  ShieldCheck,
  Settings,
  Menu,
  X,
  LogIn,
  LogOut,
  Instagram,
  Loader2,
} from 'lucide-react';
import { PandaLogo } from './PandaLogo';
import { useAuth } from '../contexts/AuthContext';
import { OWNER_PROFILE, type AppRoute } from '../types';

interface LayoutProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  section: 'library' | 'ai' | 'account';
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home, section: 'library' },
  { id: 'library', label: 'Notes Library', icon: BookOpen, section: 'library' },
  { id: 'pyqs', label: 'PYQs', icon: FileSpreadsheet, section: 'library' },
  { id: 'practical-files', label: 'Practical Files', icon: FlaskConical, section: 'library' },
  { id: 'study-materials', label: 'Study Materials', icon: Layers, section: 'library' },
  { id: 'request-notes', label: 'Request Notes', icon: MessageSquarePlus, section: 'library' },
  { id: 'ai', label: 'PandaSync AI', icon: Sparkles, section: 'ai' },
  { id: 'profile', label: 'My Profile', icon: UserCircle, section: 'account' },
  { id: 'admin', label: 'Admin Dashboard', icon: ShieldCheck, section: 'account', adminOnly: true },
  { id: 'settings', label: 'Settings', icon: Settings, section: 'account' },
];

const ROUTE_TITLES: Record<AppRoute, string> = {
  home: 'Overview',
  library: 'Notes Library',
  pyqs: 'Previous Year Papers',
  'practical-files': 'Practical Files',
  'study-materials': 'Study Materials',
  'request-notes': 'Request Notes',
  ai: 'PandaSync AI',
  profile: 'My Profile',
  admin: 'Admin Dashboard',
  settings: 'Settings',
  privacy: 'Privacy Policy',
  terms: 'Terms & Conditions',
  'resource-detail': 'Study Resource',
};

export function Layout({ activeRoute, onNavigate, children }: LayoutProps) {
  const { user, isAdmin, signingIn, authError, clearAuthError, signInWithGoogle, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const handleNavClick = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const renderNavSection = (items: NavItem[]) =>
    items.map((item) => {
      const Icon = item.icon;
      const isActive = activeRoute === item.id;
      const isAi = item.id === 'ai';
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => handleNavClick(item.id)}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
            isActive
              ? isAi
                ? 'bg-gradient-to-r from-blue-600/25 to-indigo-500/25 text-white border border-indigo-400/35 shadow-[0_0_20px_-6px_rgba(99,102,241,0.5)]'
                : 'bg-blue-600/18 text-white border border-blue-500/35'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/55 border border-transparent'
          }`}
        >
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive
                ? isAi
                  ? 'text-indigo-300'
                  : 'text-blue-400'
                : isAi
                ? 'text-indigo-400'
                : 'text-slate-500'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </button>
      );
    });

  return (
    <div className="min-h-screen flex bg-[#060A17] text-slate-100">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#080D1E] border-r border-slate-800/80 sticky top-0 h-screen">
        <div className="px-5 h-16 flex items-center border-b border-slate-800/70">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="focus-visible:outline-none cursor-pointer"
          >
            <PandaLogo size="md" />
          </button>
        </div>

        <nav aria-label="Primary Navigation" className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
          <div className="space-y-1">
            {renderNavSection(visibleNav.filter((n) => n.section === 'library'))}
          </div>

          <div className="pt-4 border-t border-slate-800/70 space-y-1">
            {renderNavSection(visibleNav.filter((n) => n.section === 'ai'))}
          </div>

          <div className="pt-4 border-t border-slate-800/70 space-y-1">
            {renderNavSection(visibleNav.filter((n) => n.section === 'account'))}
          </div>
        </nav>

        {/* Sidebar Account Strip */}
        <div className="p-3.5 border-t border-slate-800/80">
          {user ? (
            <div className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-slate-900/70 border border-slate-800/80">
              <button
                type="button"
                onClick={() => handleNavClick('profile')}
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-blue-600/25 border border-blue-500/40 flex items-center justify-center text-xs font-semibold text-blue-300 shrink-0">
                    {(user.displayName || user.email || 'S').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {user.displayName || 'Student'}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {isAdmin ? 'Owner Admin' : user.email}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={signOut}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {signingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              Continue with Google
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[#040712]/80 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-[#080D1E] border-r border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 h-14 flex items-center justify-between border-b border-slate-800">
              <PandaLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-2 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              <div className="space-y-1">
                {renderNavSection(visibleNav.filter((n) => n.section === 'library'))}
              </div>
              <div className="pt-4 border-t border-slate-800/70 space-y-1">
                {renderNavSection(visibleNav.filter((n) => n.section === 'ai'))}
              </div>
              <div className="pt-4 border-t border-slate-800/70 space-y-1">
                {renderNavSection(visibleNav.filter((n) => n.section === 'account'))}
              </div>
            </nav>
            <div className="p-3.5 border-t border-slate-800">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-sm font-medium"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    signInWithGoogle();
                    setMobileMenuOpen(false);
                  }}
                  disabled={signingIn}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium"
                >
                  <LogIn className="w-4 h-4" />
                  Continue with Google
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-[#060A17]/85 backdrop-blur-md border-b border-slate-800/75 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/70"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <button type="button" onClick={() => handleNavClick('home')}>
                <PandaLogo size="sm" />
              </button>
            </div>
            <div className="hidden lg:flex items-center gap-2 text-sm text-slate-400">
              <span className="text-slate-500">PandaSync</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-100 font-medium">{ROUTE_TITLES[activeRoute]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => handleNavClick('profile')}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover"
                  />
                ) : (
                  <UserCircle className="w-4 h-4 text-blue-400" />
                )}
                <span className="hidden sm:inline max-w-[130px] truncate">
                  {user.displayName || 'My Profile'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                Continue with Google
              </button>
            )}
          </div>
        </header>

        {/* Friendly Auth Error Banner */}
        {authError && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div className="max-w-6xl mx-auto rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex items-center justify-between gap-4 text-sm text-amber-200">
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-xs font-medium text-amber-300 hover:text-white whitespace-nowrap cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>

        {/* Professional Footer */}
        <footer className="border-t border-slate-800/80 bg-[#070B19] mt-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
              <div className="md:col-span-5 space-y-3">
                <PandaLogo size="md" />
                <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
                  Your Smart Learning Universe. Access structured semester notes, previous year question papers, practical files, and Gemini-powered academic study tools.
                </p>
                <a
                  href={OWNER_PROFILE.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 transition-colors pt-1"
                >
                  <Instagram className="w-4 h-4" />
                  <span>{OWNER_PROFILE.instagramHandle}</span>
                </a>
              </div>

              <div className="md:col-span-3 space-y-2.5">
                <h4 className="text-sm font-semibold text-white">Study Library</h4>
                <ul className="space-y-2 text-sm text-slate-400">
                  <li>
                    <button type="button" onClick={() => handleNavClick('library')} className="hover:text-white transition-colors cursor-pointer">
                      Notes Library
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => handleNavClick('pyqs')} className="hover:text-white transition-colors cursor-pointer">
                      Previous Year Papers
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => handleNavClick('practical-files')} className="hover:text-white transition-colors cursor-pointer">
                      Practical Files
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => handleNavClick('ai')} className="hover:text-white transition-colors cursor-pointer">
                      PandaSync AI
                    </button>
                  </li>
                </ul>
              </div>

              <div className="md:col-span-4 space-y-2.5">
                <h4 className="text-sm font-semibold text-white">Support & Legal</h4>
                <ul className="space-y-2 text-sm text-slate-400">
                  <li>
                    <button type="button" onClick={() => handleNavClick('request-notes')} className="hover:text-white transition-colors cursor-pointer">
                      Request Missing Notes
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => handleNavClick('privacy')} className="hover:text-white transition-colors cursor-pointer">
                      Privacy Policy
                    </button>
                  </li>
                  <li>
                    <button type="button" onClick={() => handleNavClick('terms')} className="hover:text-white transition-colors cursor-pointer">
                      Terms and Conditions
                    </button>
                  </li>
                  <li className="pt-1 text-xs text-slate-400">
                    Contact Owner: <span className="text-slate-200">{OWNER_PROFILE.name}</span> ·{' '}
                    <a
                      href={OWNER_PROFILE.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline"
                    >
                      Instagram DM
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-slate-800/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
              <p>© {new Date().getFullYear()} PandaSync. Created by {OWNER_PROFILE.name}. All rights reserved.</p>
              <p>Public study resources are freely accessible without login.</p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
