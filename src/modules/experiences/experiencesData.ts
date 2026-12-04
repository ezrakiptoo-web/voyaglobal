export type ExperienceKind = 'local_host' | 'skill' | 'sunrise_sunset';

export interface CuratedExperienceItem {
  id: string;
  cityId: string;
  kind: ExperienceKind;
  title: string;
  hostName: string;
  hostBio: string;
  verifiedHost: boolean;
  wildlifeSafe: boolean;
  priceUsd: number;
  durationLabel: string;
  groupSize: string;
  levelOrTiming: string;
  menuOrCurriculum: string;
  dietaryOrBring: string;
  houseRules: string;
  smartPriceTip: {
    action: 'book_now' | 'wait';
    reason: string;
  };
  impactScore: {
    overall: number;
    localJobsSupported: number;
    communityRevenuePct: number;
    ecoFootprintLabel: string;
  };
  addOns?: Array<{ label: string; priceUsd: number }>;
  imageUrl: string;
}

export interface SecretDealDrop {
  id: string;
  cityId: string;
  title: string;
  partnerName: string;
  regularUsd: number;
  secretUsd: number;
  endsInHours: number;
  spotsLeft: number;
}

export interface LocalMeetupHost {
  id: string;
  cityId: string;
  name: string;
  languages: string;
  interests: string;
  suggestedPublicCafe: string;
  verifiedSince: string;
}

