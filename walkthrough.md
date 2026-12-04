# Security Summary

**Reviewed Files**: 36
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Weak ID & Token Generation | `server.ts`, `src/App.tsx`, `src/utils/totp.ts`, `src/utils/webauthn.ts`, `src/config/commissionConfig.ts`, `src/modules/inAppCalls/InAppCallsHub.tsx` | Multiple | Receipt codes, verification tokens, call room codes, device IDs, and TOTP secret generation used predictable `Math.random()` calls or fallbacks. | Medium | Fixed | Replaced all ID, voucher, room, device, and verification token generators with `crypto.randomUUID()`, `crypto.randomBytes()`, `crypto.randomInt()`, and `crypto.getRandomValues()`. |
| Unsafe URL & Deep-Link Protocols | `src/utils/securityValidation.ts`, `src/components/BusinessPortal.tsx`, `src/components/PublicTripShareView.tsx`, `src/components/DocumentVault.tsx`, `src/components/RescueSosModal.tsx`, `src/components/Security2faModal.tsx` | Multiple | Dynamic website links, AI citations, official visa portals, telephone numbers, SMS links, and OTP enrollment links lacked consistent protocol enforcement. | High | Fixed | Added centralized `sanitizeHttpUrl`, `isValidSafeWebsiteUrl`, `sanitizeTelHref`, `sanitizeSmsHref`, `sanitizeMailtoHref`, and `sanitizeOtpAuthHref` helpers rejecting `javascript:`, `data:`, and malformed schemes. |
| Unvalidated Query Parameters & Request Payloads | `src/utils/securityValidation.ts`, `src/utils/shareLink.ts`, `src/App.tsx`, `src/components/PublicBagTagFoundView.tsx`, `server.ts` | Multiple | URL tokens (`tripShare`, `investorView`, `bagTag`, `invite`, `ref`, `callRoom`, `city`, `desk`), shared trip JSON bundles, and core payment/bag-tag API bodies lacked strict schema validation. | Medium | Fixed | Enforced Zod schema validation (`parseValidatedQueryParams`, `SharedTripBundleSchema`, `BagTagFinderMessageSchema`, and server `parseBodyWithSchema` schemas) returning HTTP 400 on invalid API inputs. |
| Plain-Text Sensitive Data in `localStorage` | `src/utils/offlineWithdrawals.ts`, `src/utils/offlineCache.ts`, `src/modules/travelVault/vaultCryptoService.ts`, `src/components/DocumentVault.tsx`, `src/components/RescueSosModal.tsx`, `src/components/OfflineEmergencyCard.tsx` | Multiple | Offline wallet phone/email settings, queued withdrawals, travel documents, medical notes, and emergency contact details were cached unencrypted in `localStorage`. | High | Fixed | Masked saved email/phone hints, moved transient emergency/withdrawal state to `sessionStorage` with legacy `localStorage` scrubbing, and routed offline Travel Document snapshots through Web Crypto AES-GCM encryption. |
| Verbose Error & Account Logging | `src/firebase.ts`, `src/components/ErrorBoundary.tsx`, `server.ts` | Multiple | Error handlers logged full Firebase user email metadata or complete server error objects to console output. | Medium | Fixed | Stripped `authInfo` email fields from Firestore client error logs, restricted ErrorBoundary console output to development mode (`message` only), and sanitized server `console.error` calls with `formatSafeServerError`. |
| Production Source Maps Exposed | `vite.config.ts` | 12 | Production builds did not explicitly disable source maps, allowing full client TypeScript source reconstruction in `dist/assets`. | Low | Fixed | Configured `build: { sourcemap: false }` in `vite.config.ts` and verified zero `.map` files in `dist/assets`. |
| Host Header Injection in Base URL Helper | `server.ts` | 834 | `resolveBaseUrl` concatenated raw `x-forwarded-host` / `host` headers into generated sitemap XML and payment redirect URLs. | Medium | Fixed | Validated `x-forwarded-proto` (`http` or `https`) and strictly matched hostnames against `/^[a-z0-9.-]+(:\d{1,5})?$/i` before building URLs. |
| Relaxed TypeScript Compiler Checks | `tsconfig.json` | 15 | `"strict": true` was disabled, hiding potential null/undefined dereferences across components and API handlers. | Low | Fixed | Enabled `"strict": true`, `"noFallthroughCasesInSwitch": true`, and `"forceConsistentCasingInFileNames": true` and verified zero errors via `tsc --noEmit`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Raw HTML Injection | `src/`, `server.ts` | Confirmed zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, or `document.write` across the entire application; downloadable offline cards escape text via `escapeHtml`. |
| Server-Side Secrets & Firebase Auth | `server.ts` | Private keys (`GEMINI_API_KEY`, Daraja, PayPal) remain server-only in `process.env`; privileged endpoints verify Firebase ID tokens and Admin/Owner claims server-side (`requireAdminAuth`, `requireScopedHelperOrOwner`). |
| HTTP Security Headers | `server.ts` | Disabled `X-Powered-By` and added `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` on responses while preserving preview framing compatibility. |
| Spreadsheet Export Dependency | `src/components/EarningsDashboard.tsx` | `xlsx` is used solely for outbound client file exports (`XLSX.writeFile`) and never parses untrusted spreadsheets (`XLSX.read` is never called). |

