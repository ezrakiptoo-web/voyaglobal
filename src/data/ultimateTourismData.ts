import {
  IMG_EXECUTIVE_FLEET,
  IMG_HAPPY_TRAVELERS,
  IMG_HERO_PENTHOUSE,
  IMG_HOTEL_LOBBY,
  IMG_HOTEL_RESORT,
  IMG_HOTEL_SUITE,
  IMG_PRIVATE_HELI,
  IMG_SAFARI_VILLA,
  IMG_TOKYO_LOFT,
} from './globalData';

export interface CityShowcaseVisual {
  cityId: string;
  tagline: string;
  image: string;
  tempC: number;
  weatherLabel: string;
  sunrise: string;
  sunset: string;
  crowdStatus: 'Quiet' | 'Moderate' | 'Vibrant';
  vibes: string[];
  avgDailyUsd: number;
}

export const CITY_SHOWCASE_VISUALS: Record<string, CityShowcaseVisual> = {
  nairobi: {
    cityId: 'nairobi',
    tagline: 'Wildlife safaris beside East Africa’s vibrant innovation capital',
    image: IMG_SAFARI_VILLA,
    tempC: 24,
    weatherLabel: 'Clear Savanna Breeze',
    sunrise: '06:22',
    sunset: '18:31',
    crowdStatus: 'Moderate',
    vibes: ['wildlife', 'adventure', 'culture', 'urban'],
    avgDailyUsd: 115,
  },
  london: {
    cityId: 'london',
    tagline: 'Timeless royal landmarks, museums & West End theatre along the Thames',
    image: IMG_HOTEL_LOBBY,
    tempC: 16,
    weatherLabel: 'Crisp Partly Cloudy',
    sunrise: '05:48',
    sunset: '20:14',
    crowdStatus: 'Vibrant',
    vibes: ['history', 'culture', 'museum', 'urban'],
    avgDailyUsd: 185,
  },
  tokyo: {
    cityId: 'tokyo',
    tagline: 'Centuries-old Edo shrines meet Michelin craft & Shinkansen precision',
    image: IMG_TOKYO_LOFT,
    tempC: 21,
    weatherLabel: 'Bright Clear Skies',
    sunrise: '04:56',
    sunset: '18:42',
    crowdStatus: 'Vibrant',
    vibes: ['food', 'culture', 'tech', 'calm'],
    avgDailyUsd: 155,
  },
  paris: {
    cityId: 'paris',
    tagline: 'Haute art, Left Bank cafés & sunlit riverside architecture',
    image: IMG_HERO_PENTHOUSE,
    tempC: 20,
    weatherLabel: 'Golden Afternoon Sun',
    sunrise: '06:12',
    sunset: '21:05',
    crowdStatus: 'Vibrant',
    vibes: ['romance', 'art', 'food', 'history'],
    avgDailyUsd: 195,
  },
  dubai: {
    cityId: 'dubai',
    tagline: 'Futuristic sky-towers, Arabian desert dunes & turquoise gulf beaches',
    image: IMG_HOTEL_RESORT,
    tempC: 31,
    weatherLabel: 'Warm Desert Breeze',
    sunrise: '05:44',
    sunset: '18:56',
    crowdStatus: 'Moderate',
    vibes: ['luxury', 'beach', 'adventure', 'shopping'],
    avgDailyUsd: 210,
  },
  newyork: {
    cityId: 'newyork',
    tagline: 'Skyline rooftops, world-class galleries & iconic cultural boroughs',
    image: IMG_HOTEL_SUITE,
    tempC: 19,
    weatherLabel: 'Mild Breeze',
    sunrise: '05:54',
    sunset: '20:09',
    crowdStatus: 'Vibrant',
    vibes: ['urban', 'food', 'art', 'shopping'],
    avgDailyUsd: 230,
  },
  bali: {
    cityId: 'bali',
    tagline: 'Emerald rice terraces, cliffside temples & ocean surf retreats',
    image: IMG_HAPPY_TRAVELERS,
    tempC: 28,
    weatherLabel: 'Tropical Sunshine',
    sunrise: '06:08',
    sunset: '18:19',
    crowdStatus: 'Moderate',
    vibes: ['calm', 'beach', 'nature', 'romance'],
    avgDailyUsd: 88,
  },
  capetown: {
    cityId: 'capetown',
    tagline: 'Table Mountain panoramas, coastal penguin coves & Cape winelands',
    image: IMG_PRIVATE_HELI,
    tempC: 22,
    weatherLabel: 'Coastal Blue Sky',
    sunrise: '06:39',
    sunset: '18:17',
    crowdStatus: 'Quiet',
    vibes: ['nature', 'adventure', 'scenic', 'beach'],
    avgDailyUsd: 110,
  },
  cairo: {
    cityId: 'cairo',
    tagline: 'Millennia of Giza wonders, Nile felucca sails & bustling spice souks',
    image: IMG_EXECUTIVE_FLEET,
    tempC: 27,
    weatherLabel: 'Dry Warm Sun',
    sunrise: '05:38',
    sunset: '18:45',
    crowdStatus: 'Moderate',
    vibes: ['history', 'culture', 'adventure', 'heritage'],
    avgDailyUsd: 78,
  },
};