export const CURATED_EXPERIENCES: CuratedExperienceItem[] = [
  {
    id: 'exp-nbo-dinner',
    cityId: 'nairobi',
    kind: 'local_host',
    title: 'Karen Courtyard Nyama, Ugali & Storytelling Dinner',
    hostName: 'Mama Beatrice & Family',
    hostBio: 'Cookbook author & 12-year Karen neighborhood host.',
    verifiedHost: true,
    wildlifeSafe: false,
    priceUsd: 42,
    durationLabel: '3 hours (18:30–21:30)',
    groupSize: '2–8 travelers',
    levelOrTiming: 'Evening family meal',
    menuOrCurriculum: 'Charcoal-grilled nyama choma, organic sukuma wiki, roasted maize, mango kulfi & hibiscus chai.',
    dietaryOrBring: 'Vegetarian & halal plates prepared separately; inform 24h prior.',
    houseRules: 'Shoes off indoors; photography with host consent only; smoke-free garden.',
    smartPriceTip: {
      action: 'book_now',
      reason: 'High weekend host demand (~85% booked this month, estimated).',
    },
    impactScore: {
      overall: 96,
      localJobsSupported: 4,
      communityRevenuePct: 88,
      ecoFootprintLabel: 'Low-carbon farm-to-table',
    },
    imageUrl: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=75',
  },
  {
    id: 'exp-nbo-weaving',
    cityId: 'nairobi',
    kind: 'skill',
    title: 'Kiondo Sisal Basket Weaving & Natural Dye Workshop',
    hostName: 'Wambui Craft Collective',
    hostBio: 'Women-led cooperative preserving central highland weaving techniques.',
    verifiedHost: true,
    wildlifeSafe: true,
    priceUsd: 35,
    durationLabel: '2.5 hours',
    groupSize: 'Max 6 learners',
    levelOrTiming: 'Beginner-friendly',
    menuOrCurriculum: 'Dye sisal fibers using bark & hibiscus, learn two-strand spiral lock, take home your woven pouch.',
    dietaryOrBring: 'All fibers, needles & herbal tea included. Bring reusable water bottle.',
    houseRules: 'All materials fair-trade sourced; no synthetic dyes.',
    smartPriceTip: {
      action: 'wait',
      reason: 'Mid-week morning slots typically stay open until 48h before (estimate).',
    },
    impactScore: {
      overall: 98,
      localJobsSupported: 6,
      communityRevenuePct: 92,
      ecoFootprintLabel: 'Zero-waste plant fibers',
    },
    imageUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=75',
  },
  {
    id: 'exp-nbo-sunset',
    cityId: 'nairobi',
    kind: 'sunrise_sunset',
    title: 'Ngong Hills Golden-Hour Ridge Walk & Picnic',
    hostName: 'Samuel Kiprop (KWS Certified Guide)',
    hostBio: 'Botanist and ethical wildlife guide with 410+ verified tours.',
    verifiedHost: true,
    wildlifeSafe: true,
    priceUsd: 48,
    durationLabel: '3 hours (16:00–19:00)',
    groupSize: '2–10 travelers',
    levelOrTiming: 'Sunset Peak 18:27 EAT',
    menuOrCurriculum: 'Ridge trail walk above the Rift Valley with telescope wildlife spotting and sunset picnic.',
    dietaryOrBring: 'Windbreaker & trail shoes recommended.',
    houseRules: 'Stay on marked trails, zero single-use plastics, 100m wildlife buffer.',
    smartPriceTip: {
      action: 'book_now',
      reason: 'Clear-sky dry season window pushes sunset slots fast (estimate).',
    },
    impactScore: {
      overall: 95,
      localJobsSupported: 3,
      communityRevenuePct: 84,
      ecoFootprintLabel: 'On-foot zero emission',
    },
    addOns: [
      { label: 'Artisanal Maasai Chai Picnic Basket', priceUsd: 16 },
      { label: 'Pro Portrait Photographer (25 edited shots)', priceUsd: 28 },
    ],
    imageUrl: 'https://images.unsplash.com/photo-1489392191049-fc10c97e64b6?auto=format&fit=crop&w=800&q=75',
  },
  {
    id: 'exp-tokyo-ramen',
    cityId: 'tokyo',
    kind: 'skill',
    title: 'Hand-Cut Dashi & Vegetarian Ramen Masterclass',
    hostName: 'Chef Kenji Sato',
    hostBio: 'Third-generation noodle artisan in Yanaka.',
    verifiedHost: true,
    wildlifeSafe: false,
    priceUsd: 68,
    durationLabel: '2.5 hours',
    groupSize: '2–6 learners',
    levelOrTiming: 'All skill levels',
    menuOrCurriculum: 'Knead kansui dough, simmer kombu-shiitake tare, plate 2 full bowls.',
    dietaryOrBring: 'Vegan/vegetarian friendly; aprons provided.',
    houseRules: 'Arrive 10 min early; no strong perfume in kitchen.',
    smartPriceTip: {
      action: 'book_now',
      reason: 'Small 6-seat kitchen fills 5 days out (estimate).',
    },
    impactScore: {
      overall: 91,
      localJobsSupported: 3,
      communityRevenuePct: 85,
      ecoFootprintLabel: 'Local seasonal produce',
    },
    imageUrl: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=75',
  },
  {
    id: 'exp-bali-surf',
    cityId: 'bali',
    kind: 'skill',
    title: 'Dawn Reef-Safe Surf Lesson & Gamelan Circle',
    hostName: 'Made & Kuta Ocean School',
    hostBio: 'Certified ocean lifeguards & reef conservation volunteers.',
    verifiedHost: true,
    wildlifeSafe: true,
    priceUsd: 39,
    durationLabel: '3 hours (06:15–09:15)',
    groupSize: '1–4 per coach',
    levelOrTiming: 'Beginner / Intermediate',
    menuOrCurriculum: 'Ocean safety briefing, pop-up mechanics, 90m coached wave session & coral clean-up.',
    dietaryOrBring: 'Reef-safe sunscreen & rashguard supplied.',
    houseRules: 'Zero coral contact policy; reef-safe zinc only.',
    smartPriceTip: {
      action: 'wait',
      reason: 'Early morning slots have flexible availability (estimate).',
    },
    impactScore: {
      overall: 97,
      localJobsSupported: 5,
      communityRevenuePct: 90,
      ecoFootprintLabel: 'Reef-safe & plastic cleanup',
    },
    imageUrl: 'https://images.unsplash.com/photo-1502680390469-be75c86b636f?auto=format&fit=crop&w=800&q=75',
  },
  {
    id: 'exp-london-evening',
    cityId: 'london',
    kind: 'local_host',
    title: 'Brixton Heritage Supper Club & Vinyl Listening Evening',
    hostName: 'Clara & Winston Powell',
    hostBio: 'Musicians & culinary historians hosting intimate Sunday roasts.',
    verifiedHost: true,
    wildlifeSafe: false,
    priceUsd: 58,
    durationLabel: '3 hours',
    groupSize: '4–10 guests',
    levelOrTiming: 'Evening cultural dinner',
    menuOrCurriculum: '3-course Caribbean-British fusion supper + curated vinyl stories.',
    dietaryOrBring: 'Plant-based & gluten-free options available.',
    houseRules: 'Respectful conversation; public transit 3 min walk away.',
    smartPriceTip: {
      action: 'book_now',
      reason: 'Limited to 2 evenings per week (estimate).',
    },
    impactScore: {
      overall: 92,
      localJobsSupported: 4,
      communityRevenuePct: 86,
      ecoFootprintLabel: 'Local Borough Market sourcing',
    },
    imageUrl: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=75',
  },
];

