import React, { useState, useEffect } from 'react';
import { Save, CheckCircle2, ShieldCheck, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { appCheckConfigured } from '../lib/firebase';
import { usePageSeo } from '../lib/seo';
import { SEMESTERS, formatGeminiModelLabel, formatSemesterLabel, type AppRoute } from '../types';

interface SettingsPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function SettingsPage({ onNavigate }: SettingsPageProps) {
  const { user, profile, isAdmin, platformConfig, updatePreferences, signInWithGoogle } = useAuth();
  const [lang, setLang] = useState<'english' | 'hinglish'>(profile?.preferredLanguage || 'english');
  const [semester, setSemester] = useState<number>(profile?.preferredSemester || 1);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  usePageSeo({
    title: 'Settings – PandaSync',
    description: 'Configure your default study language, preferred semester, and account preferences on PandaSync.',
    path: '/settings',
  });

  useEffect(() => {
    if (profile) {
      setLang(profile.preferredLanguage || 'english');
      setSemester(profile.preferredSemester || 1);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setSaved(false);
    try {
      await updatePreferences({ preferredLanguage: lang, preferredSemester: semester });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Settings</h1>
        <p className="text-sm text-slate-400 mt-1">
          Personalize your PandaSync study experience and inspect platform security details.
        </p>
      </div>

      {/* Personal Study Preferences */}
      <section className="glass-surface rounded-3xl p-6 sm:p-8 space-y-5">
        <h2 className="text-lg font-semibold text-white">Study Preferences</h2>

        {!user ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-400">
              Sign in with Google to save your preferred semester and default AI explanation language (English or Hinglish) across sessions.
            </p>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer"
            >
              Continue with Google
            </button>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  Default PandaSync AI Language
                </label>
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value as 'english' | 'hinglish')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 text-sm text-white cursor-pointer"
                >
                  <option value="english">Clear Academic English</option>
                  <option value="hinglish">Hinglish (English Technical Terms)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  Primary Semester
                </label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 text-sm text-white cursor-pointer"
                >
                  {SEMESTERS.map((s) => (
                    <option key={s} value={s}>
                      {formatSemesterLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              {saved ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  Preferences saved
                </span>
              ) : (
                <span className="text-xs text-slate-500">Synced securely to your Firebase profile.</span>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold cursor-pointer"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Settings
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Platform & Privacy Overview */}
      <section className="glass-surface rounded-3xl p-6 sm:p-8 space-y-4">
        <h2 className="text-lg font-semibold text-white">Platform & Security Overview</h2>
        <dl className="divide-y divide-slate-800/80 text-sm">
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Website Access Mode</dt>
            <dd className={platformConfig.sitePrivateMode ? 'text-amber-300 font-medium' : 'text-emerald-300 font-medium'}>
              {platformConfig.sitePrivateMode ? 'Private (Owner Only)' : 'Public (Students Worldwide)'}
            </dd>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Daily Student AI Quota</dt>
            <dd className="font-mono tabular-nums text-slate-100">
              {platformConfig.dailyAiLimit} requests / day
            </dd>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Active Gemini Model</dt>
            <dd className="font-mono text-indigo-300">
              {formatGeminiModelLabel(platformConfig.geminiModel)}
            </dd>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <dt className="text-slate-400">Firebase App Check</dt>
            <dd className="text-slate-200">{appCheckConfigured ? 'Enabled' : 'Configurable via env'}</dd>
          </div>
        </dl>

        {isAdmin && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 text-xs font-medium cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Owner Admin Dashboard
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
