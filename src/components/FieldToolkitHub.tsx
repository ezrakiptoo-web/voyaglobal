import { useEffect, useState } from 'react';
import {
  Camera,
  CloudLightning,
  Compass,
  HardDriveDownload,
  Headphones,
  Luggage,
  Route,
  Stamp,
  Tag,
  Wifi,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import type {
  CrowdAlertCategory,
  CrowdAlertRecord,
  CrowdAlertSeverity,
  EsimPlanItem,
  PassportStampRecord,
  PassportStampType,
  QuestProgressRecord,
  ScavengerQuestType,
  TravelDocumentRecord,
  TripIntentType,
  WifiHotspotRecord,
  WifiSpeedReportRecord,
  WifiVenueType,
} from '../types';
import { WifiFinderPanel } from './WifiFinderPanel';
import { LiveAlertsPanel } from './LiveAlertsPanel';
import { ArViewfinder } from './ArViewfinder';
import { GeoAudioToursPanel } from './GeoAudioToursPanel';
import { SmartItineraryBuilder } from './SmartItineraryBuilder';
import { OfflinePackManager } from './OfflinePackManager';
import { PassportQuestsPanel } from './PassportQuestsPanel';
import { CameraIdentifierPanel } from './CameraIdentifierModal';
import { PriceLensPanel } from './PriceLensPanel';
import { VoyaBagTagManager } from './VoyaBagTagManager';

export type FieldKitSubView =
  | 'wifi'
  | 'alerts'
  | 'ar'
  | 'camera'
  | 'price_lens'
  | 'bag_tag'
  | 'audio'
  | 'itinerary'
  | 'passport'
  | 'offline';

interface FieldToolkitHubProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  currentUserUid: string;
  userName?: string;
  homeCountry?: string;
  isAdmin: boolean;
  isOnline: boolean;
  walletBalanceUsd: number;
  bagTagPassActive?: boolean;
  onOpenBagTagPass?: () => void;
  initialSubView?: FieldKitSubView;
  wifiHotspots: WifiHotspotRecord[];
  wifiSpeedReports: WifiSpeedReportRecord[];
  crowdAlerts: CrowdAlertRecord[];
  documents: TravelDocumentRecord[];
  onCreateHotspot: (payload: {
    cityId: string;
    venueName: string;
    venueType: WifiVenueType;
    ssid: string;
    password: string;
    hasPassword: boolean;
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
    notes: string;
  }) => Promise<void>;
  onDeleteHotspot: (spotId: string) => Promise<void>;
  onLogSpeedReport: (payload: {
    hotspotId: string;
    cityId: string;
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
  }) => Promise<void>;
  onPurchaseEsim: (plan: EsimPlanItem) => Promise<{ activationCode: string }>;
  onCreateAlert: (payload: {
    cityId: string;
    category: CrowdAlertCategory;
    severity: CrowdAlertSeverity;
    placeName: string;
    headline: string;
    details: string;
  }) => Promise<void>;
  onDeleteAlert: (alertId: string) => Promise<void>;
  passportStamps: PassportStampRecord[];
  questProgress: QuestProgressRecord[];
  onEarnPassportStamp: (payload: {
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
  onLogScannedReceipt?: (payload: {
    merchantName: string;
    estimatedUsd: number;
    categoryKey: 'lodging' | 'transport' | 'dining' | 'activities';
    summaryNote: string;
  }) => Promise<void>;
  onSaveToTripPlans?: (payload: {
    cityId: string;
    destinationName: string;
    primaryIntent: TripIntentType;
    intendedActions: string;
    travelDate: string;
  }) => Promise<void>;
  onLogPriceToCommunity?: (payload: {
    cityId: string;
    category: 'taxi' | 'food' | 'tour' | 'souvenir' | 'sim';
    itemName: string;
    paidUsd: number;
    localPriceLabel: string;
    verdict: 'fair' | 'overcharged' | 'bargain';
    notes: string;
  }) => Promise<void>;
  onSimulateFinderScan?: (token: string) => void;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
}

export function FieldToolkitHub({
  selectedCityId,
  onSelectCity,
  currentUserUid,
  userName = 'Traveler',
  homeCountry = 'Global',
  isAdmin,
  isOnline,
  walletBalanceUsd,
  bagTagPassActive = false,
  onOpenBagTagPass,
  initialSubView = 'wifi',
  wifiHotspots,
  wifiSpeedReports,
  crowdAlerts,
  documents,
  onCreateHotspot,
  onDeleteHotspot,
  onLogSpeedReport,
  onPurchaseEsim,
  onCreateAlert,
  onDeleteAlert,
  passportStamps,
  questProgress,
  onEarnPassportStamp,
  onSaveQuestProgress,
  onLogScannedReceipt,
  onSaveToTripPlans,
  onLogPriceToCommunity,
  onSimulateFinderScan,
  onDirectionsTo,
}: FieldToolkitHubProps) {
  const [subView, setSubView] = useState<FieldKitSubView>(initialSubView);
  const [itineraryWeatherPreset, setItineraryWeatherPreset] = useState<
    'clear' | 'rain' | 'heat' | undefined
  >(undefined);

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const subTabs: Array<{
    id: FieldKitSubView;
    label: string;
    icon: typeof Wifi;
  }> = [
    { id: 'wifi', label: 'Wi-Fi & eSIM', icon: Wifi },
    { id: 'alerts', label: 'Crowds & Weather', icon: CloudLightning },
    { id: 'ar', label: 'AR Overlays', icon: Compass },
    { id: 'camera', label: 'Camera ID & Receipt', icon: Camera },
    { id: 'price_lens', label: 'Price Lens', icon: Tag },
    { id: 'bag_tag', label: 'Navia Bag Tag', icon: Luggage },
    { id: 'audio', label: 'Geo-Audio Tours', icon: Headphones },
    { id: 'itinerary', label: 'Smart Itinerary', icon: Route },
    { id: 'passport', label: 'Passport & Quests', icon: Stamp },
    { id: 'offline', label: 'Offline Mode', icon: HardDriveDownload },
  ];

  return (
    <div className="space-y-6">
      {/* Unified Field Kit Header */}
      <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
              Location-Aware Field Toolkit · {activeCity.city}, {activeCity.country}
            </p>
            <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white mt-0.5">
              Audio Tours, AR, Smart Itinerary &amp; Offline Kit
            </h2>
          </div>

          <select
            value={selectedCityId}
            onChange={(e) => onSelectCity(e.target.value)}
            aria-label="Select Field Kit city"
            className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-medium cursor-pointer self-start lg:self-auto"
          >
            {GLOBAL_CITIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.city}, {c.country}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  subView === tab.id
                    ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-orange-500" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {subView === 'wifi' && (
        <WifiFinderPanel
          selectedCityId={selectedCityId}
          currentUserUid={currentUserUid}
          isAdmin={isAdmin}
          isOnline={isOnline}
          walletBalanceUsd={walletBalanceUsd}
          customHotspots={wifiHotspots}
          speedReports={wifiSpeedReports}
          onCreateHotspot={onCreateHotspot}
          onDeleteHotspot={onDeleteHotspot}
          onLogSpeedReport={onLogSpeedReport}
          onPurchaseEsim={onPurchaseEsim}
          onDirectionsTo={onDirectionsTo}
        />
      )}

      {subView === 'alerts' && (
        <LiveAlertsPanel
          selectedCityId={selectedCityId}
          currentUserUid={currentUserUid}
          isAdmin={isAdmin}
          crowdAlerts={crowdAlerts}
          onCreateAlert={onCreateAlert}
          onDeleteAlert={onDeleteAlert}
          onOpenSmartItinerary={(mode) => {
            setItineraryWeatherPreset(mode);
            setSubView('itinerary');
          }}
        />
      )}

      {subView === 'ar' && (
        <ArViewfinder
          selectedCityId={selectedCityId}
          onSelectCity={onSelectCity}
          onDirectionsTo={onDirectionsTo}
        />
      )}

      {subView === 'camera' && (
        <CameraIdentifierPanel
          selectedCityId={selectedCityId}
          onLogScannedReceipt={onLogScannedReceipt}
        />
      )}

      {subView === 'price_lens' && (
        <PriceLensPanel
          selectedCityId={selectedCityId}
          onLogPriceToCommunity={onLogPriceToCommunity}
        />
      )}

      {subView === 'bag_tag' && (
        <VoyaBagTagManager
          userName={userName}
          homeCountry={homeCountry}
          bagTagPassActive={bagTagPassActive}
          onOpenBagTagPass={onOpenBagTagPass}
          onSimulateFinderScan={onSimulateFinderScan}
        />
      )}

      {subView === 'audio' && (
        <GeoAudioToursPanel
          selectedCityId={selectedCityId}
          onDirectionsTo={onDirectionsTo}
        />
      )}

      {subView === 'itinerary' && (
        <SmartItineraryBuilder
          selectedCityId={selectedCityId}
          initialWeatherMode={itineraryWeatherPreset}
          onSaveToTripPlans={onSaveToTripPlans}
          onDirectionsTo={onDirectionsTo}
        />
      )}

      {subView === 'passport' && (
        <PassportQuestsPanel
          currentUserUid={currentUserUid}
          selectedCityId={selectedCityId}
          passportStamps={passportStamps}
          questProgress={questProgress}
          onEarnStamp={onEarnPassportStamp}
          onSaveQuestProgress={onSaveQuestProgress}
          onDirectionsTo={onDirectionsTo}
        />
      )}

      {subView === 'offline' && (
        <OfflinePackManager
          selectedCityId={selectedCityId}
          isOnline={isOnline}
          documents={documents}
          onSelectCity={onSelectCity}
        />
      )}
    </div>
  );
}
