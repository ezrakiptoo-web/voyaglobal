import type {
  GeoAudioTourStop,
  SmartItinerarySpotCatalogItem,
} from '../types';

import histNairobiImg from '../assets/images/hist_nairobi_railway_1899_1795695311725.jpg';
import histLondonImg from '../assets/images/hist_london_tower_1900_1795695312882.jpg';
import histParisImg from '../assets/images/hist_paris_notredame_1895_1795695313209.jpg';
import histTokyoImg from '../assets/images/hist_tokyo_edo_moat_1910_1795695312520.jpg';
import histDubaiImg from '../assets/images/hist_dubai_alfahidi_1905_1795695326115.jpg';
import histNycImg from '../assets/images/hist_nyc_grandcentral_1913_1795695326574.jpg';
import histCapetownImg from '../assets/images/hist_capetown_castle_1895_1795695327047.jpg';
import histBaliImg from '../assets/images/hist_bali_ubud_palace_1920_1795695327701.jpg';

export type ArLandmarkCategory =
  | 'Historical'
  | 'Cultural'
  | 'Architectural'
  | 'Natural';

export interface HistoricalArOverlay {
  id: string;
  cityId: string;
  cityName: string;
  country: string;
  title: string;
  eraLabel: string;
  establishedYear: string;
  categories: ArLandmarkCategory[];
  eraTags: string[];
  historicalImageSrc: string;
  coordinates: { lat: number; lng: number };
  beforeSummary: string;
  nowSummary: string;
  rating: number;
}

export interface DiningArOverlay {
  id: string;
  cityId: string;
  name: string;
  cuisine: string;
  priceTier: '$' | '$$' | '$$$';
  rating: number;
  waitMins: number;
  signatureDish: string;
  coordinates: { lat: number; lng: number };
}

export interface SignageArOverlay {
  id: string;
  cityId: string;
  signTitle: string;
  districtTag: string;
  transitLine: string;
  coordinates: { lat: number; lng: number };
}

