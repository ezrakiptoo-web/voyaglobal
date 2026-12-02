import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  Award,
  BedDouble,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  Compass,
  Crown,
  FileCheck2,
  Film,
  Gift,
  HeartHandshake,
  History,
  Home,
  Lock,
  Map,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Plane,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TicketCheck,
  UserCircle2,
  Users,
  Clock,
  Globe2,
  Repeat2,
  Wallet,
  Wifi,
} from 'lucide-react';
import { SUPPORTED_CURRENCIES, getCountryConfig } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type { AppTab, FeatureSwitchesState, SupportedCurrencyCode, UserRoleMode } from '../types';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface NavSubItem {
  id: AppTab;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  badge?: number;
}

interface NavGroup {
  id: 'discover' | 'plan_ai' | 'community_passport' | 'finance' | 'partner';
  label: string;
  icon: ComponentType<{ className?: string }>;
  items: NavSubItem[];
}

interface TopNavBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  isAdmin: boolean;
  unreadMessagesCount: number;
  travelDocsCount: number;
  bookingsCount?: number;
  onOpenBookingsModal?: () => void;
  roleMode?: UserRoleMode;
  featureSwitches?: FeatureSwitchesState;
  onChangeRoleMode?: (role: UserRoleMode) => void;
  onOpenRescue: () => void;
  labels: {
    explore: string;
    search: string;
    hotels: string;
    flights: string;
    maps: string;
    destination: string;
    vault: string;
    fieldkit: string;
    covered: string;
    history: string;
    messages: string;
    community: string;
    business: string;
    wallet: string;
    mpesaPay: string;
    plans: string;
    admin: string;
    ctaRescue: string;
  };
}

