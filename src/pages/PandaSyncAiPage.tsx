import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FileText,
  MessageSquareText,
  NotebookPen,
  ListChecks,
  Layers,
  GraduationCap,
  PenTool,
  HelpCircle,
  Zap,
  Languages,
  MessagesSquare,
  Sparkles,
  ArrowLeft,
  Copy,
  Check,
  BookmarkPlus,
  Loader2,
  LogIn,
  Upload,
  Send,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { addDoc, collection, doc, getDoc, setDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { usePageSeo } from '../lib/seo';
import {
  FIELD_LIMITS,
  formatGeminiModelLabel,
  formatSemesterLabel,
  type AiToolId,
  type FlashcardItem,
  type QuizPayload,
  type StudyResource,
} from '../types';

interface PandaSyncAiPageProps {
  resources: StudyResource[];
  preselectedResource?: StudyResource | null;
  onClearPreselectedResource?: () => void;
}

interface AiToolSpec {
  id: AiToolId;
  name: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
  supportsPdf: boolean;
  requiresPdf: boolean;
  isChat?: boolean;
}

const AI_TOOLS: AiToolSpec[] = [
  {
    id: 'pdf-summarizer',
    name: 'AI PDF Summarizer',
    shortDesc: 'Generate short or detailed revision-friendly summaries highlighting key concepts from study PDFs.',
    icon: FileText,
    supportsPdf: true,
    requiresPdf: true,
  },
  {
    id: 'chat-pdf',
    name: 'Chat With PDF',
    shortDesc: 'Ask questions grounded directly in a selected PDF with page references and honest source checks.',
    icon: MessageSquareText,
    supportsPdf: true,
    requiresPdf: true,
    isChat: true,
  },
  {
    id: 'notes-maker',
    name: 'AI Notes Maker',
    shortDesc: 'Create organized academic notes from any topic with clear headings, definitions, and examples.',
    icon: NotebookPen,
    supportsPdf: false,
    requiresPdf: false,
  },
  {
    id: 'quiz-generator',
    name: 'AI Quiz Generator',
    shortDesc: 'Build MCQ, True/False, and Short-Answer practice quizzes with answer keys and explanations.',
    icon: ListChecks,
    supportsPdf: true,
    requiresPdf: false,
  },
  {
    id: 'flashcards',
    name: 'AI Flashcard Generator',
    shortDesc: 'Generate question-answer flashcards with an interactive flip-card practice mode and deck saving.',
    icon: Layers,
    supportsPdf: true,
    requiresPdf: false,
  },
  {
    id: 'study-tutor',
    name: 'AI Study Tutor',
    shortDesc: 'Understand difficult university concepts step by step in English or Hinglish with examples.',
    icon: GraduationCap,
    supportsPdf: false,
    requiresPdf: false,
  },
  {
    id: 'answer-writer',
    name: 'AI Answer Writer',
    shortDesc: 'Generate structured university exam answers formatted for 5-mark, 10-mark, and 15-mark questions.',
    icon: PenTool,
    supportsPdf: false,
    requiresPdf: false,
  },
  {
    id: 'important-questions',
    name: 'AI Important Questions',
    shortDesc: 'Identify high-priority practice questions from selected notes or syllabus topics.',
    icon: HelpCircle,
    supportsPdf: true,
    requiresPdf: false,
  },
  {
    id: 'revision-mode',
    name: 'AI Revision Mode',
    shortDesc: 'Generate rapid last-minute revision sheets highlighting definitions and core takeaways.',
    icon: Zap,
    supportsPdf: true,
    requiresPdf: false,
  },
  {
    id: 'translator',
    name: 'AI Translator',
    shortDesc: 'Simplify dense English into Easy English or Hinglish while preserving technical terminology.',
    icon: Languages,
    supportsPdf: false,
    requiresPdf: false,
  },
  {
    id: 'doubt-solver',
    name: 'AI Doubt Solver',
    shortDesc: 'Ask academic doubts and follow-up questions with clear step-by-step explanations.',
    icon: MessagesSquare,
    supportsPdf: false,
    requiresPdf: false,
    isChat: true,
  },
];

export function PandaSyncAiPage({
  resources,
  preselectedResource,
  onClearPreselectedResource,
}: PandaSyncAiPageProps) {
  const {
    user,
    profile,
    isAdmin,
    platformConfig,
    usageToday,
    geminiConfigured,
    signingIn,
    signInWithGoogle,
    getIdToken,
    setUsageToday,
  } = useAuth();

  const [activeTool, setActiveTool] = useState<AiToolSpec | null>(null);
  const [prompt, setPrompt] = useState('');
  const [selectedResourceId, setSelectedResourceId] = useState('');
  const [uploadedPdf, setUploadedPdf] = useState<File | null>(null);

  // Tool-specific options
  const [summaryMode, setSummaryMode] = useState<'short' | 'detailed'>('detailed');
  const [language, setLanguage] = useState<'english' | 'hinglish'>(
    profile?.preferredLanguage || 'english'
  );
  const [marks, setMarks] = useState<5 | 10 | 15>(10);
  const [questionCount, setQuestionCount] = useState<number>(6);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [cardCount, setCardCount] = useState<number>(8);
  const [translateTarget, setTranslateTarget] = useState<'easy-english' | 'hinglish'>('hinglish');

  // Execution & outputs
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputText, setOutputText] = useState('');
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'model'; text: string }>>([]);
  const [quizData, setQuizData] = useState<QuizPayload | null>(null);
  const [revealedQuizAnswers, setRevealedQuizAnswers] = useState<Record<number, boolean>>({});
  const [flashcards, setFlashcards] = useState<{ title: string; cards: FlashcardItem[] } | null>(null);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  usePageSeo({
    title: activeTool ? `${activeTool.name} – PandaSync AI` : 'PandaSync AI – Gemini Study Studio',
    description:
      'Use 11 Google Gemini powered academic tools including AI PDF Summarizer, Chat With PDF, Notes Maker, Quiz Generator, Flashcards, and Exam Answer Writer.',
    path: '/ai',
  });

  // Handle preselected PDF opened from Study Library
  useEffect(() => {
    if (preselectedResource) {
      setSelectedResourceId(preselectedResource.id);
      const summarizer = AI_TOOLS.find((t) => t.id === 'pdf-summarizer') || null;
      setActiveTool(summarizer);
      onClearPreselectedResource?.();
    }
  }, [preselectedResource, onClearPreselectedResource]);

  useEffect(() => {
    if (profile?.preferredLanguage) {
      setLanguage(profile.preferredLanguage);
    }
  }, [profile?.preferredLanguage]);

  const selectTool = (tool: AiToolSpec) => {
    setActiveTool(tool);
    setError(null);
    setOutputText('');
    setChatMessages([]);
    setQuizData(null);
    setRevealedQuizAnswers({});
    setFlashcards(null);
    setCardIndex(0);
    setCardFlipped(false);
    setSavedNotice(null);
  };

  const selectedResource = resources.find((r) => r.id === selectedResourceId) || null;

  const syncUsageToFirestore = async () => {
    if (!user || !user.emailVerified) return;
    const dateKey = new Date().toISOString().slice(0, 10);
    const usageRef = doc(db, 'users', user.uid, 'ai_usage', dateKey);
    try {
      const snap = await getDoc(usageRef);
      if (snap.exists()) {
        await updateDoc(usageRef, {
          count: increment(1),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(usageRef, {
          uid: user.uid,
          dateKey,
          count: 1,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Server remains authoritative for daily rate limit enforcement
    }
  };

  const handleRunAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTool || running || !user) return;

    setError(null);
    setSavedNotice(null);

    if (activeTool.requiresPdf && !selectedResource && !uploadedPdf) {
      setError('Please select a published PDF from the library or upload a PDF file first.');
      return;
    }

    const trimmedPrompt = prompt.trim();
    if (
      !trimmedPrompt &&
      activeTool.id !== 'pdf-summarizer' &&
      activeTool.id !== 'important-questions' &&
      activeTool.id !== 'revision-mode'
    ) {
      setError('Please enter your question, topic, or study text.');
      return;
    }

    setRunning(true);
    try {
      const token = await getIdToken();
      if (!token) {
        setError('Please sign in with Google to use PandaSync AI.');
        setRunning(false);
        return;
      }

      const options = {
        mode: summaryMode,
        language,
        marks,
        questionCount,
        difficulty,
        cardCount,
        targetMode: translateTarget,
      };

      let response: Response;
      if (uploadedPdf) {
        const formData = new FormData();
        formData.append('tool', activeTool.id);
        formData.append('prompt', trimmedPrompt);
        formData.append('options', JSON.stringify(options));
        if (activeTool.isChat && chatMessages.length > 0) {
          formData.append('history', JSON.stringify(chatMessages));
        }
        formData.append('pdfFile', uploadedPdf);

        response = await fetch('/api/ai/run', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
      } else {
        response = await fetch('/api/ai/run', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            tool: activeTool.id,
            prompt: trimmedPrompt,
            storagePath: selectedResource?.storagePath || '',
            options,
            history: activeTool.isChat ? chatMessages : [],
          }),
        });
      }

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Could not complete your AI request. Please try again.');
        if (typeof data.usageToday === 'number') {
          setUsageToday(data.usageToday);
        }
        return;
      }

      if (typeof data.usageToday === 'number') {
        setUsageToday(data.usageToday);
      }
      syncUsageToFirestore();

      if (activeTool.id === 'quiz-generator' && data.structured?.questions) {
        setQuizData(data.structured as QuizPayload);
        setRevealedQuizAnswers({});
        setOutputText(data.text || '');
      } else if (activeTool.id === 'flashcards' && data.structured?.cards) {
        const cards = (data.structured.cards as FlashcardItem[]).slice(0, FIELD_LIMITS.FLASHCARD_MAX_CARDS);
        setFlashcards({
          title: String(data.structured.deckTitle || trimmedPrompt || selectedResource?.title || 'Study Flashcards'),
          cards,
        });
        setCardIndex(0);
        setCardFlipped(false);
        setOutputText(data.text || '');
      } else if (activeTool.isChat) {
        setChatMessages((prev) => [
          ...prev,
          { role: 'user', text: trimmedPrompt },
          { role: 'model', text: String(data.text || '') },
        ]);
        setOutputText(String(data.text || ''));
        setPrompt('');
      } else {
        setOutputText(String(data.text || ''));
      }
    } catch {
      setError('Network error while connecting to PandaSync AI. Please check your connection and try again.');
    } finally {
      setRunning(false);
    }
  };

  const handleCopyOutput = () => {
    const textToCopy = activeTool?.isChat
      ? chatMessages.map((m) => `${m.role === 'user' ? 'Q' : 'PandaSync AI'}: ${m.text}`).join('\n\n')
      : quizData
      ? quizData.questions
          .map(
            (q, i) =>
              `${i + 1}. ${q.question}\n${q.options ? q.options.join('\n') + '\n' : ''}Answer: ${q.correctAnswer}\nExplanation: ${q.explanation}`
          )
          .join('\n\n')
      : flashcards
      ? flashcards.cards.map((c, i) => `Card ${i + 1}\nQ: ${c.question}\nA: ${c.answer}`).join('\n\n')
      : outputText;

    if (!textToCopy) return;
    navigator.clipboard?.writeText(textToCopy).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleSaveResult = async () => {
    if (!user || !activeTool || saving) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);

    try {
      if (activeTool.id === 'flashcards' && flashcards && flashcards.cards.length > 0) {
        const cleanCards = flashcards.cards.slice(0, FIELD_LIMITS.FLASHCARD_MAX_CARDS).map((c) => ({
          question: String(c.question || '').trim().slice(0, 500) || 'Question',
          answer: String(c.answer || '').trim().slice(0, 1500) || 'Answer',
        }));

        await addDoc(collection(db, 'users', user.uid, 'flashcards'), {
          uid: user.uid,
          title: flashcards.title.trim().slice(0, FIELD_LIMITS.AI_TITLE_MAX) || 'Study Deck',
          topic: (prompt.trim() || selectedResource?.subject || flashcards.title)
            .slice(0, FIELD_LIMITS.AI_TITLE_MAX),
          cards: cleanCards,
          masteredCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSavedNotice('Flashcard deck saved to My Profile for practice mode.');
      } else {
        const combinedResponse = activeTool.isChat
          ? chatMessages
              .map((m) => `**${m.role === 'user' ? 'Question' : 'PandaSync AI'}:**\n${m.text}`)
              .join('\n\n---\n\n')
          : quizData
          ? quizData.questions
              .map(
                (q, i) =>
                  `### ${i + 1}. ${q.question}\n${q.options ? q.options.map((o) => `- ${o}`).join('\n') + '\n\n' : ''}**Answer:** ${q.correctAnswer}\n\n*Explanation:* ${q.explanation}`
              )
              .join('\n\n')
          : outputText;

        if (!combinedResponse.trim()) {
          setSaving(false);
          return;
        }

        const firstPrompt = activeTool.isChat
          ? chatMessages.find((m) => m.role === 'user')?.text || activeTool.name
          : prompt.trim() || selectedResource?.title || activeTool.name;

        await addDoc(collection(db, 'users', user.uid, 'ai_history'), {
          uid: user.uid,
          tool: activeTool.id,
          title: `${activeTool.name}: ${firstPrompt}`.slice(0, FIELD_LIMITS.AI_TITLE_MAX),
          prompt: firstPrompt.slice(0, FIELD_LIMITS.AI_PROMPT_MAX),
          response: combinedResponse.slice(0, FIELD_LIMITS.AI_RESPONSE_MAX),
          resourceId: selectedResource?.id || '',
          resourceTitle: (selectedResource?.title || uploadedPdf?.name || '').slice(0, 160),
          createdAt: serverTimestamp(),
        });
        setSavedNotice('Saved to your private AI Study History in My Profile.');
      }
    } catch (err) {
      setError('Could not save this result right now. Please try again.');
      try {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/ai_history`);
      } catch {
        // Logged structurally
      }
    } finally {
      setSaving(false);
    }
  };

  const remainingQuota = Math.max(0, platformConfig.dailyAiLimit - usageToday);

  return (
    <div className="space-y-8">
      {/* Studio Banner */}
      <section className="relative rounded-3xl overflow-hidden border border-indigo-500/25 p-6 sm:p-8 lg:p-10 bg-[#0A1128]">
        <img
          src="/src/assets/images/pandasync_ai_workspace_1797050463050.jpg"
          alt="PandaSync AI prism studio"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070D20]/96 via-[#09112A]/88 to-[#0B1536]/75" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium text-indigo-300 flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              PandaSync AI · Powered by Google Gemini
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white">
              Your Dedicated AI Study Studio
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Eleven focused academic tools designed for real university preparation — grounded in your study PDFs, structured for exams, and saved privately to your account.
            </p>
          </div>

          {user && (
            <div className="glass-surface rounded-2xl px-4 py-3 text-xs space-y-1 shrink-0">
              <div className="flex items-center justify-between gap-6">
                <span className="text-slate-400">Daily AI Quota</span>
                <span className="font-mono tabular-nums text-white font-semibold">
                  {isAdmin ? 'Admin Priority' : `${usageToday} / ${platformConfig.dailyAiLimit} used`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-6">
                <span className="text-slate-400">Active Model</span>
                <span className="font-mono text-indigo-300">
                  {formatGeminiModelLabel(platformConfig.geminiModel)}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Configuration Notice if server GEMINI_API_KEY is missing */}
      {!geminiConfigured && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3 text-sm text-amber-200">
          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-amber-100">Gemini API Key Required on Server</p>
            <p className="text-xs text-amber-200/80 mt-0.5">
              PandaSync keeps all API keys strictly on the backend. Configure <code className="font-mono">GEMINI_API_KEY</code> in your server environment or AI Studio Secrets panel to enable live AI responses.
            </p>
          </div>
        </div>
      )}

      {/* Auth Gate for Personalized AI Usage */}
      {!user ? (
        <section className="glass-surface rounded-3xl p-8 sm:p-10 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/35 flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6 text-indigo-300" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="text-xl font-semibold text-white">Sign in with Google to use PandaSync AI</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Public notes and PYQs in the Study Library never require login. Signing in with Google unlocks all 11 Gemini AI tools, protects fair daily study limits ({platformConfig.dailyAiLimit} requests/day), and saves your flashcards and study history privately.
            </p>
          </div>
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={signingIn}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-sm font-semibold transition-all cursor-pointer"
          >
            {signingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            Continue with Google
          </button>

          {/* Preview Grid of Available Tools */}
          <div className="pt-8 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-left">
            {AI_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <div key={tool.id} className="ai-glow-card rounded-2xl p-4 opacity-90">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-indigo-300" />
                    </div>
                    <h3 className="text-sm font-semibold text-white">{tool.name}</h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{tool.shortDesc}</p>
                </div>
              );
            })}
          </div>
        </section>
      ) : !activeTool ? (
        /* 11 AI Tool Cards Dashboard */
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-white">Choose an AI Study Tool</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {!isAdmin && `${remainingQuota} of ${platformConfig.dailyAiLimit} daily study requests remaining today.`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {AI_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <div
                  key={tool.id}
                  className="ai-glow-card rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/25 border border-indigo-400/30 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-blue-300" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-white">{tool.name}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed mt-1.5">
                        {tool.shortDesc}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => selectTool(tool)}
                    className="w-full py-2.5 px-4 rounded-xl bg-blue-600/20 hover:bg-blue-600 text-blue-200 hover:text-white border border-blue-500/35 text-xs font-semibold transition-all cursor-pointer"
                  >
                    Start Tool
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        /* Active AI Tool Workspace */
        <section className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              All 11 AI Tools
            </button>
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              {isAdmin ? 'Admin Access' : `${remainingQuota} requests left today`}
            </div>
          </div>

          <div className="glass-surface rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
                <activeTool.icon className="w-5 h-5 text-indigo-300" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">{activeTool.name}</h2>
                <p className="text-sm text-slate-400 mt-0.5">{activeTool.shortDesc}</p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {savedNotice && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{savedNotice}</span>
              </div>
            )}

            <form onSubmit={handleRunAi} className="space-y-5">
              {/* Optional or Required PDF Source Picker */}
              {activeTool.supportsPdf && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">
                      Select Study Library PDF {activeTool.requiresPdf ? '*' : '(Optional)'}
                    </label>
                    <select
                      value={selectedResourceId}
                      onChange={(e) => {
                        setSelectedResourceId(e.target.value);
                        if (e.target.value) setUploadedPdf(null);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#070D1F] border border-slate-800 focus:border-indigo-500 focus:outline-none text-sm text-white cursor-pointer"
                    >
                      <option value="">
                        {resources.length > 0 ? '-- Choose a library PDF --' : '-- No library PDFs uploaded yet --'}
                      </option>
                      {resources.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title} ({r.subject} · {formatSemesterLabel(r.semester)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">
                      Or Upload Your Own PDF (Max 15 MB)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          setUploadedPdf(f);
                          if (f) setSelectedResourceId('');
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#070D1F] hover:bg-slate-900 border border-slate-800 text-sm text-slate-300 truncate cursor-pointer"
                      >
                        <Upload className="w-4 h-4 text-blue-400 shrink-0" />
                        <span className="truncate">
                          {uploadedPdf ? uploadedPdf.name : 'Choose PDF file...'}
                        </span>
                      </button>
                      {uploadedPdf && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedPdf(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="px-3 py-2.5 rounded-xl bg-slate-800 text-xs text-slate-300 hover:text-white cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Contextual Controls per Tool */}
              <div className="flex flex-wrap items-center gap-4">
                {activeTool.id === 'pdf-summarizer' && (
                  <div className="flex items-center gap-1.5 bg-[#070D1F] p-1 rounded-xl border border-slate-800">
                    {(['short', 'detailed'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSummaryMode(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          summaryMode === m
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {m === 'short' ? 'Short Summary' : 'Detailed Summary'}
                      </button>
                    ))}
                  </div>
                )}

                {(['notes-maker', 'study-tutor', 'answer-writer', 'revision-mode', 'doubt-solver'] as AiToolId[]).includes(
                  activeTool.id
                ) && (
                  <div className="flex items-center gap-1.5 bg-[#070D1F] p-1 rounded-xl border border-slate-800">
                    {(['english', 'hinglish'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLanguage(lang)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          language === lang
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {lang === 'english' ? 'English' : 'Hinglish'}
                      </button>
                    ))}
                  </div>
                )}

                {activeTool.id === 'answer-writer' && (
                  <div className="flex items-center gap-1.5 bg-[#070D1F] p-1 rounded-xl border border-slate-800">
                    {([5, 10, 15] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMarks(m)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium font-mono tabular-nums transition-colors cursor-pointer ${
                          marks === m ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {m} Marks
                      </button>
                    ))}
                  </div>
                )}

                {activeTool.id === 'quiz-generator' && (
                  <>
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <label htmlFor="quiz-count">Questions:</label>
                      <select
                        id="quiz-count"
                        value={questionCount}
                        onChange={(e) => setQuestionCount(Number(e.target.value))}
                        className="px-2.5 py-1.5 rounded-lg bg-[#070D1F] border border-slate-800 text-white font-mono cursor-pointer"
                      >
                        {[4, 6, 8, 10, 12, 15].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1.5 bg-[#070D1F] p-1 rounded-xl border border-slate-800">
                      {(['easy', 'medium', 'hard'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDifficulty(d)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                            difficulty === d ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {activeTool.id === 'flashcards' && (
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <label htmlFor="card-count">Flashcards:</label>
                    <select
                      id="card-count"
                      value={cardCount}
                      onChange={(e) => setCardCount(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-lg bg-[#070D1F] border border-slate-800 text-white font-mono cursor-pointer"
                    >
                      {[6, 8, 10, 12, 15, 20].map((n) => (
                        <option key={n} value={n}>
                          {n} cards
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {activeTool.id === 'translator' && (
                  <div className="flex items-center gap-1.5 bg-[#070D1F] p-1 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setTranslateTarget('easy-english')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        translateTarget === 'easy-english'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Simplify to Easy English
                    </button>
                    <button
                      type="button"
                      onClick={() => setTranslateTarget('hinglish')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        translateTarget === 'hinglish'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Translate to Hinglish
                    </button>
                  </div>
                )}
              </div>

              {/* Chat History Transcript (for Chat With PDF & Doubt Solver) */}
              {activeTool.isChat && chatMessages.length > 0 && (
                <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                  {chatMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`rounded-2xl p-4 ${
                        msg.role === 'user'
                          ? 'bg-blue-600/18 border border-blue-500/30 ml-6 sm:ml-14'
                          : 'bg-[#070D1F] border border-slate-800 mr-2 sm:mr-10'
                      }`}
                    >
                      <p className="text-[11px] font-medium text-slate-400 mb-1.5">
                        {msg.role === 'user' ? 'You' : 'PandaSync AI'}
                      </p>
                      <div className="panda-markdown text-sm">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Prompt Textarea */}
              <div className="space-y-2">
                <label htmlFor="ai-prompt" className="block text-xs font-medium text-slate-300">
                  {activeTool.id === 'pdf-summarizer'
                    ? 'Focus instructions (optional — leave blank for full summary)'
                    : activeTool.id === 'chat-pdf'
                    ? 'Ask a question about the selected PDF'
                    : activeTool.id === 'translator'
                    ? 'Paste difficult academic text or concept to simplify/translate'
                    : activeTool.id === 'answer-writer'
                    ? 'Enter your exam question'
                    : activeTool.id === 'doubt-solver'
                    ? 'Ask your academic doubt or follow-up question'
                    : 'Enter topic, syllabus unit, or study prompt'}
                </label>
                <textarea
                  id="ai-prompt"
                  rows={activeTool.isChat ? 3 : 4}
                  maxLength={FIELD_LIMITS.AI_PROMPT_MAX}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    activeTool.id === 'answer-writer'
                      ? 'e.g., Explain normalization in DBMS up to BCNF with suitable examples.'
                      : activeTool.id === 'chat-pdf'
                      ? 'e.g., What are the main differences between paging and segmentation mentioned in this PDF?'
                      : activeTool.id === 'notes-maker'
                      ? 'e.g., Deadlock Detection and Recovery in Operating Systems'
                      : 'Type your academic topic, question, or syllabus notes here...'
                  }
                  className="w-full px-4 py-3 rounded-2xl bg-[#070D1F] border border-slate-800 focus:border-indigo-500 focus:outline-none text-sm text-white placeholder:text-slate-500 resize-y"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  {activeTool.id === 'important-questions'
                    ? 'Practice questions are generated for study revision and are never guaranteed in exams.'
                    : 'Requests are processed securely on the server with per-user daily limits.'}
                </p>
                <button
                  type="submit"
                  disabled={running}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-60 text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {running ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      {activeTool.isChat && chatMessages.length > 0 ? 'Send Follow-Up' : 'Generate'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Interactive Quiz Output */}
          {activeTool.id === 'quiz-generator' && quizData && (
            <div className="glass-surface rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <h3 className="text-lg font-bold text-white">{quizData.quizTitle}</h3>
                  <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                    {quizData.questions.length} questions · {difficulty} difficulty
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyOutput}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveResult}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                    Save Quiz
                  </button>
                </div>
              </div>

              <div className="space-y-5">
                {quizData.questions.map((q, idx) => {
                  const revealed = Boolean(revealedQuizAnswers[idx]);
                  return (
                    <div key={idx} className="rounded-2xl bg-[#070D1F] border border-slate-800/90 p-5 space-y-3">
                      <p className="text-xs text-blue-400 font-mono uppercase">
                        Question {idx + 1} · {q.type.replace('_', ' ')}
                      </p>
                      <p className="text-sm sm:text-base font-medium text-white">{q.question}</p>
                      {q.options && q.options.length > 0 && (
                        <ul className="space-y-1.5 text-sm text-slate-300 pt-1">
                          {q.options.map((opt, oi) => (
                            <li key={oi} className="px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800/80">
                              {opt}
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedQuizAnswers((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="text-xs font-medium text-indigo-300 hover:text-indigo-200 cursor-pointer"
                        >
                          {revealed ? 'Hide Answer & Explanation' : 'Reveal Answer & Explanation'}
                        </button>
                        {revealed && (
                          <div className="mt-3 pt-3 border-t border-slate-800 text-sm space-y-1.5">
                            <p className="text-emerald-300 font-medium">Answer: {q.correctAnswer}</p>
                            <p className="text-slate-400 text-xs leading-relaxed">{q.explanation}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Interactive Flashcards Flip-Card Practice Output */}
          {activeTool.id === 'flashcards' && flashcards && flashcards.cards.length > 0 && (
            <div className="glass-surface rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div>
                  <h3 className="text-lg font-bold text-white">{flashcards.title}</h3>
                  <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                    Card {cardIndex + 1} of {flashcards.cards.length} · Click card to flip
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyOutput}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveResult}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                    Save Flashcards
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCardFlipped((f) => !f)}
                className="w-full min-h-[240px] rounded-2xl bg-gradient-to-br from-[#0D1733] to-[#0A1125] border border-indigo-400/30 p-8 flex flex-col items-center justify-center text-center gap-4 hover:border-blue-400/50 transition-all cursor-pointer"
              >
                <span className="text-xs font-mono text-indigo-300">
                  {cardFlipped ? 'ANSWER' : 'QUESTION'}
                </span>
                <p className="text-base sm:text-lg font-medium text-white max-w-2xl leading-relaxed">
                  {cardFlipped
                    ? flashcards.cards[cardIndex].answer
                    : flashcards.cards[cardIndex].question}
                </p>
                <span className="text-xs text-slate-500 inline-flex items-center gap-1.5 pt-2">
                  <RotateCw className="w-3.5 h-3.5" />
                  Tap to flip
                </span>
              </button>

              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={cardIndex === 0}
                  onClick={() => {
                    setCardIndex((i) => Math.max(0, i - 1));
                    setCardFlipped(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {cardIndex + 1} / {flashcards.cards.length}
                </span>
                <button
                  type="button"
                  disabled={cardIndex >= flashcards.cards.length - 1}
                  onClick={() => {
                    setCardIndex((i) => Math.min(flashcards.cards.length - 1, i + 1));
                    setCardFlipped(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-white cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Markdown Output Card (All other tools & Save bar for Chat) */}
          {!quizData && !flashcards && (outputText || chatMessages.length > 0) && (
            <div className="glass-surface rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <h3 className="text-base font-semibold text-white">
                  {activeTool.isChat ? 'Conversation Actions' : 'Generated Result'}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyOutput}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Answer'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveResult}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                    Save Result
                  </button>
                </div>
              </div>

              {!activeTool.isChat && (
                <div className="panda-markdown text-sm">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{outputText}</ReactMarkdown>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
