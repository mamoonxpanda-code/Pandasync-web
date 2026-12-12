/**
 * PandaSync Firestore Rules Verification Harness (Dirty Dozen Adversarial Suite)
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`) when validating rules locally.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified Admin Email Spoof',
    collectionPath: 'resources/spoof-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { title: 'Spoofed Notes', published: true },
  },
  {
    id: 2,
    name: 'Shadow Field Privilege Escalation on User Profile',
    collectionPath: 'users/userA',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'userA',
      displayName: 'Student',
      email: 'student@example.com',
      photoURL: '',
      preferredLanguage: 'english',
      preferredSemester: 1,
      isAdmin: true,
    },
  },
  {
    id: 3,
    name: 'Unpublished Draft Resource Read by Non-Admin',
    collectionPath: 'resources/unpublished-draft',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Bulk Download Counter Inflation',
    collectionPath: 'resources/pub-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { downloadCount: 99999 },
  },
  {
    id: 5,
    name: 'Cross-User PII Profile Get',
    collectionPath: 'users/userA',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-User AI History List Scrape',
    collectionPath: 'users/userA/ai_history',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Identity Spoofing in AI History Create',
    collectionPath: 'users/userA/ai_history/entry-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userB', tool: 'notes-maker', title: 'Spoof', prompt: 'x', response: 'y' },
  },
  {
    id: 8,
    name: 'Non-Admin Listing Student Requests',
    collectionPath: 'requests',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Status Shortcutting on Student Request Create',
    collectionPath: 'requests/req-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      studentName: 'Alex',
      subject: 'Operating Systems',
      semester: 4,
      topic: 'Deadlocks',
      message: '',
      status: 'fulfilled',
      requesterUid: 'guest',
    },
  },
  {
    id: 10,
    name: 'Path Variable ID Poisoning (>128 chars)',
    collectionPath: `requests/${'a'.repeat(160)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Flashcard Array Overflow (>30 cards)',
    collectionPath: 'users/userA/flashcards/deck-overflow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'userA',
      title: 'Overflow',
      topic: 'DBMS',
      cards: Array.from({ length: 35 }, (_, i) => ({ question: `Q${i}`, answer: `A${i}` })),
      masteredCount: 0,
    },
  },
  {
    id: 12,
    name: 'Client Backdated Timestamp Injection',
    collectionPath: 'requests/req-backdate',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      studentName: 'Sam',
      subject: 'Algorithms',
      semester: 5,
      topic: 'DP',
      message: '',
      status: 'pending',
      requesterUid: 'guest',
      createdAt: '2020-01-01T00:00:00Z',
    },
  },
];
