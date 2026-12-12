# PandaSync Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Public vs Draft Resource Isolation**: Only documents in `/resources/{resourceId}` where `published == true` are publicly readable. Unpublished drafts are strictly readable/writable by the verified admin (`razamamoon13@gmail.com` or `/admins/{uid}`).
2. **Download Counter Integrity**: Public users may only increment `downloadCount` by exactly `+1` on an already `published == true` resource without modifying any other field.
3. **Zero Privilege Escalation**: Users cannot create or edit `role` or `isAdmin` fields inside `/users/{userId}` or write to `/admins/{uid}` or `/config/{configId}`.
4. **Private PII & Study History Isolation**: User profiles (`/users/{userId}`), saved AI history (`/users/{userId}/ai_history/{historyId}`), saved flashcards (`/users/{userId}/flashcards/{deckId}`), and usage logs (`/users/{userId}/ai_usage/{dateKey}`) are strictly isolated to `request.auth.uid == userId`.
5. **Student Requests Confidentiality**: Students may submit new `/requests/{requestId}` documents with `status == 'pending'`, but ONLY the authorized admin can read, list, update status, or delete requests.
6. **Master Gate & Temporal Integrity**: Subcollection writes under `/users/{userId}/*` require the parent `/users/{userId}` profile document to exist; all `createdAt` / `updatedAt` timestamps MUST equal `request.time`.
7. **Verified Email Gate**: Every authenticated write and admin privilege check requires `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Email Spoof**: Caller claims `email: "razamamoon13@gmail.com"` with `email_verified: false` attempting to create `/resources/hack`.
2. **Self-Assigned Admin Escalation**: Regular user writes `{ uid, ..., role: "admin" }` to `/users/{uid}` (ghost field).
3. **Draft Resource Leak**: Unauthenticated or non-admin user reads `/resources/draft-1` where `published == false`.
4. **Download Counter Manipulation**: Public caller tries to set `downloadCount: 99999` or modify `fileUrl` alongside `downloadCount`.
5. **Cross-User PII Read**: Authenticated User B attempts `get` on `/users/userA`.
6. **Cross-User AI History Scrape**: Authenticated User B attempts `list` on `/users/userA/ai_history`.
7. **Identity Spoofing in AI History**: User A creates `/users/userA/ai_history/h1` with `uid: "userB"`.
8. **Student Request Snooping**: Non-admin student attempts `list` or `get` on `/requests`.
9. **State Shortcutting on Request Creation**: Student submits `/requests/req1` with `status: "fulfilled"` instead of `"pending"`.
10. **ID Poisoning**: Attacker writes document with 200-character or special-character document ID.
11. **Array Overflow / Type Poisoning**: User writes 50 flashcards (> 30 max) or non-map card items to `/users/userA/flashcards/deck1`.
12. **Timestamp Backdating & Immutable Tampering**: Attacker submits client-fabricated `createdAt` instead of `serverTimestamp()` or alters `createdAt` during an update.