export interface TraditionalDishItem {
  id: string;
  cityId: string;
  dishName: string;
  localName: string;
  originStory: string;
  ingredientsSummary: string;
  spiceLevel: 'Mild' | 'Warm' | 'Spiced';
  dietaryTags: string[];
  fairPriceUsd: string;
  whereToTry: string;
}

export const TRADITIONAL_DISHES_CATALOG: TraditionalDishItem[] = [
  {
    id: 'dish_nyama_choma',
    cityId: 'nairobi',
    dishName: 'Nyama Choma & Ugali',
    localName: 'Charcoal-Roasted Kenyan Goat & Maize Meal',
    originStory: 'Kenya’s beloved social feast slow-grilled over acacia charcoal and shared at family gatherings.',
    ingredientsSummary: 'Slow-roasted goat or beef ribs, white maize ugali, sukuma wiki collards, fresh tomato kachumbari salsa.',
    spiceLevel: 'Mild',
    dietaryTags: ['Gluten-Free', 'Halal Available'],
    fairPriceUsd: '$7 – $12',
    whereToTry: 'Kenyatta Market & Kitisuru Eco Courtyard',
  },
  {
    id: 'dish_pilau_swahili',
    cityId: 'nairobi',
    dishName: 'Swahili Coastal Pilau',
    localName: 'Pilau ya Pwani',
    originStory: 'Fragrant rice infused with Indian Ocean spice trade cloves, cardamom, and caramelized onions.',
    ingredientsSummary: 'Basmati rice, whole cumin, cinnamon, cloves, garlic, ginger, tender braised beef or chickpeas.',
    spiceLevel: 'Warm',
    dietaryTags: ['Halal', 'Vegan Option'],
    fairPriceUsd: '$5 – $9',
    whereToTry: 'Lamu & Coastal Kitchen Westlands',
  },
  {
    id: 'dish_tokyo_ramen',
    cityId: 'tokyo',
    dishName: 'Edo Shoyu Ramen & Matcha Parfait',
    localName: '東京醤油ラーメン',
    originStory: 'Clear dashi-and-soy broth honed across Tokyo’s historic Asakusa noodle counters.',
    ingredientsSummary: 'Alkaline wheat noodles, slow-simmered kelp dashi, tamari soy, charred leek, bamboo shoots, soft egg.',
    spiceLevel: 'Mild',
    dietaryTags: ['Vegetarian Broth Option'],
    fairPriceUsd: '$8 – $14',
    whereToTry: 'Yanaka Ginza Artisan Ramen Counter',
  },
  {
    id: 'dish_paris_galette',
    cityId: 'paris',
    dishName: 'Buckwheat Galette & Onion Soup',
    localName: 'Galette de Sarrasin & Soupe à l’Oignon',
    originStory: 'Classic Parisian bistro staples crafted in copper pans since the 19th-century market era.',
    ingredientsSummary: 'Stone-ground buckwheat crepe, Gruyère cheese, caramelized sweet onions, herb butter.',
    spiceLevel: 'Mild',
    dietaryTags: ['Gluten-Free Galette', 'Vegetarian'],
    fairPriceUsd: '$12 – $19',
    whereToTry: 'Le Marais Historic Crêperie',
  },
  {
    id: 'dish_london_pie',
    cityId: 'london',
    dishName: 'Borough Craft Pie & Mushy Peas',
    localName: 'Traditional British Market Pie',
    originStory: 'Slow-braised comforting market fare served beside London Bridge for over a century.',
    ingredientsSummary: 'Shortcrust pastry, rosemary gravy, wild mushroom & lentil or Aberdeen beef filling, mint peas.',
    spiceLevel: 'Mild',
    dietaryTags: ['Vegan Mushroom Option'],
    fairPriceUsd: '$11 – $17',
    whereToTry: 'Borough Heritage Market Stalls',
  },
  {
    id: 'dish_dubai_machboos',
    cityId: 'dubai',
    dishName: 'Emirati Spiced Machboos',
    localName: 'مجبوس إماراتي',
    originStory: 'Traditional Gulf hospitality rice dish scented with sun-dried black lime (loomi) and saffron.',
    ingredientsSummary: 'Long-grain rice, dried black lime, cardamom, saffron threads, roasted spiced fish or lamb.',
    spiceLevel: 'Warm',
    dietaryTags: ['Halal', 'Gluten-Free'],
    fairPriceUsd: '$11 – $18',
    whereToTry: 'Al Fahidi Courtyards Kitchen',
  },
];

