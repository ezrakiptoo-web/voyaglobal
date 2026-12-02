import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  CURRENCY_RATE_MAP,
  getCountryConfig,
  resolveCountryCode,
} from '../config/countryConfig';
import { GLOBAL_DESTINATIONS, registerExtraDestinations } from '../data/globalData';
import type {
  CountryCommissionOverride,
  DateFormatPref,
  DestinationTaxonomyJson,
  DistanceUnit,
  SupportedCurrencyCode,
  TemperatureUnit,
  TimeFormatPref,
} from '../types';
import {
  formatDistanceValue,
  formatDualCurrency,
  formatTemperatureValue,
} from '../utils/localization';
import { safeParseResponseJson } from '../utils/safeFetch';

const PREFS_STORAGE_KEY = 'voyaglobal_global_prefs_v1';

interface StoredPrefs {
  userCurrency: SupportedCurrencyCode;
  distanceUnit: DistanceUnit;
  temperatureUnit: TemperatureUnit;
  timeFormat: TimeFormatPref;
  dateFormat: DateFormatPref;
  passportCountry: string;
  homeCountry: string;
}

const DEFAULT_PREFS: StoredPrefs = {
  userCurrency: 'USD',
  distanceUnit: 'km',
  temperatureUnit: 'C',
  timeFormat: '24h',
  dateFormat: 'YYYY-MM-DD',
  passportCountry: 'KE',
  homeCountry: 'KE',
};

function readStoredPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    return {
      userCurrency: parsed.userCurrency || DEFAULT_PREFS.userCurrency,
      distanceUnit: parsed.distanceUnit === 'mi' ? 'mi' : 'km',
      temperatureUnit: parsed.temperatureUnit === 'F' ? 'F' : 'C',
      timeFormat: parsed.timeFormat === '12h' ? '12h' : '24h',
      dateFormat:
        parsed.dateFormat === 'DD/MM/YYYY' || parsed.dateFormat === 'MM/DD/YYYY'
          ? parsed.dateFormat
          : 'YYYY-MM-DD',
      passportCountry: parsed.passportCountry || DEFAULT_PREFS.passportCountry,
      homeCountry: parsed.homeCountry || DEFAULT_PREFS.homeCountry,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export interface GlobalPreferencesContextValue {
  userCurrency: SupportedCurrencyCode;
  setUserCurrency: (code: SupportedCurrencyCode) => void;
  distanceUnit: DistanceUnit;
  setDistanceUnit: (unit: DistanceUnit) => void;
  temperatureUnit: TemperatureUnit;
  setTemperatureUnit: (unit: TemperatureUnit) => void;
  timeFormat: TimeFormatPref;
  setTimeFormat: (fmt: TimeFormatPref) => void;
  dateFormat: DateFormatPref;
  setDateFormat: (fmt: DateFormatPref) => void;
  passportCountry: string;
  setPassportCountry: (code: string) => void;
  homeCountry: string;
  setHomeCountry: (code: string) => void;
  language: string;
  isRtl: boolean;
  fxRates: Record<string, number>;
  destinations: DestinationTaxonomyJson[];
  draftDestinations: DestinationTaxonomyJson[];
  countryOverrides: Record<string, CountryCommissionOverride>;
  refreshGlobalPlatformData: () => Promise<void>;
  formatPrice: (
    amountUsd: number,
    destCountryOrCode?: string
  ) => {
    primary: string;
    local: string;
    showLocalBeside: boolean;
    combined: string;
  };
  formatDistance: (km: number) => string;
  formatTemperature: (celsius: number) => string;
}

const GlobalPreferencesContext = createContext<GlobalPreferencesContextValue>({
  ...DEFAULT_PREFS,
  setUserCurrency: () => {},
  setDistanceUnit: () => {},
  setTemperatureUnit: () => {},
  setTimeFormat: () => {},
  setDateFormat: () => {},
  setPassportCountry: () => {},
  setHomeCountry: () => {},
  language: 'en',
  isRtl: false,
  fxRates: CURRENCY_RATE_MAP,
  destinations: GLOBAL_DESTINATIONS,
  draftDestinations: [],
  countryOverrides: {},
  refreshGlobalPlatformData: async () => {},
  formatPrice: (amountUsd, destCountryOrCode) =>
    formatDualCurrency(
      amountUsd,
      'USD',
      getCountryConfig(destCountryOrCode).currencyCode,
      CURRENCY_RATE_MAP
    ),
  formatDistance: (km) => formatDistanceValue(km, 'km'),
  formatTemperature: (c) => formatTemperatureValue(c, 'C'),
});

export function GlobalPreferencesProvider({
  language,
  children,
}: {
  language: string;
  children: ReactNode;
}) {
  const [prefs, setPrefs] = useState<StoredPrefs>(readStoredPrefs);
  const [fxRates, setFxRates] = useState<Record<string, number>>(CURRENCY_RATE_MAP);
  const [customDestinations, setCustomDestinations] = useState<DestinationTaxonomyJson[]>([]);
  const [draftDestinations, setDraftDestinations] = useState<DestinationTaxonomyJson[]>([]);
  const [countryOverrides, setCountryOverrides] = useState<
    Record<string, CountryCommissionOverride>
  >({});

  const isRtl = language === 'ar';

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
      document.documentElement.lang = language || 'en';
    }
  }, [isRtl, language]);

  const refreshGlobalPlatformData = useCallback(async () => {
    try {
      const [fxRes, globalRes] = await Promise.all([
        fetch('/api/fx/rates?base=USD').catch(() => null),
        fetch('/api/global/destinations').catch(() => null),
      ]);

      if (fxRes?.ok) {
        const fxJson = await safeParseResponseJson<{ rates?: Record<string, number> }>(
          fxRes
        );
        if (fxJson.data?.rates) {
          setFxRates((prev) => ({ ...prev, ...fxJson.data!.rates }));
        }
      }

      if (globalRes?.ok) {
        const globalJson = await safeParseResponseJson<{
          live?: DestinationTaxonomyJson[];
          drafts?: DestinationTaxonomyJson[];
          countryOverrides?: Record<string, CountryCommissionOverride>;
        }>(globalRes);
        if (Array.isArray(globalJson.data?.live)) {
          registerExtraDestinations(globalJson.data!.live);
          setCustomDestinations(globalJson.data!.live);
        }
        if (Array.isArray(globalJson.data?.drafts)) {
          setDraftDestinations(globalJson.data!.drafts);
        }
        if (globalJson.data?.countryOverrides) {
          setCountryOverrides(globalJson.data.countryOverrides);
        }
      }
    } catch {
      // Fallback cleanly to bundled JSON destinations and cached FX rates
    }
  }, []);

  useEffect(() => {
    void refreshGlobalPlatformData();
  }, [refreshGlobalPlatformData]);

  const mergedDestinations = useMemo(() => {
    const map = new Map<string, DestinationTaxonomyJson>();
    for (const d of GLOBAL_DESTINATIONS) {
      map.set(d.id, d);
    }
    for (const d of customDestinations) {
      if (d.status !== 'draft') {
        map.set(d.id, d);
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.id === 'nairobi') return -1;
      if (b.id === 'nairobi') return 1;
      if (a.countryCode === 'KE' && b.countryCode !== 'KE') return -1;
      if (b.countryCode === 'KE' && a.countryCode !== 'KE') return 1;
      return a.city.localeCompare(b.city);
    });
  }, [customDestinations]);

  const value = useMemo<GlobalPreferencesContextValue>(
    () => ({
      userCurrency: prefs.userCurrency,
      setUserCurrency: (userCurrency) =>
        setPrefs((prev) => ({ ...prev, userCurrency })),
      distanceUnit: prefs.distanceUnit,
      setDistanceUnit: (distanceUnit) =>
        setPrefs((prev) => ({ ...prev, distanceUnit })),
      temperatureUnit: prefs.temperatureUnit,
      setTemperatureUnit: (temperatureUnit) =>
        setPrefs((prev) => ({ ...prev, temperatureUnit })),
      timeFormat: prefs.timeFormat,
      setTimeFormat: (timeFormat) =>
        setPrefs((prev) => ({ ...prev, timeFormat })),
      dateFormat: prefs.dateFormat,
      setDateFormat: (dateFormat) =>
        setPrefs((prev) => ({ ...prev, dateFormat })),
      passportCountry: prefs.passportCountry,
      setPassportCountry: (passportCountry) =>
        setPrefs((prev) => ({ ...prev, passportCountry })),
      homeCountry: prefs.homeCountry,
      setHomeCountry: (homeCountry) =>
        setPrefs((prev) => ({
          ...prev,
          homeCountry: resolveCountryCode(homeCountry),
        })),
      language,
      isRtl,
      fxRates,
      destinations: mergedDestinations,
      draftDestinations,
      countryOverrides,
      refreshGlobalPlatformData,
      formatPrice: (amountUsd, destCountryOrCode) => {
        const localCurrency = getCountryConfig(destCountryOrCode).currencyCode;
        return formatDualCurrency(
          amountUsd,
          prefs.userCurrency,
          localCurrency,
          fxRates
        );
      },
      formatDistance: (km) => formatDistanceValue(km, prefs.distanceUnit),
      formatTemperature: (c) => formatTemperatureValue(c, prefs.temperatureUnit),
    }),
    [
      countryOverrides,
      draftDestinations,
      fxRates,
      isRtl,
      language,
      mergedDestinations,
      prefs,
      refreshGlobalPlatformData,
    ]
  );

  return (
    <GlobalPreferencesContext.Provider value={value}>
      {children}
    </GlobalPreferencesContext.Provider>
  );
}

export function useGlobalPreferences(): GlobalPreferencesContextValue {
  return useContext(GlobalPreferencesContext);
}
