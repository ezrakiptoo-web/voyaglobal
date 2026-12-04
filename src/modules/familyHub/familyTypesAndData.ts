import type {
  FamilyMemberRecord,
  FamilyWalletTransaction,
} from '../../types';

export interface FamilySharedPlanItem {
  id: string;
  title: string;
  cityId: string;
  dateIso: string;
  addedBy: string;
  estimatedUsd: number;
  votedBy: string[];
  booked: boolean;
}

export interface FamilyChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAtMs: number;
  isSos?: boolean;
}

export interface FamilyPhotoMemory {
  id: string;
  caption: string;
  city: string;
  authorName: string;
  imageUrl: string;
  createdAtMs: number;
}

export interface FamilyGroupState {
  groupId: string;
  groupName: string;
  inviteCode: string;
  inviteLink: string;
  acceptedWalletRules: boolean;
  roundUpBookings: boolean;
  goalTitle: string;
  goalTargetUsd: number;
  sharedWalletBalanceUsd: number;
  familyPoints: number;
  members: FamilyMemberRecord[];
  transactions: FamilyWalletTransaction[];
  sharedPlans: FamilySharedPlanItem[];
  chatMessages: FamilyChatMessage[];
  photoAlbum: FamilyPhotoMemory[];
  pendingHeadTransferTargetId?: string | null;
}

export const FAMILY_CONTRIBUTION_RULES_PLAIN = [
  '1. Your personal Navia Wallet is completely separate and is never touched without your action.',
  '2. Deposits into the Shared Family Wallet are voluntary; every adult can view all deposits and approvals.',
  '3. Only one Family Head oversees pooled funds, sets daily member spend limits, and approves child/over-limit bookings with PIN or biometric check.',
  '4. Large external withdrawals trigger a mandatory cooling-off review notice to all adult members.',
  '5. If you leave the Family Group, any unspent voluntary balance you contributed is returned to your personal wallet once confirmed by the Family Head (or applied to an agreed upcoming trip if you choose).',
];

