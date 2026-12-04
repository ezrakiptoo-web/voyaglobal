import { useMemo, useState } from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  Compass,
  Crown,
  Gift,
  HelpCircle,
  Leaf,
  Navigation,
  Sparkles,
  Stamp,
  Trophy,
  Users,
  Volume2,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import {
  MYSTERY_DESTINATION_CHALLENGES,
  SAMPLE_EXPLORER_LEADERBOARD,
  VIRTUAL_HERITAGE_TOURS,
} from '../data/ultimateTourismData';
import { EXCLUSIVE_PARTNER_DEALS, SOUVENIR_MARKETPLACE_ITEMS } from '../data/coveredHubData';
import type {
  AppTab,
  PassportStampRecord,
  PassportStampType,
  QuestProgressRecord,
  ScavengerQuestType,
  VisitedPlaceRecord,
} from '../types';
import { PassportQuestsPanel } from './PassportQuestsPanel';
import { ArViewfinder } from './ArViewfinder';
import { TravelMilestoneBadges } from './TravelMilestoneBadges';
import { NaviaRewardsReferralWidget } from './NaviaRewardsReferralWidget';

interface PassportRewardsHubProps {
  currentUserUid: string;
  displayName: string;
  selectedCityId: string;
  initialView?: 'passport' | 'mystery' | 'virtual' | 'rewards';
  passportStamps: PassportStampRecord[];
  questProgress: QuestProgressRecord[];
  visitedPlaces?: VisitedPlaceRecord[];
  rewardsPoints: number;
  walletBalanceUsd?: number;
  referralCode?: string;
  referredByCode?: string;
  referralCreditsUsd?: number;
  subscriptionTier?: 'free' | 'plus' | 'vip';
  bookingsCount?: number;
  initialInviteCode?: string | null;
  ecoCarbonSavedKg: number;
  onEarnStamp: (payload: {
    cityId: string;
    catalogId: string;
    stampType: PassportStampType;
    title: string;
    badgeName: string;
    discountCode?: string;
  }) => Promise<void>;
  onSaveQuestProgress: (payload: {
    cityId: string;
    questId: string;
    questType: ScavengerQuestType;
    title: string;
    completed: boolean;
    answerGiven?: string;
    photoNote?: string;
    pointsEarned: number;
  }) => Promise<void>;
  onRedeemPointsToWallet?: (points: number, usdValue: number) => Promise<void>;
  onRedeemVipConcierge?: (pointsCost: number, days: number) => Promise<void>;
  onClaimReferralCode?: (friendCode: string) => Promise<void>;
  onAwardBonusPoints?: (points: number, reason: string) => Promise<void>;
  onSelectCity?: (cityId: string) => void;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
  onNavigateTab: (tab: AppTab) => void;
}

