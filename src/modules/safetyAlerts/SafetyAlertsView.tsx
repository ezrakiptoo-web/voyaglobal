import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  Clock,
  Navigation,
  PhoneCall,
  Plus,
  Radio,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../../data/globalData';
import type {
  DangerSeverity,
  DangerZoneRecord,
  HazardReportRecord,
} from '../../types';
import { auth } from '../../firebase';
import { safeParseResponseJson } from '../../utils/safeFetch';
import { DANGER_ZONES_CATALOG } from './dangerZonesData';

interface SafetyAlertsViewProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
  onCallVerifiedDriver: () => void;
  onShareLocationWithFamily: () => void;
  onOpenSos: () => void;
}

const PREF_KEY = 'vg_safety_alert_prefs_v1';

interface SafetyAlertPrefs {
  minSeverity: DangerSeverity;
  quietHoursEnabled: boolean;
}

function loadAlertPrefs(): SafetyAlertPrefs {
  if (typeof window === 'undefined') {
    return { minSeverity: 'caution', quietHoursEnabled: true };
  }
  try {
    const raw = localStorage.getItem(PREF_KEY);
    return raw ? JSON.parse(raw) : { minSeverity: 'caution', quietHoursEnabled: true };
  } catch {
    return { minSeverity: 'caution', quietHoursEnabled: true };
  }
}