export const GEO_AUDIO_TOUR_STOPS: GeoAudioTourStop[] = [
  {
    id: 'aud-nbo-1',
    cityId: 'nairobi',
    title: 'Nairobi National Museum & Botanical Loop',
    neighborhood: 'Museum Hill',
    eraTag: '1910 Natural History',
    durationLabel: '3 min',
    triggerRadiusMeters: 450,
    coordinates: { lat: -1.2747, lng: 36.8143 },
    speechLocale: 'en-US',
    storyScript:
      'Welcome to Museum Hill. Founded in 1910 as a small naturalists cabinet and relocated to these hillside grounds in 1929, this complex preserves early hominid fossils from the Rift Valley alongside living botanical trails bordering the Nairobi River.',
    insiderTip:
      'Step into the rooftop courtyard gallery early before school groups arrive at 10:30 AM, then pick up artisanal roasted Peaberry coffee across the footbridge.',
  },
  {
    id: 'aud-nbo-2',
    cityId: 'nairobi',
    title: 'Nairobi National Park Northern Savanna Edge',
    neighborhood: 'Langata Perimeter',
    eraTag: '1946 First Kenyan Park',
    durationLabel: '4 min',
    triggerRadiusMeters: 600,
    coordinates: { lat: -1.3733, lng: 36.8589 },
    speechLocale: 'en-US',
    storyScript:
      'Notice the glass skyline rising right behind acacia grasslands. Gazetted in 1946, Nairobi National Park remains the only wildlife sanctuary inside a national capital where black rhino, giraffe, and pride lions roam within view of skyscrapers.',
    insiderTip:
      'Enter right at 6:30 AM through Main Gate on Langata Road to beat city traffic and spot big cats before the morning heat settles.',
  },
  {
    id: 'aud-lon-1',
    cityId: 'london',
    title: 'Tower Bridge & Victorian Pool of London',
    neighborhood: 'Tower Hamlets / Southwark',
    eraTag: '1894 Bascule Engineering',
    durationLabel: '3 min',
    triggerRadiusMeters: 400,
    coordinates: { lat: 51.5055, lng: -0.0754 },
    speechLocale: 'en-GB',
    storyScript:
      'Completed in 1894 after eight years of steel-framed Gothic masonry construction, Tower Bridge was engineered with massive hydraulic accumulators capable of lifting 1,100-ton bascule leaves in ninety seconds so tall merchant ships could enter the Pool of London.',
    insiderTip:
      'Check the daily bridge lift timetable online before walking across, and take the south bank promenade to Borough Market for covered street food if showers roll in.',
  },
  {
    id: 'aud-lon-2',
    cityId: 'london',
    title: 'British Museum Great Court',
    neighborhood: 'Bloomsbury',
    eraTag: '1753 Enlightenment Collection',
    durationLabel: '3 min',
    triggerRadiusMeters: 350,
    coordinates: { lat: 51.5194, lng: -0.127 },
    speechLocale: 'en-GB',
    storyScript:
      'Below Lord Fosters glass tessellated canopy sits the historic 1857 circular Reading Room where Karl Marx, Virginia Woolf, and Mahatma Gandhi studied. Around it radiate halls holding two million years of human artifacts.',
    insiderTip:
      'Skip the Montague Place street queue by reserving a free timed entry pass online or entering from the North Montague gate.',
  },
  {
    id: 'aud-tyo-1',
    cityId: 'tokyo',
    title: 'Senso-ji Kaminarimon & Nakamise Approach',
    neighborhood: 'Asakusa',
    eraTag: '645 AD Oldest Temple',
    durationLabel: '3 min',
    triggerRadiusMeters: 400,
    coordinates: { lat: 35.7148, lng: 139.7967 },
    speechLocale: 'en-US',
    storyScript:
      'You are approaching the Thunder Gate of Senso-ji. According to Edo chronicles, two fishermen pulled a golden statue of Kannon from the Sumida River in 628 AD, sparking Tokyos oldest Buddhist sanctuary and the bustling Nakamise merchant arcade.',
    insiderTip:
      'Waft gentle incense smoke at the jokoro burner in the main courtyard—locals believe it brings clarity and good health.',
  },
  {
    id: 'aud-tyo-2',
    cityId: 'tokyo',
    title: 'Shibuya Crossing & Scramble Horizon',
    neighborhood: 'Shibuya-ku',
    eraTag: 'Showa Neon Crossroads',
    durationLabel: '2 min',
    triggerRadiusMeters: 350,
    coordinates: { lat: 35.6595, lng: 139.7004 },
    speechLocale: 'en-US',
    storyScript:
      'Up to three thousand pedestrians cross these painted diagonals during a single green-light cycle. Surrounding elevated skywalks and underground Fukutoshin passages knit seven commuter rail lines right beneath your feet.',
    insiderTip:
      'Head up to Mag’s Park or Shibuya Scramble Square 2nd-floor glass bridge for a rain-proof overhead perspective.',
  },
  {
    id: 'aud-par-1',
    cityId: 'paris',
    title: 'Louvre Cour Napoléon & Royal Fortress Foundations',
    neighborhood: '1st Arrondissement',
    eraTag: '1190 Medieval Fortress',
    durationLabel: '3 min',
    triggerRadiusMeters: 400,
    coordinates: { lat: 48.8606, lng: 2.3376 },
    speechLocale: 'en-US',
    storyScript:
      'Before this palace displayed Leonardo da Vinci, King Philip Augustus built a stone keep here in 1190 to guard Paris against river raids. You can still walk beside those original twelfth-century moat foundations one floor beneath the glass pyramid.',
    insiderTip:
      'Enter via Porte des Lions or Carrousel underground mall if rain starts—queues move nearly twice as fast as the outdoor Pyramid courtyard.',
  },
  {
    id: 'aud-par-2',
    cityId: 'paris',
    title: 'Champ de Mars & Eiffel Latticework',
    neighborhood: '7th Arrondissement',
    eraTag: '1889 Worlds Fair',
    durationLabel: '3 min',
    triggerRadiusMeters: 450,
    coordinates: { lat: 48.8584, lng: 2.2945 },
    speechLocale: 'en-US',
    storyScript:
      'Gustave Eiffels studio used 18,038 puddle-iron parts joined by two and a half million rivets to prove wind engineering at 300 meters. Originally licensed to stand only twenty years, its radio telegraph antennas saved it from demolition.',
    insiderTip:
      'Take the stairs to level 2 for virtually zero elevator line wait, then ride the elevator only if ascending to the summit.',
  },
  {
    id: 'aud-dxb-1',
    cityId: 'dubai',
    title: 'Downtown Lake & Burj Khalifa Wind Engineering',
    neighborhood: 'Downtown Dubai',
    eraTag: '2010 Architectural Icon',
    durationLabel: '3 min',
    triggerRadiusMeters: 500,
    coordinates: { lat: 25.1972, lng: 55.2744 },
    speechLocale: 'en-US',
    storyScript:
      'Modeled after the desert spider lily Hymenocallis, the Y-shaped concrete buttressed core breaks desert vortex winds so the spire sways gently even 828 meters above the creek basin.',
    insiderTip:
      'During midday desert heat above 35°C, use the climate-controlled Dubai Mall metro glass walkway straight to the Fountain terrace after sunset.',
  },
  {
    id: 'aud-nyc-1',
    cityId: 'newyork',
    title: 'Central Park Bethesda Terrace & Arcade',
    neighborhood: 'Mid-Park at 72nd',
    eraTag: '1860s Olmsted Civic Vision',
    durationLabel: '3 min',
    triggerRadiusMeters: 450,
    coordinates: { lat: 40.774, lng: -73.9708 },
    speechLocale: 'en-US',
    storyScript:
      'Carved from Manhattan schist in the 1860s by Frederick Law Olmsted and Calvert Vaux, Bethesda Terrace serves as the acoustic heart of the park—featuring Victorian Minton floor tiles under the covered promenade overlooking the Lake.',
    insiderTip:
      'Step under the Arcade arches on hot afternoons or brief rain showers to hear classically trained acoustic musicians.',
  },
  {
    id: 'aud-cpt-1',
    cityId: 'capetown',
    title: 'V&A Waterfront & Historic Harbor Docks',
    neighborhood: 'Table Bay',
    eraTag: '1860 Maritime Breakwater',
    durationLabel: '3 min',
    triggerRadiusMeters: 450,
    coordinates: { lat: -33.9036, lng: 18.4205 },
    speechLocale: 'en-US',
    storyScript:
      'Before this breakwater sheltered ships in 1860, winter northwest gales routinely wrecked trading vessels along Table Bay. Today Victorian grain silos host contemporary African art right alongside working fishing quays.',
    insiderTip:
      'Keep an eye on Table Mountain cloud cover: when the white tablecloth wind rolls across the plateau, pivot to Zeitz MOCAA indoors.',
  },
  {
    id: 'aud-dps-1',
    cityId: 'bali',
    title: 'Ubud Sacred Monkey Forest & Subak Canopy',
    neighborhood: 'Padangtegal, Ubud',
    eraTag: '14th Century Temple Sanctuary',
    durationLabel: '3 min',
    triggerRadiusMeters: 450,
    coordinates: { lat: -8.5187, lng: 115.2586 },
    speechLocale: 'en-US',
    storyScript:
      'Dedicated to Tri Hita Karana—harmony between people, nature, and spirit—this moss-carved canyon houses three fourteenth-century shrines shaded by giant nutmeg trees and stone dragon bridges.',
    insiderTip:
      'Zip sunglasses and water bottles inside backpacks before passing the bridge Gate, and walk slowly without making sudden eye gestures.',
  },
];