export interface HiddenGemItem {
  id: string;
  cityId: string;
  title: string;
  neighborhood: string;
  category: string;
  touristCrowdScore: number; // lower = quieter
  localFavoriteScore: number; // higher = loved by locals
  quietBestWindow: string;
  whyHidden: string;
  coordinates: { lat: number; lng: number };
}

export const HIDDEN_GEMS_CATALOG: HiddenGemItem[] = [
  {
    id: 'gem_karura_waterfall',
    cityId: 'nairobi',
    title: 'Karura Forest Lily Lake & Bamboo Waterfall Trail',
    neighborhood: 'Gigiri / Limuru Gate',
    category: 'Urban Forest Oasis',
    touristCrowdScore: 18,
    localFavoriteScore: 96,
    quietBestWindow: '06:30 – 09:00',
    whyHidden: 'Minutes from downtown traffic yet shaded by ancient indigenous canopy, caves, and an 18m waterfall.',
    coordinates: { lat: -1.2417, lng: 36.8266 },
  },
  {
    id: 'gem_yanaka_alley',
    cityId: 'tokyo',
    title: 'Yanaka Cemetery Sakura Arcade & Woodblock Studios',
    neighborhood: 'Taito Ward',
    category: 'Historic Alleyway',
    touristCrowdScore: 22,
    localFavoriteScore: 95,
    quietBestWindow: '07:30 – 10:00',
    whyHidden: 'Spared by WWII bombings, preserving wooden merchant facades, cat-lined stairways, and family tea roasters.',
    coordinates: { lat: 35.7248, lng: 139.7706 },
  },
  {
    id: 'gem_coullee_verte',
    cityId: 'paris',
    title: 'Promenade Plantée Elevated Viaduct Gardens',
    neighborhood: '12th Arrondissement',
    category: 'Scenic Elevated Park',
    touristCrowdScore: 24,
    localFavoriteScore: 93,
    quietBestWindow: '16:30 – 19:00',
    whyHidden: 'Paris’s original 4.7km sky-park built atop historic brick railway arches decades before NYC’s High Line.',
    coordinates: { lat: 48.8482, lng: 2.3752 },
  },
  {
    id: 'gem_kyoto_kyu_london',
    cityId: 'london',
    title: 'St Dunstan in the East Bombed Wren Garden',
    neighborhood: 'City of London',
    category: 'Living Monument',
    touristCrowdScore: 25,
    localFavoriteScore: 94,
    quietBestWindow: '08:00 – 10:30',
    whyHidden: 'A tranquil medieval Gothic church ruin draped in climbing ivy between glass skyscrapers.',
    coordinates: { lat: 51.5097, lng: -0.0824 },
  },
  {
    id: 'gem_ras_al_khor',
    cityId: 'dubai',
    title: 'Ras Al Khor Mangrove Flamingo Sanctuary Hides',
    neighborhood: 'Al Khor Creek',
    category: 'Wildlife Wetland',
    touristCrowdScore: 15,
    localFavoriteScore: 92,
    quietBestWindow: '07:00 – 09:30',
    whyHidden: 'Free wooden birdwatching hides overlooking thousands of wild pink flamingos with Burj Khalifa behind them.',
    coordinates: { lat: 25.1912, lng: 55.3189 },
  },
];

