import React from 'react';
import { usePageSeo } from '../lib/seo';
import { OWNER_PROFILE } from '../types';

export function PrivacyPolicyPage() {
  usePageSeo({
    title: 'Privacy Policy – PandaSync',
    description: 'Learn how PandaSync handles Google Sign-In profiles, private AI study history, and public resource access.',
    path: '/privacy',
  });

  return (
    <article className="max-w-3xl glass-surface rounded-3xl p-6 sm:p-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Privacy Policy</h1>
        <p className="text-xs text-slate-400 mt-1">Effective Date: {new Date().getFullYear()} · PandaSync</p>
      </div>

      <section className="space-y-2 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-semibold text-white">1. Public Browsing Without Account</h2>
        <p>
          Students can browse, search, preview, and download all published study notes, PYQs, practical files, and assignments on PandaSync without creating an account or signing in.
        </p>
      </section>

      <section className="space-y-2 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-semibold text-white">2. Google Sign-In & Private Study Data</h2>
        <p>
          When you choose to sign in with Google to use PandaSync AI, save flashcards, or view your study history, we store your display name, email address, profile photo URL, and saved study entries securely in Google Cloud Firestore. Strict Firestore security rules ensure that only you can read or delete your private AI history and flashcard decks.
        </p>
      </section>

      <section className="space-y-2 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-semibold text-white">3. Student Material Requests</h2>
        <p>
          Information submitted via the Request Notes form is stored securely and is readable only by the authorized PandaSync owner ({OWNER_PROFILE.name}) to fulfill missing study material requests.
        </p>
      </section>

      <section className="space-y-2 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-semibold text-white">4. Contact</h2>
        <p>
          For privacy questions or data removal requests, contact {OWNER_PROFILE.name} via Instagram at{' '}
          <a
            href={OWNER_PROFILE.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:underline"
          >
            {OWNER_PROFILE.instagramHandle}
          </a>
          .
        </p>
      </section>
    </article>
  );
}

export function TermsPage() {
  usePageSeo({
    title: 'Terms and Conditions – PandaSync',
    description: 'Terms of use for accessing academic resources and Gemini AI study tools on PandaSync.',
    path: '/terms',
  });

  return (
    <article className="max-w-3xl glass-surface rounded-3xl p-6 sm:p-10 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Terms and Conditions</h1>
        <p className="text-xs text-slate-400 mt-1">Effective Date: {new Date().getFullYear()} · PandaSync</p>
      </div>

      <section className="space-y-2 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-semibold text-white">1. Educational Purpose</h2>
        <p>
          All notes, previous year question papers, practical files, assignments, and study materials hosted on PandaSync are shared strictly for non-commercial academic learning and student exam preparation.
        </p>
      </section>

      <section className="space-y-2 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-semibold text-white">2. PandaSync AI Usage & Fair Limits</h2>
        <p>
          PandaSync AI uses Google Gemini to assist with summarization, flashcards, notes, and practice quizzes. Per-user daily usage limits apply to maintain fair access and cost control. AI-generated practice questions and explanations are study aids only and are never guaranteed to appear in university examinations.
        </p>
      </section>

      <section className="space-y-2 text-sm text-slate-300 leading-relaxed">
        <h2 className="text-lg font-semibold text-white">3. Responsible Conduct</h2>
        <p>
          Automated scraping, spamming the Request Notes form, or attempting to bypass security controls and usage quotas is prohibited.
        </p>
      </section>
    </article>
  );
}