export const SECRET_DEALS: SecretDealDrop[] = [
  {
    id: 'deal-1',
    cityId: 'nairobi',
    title: 'Private Dawn Rhino Sanctuary Walk + Bush Breakfast',
    partnerName: 'Nairobi Wildlife Trust Desk',
    regularUsd: 135,
    secretUsd: 89,
    endsInHours: 14,
    spotsLeft: 4,
  },
  {
    id: 'deal-2',
    cityId: 'capetown',
    title: 'Table Mountain First-Cableway Sunrise & Penguin Cove Van',
    partnerName: 'Cape Peninsula Verified Guides',
    regularUsd: 118,
    secretUsd: 79,
    endsInHours: 9,
    spotsLeft: 3,
  },
  {
    id: 'deal-3',
    cityId: 'paris',
    title: 'After-Hours Montmartre Bakery & Jazz Walk',
    partnerName: 'Atelier Lumière Hosts',
    regularUsd: 95,
    secretUsd: 64,
    endsInHours: 19,
    spotsLeft: 5,
  },
];

export const LOCAL_MEETUP_HOSTS: LocalMeetupHost[] = [
  {
    id: 'meet-1',
    cityId: 'nairobi',
    name: 'Wanjiru N. (Verified Architect)',
    languages: 'English, Swahili, French',
    interests: 'Modern East African design, single-origin coffee, bookshops',
    suggestedPublicCafe: 'Spring Valley Coffee · Kilimani (Public Patio)',
    verifiedSince: '2024',
  },
  {
    id: 'meet-2',
    cityId: 'tokyo',
    name: 'Haruto T. (Verified Neighborhood Docent)',
    languages: 'Japanese, English',
    interests: 'Kissaten coffee culture, vintage cameras, alley architecture',
    suggestedPublicCafe: 'Kayaba Coffee · Yanaka (Public Dining Hall)',
    verifiedSince: '2023',
  },
  {
    id: 'meet-3',
    cityId: 'london',
    name: 'Priya S. (Verified Museum Volunteer)',
    languages: 'English, Hindi',
    interests: 'South Bank theatre, hidden parks, specialty tea',
    suggestedPublicCafe: 'Tate Modern Espresso Bar (Public Atrium)',
    verifiedSince: '2024',
  },
];

export const BUCKET_LIST_CATEGORIES = [
  'Signature Landmarks',
  'Local Food & Markets',
  'Nature & Sunsets',
  'Art, Music & Craft',
  'Community & Slow Travel',
];

export function build100BucketListForCity(cityName: string): Array<{
  id: number;
  title: string;
  category: string;
}> {
  const templates = [
    `Watch sunrise at ${cityName}'s highest lookout`,
    `Taste a classic morning street breakfast in ${cityName}`,
    `Visit the central fresh produce market with a local`,
    `Ride public transit across two neighborhoods`,
    `Try a small-batch local coffee or tea house`,
    `Book a Navia Verified neighborhood walking tour`,
    `Collect a traditional craft or textile workshop stamp`,
    `Learn 5 greeting phrases in the local language`,
    `Explore an independent museum or heritage gallery`,
    `Join a sunset club viewpoint walk`,
  ];
  const items: Array<{ id: number; title: string; category: string }> = [];
  for (let i = 1; i <= 100; i++) {
    const base = templates[(i - 1) % templates.length];
    const variantNum = Math.ceil(i / templates.length);
    items.push({
      id: i,
      title: variantNum === 1 ? base : `${base} · Edition #${variantNum}`,
      category: BUCKET_LIST_CATEGORIES[(i - 1) % BUCKET_LIST_CATEGORIES.length],
    });
  }
  return items;
}