export const AR_HISTORICAL_RECONSTRUCTIONS: HistoricalArOverlay[] = [
  {
    id: 'hist-nbo-1',
    cityId: 'nairobi',
    cityName: 'Nairobi',
    country: 'Kenya',
    title: 'Kenyatta Avenue & Railway Mile 327',
    eraLabel: '1899 Uganda Railway Camp',
    establishedYear: 'Est. 1899',
    categories: ['Historical', 'Architectural'],
    eraTags: ['railway', 'colonial', 'savanna', 'kenya', '1899'],
    historicalImageSrc: histNairobiImg,
    coordinates: { lat: -1.2841, lng: 36.8219 },
    beforeSummary: '1899 tin-roofed rail supply depot on cool Maasai highland swamp (Enkare Nyrobi).',
    nowSummary: 'Glass financial towers, Uhuru Park amphitheater, and urban tech expressway hub.',
    rating: 4.8,
  },
  {
    id: 'hist-lon-1',
    cityId: 'london',
    cityName: 'London',
    country: 'United Kingdom',
    title: 'Tower of London White Tower',
    eraLabel: 'Norman Keep & Roman Wall',
    establishedYear: 'Built 1078',
    categories: ['Historical', 'Architectural', 'Cultural'],
    eraTags: ['medieval', 'norman', 'thames', 'fortress', '1900s'],
    historicalImageSrc: histLondonImg,
    coordinates: { lat: 51.5081, lng: -0.0759 },
    beforeSummary: 'Caen limestone fortress anchored atop Londinium’s Roman riverside defensive wall.',
    nowSummary: 'Crown Jewels UNESCO fortress overlooking Canary Wharf and Shard spires.',
    rating: 4.9,
  },
  {
    id: 'hist-tyo-1',
    cityId: 'tokyo',
    cityName: 'Tokyo',
    country: 'Japan',
    title: 'Edo Castle Imperial Moat Gates',
    eraLabel: 'Tokugawa Shogunate Citadel',
    establishedYear: 'Est. 1457 / 1603',
    categories: ['Historical', 'Architectural', 'Cultural'],
    eraTags: ['edo', 'shogunate', 'imperial', 'castle', 'japan'],
    historicalImageSrc: histTokyoImg,
    coordinates: { lat: 35.6852, lng: 139.7528 },
    beforeSummary: 'Timber tenshu keep towering above fortified stone ramparts and feudal daimyo gates.',
    nowSummary: 'Tranquil Imperial East Gardens ringed by Marunouchi high-speed rail towers.',
    rating: 4.8,
  },
  {
    id: 'hist-par-1',
    cityId: 'paris',
    cityName: 'Paris',
    country: 'France',
    title: 'Île de la Cité & Notre-Dame Parvis',
    eraLabel: 'Medieval Gothic Quarter',
    establishedYear: 'Begun 1163',
    categories: ['Historical', 'Architectural', 'Cultural'],
    eraTags: ['gothic', 'cathedral', 'seine', 'notre dame', '1890s'],
    historicalImageSrc: histParisImg,
    coordinates: { lat: 48.853, lng: 2.3499 },
    beforeSummary: 'Dense narrow timber lanes surrounding flying buttresses and medieval boat quays.',
    nowSummary: 'Restored limestone Gothic spire and luminous pedestrian riverfront parvis.',
    rating: 4.9,
  },
  {
    id: 'hist-dxb-1',
    cityId: 'dubai',
    cityName: 'Dubai',
    country: 'United Arab Emirates',
    title: 'Al Fahidi Wind-Tower Quarter',
    eraLabel: '1890s Coral & Gypsum Souk',
    establishedYear: 'Est. 1890',
    categories: ['Historical', 'Architectural', 'Cultural'],
    eraTags: ['wind tower', 'barjeel', 'creek', 'dhow', 'heritage'],
    historicalImageSrc: histDubaiImg,
    coordinates: { lat: 25.2634, lng: 55.2972 },
    beforeSummary: 'Passive wind-catcher (Barjeel) coral merchant houses overlooking wooden abra dhow docks.',
    nowSummary: 'Preserved mud-tone heritage courtyard galleries contrasting modern creek skylines.',
    rating: 4.7,
  },
  {
    id: 'hist-nyc-1',
    cityId: 'newyork',
    cityName: 'New York',
    country: 'United States',
    title: 'Grand Central Beaux-Arts Concourse',
    eraLabel: '1913 Electric Rail Era',
    establishedYear: 'Opened 1913',
    categories: ['Historical', 'Architectural'],
    eraTags: ['beaux arts', 'terminal', 'manhattan', 'railroad', '1913'],
    historicalImageSrc: histNycImg,
    coordinates: { lat: 40.7527, lng: -73.9772 },
    beforeSummary: 'Smoke-filled open-cut steam railyard replaced by a two-level electric terminal miracle.',
    nowSummary: 'Iconic teal zodiac ceiling welcoming 750,000 commuters below Chrysler & Summit spires.',
    rating: 4.9,
  },
  {
    id: 'hist-cpt-1',
    cityId: 'capetown',
    cityName: 'Cape Town',
    country: 'South Africa',
    title: 'Castle of Good Hope Pentagonal Fort',
    eraLabel: '17th-Century Star Bastion',
    establishedYear: 'Built 1666',
    categories: ['Historical', 'Architectural'],
    eraTags: ['fortress', 'table mountain', 'bastion', 'maritime', '1666'],
    historicalImageSrc: histCapetownImg,
    coordinates: { lat: -33.9258, lng: 18.4278 },
    beforeSummary: 'Five-pointed stone maritime supply bastion washed by Table Bay tides.',
    nowSummary: 'South Africa’s oldest standing colonial building anchoring Civic Grand Parade.',
    rating: 4.6,
  },
  {
    id: 'hist-dps-1',
    cityId: 'bali',
    cityName: 'Bali',
    country: 'Indonesia',
    title: 'Pura Dalem & Royal Ubud Courtyard',
    eraLabel: '16th-Century Puri Agung Architecture',
    establishedYear: 'Est. 1800s',
    categories: ['Historical', 'Cultural', 'Architectural'],
    eraTags: ['temple', 'ubud', 'palace', 'balinese', 'candi'],
    historicalImageSrc: histBaliImg,
    coordinates: { lat: -8.5065, lng: 115.2624 },
    beforeSummary: 'Hand-carved volcanic tuff split-gates (Candi Bentar) bordering terraced irrigation canals.',
    nowSummary: 'Living traditional dance stage right beside Ubud’s vibrant artisan market promenade.',
    rating: 4.8,
  },
];

