export interface CreatorDiaryItem {
  id: string;
  creatorUid: string;
  creatorName: string;
  handle: string;
  cityId: string;
  title: string;
  storyExcerpt: string;
  taggedListingId: string;
  taggedListingTitle: string;
  taggedPriceUsd: number;
  imageUrl: string;
}

export interface GuideLeaderboardEntry {
  id: string;
  name: string;
  city: string;
  verifiedReviews: number;
  responseMinutes: number;
  completionRatePct: number;
  rating: number;
  monthlyBadge: string;
  wildlifeSafe: boolean;
}

export const CREATOR_DIARIES: CreatorDiaryItem[] = [
  {
    id: 'diary-1',
    creatorUid: 'cr-amina',
    creatorName: 'Amina Hassan',
    handle: '@aminaroams',
    cityId: 'nairobi',
    title: '72 Hours Slow-Traveling Nairobi: Mist Mornings & Courtyard Dinners',
    storyExcerpt:
      'Every morning started with single-origin peaberry coffee overlooking Ngong hills before checking into our verified eco courtyard stay.',
    taggedListingId: 'exp-nbo-dinner',
    taggedListingTitle: 'Karen Courtyard Nyama & Storytelling Stay Night',
    taggedPriceUsd: 95,
    imageUrl: 'https://images.unsplash.com/photo-1516426122078-c23e76319801?auto=format&fit=crop&w=800&q=75',
  },
  {
    id: 'diary-2',
    creatorUid: 'cr-kenji',
    creatorName: 'Kenji Takahashi',
    handle: '@kenji_frames',
    cityId: 'tokyo',
    title: 'Yanaka Backstreets, Wooden Kissaten & Dawn Fish Markets',
    storyExcerpt:
      'Skipping the crowds for quiet cedar-scented lanes and a morning knife & dashi session with third-generation chefs.',
    taggedListingId: 'exp-tokyo-ramen',
    taggedListingTitle: 'Yanaka Cultural Ryokan & Chef Ramen Pass',
    taggedPriceUsd: 128,
    imageUrl: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=800&q=75',
  },
  {
    id: 'diary-3',
    creatorUid: 'cr-sofia',
    creatorName: 'Sofia Mendes',
    handle: '@sofiacape',
    cityId: 'capetown',
    title: 'Two Oceans Sunrise Club & Ethical Penguin Coastline',
    storyExcerpt:
      'We kept 5 meters away from every colony bird following the Wildlife-Safe pledge and supported the kelp conservation grant.',
    taggedListingId: 'exp-cpt-coastal',
    taggedListingTitle: 'Cape Peninsula Verified Coastal Pass',
    taggedPriceUsd: 112,
    imageUrl: 'https://images.unsplash.com/photo-1580060839134-75a5edca2e99?auto=format&fit=crop&w=800&q=75',
  },
];

export const GUIDES_LEADERBOARD: GuideLeaderboardEntry[] = [
  {
    id: 'g-1',
    name: 'Samuel Kiprop',
    city: 'Nairobi',
    verifiedReviews: 418,
    responseMinutes: 4,
    completionRatePct: 99.6,
    rating: 4.97,
    monthlyBadge: 'Gold Safety & Wildlife Leader',
    wildlifeSafe: true,
  },
  {
    id: 'g-2',
    name: 'Yuki Morimoto',
    city: 'Tokyo',
    verifiedReviews: 356,
    responseMinutes: 6,
    completionRatePct: 99.1,
    rating: 4.94,
    monthlyBadge: 'Culinary Heritage Star',
    wildlifeSafe: false,
  },
  {
    id: 'g-3',
    name: 'Thabo Ndlovu',
    city: 'Cape Town',
    verifiedReviews: 294,
    responseMinutes: 5,
    completionRatePct: 98.8,
    rating: 4.91,
    monthlyBadge: 'Marine Conservation Champion',
    wildlifeSafe: true,
  },
  {
    id: 'g-4',
    name: 'Beatrice Wanjiku',
    city: 'Nairobi',
    verifiedReviews: 271,
    responseMinutes: 7,
    completionRatePct: 99.0,
    rating: 4.89,
    monthlyBadge: 'Top Local Host Dinner',
    wildlifeSafe: false,
  },
];
