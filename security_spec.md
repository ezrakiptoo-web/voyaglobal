# Security Specification — VoyaGlobal Firestore Rules

## 1. Data Invariants
1. **Owner-Isolated Profiles & Subcollections**: A user's `users/{userId}` document and subcollections (`bookings`, `transactions`, `activities`, `private`) can only be read or written by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **PII & 2FA Secret Isolation**: `email`, `totpSecret`, `mpesaPhone`, and `paypalEmail` are stored strictly in `users/{userId}/private/{docId}`, never in public documents.
3. **Zero Client-Assigned Roles**: `users/{userId}` contains no `role` or `isAdmin` field. Admin privileges are verified strictly via `request.auth.token.email == 'jacobsembele@gmail.com' && request.auth.token.email_verified == true`.
4. **Immutable Ledgers**: Financial transactions (`transactions`, `mpesa_withdrawals`, `paypal_payouts`) and `createdAt` / `userId` / `payerUid` fields cannot be altered after creation.
5. **Admin-Only Settlement**: Only the verified admin can read all `admin_commissions`, mark commissions as `settled`, or create/read `mpesa_withdrawals` and `paypal_payouts`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` are strictly enforced against `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated read on `/users/u1`**: `auth = null` -> Denied by `isSignedIn()`.
2. **Unverified email write on `/users/u1`**: `auth.token.email_verified = false` -> Denied by `isVerifiedUser()`.
3. **Cross-user profile read/write on `/users/u2` as `u1`**: Denied by `isOwner('u2')`.
4. **Ghost field injection (`isAdmin: true`) on `/users/u1` create/update**: Denied by `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
5. **Negative wallet balance (`walletBalanceUsd: -500`) on `/users/u1`**: Denied by `data.walletBalanceUsd >= 0`.
6. **Fake timestamp (`createdAt: 2020-01-01`) on booking create**: Denied by `data.createdAt == request.time`.
7. **Oversized ID poisoning (`id: 'a'.repeat(500)`)**: Denied by `isValidId()` (`size() <= 128` + regex).
8. **Cross-user booking spoofing (`userId: 'victim'`) under `/users/u1/bookings/b1`**: Denied by `data.userId == userId`.
9. **Terminal status tampering on completed booking (`status: 'completed'` -> `'cancelled'`)**: Denied by terminal state lock.
10. **Non-admin reading all `admin_commissions` via `list` without `where('payerUid', '==', uid)`**: Denied by `isAdmin() || resource.data.payerUid == request.auth.uid`.
11. **Non-admin creating `mpesa_withdrawals` payout**: Denied by `isAdmin()`.
12. **Admin email spoof without `email_verified: true`**: Denied by `request.auth.token.email_verified == true`.