export interface ScenicRouteItem {
  id: string;
  cityId: string;
  title: string;
  mode: 'Walking' | 'Cycling' | 'Scenic Drive';
  distanceKm: number;
  durationMins: number;
  bestLightWindow: string;
  highlights: string;
  startCoords: { lat: number; lng: number };
}

export const SCENIC_ROUTES_CATALOG: ScenicRouteItem[] = [
  {
    id: 'route_nairobi_arboretum',
    cityId: 'nairobi',
    title: 'State House Arboretum Canopy & Museum Ridge Loop',
    mode: 'Walking',
    distanceKm: 4.8,
    durationMins: 65,
    bestLightWindow: '07:00 – 09:30 (Golden Morning)',
    highlights: 'Colobus monkey grove, botanical palms, and ridge views across central Nairobi.',
    startCoords: { lat: -1.2756, lng: 36.8037 },
  },
  {
    id: 'route_tokyo_imperial',
    cityId: 'tokyo',
    title: 'Imperial Palace Moat Stone Walls & Chidorigafuchi Walk',
    mode: 'Walking',
    distanceKm: 5.0,
    durationMins: 70,
    bestLightWindow: '16:45 – 18:15 (Sunset Moat Reflection)',
    highlights: '17th-century granite castle ramparts, weeping willows, and swan-filled Edo moats.',
    startCoords: { lat: 35.6852, lng: 139.7528 },
  },
  {
    id: 'route_paris_seine',
    cityId: 'paris',
    title: 'Île Saint-Louis Booksellers & Pont Alexandre III Riverside',
    mode: 'Cycling',
    distanceKm: 6.4,
    durationMins: 42,
    bestLightWindow: '18:30 – 20:30 (Blue Hour Bridges)',
    highlights: 'Car-free UNESCO river quays connecting Notre-Dame, Louvre courtyard & Eiffel views.',
    startCoords: { lat: 48.8519, lng: 2.3568 },
  },
  {
    id: 'route_london_regents',
    cityId: 'london',
    title: 'Little Venice Towpath to Camden Lock & Primrose Hill',
    mode: 'Walking',
    distanceKm: 5.2,
    durationMins: 75,
    bestLightWindow: '17:30 – 19:30 (Skyline View)',
    highlights: 'Colorful narrowboats, Regent’s Park roses, and London’s #1 protected skyline hill.',
    startCoords: { lat: 51.5222, lng: -0.1818 },
  },
];

export interface MysteryChallengeItem {
  id: string;
  cityId: string;
  clues: [string, string, string];
  options: [string, string, string, string];
  correctAnswer: string;
  rewardPoints: number;
  funRevealFact: string;
}