export const AR_DINING_SPOTS: DiningArOverlay[] = [
  { id: 'din-nbo-1', cityId: 'nairobi', name: 'Talisman Restaurant Karen', cuisine: 'Afro-European Bistro', priceTier: '$$$', rating: 4.9, waitMins: 10, signatureDish: 'Feta Samosas & Grilled Tilapia', coordinates: { lat: -1.326, lng: 36.716 } },
  { id: 'din-nbo-2', cityId: 'nairobi', name: 'Cultiva Farm Kitchen', cuisine: 'Farm-to-Table', priceTier: '$$', rating: 4.8, waitMins: 15, signatureDish: 'Charred Maasai Beef & Heirloom Corn', coordinates: { lat: -1.335, lng: 36.742 } },
  { id: 'din-lon-1', cityId: 'london', name: 'Borough Market Kitchen Hall', cuisine: 'Artisan British & Global', priceTier: '$$', rating: 4.8, waitMins: 12, signatureDish: 'Black Truffle Mushroom Risotto', coordinates: { lat: 51.5055, lng: -0.091 } },
  { id: 'din-lon-2', cityId: 'london', name: 'Dishoom Shoreditch', cuisine: 'Bombay Irani Café', priceTier: '$$', rating: 4.9, waitMins: 25, signatureDish: 'House Black Daal & Garlic Naan', coordinates: { lat: 51.5244, lng: -0.0769 } },
  { id: 'din-tyo-1', cityId: 'tokyo', name: 'Tsukiji Outer Market Donburi Row', cuisine: 'Edomae Seafood', priceTier: '$$', rating: 4.8, waitMins: 15, signatureDish: 'Fresh Otoro & Uni Rice Bowl', coordinates: { lat: 35.6655, lng: 139.7707 } },
  { id: 'din-par-1', cityId: 'paris', name: 'Le Comptoir du Relais', cuisine: 'Classic Parisian Bistro', priceTier: '$$$', rating: 4.8, waitMins: 20, signatureDish: 'Duck Confit & Crème Brûlée', coordinates: { lat: 48.852, lng: 2.3388 } },
  { id: 'din-dxb-1', cityId: 'dubai', name: 'Arabian Tea House Al Fahidi', cuisine: 'Emirati Courtyard Heritage', priceTier: '$$', rating: 4.9, waitMins: 10, signatureDish: 'Emirati Breakfast Tray & Karak Chai', coordinates: { lat: 25.2636, lng: 55.2981 } },
  { id: 'din-nyc-1', cityId: 'newyork', name: 'Katz’s & Essex Street Market', cuisine: 'Historic NYC Deli & Food Hall', priceTier: '$$', rating: 4.8, waitMins: 18, signatureDish: 'Hand-Carved Pastrami on Rye', coordinates: { lat: 40.7223, lng: -73.9874 } },
  { id: 'din-cpt-1', cityId: 'capetown', name: 'Oranjezicht City Farm Market Kitchen', cuisine: 'Cape Coastal & Harvest', priceTier: '$$', rating: 4.9, waitMins: 10, signatureDish: 'West Coast Mussel Pot & Pasteis', coordinates: { lat: -33.9012, lng: 18.4192 } },
  { id: 'din-dps-1', cityId: 'bali', name: 'Locavore To Go Ubud', cuisine: 'Modern Balinese Heritage', priceTier: '$$', rating: 4.9, waitMins: 8, signatureDish: 'Slow-Smoked Pork Belly & Sambal Matah', coordinates: { lat: -8.5089, lng: 115.2647 } },
];

