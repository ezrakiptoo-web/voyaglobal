export interface WhiteLabelConfig {
  appName: string;
  tagline: string;
  primaryColorHex: string;
  accentColorHex: string;
  defaultCityId: string;
  supportEmail: string;
  showPoweredByVoya: boolean;
}

export const DEFAULT_WHITE_LABEL_CONFIG: WhiteLabelConfig = {
  appName: 'NaviaGlobal',
  tagline: 'Explore · Protect · Settle Anywhere',
  primaryColorHex: '#0B1D3A',
  accentColorHex: '#0D9488',
  defaultCityId: 'nairobi',
  supportEmail: 'concierge@naviaglobal.app',
  showPoweredByVoya: true,
};

const STORAGE_KEY = 'vg_white_label_config_v1';
export const WHITE_LABEL_EVENT = 'vg:whitelabel-updated';

export function loadWhiteLabelConfig(): WhiteLabelConfig {
  if (typeof window === 'undefined') return DEFAULT_WHITE_LABEL_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WHITE_LABEL_CONFIG;
    const parsed = JSON.parse(raw) as Partial<WhiteLabelConfig>;
    return {
      appName: (parsed.appName || DEFAULT_WHITE_LABEL_CONFIG.appName).trim().slice(0, 40),
      tagline: (parsed.tagline || DEFAULT_WHITE_LABEL_CONFIG.tagline).trim().slice(0, 90),
      primaryColorHex: /^#[0-9a-fA-F]{6}$/.test(parsed.primaryColorHex || '')
        ? parsed.primaryColorHex!
        : DEFAULT_WHITE_LABEL_CONFIG.primaryColorHex,
      accentColorHex: /^#[0-9a-fA-F]{6}$/.test(parsed.accentColorHex || '')
        ? parsed.accentColorHex!
        : DEFAULT_WHITE_LABEL_CONFIG.accentColorHex,
      defaultCityId: parsed.defaultCityId || DEFAULT_WHITE_LABEL_CONFIG.defaultCityId,
      supportEmail: (parsed.supportEmail || DEFAULT_WHITE_LABEL_CONFIG.supportEmail).slice(0, 120),
      showPoweredByVoya:
        typeof parsed.showPoweredByVoya === 'boolean'
          ? parsed.showPoweredByVoya
          : DEFAULT_WHITE_LABEL_CONFIG.showPoweredByVoya,
    };
  } catch {
    return DEFAULT_WHITE_LABEL_CONFIG;
  }
}

export function saveWhiteLabelConfig(next: WhiteLabelConfig): WhiteLabelConfig {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(WHITE_LABEL_EVENT, { detail: next }));
    } catch {
      // Ignore quota failures cleanly
    }
  }
  return next;
}
