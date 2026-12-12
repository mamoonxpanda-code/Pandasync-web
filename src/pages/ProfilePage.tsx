import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  deleteDoc,
  updateDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  LogIn,
  LogOut,
  Layers,
  History,
  Trash2,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Copy,
  Check,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { usePageSeo } from '../lib/seo';
import type { AiHistoryEntry, AppRoute, FlashcardDeck } from '../types';

interface ProfilePageProps {
  onNavigate: (route: AppRoute) => void;
}

export function ProfilePage({ onNavigate }: ProfilePageProps) {
  const { user, isAdmin, signingIn, usageToday, platformConfig, signInWithGoogle, signOut } = useAuth();
  const [tab, setTab] = useState<'history' | 'flashcards'>('flashcards');
  const [history, setHistory] = useState<AiHistoryEntry[]>([]);
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [loading, setLoading] = useState(true);

  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Interactive practice mode state
  const [practiceDeck, setPracticeDeck] = useState<FlashcardDeck | null>(null);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  usePageSeo({
    title: 'My Profile & Study History – PandaSync',
    description: 'Access your private saved flashcards, practice mode, and Gemini AI study history on PandaSync.',
    path: '/profile',
  });

  useEffect(() => {
    if (!user) {
      setHistory([]);
      setDecks([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const historyQuery = query(
      collection(db, 'users', user.uid, 'ai_history'),
      where('uid', '==', user.uid),
      limit(60)
    );
    const decksQuery = query(
      collection(db, 'users', user.uid, 'flashcards'),
      where('uid', '==', user.uid),
      limit(40)
    );

    const unsubHistory = onSnapshot(
      historyQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiHistoryEntry, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setHistory(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/ai_history`);
        } catch {}
      }
    );

    const unsubDecks = onSnapshot(
      decksQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FlashcardDeck, 'id'>) }));
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setDecks(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/flashcards`);
        } catch {}
      }
    );

    return () => {
      unsubHistory();
      unsubDecks();
    };
  }, [user]);

  const handleDeleteHistory = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'ai_history', id));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/ai_history/${id}`);
      } catch {}
    }
  };

  const handleDeleteDeck = async (id: string) => {
    if (!user) return;
    if (practiceDeck?.id === id) setPracticeDeck(null);
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'flashcards', id));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/flashcards/${id}`);
      } catch {}
    }
  };

  const handleMarkMastered = async () => {
    if (!user || !practiceDeck) return;
    const nextMastered = Math.min(practiceDeck.cards.length, practiceDeck.masteredCount + 1);
    try {
      await updateDoc(doc(db, 'users', user.uid, 'flashcards', practiceDeck.id), {
        masteredCount: nextMastered,
        updatedAt: serverTimestamp(),
      });
      setPracticeDeck({ ...practiceDeck, masteredCount: nextMastered });
      if (cardIdx < practiceDeck.cards.length - 1) {
        setCardIdx((i) => i + 1);
        setFlipped(false);
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/flashcards/${practiceDeck.id}`);
      } catch {}
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto glass-surface rounded-3xl p-8 sm:p-10 text-center space-y-5">
        <h1 className="text-2xl font-bold text-white">Your Personal Study Space</h1>
        <p className="text-sm text-slate-400 leading-relaxed">
          Sign in with Google to sync your saved AI conversations, flashcard practice decks, and study preferences privately across devices.
        </p>
        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={signingIn}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold cursor-pointer"
        >
          {signingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
          Continue with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* User Identity Card */}
      <section className="glass-surface rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Profile'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-blue-600/20 border border-blue-500/35 flex items-center justify-center text-xl font-bold text-blue-300 shrink-0">
              {(user.displayName || user.email || 'S').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-white truncate">
              {user.displayName || 'Student'}
            </h1>
            <p className="text-sm text-slate-400 truncate">{user.email}</p>
            <p className="text-xs text-slate-400 mt-1">
              {isAdmin ? 'Authorized Owner Admin' : 'Verified Student Account'} ·{' '}
              <span className="font-mono tabular-nums">
                {usageToday}/{platformConfig.dailyAiLimit} AI requests today
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={signOut}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => {
            setTab('flashcards');
            setPracticeDeck(null);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
            tab === 'flashcards'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Layers className="w-4 h-4" />
          Saved Flashcards ({decks.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
            tab === 'history'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <History className="w-4 h-4" />
          Saved AI History ({history.length})
        </button>
      </div>

      {/* Saved Flashcards & Practice Mode */}
      {tab === 'flashcards' && (
        <div className="space-y-6">
          {practiceDeck ? (
            <div className="glass-surface rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-white">{practiceDeck.title}</h2>
                  <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                    Card {cardIdx + 1} of {practiceDeck.cards.length} · Mastered {practiceDeck.masteredCount}/{practiceDeck.cards.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPracticeDeck(null)}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  Exit Practice Mode
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="w-full min-h-[240px] rounded-2xl bg-gradient-to-br from-[#0D1733] to-[#0A1125] border border-indigo-400/30 p-8 flex flex-col items-center justify-center text-center gap-4 cursor-pointer"
              >
                <span className="text-xs font-mono text-indigo-300">
                  {flipped ? 'ANSWER' : 'QUESTION'}
                </span>
                <p className="text-base sm:text-lg font-medium text-white max-w-2xl leading-relaxed">
                  {flipped
                    ? practiceDeck.cards[cardIdx]?.answer
                    : practiceDeck.cards[cardIdx]?.question}
                </p>
                <span className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5" />
                  Tap to flip
                </span>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={cardIdx === 0}
                  onClick={() => {
                    setCardIdx((i) => Math.max(0, i - 1));
                    setFlipped(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 disabled:opacity-40 text-xs font-medium text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>

                <button
                  type="button"
                  onClick={handleMarkMastered}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/35 text-xs font-medium text-emerald-200 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Mark Card Mastered
                </button>

                <button
                  type="button"
                  disabled={cardIdx >= practiceDeck.cards.length - 1}
                  onClick={() => {
                    setCardIdx((i) => Math.min(practiceDeck.cards.length - 1, i + 1));
                    setFlipped(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 disabled:opacity-40 text-xs font-medium text-white cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : decks.length === 0 ? (
            <div className="glass-surface rounded-2xl p-10 text-center space-y-4">
              <p className="text-base font-semibold text-white">No saved flashcard decks yet</p>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Generate study flashcards inside PandaSync AI and save them to build your personal revision library.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ai')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Open PandaSync AI
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {decks.map((deck) => (
                <div key={deck.id} className="glass-surface rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs text-indigo-300 font-mono tabular-nums">
                      {deck.cards.length} cards · {deck.masteredCount} mastered
                    </p>
                    <h3 className="text-base font-semibold text-white mt-1">{deck.title}</h3>
                    <p className="text-xs text-slate-400 mt-1">{deck.topic}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeDeck(deck);
                        setCardIdx(0);
                        setFlipped(false);
                      }}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      Start Practice Mode
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDeck(deck.id)}
                      aria-label="Delete flashcard deck"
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

      {/* Saved AI History */}
      {tab === 'history' && (
        <div className="space-y-4">
          {loading ? (
            <div className="glass-surface rounded-2xl p-8 text-center text-sm text-slate-400">
              Loading your private study history...
            </div>
          ) : history.length === 0 ? (
            <div className="glass-surface rounded-2xl p-10 text-center space-y-4">
              <p className="text-base font-semibold text-white">No saved AI sessions yet</p>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Click "Save Result" inside any PandaSync AI tool to keep notes, PDF summaries, exam answers, and conversations here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ai')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Launch PandaSync AI
              </button>
            </div>
          ) : (
            history.map((item) => {
              const expanded = expandedHistoryId === item.id;
              return (
                <article key={item.id} className="glass-surface rounded-2xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(expanded ? null : item.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-xs text-blue-400 capitalize">
                        {item.tool.replace('-', ' ')}
                        {item.resourceTitle ? ` · ${item.resourceTitle}` : ''}
                      </p>
                      <h3 className="text-base font-semibold text-white mt-0.5 truncate">
                        {item.title}
                      </h3>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(item.response);
                          setCopiedId(item.id);
                          setTimeout(() => setCopiedId(null), 1800);
                        }}
                        className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                        title="Copy answer"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHistory(item.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                        title="Delete saved entry"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="pt-3 border-t border-slate-800 panda-markdown text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.response}</ReactMarkdown>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