export function SafetyAlertsView({
  selectedCityId,
  onSelectCity,
  onDirectionsTo,
  onCallVerifiedDriver,
  onShareLocationWithFamily,
  onOpenSos,
}: SafetyAlertsViewProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [prefs, setPrefs] = useState<SafetyAlertPrefs>(loadAlertPrefs);
  const [reports, setReports] = useState<HazardReportRecord[]>([]);
  const [urgentModalZone, setUrgentModalZone] = useState<DangerZoneRecord | null>(null);

  // Hazard report composer
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [reportArea, setReportArea] = useState('');
  const [reportSeverity, setReportSeverity] = useState<DangerSeverity>('caution');
  const [reportDesc, setReportDesc] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadReports = async () => {
    try {
      const res = await fetch('/api/danger-zones/reports', { cache: 'no-store' });
      const parsed = await safeParseResponseJson<{ reports?: HazardReportRecord[] }>(res);
      if (parsed.ok && Array.isArray(parsed.data?.reports)) {
        setReports(parsed.data.reports);
      }
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void loadReports();
  }, []);

  const updatePrefs = (next: SafetyAlertPrefs) => {
    setPrefs(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(PREF_KEY, JSON.stringify(next));
    }
  };

  const severityRank: Record<DangerSeverity, number> = {
    caution: 1,
    warning: 2,
    avoid: 3,
  };

  const localHour = new Date().getHours();
  const isQuietHoursNow = prefs.quietHoursEnabled && (localHour >= 22 || localHour < 6);
  const isAfterDarkNow = localHour >= 18 || localHour < 6;

  const cityZones = useMemo(() => {
    return DANGER_ZONES_CATALOG.filter(
      (z) =>
        z.cityId === activeCity.id &&
        severityRank[z.severity] >= severityRank[prefs.minSeverity]
    );
  }, [activeCity.id, prefs.minSeverity]);

  const verifiedCityReports = useMemo(
    () =>
      reports.filter(
        (r) => r.cityId === activeCity.id && r.status !== 'dismissed'
      ),
    [activeCity.id, reports]
  );

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim() || !reportArea.trim() || !reportDesc.trim()) return;
    setSubmitBusy(true);
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setFeedback('Sign in required to file a verified hazard report.');
        return;
      }
      const res = await fetch('/api/danger-zones/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          cityId: activeCity.id,
          title: reportTitle.trim(),
          areaName: reportArea.trim(),
          severity: reportSeverity,
          description: reportDesc.trim(),
        }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; report?: HazardReportRecord; error?: string }>(res);
      if (parsed.ok && parsed.data?.report) {
        setReports((prev) => [parsed.data!.report!, ...prev]);
        setReportTitle('');
        setReportArea('');
        setReportDesc('');
        setShowReportForm(false);
        setFeedback('Hazard report logged for Owner & Community Safety verification.');
      } else {
        setFeedback(parsed.error || 'Could not submit hazard report.');
      }
    } finally {
      setSubmitBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-[#14B8A6]/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
              Navia Safety Intelligence · {activeCity.city}, {activeCity.country}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              Danger Zone Alerts &amp; Safer Routing
            </h1>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Neutral, factual route advisories sourced from official government bulletins, local police desks, verified partners, and moderated traveler reports.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={activeCity.id}
              onChange={(e) => onSelectCity(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-white"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id} className="text-slate-900">
                  {c.city}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowReportForm((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Report Hazard</span>
            </button>
            <button
              type="button"
              onClick={onOpenSos}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Emergency SOS</span>
            </button>
          </div>
        </div>

        {/* Alert Sensitivity & Quiet Hours Bar */}
        <div className="rounded-xl bg-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Bell className="w-4 h-4 text-teal-300" />
            <span className="font-semibold">Alert Sensitivity:</span>
            {(['caution', 'warning', 'avoid'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => updatePrefs({ ...prefs, minSeverity: lvl })}
                className={`px-2.5 py-1 rounded-lg capitalize font-semibold cursor-pointer ${
                  prefs.minSeverity === lvl
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-white/10 text-slate-200'
                }`}
              >
                {lvl}+
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              updatePrefs({ ...prefs, quietHoursEnabled: !prefs.quietHoursEnabled })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold cursor-pointer ${
              prefs.quietHoursEnabled
                ? 'bg-emerald-600 text-white'
                : 'bg-white/10 text-slate-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              Quiet Hours (22:00–06:00): {prefs.quietHoursEnabled ? 'ON (Avoid & SOS Override)' : 'OFF'}
            </span>
          </button>
        </div>
      </section>

      {feedback && (
        <div className="rounded-xl border border-teal-400/50 bg-teal-50 dark:bg-teal-950/35 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-100">
          {feedback}
        </div>
      )}

      {/* Report Hazard Form */}
      {showReportForm && (
        <form
          onSubmit={(e) => void handleSubmitReport(e)}
          className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-3"
        >
          <div className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
            Submit Local Hazard or Road Disruption Report ({activeCity.city})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              required
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              placeholder="Short hazard headline (e.g. Flooded underpass)"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
            <input
              required
              type="text"
              value={reportArea}
              onChange={(e) => setReportArea(e.target.value)}
              placeholder="Street / neighborhood"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
            <select
              value={reportSeverity}
              onChange={(e) => setReportSeverity(e.target.value as DangerSeverity)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            >
              <option value="caution">Caution (Yellow)</option>
              <option value="warning">Warning (Orange)</option>
              <option value="avoid">Avoid (Red)</option>
            </select>
          </div>
          <textarea
            required
            rows={2}
            value={reportDesc}
            onChange={(e) => setReportDesc(e.target.value)}
            placeholder="Describe objective conditions (roadwork, storm flooding, official closure)..."
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowReportForm(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitBusy}
              className="px-4 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
            >
              {submitBusy ? 'Submitting...' : 'Submit for Safety Review'}
            </button>
          </div>
        </form>
      )}

      {/* Official Zone Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cityZones.map((zone) => {
          const isAvoid = zone.severity === 'avoid';
          const isWarning = zone.severity === 'warning';
          const mutedByQuiet = isQuietHoursNow && !isAvoid;
          const timeHighlighted =
            zone.timeRule === 'all_hours' ||
            (zone.timeRule === 'after_dark' && isAfterDarkNow);

          return (
            <article
              key={zone.id}
              className={`rounded-2xl border p-5 space-y-3 bg-white dark:bg-[#0B1D3A] ${
                isAvoid
                  ? 'border-red-500/60'
                  : isWarning
                    ? 'border-amber-500/50'
                    : 'border-slate-200 dark:border-teal-500/25'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase ${
                    isAvoid
                      ? 'bg-red-600 text-white'
                      : isWarning
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-amber-400/25 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <AlertOctagon className="w-3 h-3" />
                  <span>{zone.severity}</span>
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {zone.sourceName} · {zone.updatedDate}
                </span>
              </div>

              <div>
                <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
                  {zone.title}
                </h2>
                <div className="text-xs font-semibold text-[#0D9488] dark:text-teal-300 mt-0.5">
                  {zone.areaName} ·{' '}
                  {zone.timeRule === 'after_dark'
                    ? 'Elevated After Dark'
                    : zone.timeRule === 'rush_hour'
                      ? 'Rush Hour Advisory'
                      : 'All-Hours Advisory'}
                  {timeHighlighted ? ' (Active Window)' : ''}
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {zone.description}
              </p>

              <div className="rounded-xl bg-slate-50 dark:bg-[#061021] p-3 text-xs">
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  Safer Alternative:{' '}
                </span>
                <span className="text-slate-700 dark:text-slate-200">
                  {zone.saferAlternative}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onDirectionsTo(zone.saferAlternative, zone.coords)
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Show Safer Route</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUrgentModalZone(zone)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0B1D3A] dark:text-slate-200 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>Test Entry Warning</span>
                </button>
                {mutedByQuiet && (
                  <span className="text-[11px] text-slate-400">
                    Push paused during quiet hours
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Traveler-Reported Moderated Advisories */}
      {verifiedCityReports.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
          <div className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
            <span>Recent Community Hazard Reports ({verifiedCityReports.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {verifiedCityReports.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0B1D3A] dark:text-white">{r.title}</span>
                  <span className="px-2 py-0.5 rounded bg-teal-500/15 text-[#0D9488] dark:text-teal-300 font-semibold uppercase text-[10px]">
                    {r.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {r.areaName} · {r.reporterName}
                </div>
                <p className="text-slate-600 dark:text-slate-300">{r.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Disclaimer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3.5 text-[11px] text-slate-500 dark:text-slate-400">
        <strong>Safety Data Notice:</strong> Advisories combine public government bulletins, local police desks, verified destination partners, and moderated reports. Conditions change rapidly — always prioritize live police instructions and local emergency personnel.
      </div>

      {/* Full-Screen Urgent Zone Entry Modal */}
      {urgentModalZone && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] bg-red-950/90 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border-2 border-red-400 bg-white dark:bg-[#0B1D3A] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
                <ShieldAlert className="w-7 h-7 shrink-0" />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider">
                    Safety Zone Alert · {urgentModalZone.severity.toUpperCase()}
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
                    {urgentModalZone.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUrgentModalZone(null)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                aria-label="Close safety zone alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              <strong>Area:</strong> {urgentModalZone.areaName}. {urgentModalZone.description}
            </p>
            <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-500/30 p-3 text-xs text-teal-900 dark:text-teal-200">
              <strong>Recommended Action:</strong> {urgentModalZone.saferAlternative}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onDirectionsTo(urgentModalZone.saferAlternative, urgentModalZone.coords);
                  setUrgentModalZone(null);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Navigation className="w-4 h-4" />
                <span>Show a Safer Route</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUrgentModalZone(null);
                  onCallVerifiedDriver();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B1D3A] border border-teal-500/30 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <PhoneCall className="w-4 h-4 text-teal-300" />
                <span>Call a Verified Driver</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUrgentModalZone(null);
                  onShareLocationWithFamily();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EA580C] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Radio className="w-4 h-4" />
                <span>Share Location with Family</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUrgentModalZone(null);
                  onOpenSos();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Open SOS</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