export function PassportRewardsHub({
  currentUserUid,
  displayName,
  selectedCityId,
  initialView = 'passport',
  passportStamps,
  questProgress,
  visitedPlaces = [],
  rewardsPoints,
  walletBalanceUsd = 0,
  referralCode,
  referredByCode,
  referralCreditsUsd = 0,
  subscriptionTier = 'free',
  bookingsCount = 0,
  initialInviteCode = null,
  ecoCarbonSavedKg,
  onEarnStamp,
  onSaveQuestProgress,
  onRedeemPointsToWallet,
  onRedeemVipConcierge,
  onClaimReferralCode,
  onAwardBonusPoints,
  onSelectCity,
  onDirectionsTo,
  onNavigateTab,
}: PassportRewardsHubProps) {
  const [view, setView] = useState<'passport' | 'mystery' | 'virtual' | 'rewards'>(
    initialView
  );
  const [clueCounts, setClueCounts] = useState<Record<string, number>>({});
  const [mysteryGuess, setMysteryGuess] = useState<Record<string, string>>({});
  const [mysteryFeedback, setMysteryFeedback] = useState<Record<string, string>>({});
  const [activePanoramaIdx, setActivePanoramaIdx] = useState(0);
  const [panOffset, setPanOffset] = useState(50);
  const [showArScanner, setShowArScanner] = useState(false);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const myPointsTotal = useMemo(() => {
    const questPts = questProgress
      .filter((q) => q.completed)
      .reduce((acc, q) => acc + (q.pointsEarned || 0), 0);
    return rewardsPoints + questPts + passportStamps.length * 45;
  }, [questProgress, passportStamps.length, rewardsPoints]);

  const leaderboard = useMemo(() => {
    const me = {
      rank: 0,
      explorerName: `${(displayName || 'You').split(' ')[0]} (You)`,
      homeFlag: 'YOU',
      stampsCount: passportStamps.length,
      questsDone: questProgress.filter((q) => q.completed).length,
      points: myPointsTotal,
      titleBadge:
        myPointsTotal >= 1500
          ? 'Master Cartographer'
          : myPointsTotal >= 600
            ? 'Cultural Envoy'
            : 'Rising Explorer',
      isSelf: true,
    };
    return [
      ...SAMPLE_EXPLORER_LEADERBOARD.map((e) => ({ ...e, isSelf: false })),
      me,
    ]
      .sort((a, b) => b.points - a.points)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
  }, [displayName, myPointsTotal, passportStamps.length, questProgress]);

  const activeTour =
    VIRTUAL_HERITAGE_TOURS.find((t) => t.cityId === activeCity.id) ||
    VIRTUAL_HERITAGE_TOURS[activePanoramaIdx % VIRTUAL_HERITAGE_TOURS.length];

  const speakTourNarration = (script: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(script);
    u.rate = 0.94;
    window.speechSynthesis.speak(u);
  };

  const handleSubmitMystery = async (challengeId: string) => {
    const challenge = MYSTERY_DESTINATION_CHALLENGES.find((c) => c.id === challengeId);
    if (!challenge) return;
    const guess = mysteryGuess[challengeId];
    if (!guess) return;
    if (guess === challenge.correctAnswer) {
      setMysteryFeedback((prev) => ({
        ...prev,
        [challengeId]: `Correct! ${challenge.funRevealFact}`,
      }));
      await onSaveQuestProgress({
        cityId: challenge.cityId,
        questId: `mystery_${challenge.id}`,
        questType: 'riddle',
        title: `Mystery Challenge: ${challenge.correctAnswer}`,
        completed: true,
        answerGiven: guess,
        pointsEarned: challenge.rewardPoints,
      });
    } else {
      setMysteryFeedback((prev) => ({
        ...prev,
        [challengeId]: 'Not quite that landmark — reveal another clue and try again.',
      }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-[#14B8A6]/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
            <Award className="w-4 h-4" />
            <span>Gamified Travel Passport & Virtual Heritage · {activeCity.city}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            Digital Passport, 360° Heritage & Explorer Rewards
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Collect landmark stamps, solve mystery destination clues, preview 360° historical sites, and redeem traveler rewards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-3 bg-white/10 rounded-xl px-4 py-3 border border-white/15">
            <div>
              <div className="text-[11px] text-teal-200 font-semibold">Explorer Score</div>
              <div className="text-xl font-bold font-mono tabular-nums text-white">
                {myPointsTotal} pts
              </div>
            </div>
            <div className="h-8 w-px bg-white/20" />
            <div>
              <div className="text-[11px] text-amber-200 font-semibold">Stamps</div>
              <div className="text-xl font-bold font-mono tabular-nums text-white">
                {passportStamps.length}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('community')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-orange-500 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>Community Feed &amp; Meetups</span>
          </button>
        </div>
      </div>

      {/* Section Switcher */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'passport', label: 'Passport Stamps & Quests', icon: Stamp },
            { id: 'mystery', label: 'Mystery Challenge & Leaderboard', icon: Trophy },
            { id: 'virtual', label: '360° Virtual Tours & AR', icon: Compass },
            { id: 'rewards', label: 'Rewards, Souvenirs & Eco', icon: Gift },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#0B1D3A] dark:bg-[#0D9488] text-white'
                  : 'bg-white dark:bg-[#0B1D3A]/75 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#0D9488]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Visual Milestone Achievement Badges (based on Visited Places history) */}
      {(view === 'passport' || view === 'rewards') && (
        <TravelMilestoneBadges
          visitedPlaces={visitedPlaces}
          onNavigateHistory={() => onNavigateTab('history')}
        />
      )}

      {/* View 1: Digital Passport Stamps & Scavenger Quests */}
      {view === 'passport' && (
        <PassportQuestsPanel
          currentUserUid={currentUserUid}
          selectedCityId={selectedCityId}
          passportStamps={passportStamps}
          questProgress={questProgress}
          onEarnStamp={onEarnStamp}
          onSaveQuestProgress={onSaveQuestProgress}
          onDirectionsTo={onDirectionsTo}
        />
      )}

      {/* View 2: Mystery Destination Challenge & Leaderboard */}
      {view === 'mystery' && (
        <div className="grid lg:grid-cols-[1.25fr_0.9fr] gap-6">
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#EA580C]" />
              <span>Mystery Destination Challenges</span>
            </h2>
            {MYSTERY_DESTINATION_CHALLENGES.map((ch) => {
              const revealed = clueCounts[ch.id] || 1;
              const solved = questProgress.some(
                (q) => q.questId === `mystery_${ch.id}` && q.completed
              );
              return (
                <div
                  key={ch.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#0D9488] dark:text-teal-300">
                      {ch.cityId.toUpperCase()} · +{ch.rewardPoints} pts
                    </span>
                    {solved && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        Solved
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {ch.clues.slice(0, revealed).map((clue) => (
                      <p
                        key={clue}
                        className="text-xs sm:text-sm text-[#0B1D3A] dark:text-slate-100 bg-slate-50 dark:bg-[#061021] rounded-lg px-3 py-2"
                      >
                        {clue}
                      </p>
                    ))}
                  </div>

                  {revealed < ch.clues.length && (
                    <button
                      type="button"
                      onClick={() =>
                        setClueCounts((prev) => ({
                          ...prev,
                          [ch.id]: Math.min(ch.clues.length, (prev[ch.id] || 1) + 1),
                        }))
                      }
                      className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
                    >
                      Reveal Next Clue ({revealed}/{ch.clues.length})
                    </button>
                  )}

                  <div className="grid sm:grid-cols-2 gap-2 pt-1">
                    {ch.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setMysteryGuess((prev) => ({ ...prev, [ch.id]: opt }))
                        }
                        className={`p-2.5 rounded-xl border text-left text-xs font-medium cursor-pointer transition ${
                          mysteryGuess[ch.id] === opt
                            ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/40 text-[#0B1D3A] dark:text-teal-200'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!mysteryGuess[ch.id] || solved}
                      onClick={() => void handleSubmitMystery(ch.id)}
                      className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {solved ? 'Points Claimed' : 'Submit Answer'}
                    </button>
                    {mysteryFeedback[ch.id] && (
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        {mysteryFeedback[ch.id]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Explorer Leaderboard */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4 h-fit">
            <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-500" />
              <span>Global Explorer Leaderboard</span>
            </h2>
            <div className="space-y-2.5">
              {leaderboard.map((row) => (
                <div
                  key={`${row.rank}-${row.explorerName}`}
                  className={`rounded-xl p-3 flex items-center justify-between gap-3 border ${
                    row.isSelf
                      ? 'border-[#0D9488] bg-teal-50/70 dark:bg-teal-950/35'
                      : 'border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#0B1D3A] text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      #{row.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0B1D3A] dark:text-white truncate">
                        {row.explorerName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.titleBadge} · {row.stampsCount} stamps · {row.questsDone} quests
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#0D9488] tabular-nums shrink-0">
                    {row.points}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* View 3: 360° Virtual Heritage Tours & AR Viewfinder */}
      {view === 'virtual' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
                  {activeTour.title}
                </h2>
                <p className="text-xs text-[#0D9488] dark:text-teal-300 font-semibold">
                  {activeTour.eraLabel} · {activeTour.stopsCount} stops · {activeTour.durationMins} mins
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => speakTourNarration(activeTour.audioScript)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Play Narration</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowArScanner((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1D3A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{showArScanner ? 'Hide Live AR' : 'Launch AR Viewfinder'}</span>
                </button>
              </div>
            </div>

            {/* Interactive 360° Panorama Scrub Preview */}
            <div className="relative h-64 sm:h-72 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
              <img
                src={activeTour.image}
                alt={activeTour.title}
                className="w-full h-full object-cover transition-all duration-150"
                style={{ objectPosition: `${panOffset}% 50%` }}
              />
              <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#0B1D3A]/95 to-transparent text-white space-y-2">
                <p className="text-xs sm:text-sm text-slate-100">{activeTour.panoramaSummary}</p>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-teal-200 shrink-0">
                    360° Pan ({panOffset}°)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={panOffset}
                    onChange={(e) => setPanOffset(Number(e.target.value))}
                    aria-label="Pan 360 heritage preview"
                    className="w-full accent-[#14B8A6]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {VIRTUAL_HERITAGE_TOURS.map((tour, idx) => (
                <button
                  key={tour.id}
                  type="button"
                  onClick={() => setActivePanoramaIdx(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    tour.id === activeTour.id
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-slate-100 dark:bg-[#061021] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tour.cityId.toUpperCase()} Panorama
                </button>
              ))}
            </div>
          </div>

          {showArScanner && (
            <ArViewfinder
              selectedCityId={selectedCityId}
              onSelectCity={onSelectCity}
              onDirectionsTo={onDirectionsTo}
            />
          )}
        </div>
      )}

      {/* View 4: Rewards, Digital Souvenirs & Eco-Travel */}
      {view === 'rewards' && (
        <div className="space-y-6">
          <NaviaRewardsReferralWidget
            currentUserUid={currentUserUid}
            currentUserName={displayName}
            rewardsPoints={myPointsTotal}
            walletBalanceUsd={walletBalanceUsd ?? 0}
            referralCode={referralCode}
            referredByCode={referredByCode}
            referralCreditsUsd={referralCreditsUsd}
            subscriptionTier={subscriptionTier}
            bookingsCount={bookingsCount}
            initialInviteCode={initialInviteCode}
            onRedeemPointsToWallet={onRedeemPointsToWallet}
            onRedeemVipConcierge={onRedeemVipConcierge}
            onClaimReferralCode={onClaimReferralCode}
            onAwardBonusPoints={onAwardBonusPoints}
          />

          <div className="grid md:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#EA580C]" />
                <span>Exclusive Partner Offers & Cashback</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('covered')}
                className="text-xs font-semibold text-[#0D9488] dark:text-teal-300 hover:underline cursor-pointer"
              >
                Open Market Hub
              </button>
            </div>
            {EXCLUSIVE_PARTNER_DEALS.slice(0, 3).map((deal) => (
              <div
                key={deal.id}
                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]/75 p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-[#0B1D3A] dark:text-white">
                    {deal.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-300">
                    {deal.partnerName} · {deal.expiresWindow}
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-[#EA580C] tabular-nums shrink-0">
                  ${deal.dealPriceUsd}
                </span>
              </div>
            ))}
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('wallet')}
                className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
              >
                Redeem Points in Wallet
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('plans')}
                className="px-4 py-2 rounded-xl bg-[#0B1D3A] text-white text-xs font-semibold cursor-pointer"
              >
                Membership Tiers & Perks
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Leaf className="w-5 h-5 text-emerald-500" />
                <span>Digital Souvenirs & Eco Impact</span>
              </h2>
              <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {ecoCarbonSavedKg.toFixed(1)} kg CO2 saved
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {SOUVENIR_MARKETPLACE_ITEMS.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]/75 p-3 space-y-1.5"
                >
                  <div className="text-xs font-semibold text-[#0B1D3A] dark:text-white">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Maker: {item.makerCoop}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono text-xs font-bold text-[#0D9488]">
                      ${item.fairPriceUsd}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('covered')}
                      className="text-[11px] font-semibold text-[#EA580C] hover:underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>Collect</span>
                    </button>
                  </div>
                </div>
               ))}
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