export function TopNavBar({
  activeTab,
  onSelectTab,
  isAdmin,
  unreadMessagesCount,
  travelDocsCount,
  bookingsCount = 0,
  onOpenBookingsModal,
  roleMode = 'tourist',
  featureSwitches,
  onChangeRoleMode,
  onOpenRescue,
  labels,
}: TopNavBarProps) {
  const { userCurrency, setUserCurrency } = useGlobalPreferences();
  const [openGroupId, setOpenGroupId] = useState<NavGroup['id'] | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const hoverCloseTimer = useRef<number | null>(null);

  const groups = useMemo<NavGroup[]>(() => {
    const list: NavGroup[] = [
      {
        id: 'discover',
        label: 'Home & Explore',
        icon: Home,
        items: [
          {
            id: 'home',
            label: 'Home Dashboard',
            description: 'Hero search, weather, hidden gems & quiz',
            icon: Home,
          },
          {
            id: 'explore',
            label: labels.explore,
            description: 'World map, stays, tours & car hire',
            icon: Compass,
          },
          {
            id: 'global_discover',
            label: 'Where to Go & Multi-Country',
            description: 'AI destination scout, multi-border planner & festivals',
            icon: Globe2,
          },
          {
            id: 'replays',
            label: 'Voya Replays',
            description: 'Copy real receipt-verified trips globally',
            icon: Repeat2,
          },
          {
            id: 'videos',
            label: 'Video Panel & Ads',
            description: 'Reels-style travel videos & sponsored ad slots',
            icon: Film,
          },
          {
            id: 'search',
            label: labels.search,
            description: 'Search attractions & places',
            icon: Search,
          },
          {
            id: 'hotels',
            label: labels.hotels,
            description: 'Hotels & insider perks',
            icon: BedDouble,
          },
          {
            id: 'flights',
            label: labels.flights,
            description: 'Flights & private aviation',
            icon: Plane,
          },
          ...(featureSwitches?.localExperiences !== false
            ? [
                {
                  id: 'experiences' as const,
                  label: 'Hosts & Bucket List',
                  description: 'Local dinners, skills, sunsets & 100-item lists',
                  icon: Sparkles,
                },
              ]
            : []),
        ],
      },
      {
        id: 'plan_ai',
        label: 'AI Guide & Trips',
        icon: Sparkles,
        items: [
          {
            id: 'aiguide',
            label: 'AI Guide Studio',
            description: 'Sentence trip builder, grounded chat & recap reel',
            icon: Sparkles,
          },
          ...(featureSwitches?.liveTripTracker !== false
            ? [
                {
                  id: 'live_trip' as const,
                  label: 'Live Trip & Compass',
                  description: 'Real-time GPS tracker, World Time & Live Re-planner',
                  icon: Navigation,
                },
              ]
            : []),
          ...(featureSwitches?.dangerZoneAlerts !== false
            ? [
                {
                  id: 'safety_alerts' as const,
                  label: 'Safety Alerts',
                  description: 'Danger zones, advisories & hazard reporting',
                  icon: ShieldAlert,
                },
              ]
            : []),
          {
            id: 'maps',
            label: labels.maps,
            description: 'Interactive GPS & offline map packs',
            icon: MapPin,
          },
          {
            id: 'layover',
            label: 'Layover Mode',
            description: '2–24h airport exit plans, countdown & delay guard',
            icon: Clock,
          },
          {
            id: 'mytrips',
            label: 'My Trips & Plans',
            description: 'Smart itinerary, checklist & saved trips',
            icon: CalendarClock,
          },
          {
            id: 'destination',
            label: labels.destination,
            description: 'Culture, advisories & etiquette',
            icon: BookOpen,
          },
          {
            id: 'fieldkit',
            label: labels.fieldkit,
            description: 'Wi-Fi, eSIM, Audio Tours & Alerts',
            icon: Wifi,
          },
          {
            id: 'vault',
            label: labels.vault,
            description: 'Travel documents & offline passes',
            icon: FileCheck2,
            badge: travelDocsCount > 0 ? travelDocsCount : undefined,
          },
        ],
      },
      {
        id: 'community_passport',
        label: 'Passport & Community',
        icon: Users,
        items: [
          {
            id: 'passport',
            label: 'Digital Passport',
            description: 'Stamps, mystery challenge & 360° tours',
            icon: Award,
          },
          {
            id: 'community',
            label: labels.community,
            description: 'Travel buddies, meetups & lounge',
            icon: Users,
          },
          ...(featureSwitches?.creatorDiaries !== false
            ? [
                {
                  id: 'creators' as const,
                  label: 'Creators & Impact',
                  description: 'Diaries, guides leaderboard, ID discounts & Community Fund',
                  icon: Sparkles,
                },
              ]
            : []),
          ...(featureSwitches?.inAppCalls !== false
            ? [
                {
                  id: 'calls' as const,
                  label: 'In-App Calls',
                  description: 'Zero-airtime VoIP audio, video & group calls',
                  icon: Phone,
                },
              ]
            : []),
          {
            id: 'messages',
            label: labels.messages,
            description: 'Host & driver chats',
            icon: MessageSquare,
            badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
          },
          {
            id: 'history',
            label: labels.history,
            description: 'Visited journal & photo memories',
            icon: History,
          },
        ],
      },
      {
        id: 'finance',
        label: 'Rewards & Wallet',
        icon: Wallet,
        items: [
          {
            id: 'rewards',
            label: 'Rewards & Offers',
            description: 'Points, souvenirs & eco perks',
            icon: Gift,
          },
          {
            id: 'covered',
            label: labels.covered,
            description: 'Visas, airports, wildlife & marketplace',
            icon: Map,
          },
          {
            id: 'wallet',
            label: labels.wallet,
            description: 'Balance, savings, FX & group splits',
            icon: Wallet,
          },
          ...(featureSwitches?.familyWalletHub !== false
            ? [
                {
                  id: 'family' as const,
                  label: 'Family Group & Wallet',
                  description: 'Family Head approvals, goals & safety map',
                  icon: HeartHandshake,
                },
              ]
            : []),
          {
            id: 'mpesa_pay',
            label: labels.mpesaPay,
            description: 'PayBill, Till & instant send',
            icon: Smartphone,
          },
          {
            id: 'plans',
            label: labels.plans,
            description: 'Memberships & passes',
            icon: Crown,
          },
        ],
      },
      {
        id: 'partner',
        label: isAdmin ? 'Profile & Admin' : 'Profile & Partners',
        icon: UserCircle2,
        items: [
          {
            id: 'profile',
            label: 'Traveler Profile',
            description: 'Bucket list, alerts, PIN & accessibility',
            icon: UserCircle2,
          },
          {
            id: 'privacy',
            label: 'Privacy & Data Center',
            description: 'Consent disclosure, JSON export & delete controls',
            icon: Lock,
          },
          {
            id: 'business',
            label: labels.business,
            description: 'Partner portal & listings',
            icon: Building2,
          },
          ...(isAdmin
            ? [
                {
                  id: 'admin' as const,
                  label: labels.admin,
                  description: 'Revenue, verification & M-Pesa payouts',
                  icon: ShieldCheck,
                },
              ]
            : []),
        ],
      },
    ];
    return list;
  }, [featureSwitches, isAdmin, labels, travelDocsCount, unreadMessagesCount]);

  const activeGroup = useMemo(
    () =>
      groups.find((g) => g.items.some((item) => item.id === activeTab)) ||
      groups[0],
    [activeTab, groups]
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenGroupId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const clearHoverTimer = () => {
    if (hoverCloseTimer.current !== null) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
  };

  const handleGroupEnter = (groupId: NavGroup['id'], hasMultiple: boolean) => {
    clearHoverTimer();
    if (hasMultiple) {
      setOpenGroupId(groupId);
    } else {
      setOpenGroupId(null);
    }
  };

  const handleGroupLeave = () => {
    clearHoverTimer();
    hoverCloseTimer.current = window.setTimeout(() => {
      setOpenGroupId(null);
    }, 150);
  };

  const handleGroupClick = (group: NavGroup) => {
    if (group.items.length === 1) {
      onSelectTab(group.items[0].id);
      setOpenGroupId(null);
      return;
    }
    setOpenGroupId((prev) => (prev === group.id ? null : group.id));
  };

  const handlePickSubTab = (tab: AppTab) => {
    onSelectTab(tab);
    setOpenGroupId(null);
  };

  return (
    <>
      <header className="w-full border-b border-slate-200/80 dark:border-teal-500/20 bg-white/95 dark:bg-[#0B1D3A]/95 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              onSelectTab('home');
              setOpenGroupId(null);
            }}
            className="cursor-pointer shrink-0"
          >
            <BrandLogo />
          </button>

          <nav
            ref={navRef}
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-5 text-[13px] font-medium"
          >
            {groups.map((group) => {
              const isGroupActive = activeGroup.id === group.id;
              const isOpen = openGroupId === group.id;
              const hasMultiple = group.items.length > 1;
              const groupBadge =
                group.id === 'community_passport' && unreadMessagesCount > 0
                  ? unreadMessagesCount
                  : undefined;

              return (
                <div
                  key={group.id}
                  className="relative"
                  onMouseEnter={() => handleGroupEnter(group.id, hasMultiple)}
                  onMouseLeave={handleGroupLeave}
                >
                  <button
                    type="button"
                    aria-expanded={hasMultiple ? isOpen : undefined}
                    onClick={() => handleGroupClick(group)}
                    className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                      isGroupActive
                        ? 'border-[#0D9488] text-[#0D9488] dark:text-teal-300 font-semibold'
                        : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-[#0B1D3A] dark:hover:text-teal-200'
                    }`}
                  >
                    <span>{group.label}</span>
                    {groupBadge !== undefined && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#EA580C] text-white text-[10px] font-bold leading-none tabular-nums">
                        {groupBadge}
                      </span>
                    )}
                    {hasMultiple && (
                      <ChevronDown
                        className={`w-3.5 h-3.5 opacity-70 transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </button>

                  {hasMultiple && isOpen && (
                    <div
                      role="menu"
                      aria-label={`${group.label} navigation menu`}
                      className="absolute left-0 top-full pt-1 z-50"
                    >
                      <div className="w-64 rounded-xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] shadow-xl p-1.5 space-y-0.5">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const isSelected = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitem"
                              onClick={() => handlePickSubTab(item.id)}
                              className={`w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-teal-50 dark:bg-teal-950/60 text-[#0D9488] dark:text-teal-300'
                                  : 'text-[#0B1D3A] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#102A52]'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <Icon
                                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                                    isSelected
                                      ? 'text-[#0D9488] dark:text-teal-300'
                                      : 'text-slate-400 dark:text-slate-400'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold leading-tight truncate">
                                    {item.label}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                    {item.description}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {item.badge !== undefined && item.badge > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#EA580C] text-white text-[10px] font-bold leading-none tabular-nums">
                                    {item.badge}
                                  </span>
                                )}
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-[#0D9488] dark:text-teal-300" />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {onChangeRoleMode && (
              <div className="hidden xl:inline-flex items-center rounded-lg border border-slate-200 dark:border-teal-500/25 p-0.5 bg-slate-50 dark:bg-[#061021] text-[11px] shrink-0">
                {(
                  [
                    { id: 'tourist' as const, label: 'Tourist' },
                    { id: 'partner' as const, label: 'Partner' },
                    ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin' }] : []),
                  ]
                ).map((role) => (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => onChangeRoleMode(role.id)}
                    className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      roleMode === role.id
                        ? 'bg-[#0D9488] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1D3A] dark:hover:text-white'
                    }`}
                  >
                    {role.label}
                  </button>
                ))}
              </div>
            )}

            {onOpenBookingsModal && (
              <button
                type="button"
                onClick={onOpenBookingsModal}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#061021] hover:border-[#0D9488] text-xs font-semibold text-[#0B1D3A] dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <TicketCheck className="w-3.5 h-3.5 text-[#0D9488] dark:text-teal-300" />
                <span>Bookings ({bookingsCount})</span>
              </button>
            )}

            <select
              value={userCurrency}
              onChange={(e) => setUserCurrency(e.target.value as SupportedCurrencyCode)}
              aria-label="Global Display Currency"
              className="hidden sm:inline-block px-2 py-1.5 rounded-lg border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#061021] text-xs font-mono font-bold text-[#0B1D3A] dark:text-slate-100 cursor-pointer"
            >
              {SUPPORTED_CURRENCIES.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.code} ({cur.symbol})
                </option>
              ))}
            </select>

            <div className="hidden md:flex shrink-0">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={onOpenRescue}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{labels.ctaRescue}</span>
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Top Category Bar */}
        <div className="lg:hidden border-t border-slate-100 dark:border-teal-500/15 px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto">
          {groups.map((group) => {
            const isGroupActive = activeGroup.id === group.id;
            const groupBadge =
              group.id === 'community_passport' && unreadMessagesCount > 0
                ? unreadMessagesCount
                : undefined;

            return (
              <button
                key={group.id}
                type="button"
                onClick={() => {
                  if (!isGroupActive) {
                    onSelectTab(group.items[0].id);
                  }
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                  isGroupActive
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#102A52]'
                }`}
              >
                <span>{group.label}</span>
                {groupBadge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none tabular-nums ${
                      isGroupActive
                        ? 'bg-white text-[#0D9488]'
                        : 'bg-[#EA580C] text-white'
                    }`}
                  >
                    {groupBadge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Active Section Sibling Strip */}
      <div className="border-b border-slate-200/70 dark:border-teal-500/15 bg-slate-50/90 dark:bg-[#061021]/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pr-2 border-r border-slate-200 dark:border-slate-700">
            {activeGroup.label}
          </span>
          <div className="flex items-center gap-1.5">
            {activeGroup.items.map((item) => {
              const Icon = item.icon;
              const isSelected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-white dark:bg-[#0B1D3A] border border-teal-400/60 text-[#0D9488] dark:text-teal-300 font-semibold shadow-2xs'
                      : 'border border-transparent text-slate-600 dark:text-slate-300 hover:text-[#0B1D3A] dark:hover:text-white hover:bg-white/70 dark:hover:bg-[#102A52]/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#EA580C] text-white text-[10px] font-bold leading-none tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