export const AR_VIRTUAL_SIGNAGE: SignageArOverlay[] = [
  { id: 'sig-nbo-1', cityId: 'nairobi', signTitle: 'Nairobi Expressway -> JKIA', districtTag: 'Airport Trunk Corridor', transitLine: 'Expressway Exit 4 · 18 min to Terminal 1A', coordinates: { lat: -1.3005, lng: 36.8432 } },
  { id: 'sig-lon-1', cityId: 'london', signTitle: 'Elizabeth Line & Westminster Pier', districtTag: 'Southbank Thames Walk', transitLine: 'Tubes & River Clipper Gate B', coordinates: { lat: 51.5014, lng: -0.1235 } },
  { id: 'sig-tyo-1', cityId: 'tokyo', signTitle: 'Yamanote & Shinkansen Transfer', districtTag: 'Central Station North Gate', transitLine: 'JR East · Track 14-19 Express', coordinates: { lat: 35.6812, lng: 139.7671 } },
  { id: 'sig-par-1', cityId: 'paris', signTitle: 'Métro Line 1 & Bateaux Pier', districtTag: 'Axe Historique · Seine Walkway', transitLine: 'Palais Royal · Musée du Louvre', coordinates: { lat: 48.8626, lng: 2.3364 } },
  { id: 'sig-dxb-1', cityId: 'dubai', signTitle: 'Red Line Metro Air-Con Link', districtTag: 'Burj Khalifa / Dubai Mall Walk', transitLine: 'Exit 2 Skybridge (Chilled Corridor)', coordinates: { lat: 25.2014, lng: 55.2693 } },
  { id: 'sig-nyc-1', cityId: 'newyork', signTitle: 'Midtown Transit & Express A/C/E', districtTag: '7th Ave Pedestrian Plaza', transitLine: 'Direct JFK AirTrain Link via Penn', coordinates: { lat: 40.7506, lng: -73.9935 } },
  { id: 'sig-cpt-1', cityId: 'capetown', signTitle: 'MyCiTi Civic & Cableway Shuttle', districtTag: 'Lower Kloof Nek Station', transitLine: 'Route 107/110 Table Mountain Bus', coordinates: { lat: -33.9375, lng: 18.4048 } },
  { id: 'sig-dps-1', cityId: 'bali', signTitle: 'Ubud Center & Sacred Forest Path', districtTag: 'Jl. Monkey Forest Pedestrian Zone', transitLine: 'Shuttle Pick-up · Puri Palace Gate', coordinates: { lat: -8.5112, lng: 115.2611 } },
];

