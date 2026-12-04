import {
  AIRPORT_HUBS,
  GLOBAL_CITIES,
  MOBILITY_LISTINGS,
  STAY_LISTINGS,
} from '../../data/globalData';

export type CallContactGroup = 'family' | 'friends' | 'guide_partner' | 'concierge';

export interface VoipContactRecord {
  id: string;
  name: string;
  username: string;
  phone: string;
  group: CallContactGroup;
  online: boolean;
  favorite: boolean;
  blocked: boolean;
  city?: string;
  roleHint?: 'stay_host' | 'mobility_driver' | 'aviation_desk' | 'support' | 'family';
  activeBookingId?: string;
  isCustom?: boolean;
}

export interface CallHistoryRecord {
  id: string;
  contactName: string;
  mode: 'audio' | 'video' | 'group';
  direction: 'outgoing' | 'incoming' | 'missed';
  durationSec: number;
  lowDataMode: boolean;
  roomCode?: string;
  createdAtMs: number;
}

export const INITIAL_VOIP_CONTACTS: VoipContactRecord[] = [
  {
    id: 'vc-fam-1',
    name: 'Grace Wanjiku',
    username: '@gracew',
    phone: '+254 722 334 910',
    group: 'family',
    roleHint: 'family',
    online: true,
    favorite: true,
    blocked: false,
  },
  {
    id: 'vc-fam-2',
    name: 'David Kimani',
    username: '@dkimani',
    phone: '+254 733 901 224',
    group: 'family',
    roleHint: 'family',
    online: true,
    favorite: true,
    blocked: false,
  },
  {
    id: 'vc-friend-1',
    name: 'Amina Hassan',
    username: '@aminatravels',
    phone: '+44 7700 900412',
    group: 'friends',
    roleHint: 'family',
    online: true,
    favorite: false,
    blocked: false,
  },
  {
    id: 'vc-guide-1',
    name: 'Samuel Kiprop (Verified Safari Driver)',
    username: '@kiprop_safari',
    phone: '+254 711 882 340',
    group: 'guide_partner',
    roleHint: 'mobility_driver',
    city: 'Nairobi',
    online: true,
    favorite: false,
    blocked: false,
  },
];

export const INITIAL_CALL_HISTORY: CallHistoryRecord[] = [
  {
    id: 'ch-1',
    contactName: 'Grace Wanjiku',
    mode: 'video',
    direction: 'outgoing',
    durationSec: 264,
    lowDataMode: false,
    createdAtMs: Date.now() - 3600000 * 3,
  },
  {
    id: 'ch-2',
    contactName: 'Samuel Kiprop (Verified Safari Driver)',
    mode: 'audio',
    direction: 'missed',
    durationSec: 0,
    lowDataMode: true,
    createdAtMs: Date.now() - 86400000,
  },
];

/**
 * Builds destination-aware global concierge & local partner lines for the active city.
 */
export function buildCityDeskContacts(cityId: string): VoipContactRecord[] {
  const city = GLOBAL_CITIES.find((c) => c.id === cityId) || GLOBAL_CITIES[0];
  const stay = STAY_LISTINGS.find((s) => s.cityId === city.id);
  const ride = MOBILITY_LISTINGS.find((m) => m.cityId === city.id);
  const airport = AIRPORT_HUBS.find((a) => a.cityId === city.id);

  const desks: VoipContactRecord[] = [
    {
      id: `desk-concierge-${city.id}`,
      name: `NaviaGlobal 24/7 Concierge (${city.city})`,
      username: `@navia_${city.id}`,
      phone: city.emergency.touristPolice || '+1 800 555 0199',
      group: 'concierge',
      roleHint: 'support',
      city: city.city,
      online: true,
      favorite: true,
      blocked: false,
    },
  ];

  if (stay) {
    desks.push({
      id: `desk-stay-${stay.id}`,
      name: `${stay.title} Host`,
      username: `@host_${stay.id}`,
      phone: stay.phone,
      group: 'guide_partner',
      roleHint: 'stay_host',
      city: stay.city,
      online: true,
      favorite: false,
      blocked: false,
    });
  }

  if (ride) {
    desks.push({
      id: `desk-ride-${ride.id}`,
      name: `${ride.operator} (${city.city})`,
      username: `@ride_${ride.id}`,
      phone: ride.phone,
      group: 'guide_partner',
      roleHint: 'mobility_driver',
      city: ride.city,
      online: true,
      favorite: false,
      blocked: false,
    });
  }

  if (airport) {
    desks.push({
      id: `desk-air-${airport.iata}`,
      name: `${airport.airportName} (${airport.iata}) Desk`,
      username: `@desk_${airport.iata.toLowerCase()}`,
      phone: airport.phone,
      group: 'concierge',
      roleHint: 'aviation_desk',
      city: airport.city,
      online: true,
      favorite: false,
      blocked: false,
    });
  }

  return desks;
}
