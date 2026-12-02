import type { DestinationTaxonomyJson } from '../types';
import { registerExtraDestinations } from './globalData';

// Automatically imports every JSON file dropped in src/data/destinations/*.json
const rawJsonModules = import.meta.glob('./destinations/*.json', {
  eager: true,
}) as Record<string, { default?: DestinationTaxonomyJson } | DestinationTaxonomyJson>;

export const BUNDLED_DESTINATIONS: DestinationTaxonomyJson[] = Object.values(
  rawJsonModules
)
  .map((mod) =>
    'default' in mod && mod.default
      ? mod.default
      : (mod as DestinationTaxonomyJson)
  )
  .filter(
    (item): item is DestinationTaxonomyJson =>
      Boolean(item && item.id && item.city && item.country)
  )
  .sort((a, b) => {
    if (a.id === 'nairobi') return -1;
    if (b.id === 'nairobi') return 1;
    if (a.countryCode === 'KE' && b.countryCode !== 'KE') return -1;
    if (b.countryCode === 'KE' && a.countryCode !== 'KE') return 1;
    return a.city.localeCompare(b.city);
  });

registerExtraDestinations(BUNDLED_DESTINATIONS);
