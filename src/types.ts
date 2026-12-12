import type { Timestamp } from 'firebase/firestore';

export type ResourceCategory =
  | 'notes'
  | 'pyqs'
  | 'practical-files'
  | 'assignments'
  | 'study-materials'
  | 'important-questions';

export interface CategoryMeta {
  id: ResourceCategory;
  label: string;
  shortLabel: string;
  description: string;
}

export const RESOURCE_CATEGORIES: CategoryMeta[] = [
  {
    id: 'notes',
    label: 'Notes',
    shortLabel: 'Notes',
    description: 'Unit-wise lecture notes, structured derivations, and concise study guides.',
  },
  {
    id: 'pyqs',
    label: 'Previous Year Question Papers',
    shortLabel: 'PYQs',
    description: 'University exam question papers organized by semester and subject.',
  },
  {
    id: 'practical-files',
    label: 'Practical Files',
    shortLabel: 'Practical Files',
    description: 'Lab manuals, verified experiment records, and viva preparation files.',
  },
  {
    id: 'assignments',
    label: 'Assignments',
    shortLabel: 'Assignments',
    description: 'Solved problem sets, tutorial sheets, and coursework references.',
  },
  {
    id: 'study-materials',
    label: 'Study Materials',
    shortLabel: 'Study Materials',
    description: 'Reference handbooks, formula sheets, and curated textbook chapters.',
  },
  {
    id: 'important-questions',
    label: 'Important Questions',
    shortLabel: 'Important Questions',
    description: 'High-priority topic questions curated for exam preparation.',
  },
];

export const CATEGORY_MAP: Record<ResourceCategory, CategoryMeta> = RESOURCE_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ResourceCategory, CategoryMeta>
);

export const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export function formatSemesterLabel(sem: number): string {
  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = sem % 100;
  return `${sem}${suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]} Semester`;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return 'PDF';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function createSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'resource'}-${suffix}`;
}

// Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  RESOURCE_TITLE_MIN: 2,
  RESOURCE_TITLE_MAX: 160,
  RESOURCE_SUBJECT_MIN: 2,
  RESOURCE_SUBJECT_MAX: 100,
  RESOURCE_DESC_MAX: 1200,
  REQUEST_NAME_MAX: 80,
  REQUEST_SUBJECT_MIN: 2,
  REQUEST_SUBJECT_MAX: 120,
  REQUEST_TOPIC_MIN: 3,
  REQUEST_TOPIC_MAX: 200,
  REQUEST_MESSAGE_MAX: 1000,
  AI_TITLE_MAX: 160,
  AI_PROMPT_MAX: 4000,
  AI_RESPONSE_MAX: 40000,
  FLASHCARD_MAX_CARDS: 30,
} as const;

export interface StudyResource {
  id: string;
  title: string;
  slug: string;
  subject: string;
  semester: number;
  category: ResourceCategory;
  description: string;
  fileName: string;
  fileSize: number;
  fileUrl: string;
  storagePath: string;
  published: boolean;
  downloadCount: number;
  uploadedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface NoteRequest {
  id: string;
  studentName: string;
  subject: string;
  semester: number;
  topic: string;
  message: string;
  status: 'pending' | 'fulfilled' | 'dismissed';
  requesterUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type GeminiModelSetting = 'auto' | 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export interface PlatformConfig {
  dailyAiLimit: number;
  geminiModel: GeminiModelSetting;
  aiEnabled: boolean;
  sitePrivateMode: boolean;
  updatedAt?: Timestamp | null;
}

export function formatGeminiModelLabel(model: string): string {
  if (model === 'auto') return 'Auto (Gemini 4 Flash + Flash Lite)';
  if (model === 'gemini-4-hydrogen') return 'Gemini 4 Flash (gemini-4-hydrogen)';
  if (model === 'gemini-3.5-flash-lite') return 'Gemini Flash Lite (gemini-3.5-flash-lite)';
  return model;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  preferredLanguage: 'english' | 'hinglish';
  preferredSemester: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AiToolId =
  | 'pdf-summarizer'
  | 'chat-pdf'
  | 'notes-maker'
  | 'quiz-generator'
  | 'flashcards'
  | 'study-tutor'
  | 'answer-writer'
  | 'important-questions'
  | 'revision-mode'
  | 'translator'
  | 'doubt-solver';

export interface AiHistoryEntry {
  id: string;
  uid: string;
  tool: AiToolId;
  title: string;
  prompt: string;
  response: string;
  resourceId: string;
  resourceTitle: string;
  createdAt: Timestamp | null;
}

export interface FlashcardItem {
  question: string;
  answer: string;
}

export interface FlashcardDeck {
  id: string;
  uid: string;
  title: string;
  topic: string;
  cards: FlashcardItem[];
  masteredCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface QuizQuestion {
  type: 'mcq' | 'true_false' | 'short_answer' | string;
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface QuizPayload {
  quizTitle: string;
  questions: QuizQuestion[];
}

export type AppRoute =
  | 'home'
  | 'library'
  | 'pyqs'
  | 'practical-files'
  | 'study-materials'
  | 'request-notes'
  | 'ai'
  | 'profile'
  | 'admin'
  | 'settings'
  | 'privacy'
  | 'terms'
  | 'resource-detail';

export const OWNER_PROFILE = {
  name: 'Mamoon Raza',
  instagramHandle: '@sheikh_mamoon18',
  instagramUrl: 'https://www.instagram.com/sheikh_mamoon18/',
  authorizedEmail: 'razamamoon13@gmail.com',
  tagline: 'Your Smart Learning Universe.',
  bio: 'Creator of PandaSync — building an open, structured academic library and AI study companion so university students everywhere can access organized notes, previous year papers, and smart revision tools without friction.',
} as const;
