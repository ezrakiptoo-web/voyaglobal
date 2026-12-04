import { getCountryConfig } from '../config/countryConfig';
import type {
  AirportHub,
  AviationListing,
  CityHub,
  DangerZoneRecord,
  DestinationTaxonomyJson,
  GlobalSeasonalEvent,
  HotelListing,
  MobilityListing,
  PointOfInterest,
  StayListing,
} from '../types';

import heroGlobalPenthouseImg from '../assets/images/hero_global_penthouse_1794553360065.jpg';
import staySafariVillaImg from '../assets/images/stay_safari_villa_1794553360443.jpg';
import stayTokyoLoftImg from '../assets/images/stay_tokyo_loft_1794553360941.jpg';
import mobilityExecutiveFleetImg from '../assets/images/mobility_executive_fleet_1794553358838.jpg';
import aviationPrivateHeliImg from '../assets/images/aviation_private_heli_1794553361511.jpg';
import hotelLuxuryLobbyImg from '../assets/images/hotel_luxury_lobby_1794558266265.jpg';
import hotelResortPoolImg from '../assets/images/hotel_resort_pool_1794558267056.jpg';
import hotelPanoramicSuiteImg from '../assets/images/hotel_panoramic_suite_1794558266716.jpg';

const PHOTO_BY_KEY: Record<DestinationTaxonomyJson['photoKey'], string> = {
  hero_penthouse: heroGlobalPenthouseImg,
  safari_villa: staySafariVillaImg,
  tokyo_loft: stayTokyoLoftImg,
  executive_fleet: mobilityExecutiveFleetImg,
  private_heli: aviationPrivateHeliImg,
  hotel_lobby: hotelLuxuryLobbyImg,
  hotel_resort: hotelResortPoolImg,
  hotel_suite: hotelPanoramicSuiteImg,
};

export function resolveDestinationPhoto(
  key?: DestinationTaxonomyJson['photoKey']
): string {
  return (key && PHOTO_BY_KEY[key]) || heroGlobalPenthouseImg;
}

export function destinationToCityHub(dest: DestinationTaxonomyJson): CityHub {
  const countryCfg = getCountryConfig(dest.countryCode || dest.country);
  return {
    id: dest.id,
    city: dest.city,
    country: dest.country,
    region: dest.region,
    center: dest.coordinates,
    knownFor: dest.knownFor || dest.overview,
    highlights: dest.highlights || [],
    currency: `${countryCfg.currencyCode} (${dest.currencyCode})`,
    bestSeason: dest.bestSeason,
    localCustoms: `${dest.localEtiquette} ${dest.safetyNotes}`.trim(),
    emergency: countryCfg.emergency,
  };
}

export function destinationToAirportHub(dest: DestinationTaxonomyJson): AirportHub {
  const countryCfg = getCountryConfig(dest.countryCode || dest.country);
  return {
    cityId: dest.id,
    iata: dest.airportIata || dest.id.slice(0, 3).toUpperCase(),
    airportName: dest.airportName || `${dest.city} International Airport`,
    city: dest.city,
    country: dest.country,
    terminal: 'Terminal 1 · International',
    phone: countryCfg.emergency.touristPolice || countryCfg.emergency.police,
    coordinates: dest.coordinates,
  };
}

export function destinationToStays(dest: DestinationTaxonomyJson): StayListing[] {
  const photo = resolveDestinationPhoto(dest.photoKey);
  const countryCfg = getCountryConfig(dest.countryCode || dest.country);
  const phone =
    countryCfg.emergency.hospitals?.[0]?.phone || countryCfg.emergency.embassySupport;
  const budgetNight = dest.typicalPricesUsd?.budgetStayNight || 75;
  const midNight = dest.typicalPricesUsd?.midHotelNight || 175;

  return [
    {
      id: `stay-${dest.id}-boutique`,
      cityId: dest.id,
      city: dest.city,
      country: dest.country,
      subtype: 'Airbnb',
      title: `${dest.city} Skyline Residence · Navia Verified`,
      neighborhood: dest.region,
      nightlyUsd: budgetNight,
      commissionRate: 0.12,
      rating: 4.91,
      guests: 3,
      bedrooms: 1,
      phone,
      image: photo,
      coordinates: {
        lat: Number((dest.coordinates.lat + 0.008).toFixed(4)),
        lng: Number((dest.coordinates.lng - 0.006).toFixed(4)),
      },
      amenities: [
        'High-Speed Wi-Fi',
        '24h Self Check-In',
        'Kitchenette',
        'Airport Transfer Option',
      ],
      originalNightlyUsd: Math.round(budgetNight * 1.18),
      flashDropActive: dest.discoveryTags?.includes('trending'),
    },
    {
      id: `stay-${dest.id}-penthouse`,
      cityId: dest.id,
      city: dest.city,
      country: dest.country,
      subtype: 'Penthouse',
      title: `${dest.city} Heritage Terrace Suite`,
      neighborhood: dest.highlights?.[0]
        ? `Near ${dest.highlights[0]}`
        : dest.region,
      nightlyUsd: Math.round(midNight * 1.15),
      commissionRate: 0.12,
      rating: 4.95,
      guests: 4,
      bedrooms: 2,
      phone,
      image: PHOTO_BY_KEY.hotel_suite,
      coordinates: {
        lat: Number((dest.coordinates.lat - 0.007).toFixed(4)),
        lng: Number((dest.coordinates.lng + 0.009).toFixed(4)),
      },
      amenities: [
        'Panoramic Terrace',
        'Concierge Desk',
        'Breakfast Option',
        'Escrow Protected',
      ],
    },
  ];
}

