import {
  FileText,
  Headphones,
  HelpCircle,
  Lock,
  Mail,
  Phone,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

export type LegalDocType = 'terms' | 'privacy' | 'refunds' | 'support';

interface LegalTrustModalsProps {
  openDoc: LegalDocType | null;
  onClose: () => void;
  onOpenLiveConcierge?: () => void;
  onOpenRescue?: () => void;
}

export function LegalTrustModals({
  openDoc,
  onClose,
  onOpenLiveConcierge,
  onOpenRescue,
}: LegalTrustModalsProps) {
  if (!openDoc) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="NaviaGlobal Legal and Trust Center"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0B1D3A] shadow-2xl p-6 space-y-5 my-8">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            {openDoc === 'terms' && <FileText className="w-5 h-5 text-[#0D9488]" />}
            {openDoc === 'privacy' && <Lock className="w-5 h-5 text-[#0D9488]" />}
            {openDoc === 'refunds' && <RotateCcw className="w-5 h-5 text-[#0D9488]" />}
            {openDoc === 'support' && <Headphones className="w-5 h-5 text-[#0D9488]" />}
            <div>
              <h3 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
                {openDoc === 'terms' && 'Terms of Service'}
                {openDoc === 'privacy' && 'Privacy & Data Protection Policy'}
                {openDoc === 'refunds' && 'Refund, Cancellation & Escrow Policy'}
                {openDoc === 'support' && '24/7 Global Support & Incident Desk'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                NaviaGlobal Platform Compliance · Effective 2026
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-4 max-h-[60vh] overflow-y-auto pr-2 leading-relaxed">
          {openDoc === 'terms' && (
            <>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">1. Verified Global Platform</div>
                <p>
                  NaviaGlobal operates a verified marketplace connecting travelers with certified accommodations, safari operators, chauffeur mobility, and local photographers worldwide. By booking or listing, you agree to these universal terms.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">2. Escrow Booking &amp; Settlements</div>
                <p>
                  All payments processed via M-Pesa, debit/credit cards, PayPal, or Spending Wallet are held in secure escrow. Payouts to verified partners are released upon confirmed guest arrival, protecting travelers from fraudulent listings.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">3. Traveler Trust &amp; ID Verification</div>
                <p>
                  Travelers who complete the one-time Traveler Trust verification agree to present valid identification matching their reservation upon check-in. Hosts may decline unverified parties in sensitive wildlife or remote regions.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">4. Local Laws &amp; Safety Compliance</div>
                <p>
                  Users must adhere to national park regulations, wildlife distancing norms, anti-plastic legislation, and local laws in every visited territory.
                </p>
              </div>
            </>
          )}

          {openDoc === 'privacy' && (
            <>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">1. Zero-Telemetry &amp; Privacy First</div>
                <p>
                  NaviaGlobal does not sell your travel location, itinerary, or identity data to third-party ad brokers. Your trip history and documents remain private to your account.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">2. AES-GCM Encrypted Document Vault</div>
                <p>
                  Passports, boarding passes, and medical cards stored in the Document Vault are encrypted client-side using industry-standard AES-GCM. Pinned offline cards are cached on your physical device for emergency access without cellular network access.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">3. GDPR &amp; CCPA Right to Delete</div>
                <p>
                  You retain full ownership of your data. You may download a complete JSON export of your profile, bookings, and journal entries or permanently wipe your entire vault and account with one click in Traveler Profile &gt; Privacy &amp; Data Center.
                </p>
              </div>
            </>
          )}

          {openDoc === 'refunds' && (
            <>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">1. 24-Hour Free Cancellation Grace</div>
                <p>
                  Bookings canceled within 24 hours of confirmation receive a 100% refund credited back to your original payment method or instant Navia Spending Wallet.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">2. Verified Host No-Show Guarantee</div>
                <p>
                  If a host, driver, or tour guide fails to show up or provide access, NaviaGlobal guarantees immediate full refund plus re-booking assistance with a verified partner.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-bold text-[#0B1D3A] dark:text-white">3. Force Majeure &amp; Weather Disruptions</div>
                <p>
                  Flight cancellations, severe weather warnings, or declared border closures qualify for full refunds or free date re-scheduling under our Traveler Protection Program.
                </p>
              </div>
            </>
          )}

          {openDoc === 'support' && (
            <>
              <div className="p-3.5 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-500/25 space-y-2">
                <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-[#0D9488]" />
                  <span>24/7 Global Traveler &amp; Incident Desk</span>
                </div>
                <p>
                  Our dedicated dispatch team operates across time zones (London, Nairobi, Tokyo, New York) to resolve flight delays, hotel lockouts, and emergency claims.
                </p>
                <div className="pt-2 flex flex-wrap gap-2">
                  {onOpenLiveConcierge && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenLiveConcierge();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                    >
                      Open Live Concierge Chat
                    </button>
                  )}
                  {onOpenRescue && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRescue();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Open Rescue SOS
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]">
                  <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span>Email Inquiries</span>
                  </div>
                  <div className="font-mono text-xs text-[#0D9488] mt-1">
                    support@naviaglobal.com
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Average reply &lt; 15 mins</div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]">
                  <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-rose-500" />
                    <span>Emergency Hotline</span>
                  </div>
                  <div className="font-mono text-xs font-bold text-[#0B1D3A] dark:text-white mt-1">
                    +1 (800) 555-NAVIA / +254 20 271 2840
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Toll-free worldwide dispatch</div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
