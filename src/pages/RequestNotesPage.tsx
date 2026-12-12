import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Loader2, Send, AlertCircle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { usePageSeo } from '../lib/seo';
import { FIELD_LIMITS, SEMESTERS, formatSemesterLabel } from '../types';

const COOLDOWN_MS = 60_000;
const COOLDOWN_STORAGE_KEY = 'pandasync_last_request_ts';

export function RequestNotesPage() {
  const { user } = useAuth();
  const [studentName, setStudentName] = useState(user?.displayName || '');
  const [subject, setSubject] = useState('');
  const [semester, setSemester] = useState<number>(1);
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  // Hidden honeypot field for basic automated spam protection
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  usePageSeo({
    title: 'Request Study Materials – PandaSync',
    description:
      'Request missing semester notes, previous year question papers, practical files, or syllabus topics on PandaSync.',
    path: '/request-notes',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Honeypot trap
    if (honeypot.trim().length > 0) {
      setSubmitted(true);
      return;
    }

    // Basic spam cooldown protection
    const lastTs = Number(localStorage.getItem(COOLDOWN_STORAGE_KEY) || '0');
    const remaining = COOLDOWN_MS - (Date.now() - lastTs);
    if (remaining > 0) {
      setError(`Please wait ${Math.ceil(remaining / 1000)} seconds before submitting another request.`);
      return;
    }

    const cleanName = studentName.trim().slice(0, FIELD_LIMITS.REQUEST_NAME_MAX);
    const cleanSubject = subject.trim().slice(0, FIELD_LIMITS.REQUEST_SUBJECT_MAX);
    const cleanTopic = topic.trim().slice(0, FIELD_LIMITS.REQUEST_TOPIC_MAX);
    const cleanMessage = message.trim().slice(0, FIELD_LIMITS.REQUEST_MESSAGE_MAX);

    if (cleanSubject.length < FIELD_LIMITS.REQUEST_SUBJECT_MIN) {
      setError('Please enter a valid subject name (at least 2 characters).');
      return;
    }
    if (cleanTopic.length < FIELD_LIMITS.REQUEST_TOPIC_MIN) {
      setError('Please specify the required topic, unit, or paper year (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'requests'), {
        studentName: cleanName,
        subject: cleanSubject,
        semester: Math.max(1, Math.min(8, Number(semester) || 1)),
        topic: cleanTopic,
        message: cleanMessage,
        status: 'pending',
        requesterUid: user && user.emailVerified ? user.uid : 'guest',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      localStorage.setItem(COOLDOWN_STORAGE_KEY, String(Date.now()));
      setSubmitted(true);
      setSubject('');
      setTopic('');
      setMessage('');
    } catch (err) {
      setError('Unable to submit your request right now. Please try again in a moment.');
      try {
        handleFirestoreError(err, OperationType.CREATE, 'requests');
      } catch {
        // Logged structurally
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Request Missing Notes</h1>
        <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
          Cannot find notes, previous year papers, or practical files for your subject? Submit a request below and Mamoon Raza will review it in the Admin Dashboard.
        </p>
      </div>

      {submitted ? (
        <div className="glass-surface rounded-3xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
          </div>
          <h2 className="text-xl font-semibold text-white">Request Submitted</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Thank you! Your material request has been saved securely for the PandaSync owner to review and upload.
          </p>
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Submit Another Request
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="glass-surface rounded-3xl p-6 sm:p-8 space-y-5">
          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Hidden honeypot */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            aria-hidden="true"
            className="hidden"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="req-name" className="block text-xs font-medium text-slate-300">
                Student Name (Optional)
              </label>
              <input
                id="req-name"
                type="text"
                maxLength={FIELD_LIMITS.REQUEST_NAME_MAX}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g., Aarav Sharma"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="req-semester" className="block text-xs font-medium text-slate-300">
                Semester *
              </label>
              <select
                id="req-semester"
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
          </div>

          <div className="space-y-1.5">
            <label htmlFor="req-subject" className="block text-xs font-medium text-slate-300">
              Subject Name *
            </label>
            <input
              id="req-subject"
              type="text"
              required
              minLength={FIELD_LIMITS.REQUEST_SUBJECT_MIN}
              maxLength={FIELD_LIMITS.REQUEST_SUBJECT_MAX}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Operating Systems, Data Structures, Engineering Mathematics"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="req-topic" className="block text-xs font-medium text-slate-300">
              Required Topic / Paper Details *
            </label>
            <input
              id="req-topic"
              type="text"
              required
              minLength={FIELD_LIMITS.REQUEST_TOPIC_MIN}
              maxLength={FIELD_LIMITS.REQUEST_TOPIC_MAX}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Unit 3 Memory Management Notes or 2024 End-Sem PYQ"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="req-message" className="block text-xs font-medium text-slate-300">
              Additional Message (Optional)
            </label>
            <textarea
              id="req-message"
              rows={4}
              maxLength={FIELD_LIMITS.REQUEST_MESSAGE_MAX}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Mention university syllabus code, exam date, or specific lab experiments if helpful..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500 resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-between gap-4">
            <p className="text-xs text-slate-500">
              Requests are private and reviewed only by the authorized PandaSync owner.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Submit Request
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
