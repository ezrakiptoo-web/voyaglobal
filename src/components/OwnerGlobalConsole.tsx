import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Coins,
  Flag,
  Globe2,
  Loader2,
  PlusCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { COUNTRY_CONFIGS, getCountryConfig } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { auth } from '../firebase';
import type {
  BookingRecord,
  ContinentName,
  DestinationTaxonomyJson,
  PaymentMethodType,
  VoyaReplayRecord,
} from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

interface OwnerGlobalConsoleProps {
  bookings: BookingRecord[];
}

const ALL_PAYMENT_OPTIONS: Array<{ id: PaymentMethodType; label: string }> = [
  { id: 'visa', label: 'Visa' },
  { id: 'mastercard', label: 'Mastercard' },
  { id: 'apple_pay', label: 'Apple Pay' },
  { id: 'google_pay', label: 'Google Pay' },
  { id: 'paypal', label: 'PayPal' },
  { id: 'mpesa', label: 'M-Pesa (East Africa)' },
  { id: 'mtn_airtel_money', label: 'MTN & Airtel Money' },
  { id: 'upi', label: 'UPI (India)' },
  { id: 'alipay', label: 'Alipay' },
  { id: 'wechat_pay', label: 'WeChat Pay' },
  { id: 'bank', label: 'Bank Wire / SWIFT' },
];