---

## PoC Verification

### 1. Unsafe Protocol Rejection on Dynamic Links & Business Website URLs

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Link Protocol Handling |
| Impact | High |
| Affected File | `src/utils/securityValidation.ts:41`, `src/components/BusinessPortal.tsx:532` |
| Test Scenario | `javascript:alert(document.cookie)` submitted in a partner website URL field or citation link |

#### How It Was Fixed
Added Zod string validation and strict `URL` protocol parsing in `sanitizeHttpUrl` and `isValidSafeWebsiteUrl`, rejecting any URL whose scheme is not `http:` or `https:` or that contains ASCII control characters.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `javascript:alert(document.cookie)` is submitted in `BusinessPortal.tsx` | Enters `handleSaveBusiness` at `src/components/BusinessPortal.tsx:532` |
| 2 | `isValidSafeWebsiteUrl` delegates to `sanitizeHttpUrl(trimmed, '')` | Reaches `url.protocol` check at `src/utils/securityValidation.ts:49` |
| 3 | `url.protocol` is `'javascript:'` (not `'https:'` or `'http:'`) | Returns empty string, triggers inline validation error, and blocks submission (**Handled Safely**) |

#### Conclusion
**Fix Verified** - Non-HTTP(S) link protocols are rejected at form submission and neutralized to `'#'` in anchor tags.

---

### 2. Strict Zod Rejection of Malformed API Requests

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing API Request Body Schema Validation |
| Impact | Medium |
| Affected File | `server.ts:162`, `server.ts:6162`, `server.ts:12134` |
| Test Scenario | `POST /api/wallet/withdraw` with `{"channel":"mpesa","destination":"ab","amountUsd":-5}` and `POST /api/bag-tag/invalidtoken123/message` with `{"body":""}` |

#### How It Was Fixed
Added centralized Zod request validation (`parseBodyWithSchema`) to reject negative numbers, empty strings, invalid channels, and oversized fields before reaching payout dispatch or store persistence.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malformed JSON arrives at `POST /api/wallet/withdraw` (`server.ts:6162`) | Reaches `parseBodyWithSchema(WalletWithdrawBodySchema, req.body, res)` |
| 2 | `WalletWithdrawBodySchema.safeParse` checks `destination.min(3)` and `amountUsd.gt(0)` | Fails validation with `"Valid payout destination is required."` |
| 3 | Handler returns `res.status(400).json({ error })` immediately | Live HTTP request returned `400` without touching payout logic (**Handled Safely**) |

#### Conclusion
**Fix Verified** - Malformed payloads on hardened endpoints fail early with HTTP `400` and clear validation messages.

---

### 3. Plain-Text PII Scrubbing & AES-GCM Offline Vault Encryption

#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive Traveler Data in Browser `localStorage` |
| Impact | High |
| Affected File | `src/modules/travelVault/vaultCryptoService.ts:24`, `src/components/DocumentVault.tsx:42`, `src/utils/offlineWithdrawals.ts:42` |
| Test Scenario | Reading traveler documents, blood group/allergy notes, or M-Pesa/PayPal accounts from `localStorage` |

#### How It Was Fixed
Removed plain-text writes of traveler documents, medical info, ICE contacts, and withdrawal destinations from `localStorage`, scrubbed legacy keys on load, masked email/phone hints, and stored offline Travel Documents strictly as Web Crypto AES-GCM ciphertext.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Traveler saves an offline document snapshot in `DocumentVault.tsx` | Calls `encryptOfflineVaultSnapshot(userId, docs)` (`vaultCryptoService.ts:139`) |
| 2 | `window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)` encrypts JSON | Only `{ iv, cipher, updatedAtMs }` is stored under `vg_vault_enc_v1_<uid>` |
| 3 | Legacy plain-text `vg_doc_vault_v1_<uid>` key is actively deleted on read | Zero plain-text documents, phone numbers, or medical details persist in `localStorage` (**Handled Safely**) |

#### Conclusion
**Fix Verified** - Sensitive offline traveler records are encrypted via AES-GCM or scoped cleanly to masked/session storage.