export const SMART_ITINERARY_CATALOG: SmartItinerarySpotCatalogItem[] = [
  // Nairobi
  { id: 'it-nbo-1', cityId: 'nairobi', title: 'Nairobi National Park Morning Safari', interest: 'nature', categoryLabel: 'Wildlife Reserve', openHour: 6, closeHour: 18, durationMins: 150, isOutdoor: true, indoorAlternativeTitle: 'Nairobi National Museum & Snake Park', indoorAlternativeCoords: { lat: -1.2747, lng: 36.8143 }, coordinates: { lat: -1.3733, lng: 36.8589 }, skipTheLineTip: 'Pre-load KWS eCitizen pass for QR gate scan.' },
  { id: 'it-nbo-2', cityId: 'nairobi', title: 'Nairobi National Museum & Botanical Courtyard', interest: 'history', categoryLabel: 'Museum & Heritage', openHour: 8.5, closeHour: 17.5, durationMins: 90, isOutdoor: false, coordinates: { lat: -1.2747, lng: 36.8143 }, skipTheLineTip: 'Combine museum + botanical entry at Gate B desk.' },
  { id: 'it-nbo-3', cityId: 'nairobi', title: 'Maasai Artisans & Village Market Covered Stalls', interest: 'markets', categoryLabel: 'Covered Craft Market', openHour: 9, closeHour: 19, durationMins: 75, isOutdoor: false, coordinates: { lat: -1.2292, lng: 36.8045 }, skipTheLineTip: 'Open covered bazaar Tuesday–Sunday; card & M-Pesa accepted.' },
  { id: 'it-nbo-4', cityId: 'nairobi', title: 'Karen Blixen Historic Manor Gardens', interest: 'art', categoryLabel: 'Heritage House', openHour: 9.5, closeHour: 18, durationMins: 75, isOutdoor: true, indoorAlternativeTitle: 'Kazuri Beads Covered Workshop Tour', indoorAlternativeCoords: { lat: -1.3338, lng: 36.7312 }, coordinates: { lat: -1.3518, lng: 36.7124 }, skipTheLineTip: 'Guided house tour included every 30 mins.' },
  { id: 'it-nbo-5', cityId: 'nairobi', title: 'Talisman & Cultiva Coastal-Highland Tasting', interest: 'food', categoryLabel: 'Signature Dining', openHour: 12, closeHour: 22.5, durationMins: 75, isOutdoor: false, coordinates: { lat: -1.326, lng: 36.716 }, skipTheLineTip: 'Reserve terrace or covered conservatory table.' },

  // London
  { id: 'it-lon-1', cityId: 'london', title: 'British Museum Enlightenment Galleries', interest: 'history', categoryLabel: 'National Museum', openHour: 10, closeHour: 17, durationMins: 120, isOutdoor: false, coordinates: { lat: 51.5194, lng: -0.127 }, skipTheLineTip: 'Free timed QR ticket skips North Montague queue.' },
  { id: 'it-lon-2', cityId: 'london', title: 'Borough Market Covered Culinary Hall', interest: 'food', categoryLabel: 'Artisan Food Market', openHour: 9, closeHour: 17, durationMins: 75, isOutdoor: false, coordinates: { lat: 51.5055, lng: -0.091 }, skipTheLineTip: 'Best visited before 12:30 PM under the glass railway arches.' },
  { id: 'it-lon-3', cityId: 'london', title: 'Tower Bridge & Thames Promenade', interest: 'nature', categoryLabel: 'Riverside Walk', openHour: 8, closeHour: 20, durationMins: 75, isOutdoor: true, indoorAlternativeTitle: 'Tate Modern Turbine Hall', indoorAlternativeCoords: { lat: 51.5076, lng: -0.0994 }, coordinates: { lat: 51.5055, lng: -0.0754 }, skipTheLineTip: 'Book glass floor walkway pass 24h in advance.' },
  { id: 'it-lon-4', cityId: 'london', title: 'National Gallery Trafalgar Collection', interest: 'art', categoryLabel: 'Fine Art Gallery', openHour: 10, closeHour: 18, durationMins: 90, isOutdoor: false, coordinates: { lat: 51.5089, lng: -0.1283 }, skipTheLineTip: 'Use Getty entrance off Charing Cross Road.' },
  { id: 'it-lon-5', cityId: 'london', title: 'Covent Garden Piazza & Covered Arcades', interest: 'markets', categoryLabel: 'Shopping Arcade', openHour: 10, closeHour: 20, durationMins: 60, isOutdoor: false, coordinates: { lat: 51.5117, lng: -0.123 }, skipTheLineTip: 'Glass-roofed hall stays rainproof all afternoon.' },

  // Tokyo
  { id: 'it-tyo-1', cityId: 'tokyo', title: 'Senso-ji Temple & Nakamise Arcade', interest: 'history', categoryLabel: 'Historic Temple', openHour: 6.5, closeHour: 17, durationMins: 90, isOutdoor: true, indoorAlternativeTitle: 'Edo-Tokyo Heritage Exhibit & Covered Arcade', indoorAlternativeCoords: { lat: 35.712, lng: 139.795 }, coordinates: { lat: 35.7148, lng: 139.7967 }, skipTheLineTip: 'Arrive before 9:00 AM for peaceful courtyard photos.' },
  { id: 'it-tyo-2', cityId: 'tokyo', title: 'Tsukiji Outer Market Sushi & Matcha Walk', interest: 'food', categoryLabel: 'Culinary Market', openHour: 7, closeHour: 14.5, durationMins: 75, isOutdoor: false, coordinates: { lat: 35.6655, lng: 139.7707 }, skipTheLineTip: 'Many counters open 7 AM–2 PM; Suica/IC card ready.' },
  { id: 'it-tyo-3', cityId: 'tokyo', title: 'teamLab Borderless Digital Art Museum', interest: 'art', categoryLabel: 'Immersive Museum', openHour: 10, closeHour: 21, durationMins: 120, isOutdoor: false, coordinates: { lat: 35.6612, lng: 139.7409 }, skipTheLineTip: 'Timed QR entry ticket mandatory 48h prior.' },
  { id: 'it-tyo-4', cityId: 'tokyo', title: 'Meiji Jingu Forested Sanctuary Walk', interest: 'nature', categoryLabel: 'Shrine Forest', openHour: 6, closeHour: 18, durationMins: 75, isOutdoor: true, indoorAlternativeTitle: 'Shibuya Hikarie & Covered Ginza Six', indoorAlternativeCoords: { lat: 35.659, lng: 139.703 }, coordinates: { lat: 35.6764, lng: 139.6993 }, skipTheLineTip: 'Deep tree canopy keeps walkway cooler in midsummer.' },
  { id: 'it-tyo-5', cityId: 'tokyo', title: 'Ginza Six Covered Depachika & Sky Hall', interest: 'markets', categoryLabel: 'Food & Design Hall', openHour: 10.5, closeHour: 20.5, durationMins: 75, isOutdoor: false, coordinates: { lat: 35.6696, lng: 139.7641 }, skipTheLineTip: 'Direct indoor metro corridor link via A3 exit.' },

  // Paris
  { id: 'it-par-1', cityId: 'paris', title: 'Louvre Palace Sculptures & Wing Circuit', interest: 'art', categoryLabel: 'World Museum', openHour: 9, closeHour: 18, durationMins: 135, isOutdoor: false, coordinates: { lat: 48.8606, lng: 2.3376 }, skipTheLineTip: 'Enter via Carrousel underground gate with timed pass.' },
  { id: 'it-par-2', cityId: 'paris', title: 'Marché des Enfants Rouges Covered Bistros', interest: 'food', categoryLabel: 'Historic Covered Market', openHour: 8.5, closeHour: 19.5, durationMins: 75, isOutdoor: false, coordinates: { lat: 48.8628, lng: 2.3621 }, skipTheLineTip: 'Arrive 11:45 AM before Parisian lunch rush.' },
  { id: 'it-par-3', cityId: 'paris', title: 'Tuileries & Eiffel Riverfront Promenade', interest: 'nature', categoryLabel: 'Gardens & River', openHour: 7.5, closeHour: 21, durationMins: 75, isOutdoor: true, indoorAlternativeTitle: 'Musée d’Orsay Train Hall Gallery', indoorAlternativeCoords: { lat: 48.86, lng: 2.3266 }, coordinates: { lat: 48.8635, lng: 2.3275 }, skipTheLineTip: 'Combine Orsay + Orangerie combo pass to bypass ticket desks.' },
  { id: 'it-par-4', cityId: 'paris', title: 'Sainte-Chapelle Stained Glass & Île de la Cité', interest: 'history', categoryLabel: 'Gothic Monument', openHour: 9, closeHour: 17, durationMins: 60, isOutdoor: false, coordinates: { lat: 48.8554, lng: 2.345 }, skipTheLineTip: 'Timed ticket cuts security line under 15 minutes.' },
  { id: 'it-par-5', cityId: 'paris', title: 'Galerie Vivienne 19th-Century Covered Passage', interest: 'markets', categoryLabel: 'Glass-Roof Arcade', openHour: 9, closeHour: 20, durationMins: 60, isOutdoor: false, coordinates: { lat: 48.8668, lng: 2.3396 }, skipTheLineTip: 'Mosaic floors stay dry during sudden Paris showers.' },

  // Dubai
  { id: 'it-dxb-1', cityId: 'dubai', title: 'Museum of the Future Exhibition', interest: 'art', categoryLabel: 'Innovation Museum', openHour: 9.5, closeHour: 21, durationMins: 105, isOutdoor: false, coordinates: { lat: 25.2192, lng: 55.2819 }, skipTheLineTip: 'Book entry QR code 3–5 days ahead; metro link at gate.' },
  { id: 'it-dxb-2', cityId: 'dubai', title: 'Al Fahidi Heritage Quarter & Tea Courtyard', interest: 'history', categoryLabel: 'Old Dubai Quarter', openHour: 8, closeHour: 20, durationMins: 90, isOutdoor: true, indoorAlternativeTitle: 'Dubai Museum & Etihad Museum Air-Con Pavilions', indoorAlternativeCoords: { lat: 25.245, lng: 55.269 }, coordinates: { lat: 25.2634, lng: 55.2972 }, skipTheLineTip: 'Best walked before 10:30 AM or after 5:00 PM.' },
  { id: 'it-dxb-3', cityId: 'dubai', title: 'Souk Al Bahar & Indoor Fountain Lounge', interest: 'food', categoryLabel: 'Culinary & Dining', openHour: 10, closeHour: 23, durationMins: 75, isOutdoor: false, coordinates: { lat: 25.1955, lng: 55.2768 }, skipTheLineTip: 'Indoor bridge dining overlooks 6 PM fountain show.' },
  { id: 'it-dxb-4', cityId: 'dubai', title: 'Palm Jumeirah West Beach Sunset Walk', interest: 'nature', categoryLabel: 'Waterfront', openHour: 7, closeHour: 22, durationMins: 75, isOutdoor: true, indoorAlternativeTitle: 'Dubai Mall Aquarium & Atrium', indoorAlternativeCoords: { lat: 25.1972, lng: 55.2797 }, coordinates: { lat: 25.1095, lng: 55.1404 }, skipTheLineTip: 'Schedule around sunset to avoid afternoon UV peak.' },
  { id: 'it-dxb-5', cityId: 'dubai', title: 'Deira Covered Spice & Gold Souks', interest: 'markets', categoryLabel: 'Traditional Covered Bazaar', openHour: 9, closeHour: 21.5, durationMins: 75, isOutdoor: false, coordinates: { lat: 25.2712, lng: 55.2981 }, skipTheLineTip: 'Cross via AED 1 historic wooden abra boat.' },

  // New York
  { id: 'it-nyc-1', cityId: 'newyork', title: 'Metropolitan Museum of Art Circuit', interest: 'art', categoryLabel: 'Art Museum', openHour: 10, closeHour: 17.5, durationMins: 135, isOutdoor: false, coordinates: { lat: 40.7794, lng: -73.9632 }, skipTheLineTip: 'Use 81st St Uris accessible entrance for faster entry.' },
  { id: 'it-nyc-2', cityId: 'newyork', title: 'Central Park Loop & Bethesda Terrace', interest: 'nature', categoryLabel: 'Urban Park', openHour: 6, closeHour: 21, durationMins: 90, isOutdoor: true, indoorAlternativeTitle: 'American Museum of Natural History', indoorAlternativeCoords: { lat: 40.7813, lng: -73.974 }, coordinates: { lat: 40.774, lng: -73.9708 }, skipTheLineTip: 'Arcade archway keeps you sheltered if rain pops up.' },
  { id: 'it-nyc-3', cityId: 'newyork', title: 'Chelsea Market Indoor Culinary Passage', interest: 'food', categoryLabel: 'Food Hall', openHour: 8, closeHour: 21, durationMins: 75, isOutdoor: false, coordinates: { lat: 40.742, lng: -74.0061 }, skipTheLineTip: 'Connected right beside High Line covered stairs.' },
  { id: 'it-nyc-4', cityId: 'newyork', title: '9/11 Memorial Plaza & Grand Central', interest: 'history', categoryLabel: 'Historic Civic Landmarks', openHour: 9, closeHour: 20, durationMins: 90, isOutdoor: false, coordinates: { lat: 40.7115, lng: -74.0133 }, skipTheLineTip: 'Timed museum entry clears bag check quickly.' },
  { id: 'it-nyc-5', cityId: 'newyork', title: 'Essex Street Market & Lower East Side', interest: 'markets', categoryLabel: 'Covered Market', openHour: 9, closeHour: 20, durationMins: 60, isOutdoor: false, coordinates: { lat: 40.7185, lng: -73.9883 }, skipTheLineTip: 'Great climate-controlled dining & local makers hall.' },

  // Cape Town
  { id: 'it-cpt-1', cityId: 'capetown', title: 'Table Mountain Cableway Summit Walk', interest: 'nature', categoryLabel: 'Mountain Peak', openHour: 8, closeHour: 18, durationMins: 120, isOutdoor: true, indoorAlternativeTitle: 'Zeitz MOCAA Silo District Museum', indoorAlternativeCoords: { lat: -33.9083, lng: 18.4227 }, coordinates: { lat: -33.9628, lng: 18.4098 }, skipTheLineTip: 'Fast-Track morning return pass skips queue.' },
  { id: 'it-cpt-2', cityId: 'capetown', title: 'Zeitz MOCAA Contemporary Silo Museum', interest: 'art', categoryLabel: 'Art Museum', openHour: 10, closeHour: 18, durationMins: 90, isOutdoor: false, coordinates: { lat: -33.9083, lng: 18.4227 }, skipTheLineTip: 'Ideal rainy or windy Table Mountain alternative.' },
  { id: 'it-cpt-3', cityId: 'capetown', title: 'Castle of Good Hope & Bo-Kaap Museum', interest: 'history', categoryLabel: 'Heritage Sites', openHour: 9, closeHour: 16.5, durationMins: 90, isOutdoor: false, coordinates: { lat: -33.9258, lng: 18.4278 }, skipTheLineTip: 'Catch daily 10 AM key ceremony inside courtyard.' },
  { id: 'it-cpt-4', cityId: 'capetown', title: 'V&A Food Market & Watershed Craft Hall', interest: 'markets', categoryLabel: 'Covered Waterfront Hall', openHour: 9, closeHour: 19, durationMins: 75, isOutdoor: false, coordinates: { lat: -33.9036, lng: 18.4205 }, skipTheLineTip: '150+ local Cape artisans under one roof.' },
  { id: 'it-cpt-5', cityId: 'capetown', title: 'Oranjezicht Harvest & Harbour Bistro', interest: 'food', categoryLabel: 'Culinary Market', openHour: 8.5, closeHour: 15, durationMins: 75, isOutdoor: false, coordinates: { lat: -33.9012, lng: 18.4192 }, skipTheLineTip: 'Bring card/mobile pay; sheltered marquee tables.' },

  // Bali
  { id: 'it-dps-1', cityId: 'bali', title: 'Ubud Sacred Monkey Forest Sanctuary', interest: 'nature', categoryLabel: 'Temple Sanctuary', openHour: 9, closeHour: 18, durationMins: 90, isOutdoor: true, indoorAlternativeTitle: 'Agung Rai Museum of Art (ARMA)', indoorAlternativeCoords: { lat: -8.5194, lng: 115.2665 }, coordinates: { lat: -8.5187, lng: 115.2586 }, skipTheLineTip: 'Pre-scan gate QR code; secure loose sunglasses.' },
  { id: 'it-dps-2', cityId: 'bali', title: 'Agung Rai Museum of Art & Courtyard', interest: 'art', categoryLabel: 'Balinese Art Museum', openHour: 9, closeHour: 18, durationMins: 90, isOutdoor: false, coordinates: { lat: -8.5194, lng: 115.2665 }, skipTheLineTip: 'Shaded galleries showcase classical Kamasan painting.' },
  { id: 'it-dps-3', cityId: 'bali', title: 'Ubud Royal Palace & Artisan Market Walk', interest: 'history', categoryLabel: 'Royal Heritage', openHour: 8, closeHour: 19, durationMins: 75, isOutdoor: false, coordinates: { lat: -8.5065, lng: 115.2624 }, skipTheLineTip: 'Morning craft pavilions stay coolest before noon.' },
  { id: 'it-dps-4', cityId: 'bali', title: 'Ubud Covered Spice & Batik Market Hall', interest: 'markets', categoryLabel: 'Artisan Bazaar', openHour: 8, closeHour: 18, durationMins: 60, isOutdoor: false, coordinates: { lat: -8.5069, lng: 115.2632 }, skipTheLineTip: 'Bring small IDR notes and bargain respectfully around 50%.' },
  { id: 'it-dps-5', cityId: 'bali', title: 'Locavore Culinary Workshop & Warung Tasting', interest: 'food', categoryLabel: 'Balinese Kitchen', openHour: 11, closeHour: 22, durationMins: 75, isOutdoor: false, coordinates: { lat: -8.5089, lng: 115.2647 }, skipTheLineTip: 'Taste Sambal Matah & Betutu out of midday heat.' },
];