export default function OwnerGlobalConsole({ bookings }: OwnerGlobalConsoleProps) {
  const {
    destinations,
    draftDestinations,
    countryOverrides,
    refreshGlobalPlatformData,
  } = useGlobalPreferences();

  const [subTab, setSubTab] = useState<'analytics' | 'countries' | 'add_dest' | 'replays_layover'>('analytics');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Country Commission & Localization Manager
  const [selectedCountryCode, setSelectedCountryCode] = useState('KE');
  const baseCfg = getCountryConfig(selectedCountryCode);
  const activeOverride = countryOverrides[selectedCountryCode];

  const [commAccom, setCommAccom] = useState(
    activeOverride?.categoryRatesPct?.accommodation ?? baseCfg.defaultCommissionRatesPct.accommodation
  );
  const [commTours, setCommTours] = useState(
    activeOverride?.categoryRatesPct?.tours_activities ?? baseCfg.defaultCommissionRatesPct.tours_activities
  );
  const [commTransport, setCommTransport] = useState(
    activeOverride?.categoryRatesPct?.transport_drivers ?? baseCfg.defaultCommissionRatesPct.transport_drivers
  );
  const [vatPct, setVatPct] = useState(activeOverride?.vatOrGstPct ?? baseCfg.vatOrGstPct);
  const [levyPct, setLevyPct] = useState(activeOverride?.tourismLevyPct ?? baseCfg.tourismLevyPct);
  const [cancelHours, setCancelHours] = useState(
    activeOverride?.cancellationNormHours ?? baseCfg.cancellationNormHours
  );
  const [enabledPayments, setEnabledPayments] = useState<PaymentMethodType[]>(
    activeOverride?.supportedPaymentMethods || baseCfg.supportedPaymentMethods
  );
  const [savingCountry, setSavingCountry] = useState(false);

  useEffect(() => {
    const cfg = getCountryConfig(selectedCountryCode);
    const ov = countryOverrides[selectedCountryCode];
    setCommAccom(ov?.categoryRatesPct?.accommodation ?? cfg.defaultCommissionRatesPct.accommodation);
    setCommTours(ov?.categoryRatesPct?.tours_activities ?? cfg.defaultCommissionRatesPct.tours_activities);
    setCommTransport(ov?.categoryRatesPct?.transport_drivers ?? cfg.defaultCommissionRatesPct.transport_drivers);
    setVatPct(ov?.vatOrGstPct ?? cfg.vatOrGstPct);
    setLevyPct(ov?.tourismLevyPct ?? cfg.tourismLevyPct);
    setCancelHours(ov?.cancellationNormHours ?? cfg.cancellationNormHours);
    setEnabledPayments(ov?.supportedPaymentMethods || cfg.supportedPaymentMethods);
  }, [countryOverrides, selectedCountryCode]);

  // Add New Destination (AI Draft -> Review -> Publish)
  const [newCity, setNewCity] = useState('');
  const [newCountry, setNewCountry] = useState('');
  const [newContinent, setNewContinent] = useState<ContinentName>('Europe');
  const [newCurrency, setNewCurrency] = useState('EUR');
  const [newIata, setNewIata] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [reviewDraft, setReviewDraft] = useState<DestinationTaxonomyJson | null>(null);
  const [publishingDraft, setPublishingDraft] = useState(false);

  // Replay & Layover Settings
  const [replays, setReplays] = useState<VoyaReplayRecord[]>([]);
  const [creatorSharePct, setCreatorSharePct] = useState(5);
  const [publishBonusPts, setPublishBonusPts] = useState(250);
  const [plusCapUsd, setPlusCapUsd] = useState(350);
  const [vipCapUsd, setVipCapUsd] = useState(1200);

  const loadReplaysAndSettings = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    const [rRes, gRes] = await Promise.all([
      fetch('/api/replays', { headers: token ? { Authorization: `Bearer ${token}` } : undefined }).catch(() => null),
      fetch('/api/global/destinations').catch(() => null),
    ]);
    if (rRes?.ok) {
      const parsed = await safeParseResponseJson<{ replays?: VoyaReplayRecord[] }>(rRes);
      if (parsed.data?.replays) setReplays(parsed.data.replays);
    }
    if (gRes?.ok) {
      const gParsed = await safeParseResponseJson<{
        replaySettings?: { creatorCommissionPct: number; bonusPointsPerPublish: number };
        layoverSettings?: { freeBasicEnabled: boolean; plusGuaranteeCapUsd: number; vipGuaranteeCapUsd: number };
      }>(gRes);
      if (gParsed.data?.replaySettings) {
        setCreatorSharePct(gParsed.data.replaySettings.creatorCommissionPct);
        setPublishBonusPts(gParsed.data.replaySettings.bonusPointsPerPublish);
      }
      if (gParsed.data?.layoverSettings) {
        setPlusCapUsd(gParsed.data.layoverSettings.plusGuaranteeCapUsd);
        setVipCapUsd(gParsed.data.layoverSettings.vipGuaranteeCapUsd);
      }
    }
  }, []);

  useEffect(() => {
    void loadReplaysAndSettings();
  }, [loadReplaysAndSettings]);

  const analyticsByMarket = useMemo(() => {
    const map = new Map<string, { market: string; revenueUsd: number; commissionUsd: number; bookings: number }>();
    for (const b of bookings) {
      const key = b.city || 'Nairobi';
      const cur = map.get(key) || { market: key, revenueUsd: 0, commissionUsd: 0, bookings: 0 };
      cur.revenueUsd += b.amountUsd || 0;
      cur.commissionUsd += b.commissionUsd || (b.amountUsd || 0) * 0.12;
      cur.bookings += 1;
      map.set(key, cur);
    }
    if (map.size === 0) {
      return [
        { market: 'Nairobi', revenueUsd: 18400, commissionUsd: 2208, bookings: 48 },
        { market: 'Tokyo', revenueUsd: 14200, commissionUsd: 1704, bookings: 31 },
        { market: 'Paris', revenueUsd: 12900, commissionUsd: 1548, bookings: 27 },
        { market: 'Zanzibar', revenueUsd: 9600, commissionUsd: 1152, bookings: 22 },
        { market: 'Dubai', revenueUsd: 11100, commissionUsd: 1332, bookings: 19 },
      ];
    }
    return Array.from(map.values()).sort((a, b) => b.revenueUsd - a.revenueUsd).slice(0, 8);
  }, [bookings]);

  const handleSaveCountryConfig = async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    setSavingCountry(true);
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/owner/country-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          countryOverride: {
            countryCode: selectedCountryCode,
            categoryRatesPct: {
              accommodation: commAccom,
              tours_activities: commTours,
              transport_drivers: commTransport,
            },
            vatOrGstPct: vatPct,
            tourismLevyPct: levyPct,
            cancellationNormHours: cancelHours,
            supportedPaymentMethods: enabledPayments,
          },
        }),
      });
      if (!resp.ok) throw new Error('Unable to save country rules.');
      await refreshGlobalPlatformData();
      setStatusMsg(`Saved ${baseCfg.countryName} commissions, tax/levies, cancellation norms & regional payment gateways.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingCountry(false);
    }
  };

  const handleGenerateDestinationDraft = async () => {
    if (!newCity.trim() || !newCountry.trim()) return;
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    setGeneratingDraft(true);
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/owner/destinations/generate-draft', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          city: newCity.trim(),
          country: newCountry.trim(),
          continent: newContinent,
          currencyCode: newCurrency,
          iataCode: newIata.trim(),
          notes: newNotes.trim(),
        }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; draft?: DestinationTaxonomyJson; error?: string }>(resp);
      if (!resp.ok || !parsed.data?.draft) {
        throw new Error(parsed.data?.error || 'Draft generation failed.');
      }
      setReviewDraft(parsed.data.draft);
      await refreshGlobalPlatformData();
      setStatusMsg(`Draft generated for ${parsed.data.draft.city}. Review & approve below before publishing live.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Draft failed.');
    } finally {
      setGeneratingDraft(false);
    }
  };

  const handlePublishDraft = async (draft: DestinationTaxonomyJson) => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    setPublishingDraft(true);
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/owner/destinations/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ destination: draft }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; destination?: DestinationTaxonomyJson; error?: string }>(resp);
      if (!resp.ok || !parsed.data?.ok) {
        throw new Error(parsed.data?.error || 'Publish failed.');
      }
      setReviewDraft(null);
      setNewCity('');
      setNewCountry('');
      await refreshGlobalPlatformData();
      setStatusMsg(`${draft.city}, ${draft.country} is now LIVE globally across Explore, Hotels, Flights & Navia AI.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setPublishingDraft(false);
    }
  };

  const handleModerateReplay = async (id: string, moderationStatus: 'approved' | 'flagged') => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    await fetch('/api/owner/replays/moderate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id, moderationStatus }),
    });
    await loadReplaysAndSettings();
  };

  const handleSaveGlobalPolicies = async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    await fetch('/api/owner/country-config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        replaySettings: {
          creatorCommissionPct: creatorSharePct,
          bonusPointsPerPublish: publishBonusPts,
        },
        layoverSettings: {
          freeBasicEnabled: true,
          plusGuaranteeCapUsd: plusCapUsd,
          vipGuaranteeCapUsd: vipCapUsd,
        },
      }),
    });
    setStatusMsg('Saved global Navia Replay creator commission share and Layover Guarantee tier caps.');
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
            <Globe2 className="w-4 h-4" /> Owner Global Command · {destinations.length} Live Markets
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
            Global Destinations, Country Rules, Replay Moderation & Analytics
          </h3>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'analytics', label: 'Global Analytics' },
            { id: 'countries', label: 'Country Rules & Payments' },
            { id: 'add_dest', label: `Add Destination (${draftDestinations.length})` },
            { id: 'replays_layover', label: 'Replay & Layover Manager' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                subTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* SUBTAB 1: GLOBAL ANALYTICS */}
      {subTab === 'analytics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
              <div className="text-xs text-slate-500">Live Global Destinations</div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                {destinations.length}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
              <div className="text-xs text-slate-500">Localized Country Configs</div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                {Object.keys(COUNTRY_CONFIGS).length}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
              <div className="text-xs text-slate-500">Top Growing Corridors</div>
              <div className="text-sm font-extrabold text-emerald-700 mt-1.5">
                KE → TZ · JP → SG · FR → ES
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50">
              <div className="text-xs text-slate-500">Drafts Pending Review</div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-amber-700 mt-1">
                {draftDestinations.length}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
              Global Gross Booking Volume & Owner Commission by Destination City (USD)
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analyticsByMarket}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="market" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="revenueUsd" name="Gross Volume ($)" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="commissionUsd" name="Commission ($)" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: PER-COUNTRY COMMISSIONS, TAXES, PAYMENT GATEWAYS & VERIFICATION */}
      {subTab === 'countries' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Select Country:</span>
              <select
                value={selectedCountryCode}
                onChange={(e) => setSelectedCountryCode(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900"
              >
                {Object.values(COUNTRY_CONFIGS).map((c) => (
                  <option key={c.countryCode} value={c.countryCode}>
                    {c.countryName} ({c.countryCode} · {c.currencyCode})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={savingCountry}
              onClick={handleSaveCountryConfig}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold"
            >
              {savingCountry ? 'Saving...' : `Save ${baseCfg.countryName} Policy`}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-emerald-600" /> Commissions, Taxes & Cancellation Norms
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <label>
                  <span className="text-slate-500 block">Stays Comm %</span>
                  <input
                    type="number"
                    value={commAccom}
                    onChange={(e) => setCommAccom(Number(e.target.value))}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-500 block">Tours Comm %</span>
                  <input
                    type="number"
                    value={commTours}
                    onChange={(e) => setCommTours(Number(e.target.value))}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-500 block">Transit Comm %</span>
                  <input
                    type="number"
                    value={commTransport}
                    onChange={(e) => setCommTransport(Number(e.target.value))}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-500 block">VAT / GST %</span>
                  <input
                    type="number"
                    value={vatPct}
                    onChange={(e) => setVatPct(Number(e.target.value))}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-500 block">Tourism Levy %</span>
                  <input
                    type="number"
                    value={levyPct}
                    onChange={(e) => setLevyPct(Number(e.target.value))}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label>
                  <span className="text-slate-500 block">Free Cancel (hrs)</span>
                  <input
                    type="number"
                    value={cancelHours}
                    onChange={(e) => setCancelHours(Number(e.target.value))}
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="font-bold text-slate-800 mb-1.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Partner Verification Checklist ({baseCfg.countryName})
                </div>
                <ul className="space-y-1 text-slate-600">
                  {baseCfg.partnerVerificationChecklist.map((req) => (
                    <li key={req}>✓ {req}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="font-extrabold text-slate-900">
                Enabled Regional Payment Gateways ({baseCfg.countryName})
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ALL_PAYMENT_OPTIONS.map((pm) => {
                  const active = enabledPayments.includes(pm.id);
                  return (
                    <label
                      key={pm.id}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer ${
                        active ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-950' : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() =>
                          setEnabledPayments((prev) =>
                            prev.includes(pm.id) ? prev.filter((x) => x !== pm.id) : [...prev, pm.id]
                          )
                        }
                      />
                      <span>{pm.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: ADD NEW DESTINATION + GEMINI DRAFT REVIEWER */}
      {subTab === 'add_dest' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-emerald-600" /> Launch a New Destination (Gemini Draft → Owner Review → Live JSON)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <input
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="City (e.g. Lisbon)"
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
              />
              <input
                type="text"
                value={newCountry}
                onChange={(e) => setNewCountry(e.target.value)}
                placeholder="Country (e.g. Portugal)"
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
              />
              <select
                value={newContinent}
                onChange={(e) => setNewContinent(e.target.value as ContinentName)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option>Africa</option>
                <option>Europe</option>
                <option>Asia</option>
                <option>Middle East</option>
                <option>North America</option>
                <option>South America</option>
                <option>Oceania</option>
              </select>
              <input
                type="text"
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value.toUpperCase())}
                placeholder="Currency (e.g. EUR)"
                maxLength={3}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
              />
              <input
                type="text"
                value={newIata}
                onChange={(e) => setNewIata(e.target.value.toUpperCase())}
                placeholder="Airport IATA (LIS)"
                maxLength={3}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Optional editorial focus (e.g. family tram routes, Atlantic coast day trips)..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
              />
              <button
                type="button"
                disabled={generatingDraft}
                onClick={handleGenerateDestinationDraft}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                {generatingDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-emerald-400" />}
                {generatingDraft ? 'Generating AI Draft...' : 'Generate Gemini Draft'}
              </button>
            </div>
          </div>

          {/* Pending Drafts or Active Reviewer */}
          {(reviewDraft || draftDestinations.length > 0) && (
            <div className="space-y-3">
              {(reviewDraft ? [reviewDraft] : draftDestinations).map((draft) => (
                <div key={draft.id} className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="font-bold uppercase text-amber-800">Draft Awaiting Owner Review · {draft.continent}</span>
                      <h4 className="text-base font-extrabold text-slate-900">
                        {draft.city}, {draft.country} ({draft.airportIata} · {draft.currencyCode})
                      </h4>
                    </div>
                    <button
                      type="button"
                      disabled={publishingDraft}
                      onClick={() => handlePublishDraft(draft)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    >
                      {publishingDraft ? 'Publishing...' : 'Approve & Publish Live Globally'}
                    </button>
                  </div>
                  <p className="text-slate-700">{draft.overview}</p>
                  <div className="text-slate-600">
                    <strong>Safety Note:</strong> {draft.safetyNotes} · <strong>Etiquette:</strong> {draft.localEtiquette}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: REPLAY MODERATION & LAYOVER GUARANTEE CONTROLS */}
      {subTab === 'replays_layover' && (
        <div className="space-y-4 text-xs">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
              <label>
                <span className="font-bold text-slate-700 block">Creator Share %</span>
                <input
                  type="number"
                  value={creatorSharePct}
                  onChange={(e) => setCreatorSharePct(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </label>
              <label>
                <span className="font-bold text-slate-700 block">Publish Bonus Pts</span>
                <input
                  type="number"
                  value={publishBonusPts}
                  onChange={(e) => setPublishBonusPts(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </label>
              <label>
                <span className="font-bold text-slate-700 block">Plus Layover Cap ($)</span>
                <input
                  type="number"
                  value={plusCapUsd}
                  onChange={(e) => setPlusCapUsd(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </label>
              <label>
                <span className="font-bold text-slate-700 block">VIP Layover Cap ($)</span>
                <input
                  type="number"
                  value={vipCapUsd}
                  onChange={(e) => setVipCapUsd(Number(e.target.value))}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleSaveGlobalPolicies}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold"
            >
              Save Replay & Layover Rules
            </button>
          </div>

          <div className="space-y-2">
            {replays.map((r) => (
              <div key={r.id} className="rounded-2xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">
                    {r.title} <span className="text-slate-500 font-normal">({r.city}, {r.country})</span>
                  </div>
                  <div className="text-slate-500">
                    By {r.creatorName} · Reality {r.realityScorePct}% · Copies: {r.copyCount} · Status:{' '}
                    <strong className={r.moderationStatus === 'flagged' ? 'text-rose-700' : 'text-emerald-700'}>
                      {r.moderationStatus}
                    </strong>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleModerateReplay(r.id, 'approved')}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModerateReplay(r.id, 'flagged')}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 font-bold inline-flex items-center gap-1"
                  >
                    <Flag className="w-3 h-3" /> Flag
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