export const MYSTERY_DESTINATION_CHALLENGES: MysteryChallengeItem[] = [
  {
    id: 'mys_nairobi',
    cityId: 'nairobi',
    clues: [
      'Clue 1: Lions roam freely here less than 20 minutes from glass banking towers.',
      'Clue 2: The surrounding neighborhood takes its name from the author of "Out of Africa".',
      'Clue 3: You can hand-feed endangered Rothschild giraffes at a sanctuary founded in 1979.',
    ],
    options: [
      'Giraffe Centre & Nairobi National Park',
      'Kenyatta International Convention Tower',
      'Lake Victoria Kisumu Pier',
      'Mombasa Old Town Fort Jesus',
    ],
    correctAnswer: 'Giraffe Centre & Nairobi National Park',
    rewardPoints: 120,
    funRevealFact: 'Nairobi is the only capital city in the world bordering a full wilderness national park with wild lions, rhinos, and giraffes!',
  },
  {
    id: 'mys_tokyo',
    cityId: 'tokyo',
    clues: [
      'Clue 1: Enter beneath a massive crimson lantern weighing 700 kilograms named Kaminarimon.',
      'Clue 2: Built in 645 AD along a historic shopping street called Nakamise-dori.',
      'Clue 3: Look east across the Sumida River for modern 634m broadcast tower reflections.',
    ],
    options: [
      'Meiji Jingu Forest Shrine',
      'Senso-ji Temple in Asakusa',
      'Tsukiji Outer Seafood Hall',
      'Odaiba Seaside Promenade',
    ],
    correctAnswer: 'Senso-ji Temple in Asakusa',
    rewardPoints: 120,
    funRevealFact: 'Founded in 645 AD, Senso-ji is Tokyo’s oldest Buddhist temple—founded after two fisherman brothers pulled a golden statue from the Sumida River.',
  },
  {
    id: 'mys_paris',
    cityId: 'paris',
    clues: [
      'Clue 1: Originally inaugurated in 1900 as the Gare d’Orsay Beaux-Arts railway terminus.',
      'Clue 2: Today holds the largest collection of Impressionist & Post-Impressionist paintings worldwide.',
      'Clue 3: Two monumental station clocks still frame views across the Seine toward the Tuileries.',
    ],
    options: [
      'Centre Pompidou',
      'Musée d’Orsay',
      'Sainte-Chapelle',
      'Palais Garnier Opera',
    ],
    correctAnswer: 'Musée d’Orsay',
    rewardPoints: 120,
    funRevealFact: 'Saved from demolition in 1977, the former Beaux-Arts train station welcomed guests in 1900 for the World’s Fair.',
  },
  {
    id: 'mys_london',
    cityId: 'london',
    clues: [
      'Clue 1: Stand at the historic line dividing Earth’s Eastern and Western Hemispheres.',
      'Clue 2: Founded by King Charles II in 1675 above the Royal Naval College.',
      'Clue 3: Reach it effortlessly by scenic Thames Clipper river bus.',
    ],
    options: [
      'Royal Observatory Greenwich',
      'Hampton Court Maze',
      'Kew Royal Botanic Glasshouse',
      'Barbican Brutalist Conservatory',
    ],
    correctAnswer: 'Royal Observatory Greenwich',
    rewardPoints: 120,
    funRevealFact: '0°00′00″ Prime Meridian Longitude was standardized globally right in Greenwich in 1884.',
  },
];

export interface VirtualTourItem {
  id: string;
  cityId: string;
  title: string;
  eraLabel: string;
  panoramaSummary: string;
  stopsCount: number;
  durationMins: number;
  image: string;
  audioScript: string;
}

