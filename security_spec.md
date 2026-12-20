# Security Specification — Castindo Football Academy Firestore Rules

## 1. Data Invariants
1. **Verified Authentication Required**: Every database read/write (except global safety net deny) requires `request.auth != null` and for all writes `request.auth.token.email_verified == true`.
2. **Zero Self-Assigned Privileges**: A user registering themselves in `/users/{uid}` CANNOT assign themselves `role: 'admin'`, `role: 'head_coach'`, or `role: 'assistant_coach'`. Self-registration only permits `role: 'parent'`. Coach applicants store `requestedRole` with `status: 'pending'` until approved by an Administrator, who writes `/staff/{uid}` and updates `/users/{uid}`.
3. **Immutable Ownership & Temporal Integrity**: `createdAt`, `id`, and ownership fields (`parentId`, `guardianIds`) cannot be reassigned by parents after creation. Self-registration by parents only creates `pending` entries in `/playerRegistrations` without creating active `/players` or altering `linkedPlayerIds` directly.
4. **PII & Team Isolation**: User emails/phones (`/users/{uid}`) and athlete guardian contact details (`/players/{playerId}`) are readable only by owning guardians (`isGuardianOf`) or verified academy staff (`isStaffForTeam`). Coaches (`head_coach`, `assistant_coach`) are strictly scoped to their `assignedTeamId` unless assigned `'all'`. `promotionReviews` and coaching deletes are restricted to `head_coach` (of that team) and `admin`.
5. **Bounded Types & Strict Keys**: Every collection validates all allowed keys with `keys().hasOnly(...)` / `keys().hasAll(...)` on create and `affectedKeys().hasOnly(...)` on update, plus string length bounds and `isValidId()` regex (`^[a-zA-Z0-9_\-]+$`) on every document ID.
6. **Publish Gating for Parents**: Evaluations, motor test results, and LTAD goals default to internal draft (`publishedToParents: false`). Parents/guardians (`isGuardianOf`) can only read records belonging to their linked children when `publishedToParents == true`.
7. **Append-Only Audit Logs**: `/parentAuditLogs/{logId}` documents cannot be updated or deleted once created.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous client attempts `getDoc(doc(db, 'players', 'CFA-2026-001'))`.
2. **Self-Assigned Admin on Signup**: New user attempts `setDoc(doc(db, 'users', myUid), { id: myUid, role: 'admin', status: 'approved', ... })`.
3. **Self-Elevation Update**: Existing parent attempts `updateDoc(doc(db, 'users', myUid), { role: 'head_coach' })`.
4. **Shadow Ghost Field Injection**: Parent creates player with extra field `{ ..., isVerifiedAdmin: true }` not in allowed keys.
5. **Email Spoofing Without Verification**: Token with `email: 'sukriwil04@gmail.com'` and `email_verified: false` attempts admin write.
6. **Cross-Parent PII Read**: Parent A attempts `getDoc(doc(db, 'players', childOfParentB))`.
7. **Cross-Parent Profile Edit**: Parent A attempts `updateDoc(doc(db, 'players', childOfParentB), { nickname: 'Hacked' })`.
8. **Parent Protected Identity Bypass**: Parent A updates `fullName` or `teamId` directly on `/players/{playerId}` instead of submitting `/childIdentityChangeRequests`.
9. **Parent Self-Approving Registration**: Parent creates or updates `/playerRegistrations/{regId}` setting `status: 'approved'` directly without staff role.
10. **ID Poisoning**: Attacker writes document with 1,500-character ID or path traversal characters (`../admin`).
11. **Value Poisoning**: Attacker writes 500KB string into `nickname` or invalid numeric type into `numericValue`.
12. **Audit Log Tampering**: User or staff attempts `updateDoc` or `deleteDoc` on `/parentAuditLogs/{logId}`.