export function buildInitialFamilyState(
  currentUserUid: string,
  currentUserName: string,
  cityId: string
): FamilyGroupState {
  const now = Date.now();
  return {
    groupId: `fam-${currentUserUid.slice(0, 8)}`,
    groupName: `${currentUserName.split(' ')[0] || 'Navia'} Family Circle`,
    inviteCode: 'NAVIA-FAM-2027',
    inviteLink: `${typeof window !== 'undefined' ? window.location.origin : 'https://naviaglobal.app'}/?familyInvite=NAVIA-FAM-2027`,
    acceptedWalletRules: false,
    roundUpBookings: true,
    goalTitle: 'Family Safari & Coast Retreat 2027',
    goalTargetUsd: 2400,
    sharedWalletBalanceUsd: 1180,
    familyPoints: 1840,
    pendingHeadTransferTargetId: null,
    members: [
      {
        id: currentUserUid,
        name: currentUserName || 'Account Owner',
        username: `@${(currentUserName || 'traveler').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14)}`,
        phone: '+254 712 000 101',
        role: 'head',
        dailySpendLimitUsd: 500,
        shareLocation: false,
        adultLockedLocation: false,
        batteryPct: 89,
        lastLocationUpdateMs: now - 120000,
        safeCheckInAtMs: now - 3600000,
      },
      {
        id: 'fam-adult-1',
        name: 'Grace Wanjiku',
        username: '@gracew',
        phone: '+254 722 334 910',
        role: 'adult',
        dailySpendLimitUsd: 250,
        shareLocation: true,
        adultLockedLocation: false,
        lastCoords: { lat: -1.2921, lng: 36.8219 },
        batteryPct: 76,
        lastLocationUpdateMs: now - 240000,
        safeCheckInAtMs: now - 1800000,
      },
      {
        id: 'fam-child-1',
        name: 'Leo M.',
        username: '@leojr',
        phone: 'Supervised Child Account',
        role: 'child',
        dailySpendLimitUsd: 35,
        shareLocation: true,
        adultLockedLocation: true,
        lastCoords: { lat: -1.2985, lng: 36.7912 },
        batteryPct: 62,
        lastLocationUpdateMs: now - 180000,
        safeCheckInAtMs: now - 900000,
      },
    ],
    transactions: [
      {
        id: 'ftx-1',
        kind: 'deposit',
        actorId: currentUserUid,
        actorName: currentUserName || 'Account Owner',
        description: 'Monthly Safari Goal Contribution',
        amountUsd: 780,
        status: 'completed',
        createdAtMs: now - 86400000 * 5,
      },
      {
        id: 'ftx-2',
        kind: 'deposit',
        actorId: 'fam-adult-1',
        actorName: 'Grace Wanjiku',
        description: 'Voluntary Top-up to Family Pool',
        amountUsd: 400,
        status: 'completed',
        createdAtMs: now - 86400000 * 2,
      },
      {
        id: 'ftx-3',
        kind: 'booking_spend',
        actorId: 'fam-child-1',
        actorName: 'Leo M.',
        description: 'Giraffe Centre Entry Pass (Child Spend Request)',
        amountUsd: 24,
        status: 'pending_approval',
        createdAtMs: now - 1800000,
      },
    ],
    sharedPlans: [
      {
        id: 'fplan-1',
        title: 'Nairobi National Park Dawn Game Drive',
        cityId: cityId || 'nairobi',
        dateIso: new Date(Date.now() + 86400000 * 6).toISOString().slice(0, 10),
        addedBy: 'Grace Wanjiku',
        estimatedUsd: 165,
        votedBy: [currentUserUid, 'fam-adult-1'],
        booked: false,
      },
      {
        id: 'fplan-2',
        title: 'Bomas Cultural Evening & Family Dinner',
        cityId: cityId || 'nairobi',
        dateIso: new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10),
        addedBy: currentUserName || 'Account Owner',
        estimatedUsd: 110,
        votedBy: [currentUserUid, 'fam-adult-1', 'fam-child-1'],
        booked: false,
      },
    ],
    chatMessages: [
      {
        id: 'fchat-1',
        senderId: 'fam-adult-1',
        senderName: 'Grace Wanjiku',
        text: 'Added the Saturday park safari to our shared planner — remember sunscreen & binoculars!',
        createdAtMs: now - 4200000,
      },
    ],
    photoAlbum: [
      {
        id: 'fpic-1',
        caption: 'Golden hour lookout on day 1',
        city: 'Nairobi',
        authorName: 'Grace Wanjiku',
        imageUrl: 'https://images.unsplash.com/photo-1516426122078-c23e76319801?auto=format&fit=crop&w=800&q=75',
        createdAtMs: now - 86400000 * 3,
      },
    ],
  };
}

export function loadFamilyGroupState(
  uid: string,
  displayName: string,
  cityId: string
): FamilyGroupState {
  if (typeof window === 'undefined') {
    return buildInitialFamilyState(uid, displayName, cityId);
  }
  try {
    const raw = localStorage.getItem(`vg_family_group_v1_${uid}`);
    if (!raw) return buildInitialFamilyState(uid, displayName, cityId);
    const parsed = JSON.parse(raw) as Partial<FamilyGroupState>;
    const fallback = buildInitialFamilyState(uid, displayName, cityId);
    return {
      ...fallback,
      ...parsed,
      members: Array.isArray(parsed.members) && parsed.members.length > 0 ? parsed.members : fallback.members,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : fallback.transactions,
      sharedPlans: Array.isArray(parsed.sharedPlans) ? parsed.sharedPlans : fallback.sharedPlans,
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : fallback.chatMessages,
      photoAlbum: Array.isArray(parsed.photoAlbum) ? parsed.photoAlbum : fallback.photoAlbum,
    };
  } catch {
    return buildInitialFamilyState(uid, displayName, cityId);
  }
}

export function saveFamilyGroupState(uid: string, state: FamilyGroupState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`vg_family_group_v1_${uid}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