export const VIRTUAL_HERITAGE_TOURS: VirtualTourItem[] = [
  {
    id: 'vtour_nairobi_railway',
    cityId: 'nairobi',
    title: 'Nairobi 1899 Railway Mile Zero & Wildlife Corridor 360° Preview',
    eraLabel: '1899 – Present · Savanna Metropolis',
    panoramaSummary: 'Sweep from steam locomotives that sparked Nairobi to emerald acacia grasslands overlooking the skyline.',
    stopsCount: 6,
    durationMins: 12,
    image: IMG_SAFARI_VILLA,
    audioScript: 'Welcome to Nairobi Mile Zero. In 1899 this highland marsh became a railway supply depot—and today stands uniquely beside wild black rhinos inside Nairobi National Park.',
  },
  {
    id: 'vtour_tokyo_edo',
    cityId: 'tokyo',
    title: 'Edo Castle Stone Ramparts & Asakusa Street Craft Tour',
    eraLabel: '1603 Edo Period · Living Heritage',
    panoramaSummary: 'Walk virtually along hand-cut volcanic granite castle walls and cedar lantern workshops.',
    stopsCount: 8,
    durationMins: 15,
    image: IMG_TOKYO_LOFT,
    audioScript: 'Step inside old Edo. Notice the massive interlocking dry-stone walls of the Imperial Moat—built without mortar to flex gracefully during earthquakes.',
  },
  {
    id: 'vtour_paris_seine',
    cityId: 'paris',
    title: 'Haussmann Boulevards & Louvre Courtyard Panoramic Story',
    eraLabel: '1853 Haussmann Era · Beaux-Arts Paris',
    panoramaSummary: 'Explore limestone courtyard symmetry, wrought-iron balconies, and sunset reflections along the Seine.',
    stopsCount: 7,
    durationMins: 14,
    image: IMG_HERO_PENTHOUSE,
    audioScript: 'Look across the Seine from Pont des Arts. Every cream limestone facade you see follows Baron Haussmann’s golden 1850s height-to-street proportions.',
  },
  {
    id: 'vtour_london_thames',
    cityId: 'london',
    title: 'Tower Bridge Bascules & Roman Londinium Waterfront Tour',
    eraLabel: '43 AD – Victorian Engineering',
    panoramaSummary: 'Trace 2,000 years from Roman riverside amphitheatres to hydraulic Victorian bridge towers.',
    stopsCount: 6,
    durationMins: 11,
    image: IMG_HOTEL_LOBBY,
    audioScript: 'Below these bustling cobblestones sit Roman timber docks from 50 AD—and overhead, Tower Bridge’s Victorian steam hydraulics once lifted 1,000 tons in 60 seconds.',
  },
];

export interface TravelBuddyProfile {
  id: string;
  name: string;
  homeCountry: string;
  cityId: string;
  travelDates: string;
  travelStyle: string;
  languages: string[];
  verifiedId: boolean;
  womenSafePreference: boolean;
  interests: string[];
  sharedRouteGoal: string;
}

