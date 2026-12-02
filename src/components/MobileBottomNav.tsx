import React from 'react';
import {
  Compass,
  CalendarClock,
  Home,
  MapPin,
  MessageSquare,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import { AppTab } from '../types';

export type MobileNavSlot =
  | 'home'
  | 'explore'
  | 'aiguide'
  | 'map'
  | 'mytrips'
  | 'messages'
  | 'profile';

interface MobileBottomNavProps {
  activeTab: AppTab;
  isBookingsModalOpen: boolean;
  isSosModalOpen: boolean;
  bookingsCount: number;
  unreadMessagesCount?: number;
  onSelectHome?: () => void;
  onSelectExplore: () => void;
  onSelectAiGuide?: () => void;
  onSelectPlan: () => void;
  onSelectMap: () => void;
  onSelectMessages?: () => void;
  onSelectBookings: () => void;
  onSelectSafety: () => void;
  onSelectProfile: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  isBookingsModalOpen,
  isSosModalOpen,
  bookingsCount,
  unreadMessagesCount = 0,
  onSelectHome,
  onSelectExplore,
  onSelectAiGuide,
  onSelectPlan,
  onSelectMap,
  onSelectMessages,
  onSelectProfile,
}) => {
  const activeSlot: MobileNavSlot = isBookingsModalOpen
    ? 'mytrips'
    : activeTab === 'home'
      ? 'home'
      : activeTab === 'messages'
        ? 'messages'
        : activeTab === 'maps' || activeTab === 'live_trip' || activeTab === 'safety_alerts'
          ? 'map'
          : activeTab === 'aiguide'
            ? 'aiguide'
            : activeTab === 'mytrips' ||
                activeTab === 'fieldkit' ||
                activeTab === 'vault' ||
                activeTab === 'destination'
              ? 'mytrips'
              : activeTab === 'profile' ||
                  activeTab === 'wallet' ||
                  activeTab === 'family' ||
                  activeTab === 'calls' ||
                  activeTab === 'privacy' ||
                  activeTab === 'passport' ||
                  activeTab === 'rewards' ||
                  activeTab === 'history' ||
                  activeTab === 'business' ||
                  activeTab === 'admin' ||
                  activeTab === 'plans'
                ? 'profile'
                : 'explore';

  const items: Array<{
    key: MobileNavSlot;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    badge?: number;
  }> = [
    { key: 'home', label: 'Home', icon: Home, onClick: onSelectHome || onSelectExplore },
    { key: 'explore', label: 'Explore', icon: Compass, onClick: onSelectExplore },
    { key: 'aiguide', label: 'Guide', icon: Sparkles, onClick: onSelectAiGuide || onSelectPlan },
    { key: 'map', label: 'Map', icon: MapPin, onClick: onSelectMap },
    {
      key: 'mytrips',
      label: 'Trips',
      icon: CalendarClock,
      onClick: onSelectPlan,
      badge: !isSosModalOpen && bookingsCount > 0 ? bookingsCount : undefined,
    },
    {
      key: 'messages',
      label: 'Messages',
      icon: MessageSquare,
      onClick: onSelectMessages || onSelectPlan,
      badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
    },
    { key: 'profile', label: 'Profile', icon: UserCircle2, onClick: onSelectProfile },
  ];

  return (
    <nav
      aria-label="Mobile Primary Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-teal-500/20 bg-white/95 dark:bg-[#0B1D3A]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-7 max-w-xl mx-auto">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeSlot === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className={`relative min-h-[48px] py-1.5 px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'text-[#0D9488] dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1D3A] dark:hover:text-white'
              }`}
            >
              <div className="relative">
                <Icon className="w-4 h-4" />
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] rounded-full bg-[#EA580C] text-white text-[9px] font-bold flex items-center justify-center px-1 tabular-nums">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </div>
              <span className="leading-none">{item.label}</span>
              {isActive && (
                <span className="absolute top-0 inset-x-2 h-0.5 rounded-full bg-[#0D9488]" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