export function destinationToHotels(dest: DestinationTaxonomyJson): HotelListing[] {
  const photo = resolveDestinationPhoto(dest.photoKey);
  const countryCfg = getCountryConfig(dest.countryCode || dest.country);
  const phone =
    countryCfg.emergency.hospitals?.[0]?.phone || countryCfg.emergency.embassySupport;
  const midNight = dest.typicalPricesUsd?.midHotelNight || 185;

  return [
    {
      id: `htl-${dest.id}-grand`,
      cityId: dest.id,
      city: dest.city,
      country: dest.country,
      neighborhood: `${dest.region} Central`,
      name: `Navia Grand ${dest.city} Sanctuary`,
      brand: 'NaviaGlobal Signature',
      tier: '5-Star Luxury',
      starRating: 5,
      reviewScore: 4.94,
      reviewCount: 318,
      baseNightlyUsd: midNight,
      originalNightlyUsd: Math.round(midNight * 1.16),
      flashDropActive: dest.discoveryTags?.includes('best_this_month'),
      commissionRate: 0.12,
      phone,
      image: photo,
      coordinates: {
        lat: Number((dest.coordinates.lat + 0.004).toFixed(4)),
        lng: Number((dest.coordinates.lng + 0.005).toFixed(4)),
      },
      checkInTime: '14:00',
      checkOutTime: '12:00',
      highlights: (dest.highlights || []).slice(0, 3),
      amenities: ['Pool', 'Spa & Gym', 'Airport Shuttle', 'Breakfast Included'],
      freeCancellation: true,
    },
  ];
}

export function destinationToMobility(
  dest: DestinationTaxonomyJson
): MobilityListing[] {
  const countryCfg = getCountryConfig(dest.countryCode || dest.country);
  const phone = countryCfg.emergency.touristPolice || countryCfg.emergency.police;
  const transferUsd = dest.typicalPricesUsd?.airportTransfer || 26;

  return [
    {
      id: `mob-${dest.id}-airport`,
      cityId: dest.id,
      city: dest.city,
      country: dest.country,
      mode: 'taxi',
      title: `${dest.airportIata} Airport Express Sedan (${dest.city})`,
      operator: `Navia Verified Mobility · ${dest.city}`,
      vehicleClass: 'Executive Hybrid Sedan',
      priceUsd: transferUsd,
      unitLabel: 'transfer',
      commissionRate: 0.1,
      phone,
      image: PHOTO_BY_KEY.executive_fleet,
      coordinates: dest.coordinates,
    },
  ];
}

export function destinationToAviation(
  dest: DestinationTaxonomyJson
): AviationListing[] {
  const countryCfg = getCountryConfig(dest.countryCode || dest.country);
  const phone = countryCfg.emergency.touristPolice || countryCfg.emergency.police;
  return [
    {
      id: `av-${dest.id}-airport`,
      cityId: dest.id,
      city: dest.city,
      country: dest.country,
      kind: 'airport',
      title: dest.airportName,
      operatorOrCode: `${dest.airportIata} Hub`,
      routeOrTerminal: `${dest.city} · International Lounge & Layover Desk`,
      priceUsd: 35,
      commissionRate: 0.1,
      phone,
      image: PHOTO_BY_KEY.private_heli,
      coordinates: dest.coordinates,
    },
  ];
}

export function destinationToPois(dest: DestinationTaxonomyJson): PointOfInterest[] {
  return (dest.topPlaces || []).map((place) => ({
    id: place.id,
    cityId: dest.id,
    city: dest.city,
    country: dest.country,
    kind: 'tourist_site' as const,
    name: place.name,
    categoryLabel: place.categoryLabel,
    description: place.description,
    phone: place.phone,
    hours: place.hours,
    coordinates: place.coordinates,
  }));
}

export function destinationToFestivals(
  dest: DestinationTaxonomyJson
): GlobalSeasonalEvent[] {
  if (dest.festivals && dest.festivals.length > 0) {
    return dest.festivals;
  }
  const monthIdx = dest.bestMonths?.[0] || 6;
  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  return [
    {
      id: `ev-${dest.id}-peak`,
      cityId: dest.id,
      countryCode: dest.countryCode,
      title: `${dest.city} Peak Cultural & Culinary Season`,
      monthLabel: monthNames[(monthIdx - 1 + 12) % 12],
      datesLabel: dest.bestSeason,
      crowdLevel: 'High',
      priceImpactPct: 18,
      summary: `Ideal weather window across ${dest.city}. Book Navia Verified stays 3–4 weeks ahead for best value.`,
    },
  ];
}

export function destinationToDangerZones(
  dest: DestinationTaxonomyJson
): DangerZoneRecord[] {
  if (!dest.dangerZoneNote) return [];
  return [
    {
      id: `dz-${dest.id}-1`,
      cityId: dest.id,
      title: dest.dangerZoneNote.title,
      areaName: dest.dangerZoneNote.areaName,
      severity: dest.dangerZoneNote.severity,
      sourceName: dest.dangerZoneNote.sourceName,
      sourceType: 'government',
      updatedDate: dest.dangerZoneNote.updatedDate,
      description: dest.dangerZoneNote.description,
      saferAlternative: dest.dangerZoneNote.saferAlternative,
      timeRule: dest.dangerZoneNote.timeRule,
      coords: dest.coordinates,
      radiusMeters: 900,
      active: true,
    },
  ];
}