export const TRAVEL_BUDDY_DIRECTORY: TravelBuddyProfile[] = [
  {
    id: 'buddy_amina',
    name: 'Amina K.',
    homeCountry: 'Kenya',
    cityId: 'nairobi',
    travelDates: 'This Weekend · 3 Days',
    travelStyle: 'Photography & Wildlife Safari',
    languages: ['English', 'Swahili'],
    verifiedId: true,
    womenSafePreference: true,
    interests: ['Early Dawn Safari Drive', 'Giraffe Sanctuary', 'Specialty Coffee'],
    sharedRouteGoal: 'Split 4x4 safari van & licensed ranger morning entry at 06:15 Gate.',
  },
  {
    id: 'buddy_kenji',
    name: 'Kenji T.',
    homeCountry: 'Japan',
    cityId: 'tokyo',
    travelDates: 'Thu – Sun · 4 Days',
    travelStyle: 'Hidden Alleyways & Culinary',
    languages: ['Japanese', 'English'],
    verifiedId: true,
    womenSafePreference: false,
    interests: ['Yanaka Historic Walk', 'Ramen Tasting', 'Nezu Museum Architecture'],
    sharedRouteGoal: 'Afternoon walking group through old Edo wooden districts.',
  },
  {
    id: 'buddy_claire',
    name: 'Claire D.',
    homeCountry: 'France',
    cityId: 'paris',
    travelDates: 'Fri – Mon · 4 Days',
    travelStyle: 'Museums, Bookshops & Cycling',
    languages: ['French', 'English', 'Spanish'],
    verifiedId: true,
    womenSafePreference: true,
    interests: ['Musée d’Orsay Early Entry', 'Seine Sunset Bike Loop', 'Patisserie Walk'],
    sharedRouteGoal: 'Morning Impressionist museum buddy + evening Le Marais dinner table.',
  },
  {
    id: 'buddy_liam',
    name: 'Liam O.',
    homeCountry: 'United Kingdom',
    cityId: 'london',
    travelDates: 'Sat – Tue · 3 Days',
    travelStyle: 'Historic Pubs & River Walks',
    languages: ['English'],
    verifiedId: true,
    womenSafePreference: false,
    interests: ['Greenwich River Boat', 'Borough Market', 'West End Standing Tickets'],
    sharedRouteGoal: 'Saturday morning Borough food crawl & Thames clipper cruise.',
  },
];

export interface PersonalityQuizResult {
  vibeId: string;
  title: string;
  cityId: string;
  whyMatch: string;
  sampleMood: string;
}

export const PERSONALITY_QUIZ_RESULTS: Record<string, PersonalityQuizResult> = {
  wildlife_outdoor: {
    vibeId: 'wildlife_outdoor',
    title: 'Savanna & Peak Explorer',
    cityId: 'nairobi',
    whyMatch: 'Wild game drives beside cool highland coffee farms and forested waterfall trails.',
    sampleMood: 'Early sunrise wildlife safari & artisan market craft afternoon',
  },
  culinary_culture: {
    vibeId: 'culinary_culture',
    title: 'Culinary & Heritage Connoisseur',
    cityId: 'tokyo',
    whyMatch: 'Centuries-old quiet shrines seamlessly blended with tactile street gastronomy.',
    sampleMood: 'Historic Edo craft shrines, quiet tea ceremony & local ramen alleys',
  },
  art_romance: {
    vibeId: 'art_romance',
    title: 'Architecture & Slow Living Romantic',
    cityId: 'paris',
    whyMatch: 'Car-free riverside boulevards, Impressionist masterpieces & sunset café terraces.',
    sampleMood: 'Golden-hour riverside museum walk & local bistro galettes',
  },
  history_urban: {
    vibeId: 'history_urban',
    title: 'Cosmopolitan History Seeker',
    cityId: 'london',
    whyMatch: 'Free world museums, royal parks, historic markets & iconic theatre nights.',
    sampleMood: 'Morning royal history landmarks & lively covered food hall lunch',
  },
};

export interface ExplorerLeaderboardEntry {
  rank: number;
  explorerName: string;
  homeFlag: string;
  stampsCount: number;
  questsDone: number;
  points: number;
  titleBadge: string;
}

export const SAMPLE_EXPLORER_LEADERBOARD: ExplorerLeaderboardEntry[] = [
  { rank: 1, explorerName: 'Wanjiku M.', homeFlag: 'KE', stampsCount: 14, questsDone: 11, points: 1840, titleBadge: 'Master Cartographer' },
  { rank: 2, explorerName: 'Haruto S.', homeFlag: 'JP', stampsCount: 12, questsDone: 9, points: 1590, titleBadge: 'Heritage Guardian' },
  { rank: 3, explorerName: 'Camille L.', homeFlag: 'FR', stampsCount: 10, questsDone: 8, points: 1320, titleBadge: 'Cultural Envoy' },
  { rank: 4, explorerName: 'Oliver B.', homeFlag: 'UK', stampsCount: 8, questsDone: 6, points: 980, titleBadge: 'City Pathfinder' },
];
