export interface CityEtiquetteGuide {
  cityId: string;
  city: string;
  country: string;
  dressCodes: {
    everyday: string;
    religiousAndCultural: string;
    diningAndBusiness: string;
  };
  tippingNorms: {
    restaurants: string;
    taxisAndDrivers: string;
    hotelsAndGuides: string;
    summaryBadge: string;
  };
  bargainingRules: {
    expectedVenues: string;
    fixedPriceVenues: string;
    etiquetteTip: string;
  };
  localLawsAndScams: {
    strictLaws: string[];
    scamsToWatch: string[];
  };
}

export const CITY_ETIQUETTE_GUIDES: Record<string, CityEtiquetteGuide> = {
  nairobi: {
    cityId: 'nairobi',
    city: 'Nairobi',
    country: 'Kenya',
    dressCodes: {
      everyday:
        'Smart-casual breathable attire works everywhere; Nairobi evenings and mornings (1,795m elevation) often require a light jacket.',
      religiousAndCultural:
        'Cover shoulders and knees when entering mosques, churches, or traditional cultural homesteads.',
      diningAndBusiness:
        'Westlands/Karen upscale restaurants and business offices favor collared shirts, tailored trousers, or smart dresses.',
    },
    tippingNorms: {
      summaryBadge: '10% Dining · Appreciated for Safari & Drivers',
      restaurants:
        'Leave 10% in restaurants if a service charge is not already itemized on the bill; cash or M-Pesa tip is warmly received.',
      taxisAndDrivers:
        'Round up metered fares or add KES 200–500 ($1.50–$4) for courteous airport transfers and multi-stop rides.',
      hotelsAndGuides:
        'Hotel porters: KES 200–300 per bag. Safari drivers/guides: $10–$20 USD per guest per day.',
    },
    bargainingRules: {
      expectedVenues:
        'Expected at Maasai Market, artisan craft stalls, and independent souvenir kiosks—start politely at ~60–70% of the initial quote.',
      fixedPriceVenues:
        'Strictly fixed prices in shopping malls (Village Market, Westgate), supermarkets, national park gates, and restaurants.',
      etiquetteTip:
        'Always smile and keep negotiations friendly; only make a counter-offer if you genuinely intend to buy at that price.',
    },
    localLawsAndScams: {
      strictLaws: [
        'Kenya strictly bans single-use plastic carrier bags—do not pack supermarket plastic bags in luggage (heavy fines apply).',
        'Carry government ID or a clear passport copy when walking near civic/diplomatic buildings; never photograph embassies or security checkpoints.',
        'Smoking and vaping are restricted strictly to designated outdoor smoking zones.',
      ],
      scamsToWatch: [
        'Unlicensed "guides" at Uhuru Park or outside major markets offering free tours then demanding large fees.',
        'Unmarked airport touts claiming hotel shuttles are cancelled—confirm plates inside NaviaGlobal or official JKIA yellow cabs.',
      ],
    },
  },
  london: {
    cityId: 'london',
    city: 'London',
    country: 'United Kingdom',
    dressCodes: {
      everyday:
        'Layered waterproofs and comfortable walking shoes are essential; London style leans understated and smart-casual.',
      religiousAndCultural:
        'No strict rules at museums, though removing hats inside historic cathedrals (St. Paul’s, Westminster Abbey) is respectful.',
      diningAndBusiness:
        'Mayfair clubs and Michelin dining rooms often enforce smart attire (no gym trainers or sportswear).',
    },
    tippingNorms: {
      summaryBadge: '10–12.5% Optional Dining · No Tip at Pub Bars',
      restaurants:
        'Check your bill for a 12.5% discretionary service charge—if included, no extra tip is needed. Pubs with counter ordering require zero tip.',
      taxisAndDrivers:
        'Black cabs appreciate rounding up to the nearest £1–£2 or 10% for long Heathrow airport runs.',
      hotelsAndGuides:
        'Porters: £2 per bag; housekeeping: £2–£3/night; walking tour guides: £10–£20 if exemplary.',
    },
    bargainingRules: {
      expectedVenues:
        'Light negotiation is acceptable only for antiques or multi-item bundles at Portobello Road or Camden stalls.',
      fixedPriceVenues:
        'All high-street shops, Underground tickets, West End box offices, cafés, and department stores are strictly fixed price.',
      etiquetteTip:
        'Stand on the right side of Underground escalators and let passengers exit trains before boarding.',
    },
    localLawsAndScams: {
      strictLaws: [
        'Always stand right, walk left on Tube escalators; consuming alcohol is prohibited on Transport for London (TfL) trains and buses.',
        'Most London venues, buses, and Tube gates are 100% contactless card/Apple Pay—tap the same card in and out.',
      ],
      scamsToWatch: [
        'Cup-and-ball street gambling games around Westminster Bridge—orchestrated by teams to distract and pickpocket.',
        'Unlicensed minicabs approaching travelers outside Soho late at night—only take licensed black cabs or booked vehicles.',
      ],
    },
  },
  tokyo: {
    cityId: 'tokyo',
    city: 'Tokyo',
    country: 'Japan',
    dressCodes: {
      everyday:
        'Clean, modest, well-kept casual clothing; slip-on shoes make temple, ryokan, and tatami restaurant visits effortless.',
      religiousAndCultural:
        'Remove shoes wherever tatami mats or shoe-rack entryways appear; many public onsen bathhouses restrict visible tattoos (use waterproof patches where allowed).',
      diningAndBusiness:
        'Tailored dark smart attire is expected in Ginza/Marunouchi corporate spaces and fine kaiseki dining.',
    },
    tippingNorms: {
      summaryBadge: 'Do Not Tip · Exceptional Service Is Built-In',
      restaurants:
        'Tipping is not customary in Japan and leaving cash on a table may cause staff to chase after you thinking you forgot it.',
      taxisAndDrivers:
        'Pay the exact metered fare—do not tip taxi drivers. Wait for automatic rear doors to open and close themselves.',
      hotelsAndGuides:
        'At traditional ryokans or private full-day tours, a small gift or tip only in a sealed envelope ("pochibukuro") presented discreetly with both hands.',
    },
    bargainingRules: {
      expectedVenues:
        'Bargaining is virtually nonexistent except slight courtesy discounts on bulk electronics in Akihabara or vintage stalls.',
      fixedPriceVenues:
        'All retail stores, shrines, rail counters, and restaurants operate strictly on transparent listed prices.',
      etiquetteTip:
        'Place cash on the small tray at checkout counters rather than handing notes directly into a cashier’s hand.',
    },
    localLawsAndScams: {
      strictLaws: [
        'Keep voices quiet and avoid phone calls inside trains and subways; eating while walking on crowded streets is frowned upon.',
        'Always carry your physical passport on your person—Japanese law authorizes police ID checks for foreign visitors (plus required for tax-free shopping).',
        'Strictly obey designated outdoor smoking boxes in Shibuya/Shinjuku; street smoking carries on-the-spot fines.',
      ],
      scamsToWatch: [
        'Aggressive bar touts in Kabukicho (Shinjuku) or Roppongi promising "cheap drinks" that result in inflated cover bills.',
        'Fake monks asking for cash "donations" in busy tourist parks.',
      ],
    },
  },
  paris: {
    cityId: 'paris',
    city: 'Paris',
    country: 'France',
    dressCodes: {
      everyday:
        'Effortless smart-casual ("chic décontracté"): tailored coats, neutral palettes, clean sneakers or loafers.',
      religiousAndCultural:
        'Cover shoulders and avoid short shorts inside Notre-Dame, Sacré-Cœur, and Sainte-Chapelle.',
      diningAndBusiness:
        'Smart evening wear is appreciated in bistros and mandatory for Michelin dining and Opéra Garnier nights.',
    },
    tippingNorms: {
      summaryBadge: 'Service Included · Leave €1–€5 Extra for Great Service',
      restaurants:
        '"Service compris" (15%) is already included by French law. Leaving €2–€5 cash or 5–10% for attentive table service is a kind gesture.',
      taxisAndDrivers:
        'Round up to the nearest €2 or add ~5–10% for airport assistance with heavy luggage.',
      hotelsAndGuides:
        'Porters: €2 per bag; concierge arrangements: €5–€10; small-group walking guides: €10–€15.',
    },
    bargainingRules: {
      expectedVenues:
        'Acceptable gently at Marché aux Puces de Saint-Ouen antique flea markets or bouquiniste river bookstalls.',
      fixedPriceVenues:
        'Boutiques, boulangeries, cafés, pharmacies, and department stores are strictly fixed price.',
      etiquetteTip:
        'Always open any interaction with "Bonjour" (or "Bonsoir" after 6 PM) before asking a question in French or English.',
    },
    localLawsAndScams: {
      strictLaws: [
        'Keep metro tickets/Navigo passes until you completely exit the station barriers—random RATP inspectors fine €35–€60 immediately.',
        'Public drinking outside café terraces can be restricted in certain districts late at night.',
      ],
      scamsToWatch: [
        'Fake charity petition clipboards around the Louvre, Eiffel Tower, and Sacré-Cœur used as pickpocket distractions.',
        'Gold ring trick ("Did you drop this?") along the Seine bridges and friendship-bracelet grabbers on Montmartre steps.',
      ],
    },
  },
  dubai: {
    cityId: 'dubai',
    city: 'Dubai',
    country: 'United Arab Emirates',
    dressCodes: {
      everyday:
        'Lightweight, modest resort clothing covering shoulders and knees in public malls, metro stations, and traditional souks.',
      religiousAndCultural:
        'Women must cover hair, arms, and ankles when visiting mosques (abayas are often loaned at major heritage mosques); swimwear is strictly for beaches and pools.',
      diningAndBusiness:
        'Upscale DIFC/Downtown restaurants and rooftop lounges require smart-elegant attire (closed shoes and trousers for men).',
    },
    tippingNorms: {
      summaryBadge: '10% Dining · AED 10–20 Valet & Porters',
      restaurants:
        'Even when a service fee appears, leaving 10% directly to your server in cash or on card is customary and appreciated.',
      taxisAndDrivers:
        'Round RTA taxi fares up by AED 5–10; chauffeur drivers appreciate AED 20–50 per day.',
      hotelsAndGuides:
        'Valet/porters: AED 10–20; desert safari drivers: AED 50–100.',
    },
    bargainingRules: {
      expectedVenues:
        'Expected and enjoyable at Deira Gold Souk (on craftsmanship/making charges), Spice Souk, and textile markets—polite 25–40% negotiation is common.',
      fixedPriceVenues:
        'Dubai Mall, Mall of the Emirates, supermarkets, metro fares, and fine dining are 100% fixed price.',
      etiquetteTip:
        'Check live gold-per-gram market rates before negotiating gold jewelry making fees.',
    },
    localLawsAndScams: {
      strictLaws: [
        'Strict zero-tolerance narcotics laws (including poppy seeds or unapproved prescription painkillers without UAE Ministry approval).',
        'No public intoxication or drinking outside licensed hotels/venues; avoid public displays of affection or swearing in public.',
        'Never photograph local residents, government buildings, or accidents without explicit consent.',
      ],
      scamsToWatch: [
        'Unlicensed "Dubai luxury tour" resellers outside metro exits—book via verified hotel concierges or licensed operators.',
        'QR code parking/flyer phishing cards slipped under hotel doors or car windshields.',
      ],
    },
  },
  newyork: {
    cityId: 'newyork',
    city: 'New York',
    country: 'United States',
    dressCodes: {
      everyday:
        'Practical urban layers and sturdy walking shoes; New Yorkers walk miles daily and dress smart-casual year-round.',
      religiousAndCultural:
        'Respectful modest attire in synagogues, cathedrals, and 9/11 Memorial spaces.',
      diningAndBusiness:
        'Financial District/Midtown meetings lean sharp business-casual; upscale Manhattan dining prohibits athletic shorts or flip-flops.',
    },
    tippingNorms: {
      summaryBadge: '18–22% Dining Essential · $2–$5 Valet/Porters',
      restaurants:
        'Mandatory cultural norm: 18–22% pre-tax on sit-down dining and room service; $1–$2 per drink at bars.',
      taxisAndDrivers:
        'Yellow cabs & rideshares: 15–20% of the fare (plus bridge/tunnel tolls shown on the meter).',
      hotelsAndGuides:
        'Bellhops: $2–$5 per bag; housekeeping: $3–$5 per night; private tour guides: 15–20%.',
    },
    bargainingRules: {
      expectedVenues:
        'Rare—only occasional multi-item deals at Brooklyn Flea or Canal Street outdoor stalls.',
      fixedPriceVenues:
        'Stores, restaurants, Broadway tickets, museums, and transit are fixed price (remember ~8.875% NY sales tax is added at checkout, not on tags).',
      etiquetteTip:
        'Wait for subway riders to exit before stepping in, and have your tap card ready before reaching the turnstile.',
    },
    localLawsAndScams: {
      strictLaws: [
        'Alcohol cannot be consumed on sidewalks, parks, or subways; legal drinking age is strictly 21 with physical ID.',
        'Always remember retail shelf prices exclude 8.875% NYC sales tax.',
      ],
      scamsToWatch: [
        'Fake "free" CD/wristband handouts in Times Square followed by aggressive payment demands.',
        'Unmetered rogue cars at JFK/LaGuardia arrivals—follow official Taxi Stand signs for flat-rate Manhattan yellow cabs.',
      ],
    },
  },
  capetown: {
    cityId: 'capetown',
    city: 'Cape Town',
    country: 'South Africa',
    dressCodes: {
      everyday:
        'Laid-back coastal outdoor style with windproof layers—Cape Town weather shifts rapidly around Table Mountain.',
      religiousAndCultural:
        'Respectful shoulder/knee coverage when visiting Bo-Kaap heritage mosques or cultural townships.',
      diningAndBusiness:
        'Camps Bay, V&A Waterfront, and Constantia wine estates embrace smart-casual resort wear.',
    },
    tippingNorms: {
      summaryBadge: '10–15% Dining · ZAR 10–20 Car Guards',
      restaurants:
        'Standard tip is 10–15% of the bill; verify if a large-table service charge was added first.',
      taxisAndDrivers:
        '10% on private transfers; tip uniformed roadside "car guards" ZAR 10–20 ($0.50–$1.20) when returning to a parked rental car.',
      hotelsAndGuides:
        'Porters: ZAR 20–30 per bag; Table Mountain / Peninsula private guides: ZAR 150–300 per day.',
    },
    bargainingRules: {
      expectedVenues:
        'Friendly bargaining is common at Greenmarket Square and craft markets; start gently around 70–75% of the opening quote.',
      fixedPriceVenues:
        'V&A Waterfront boutiques, wine estates, restaurants, and SANParks reserve tickets are fixed price.',
      etiquetteTip:
        'Keep cash in small ZAR 10/20/50 notes handy for markets and parking attendants.',
    },
    localLawsAndScams: {
      strictLaws: [
        'Observe strict SANParks fire & trail-closure notices on Table Mountain—never hike solo after dusk or off marked trails.',
        'Carry a valid international driver’s permit alongside your home license when renting cars.',
      ],
      scamsToWatch: [
        'Distraction helpers at ATMs offering to "assist" with stuck cards—cancel immediately and only use ATMs inside guarded malls.',
        'Fake Table Mountain cableway ticket resellers in lower parking areas—only purchase at official counters or online.',
      ],
    },
  },
  bali: {
    cityId: 'bali',
    city: 'Bali (Denpasar)',
    country: 'Indonesia',
    dressCodes: {
      everyday:
        'Light tropical linen and sandals; always carry a lightweight scarf/sarong in your daypack.',
      religiousAndCultural:
        'Mandatory temple attire: a sarong and waist sash covering knees and waist (usually rentable at temple gates for ~IDR 15k–30k), plus covered shoulders.',
      diningAndBusiness:
        'Seminyak & Uluwatu cliff clubs favor elevated tropical resort wear (no wet swimwear inside restaurants).',
    },
    tippingNorms: {
      summaryBadge: '5–10% Beyond Service Tax · IDR 50k–100k Drivers',
      restaurants:
        'Many restaurants already add 10% government tax + 5–10% service ("++"); rounding up or leaving 5–10% cash directly for staff is appreciated at local warungs.',
      taxisAndDrivers:
        'Full-day private car drivers appreciate IDR 50,000–100,000 ($3–$6.50) tip on top of the agreed hire rate.',
      hotelsAndGuides:
        'Porters/spa therapists: IDR 20,000–50,000; temple guides: IDR 50,000+.',
    },
    bargainingRules: {
      expectedVenues:
        'Expected at Ubud Art Market, Sukawati Market, and beach stalls—offer ~40–50% initially and meet calmly around 60–65%.',
      fixedPriceVenues:
        'Convenience stores, Seminyak designer boutiques, beach clubs, spas, and official Bluebird metered taxis.',
      etiquetteTip:
        'Use your right hand only when giving/receiving money or items; never point with your foot or touch anyone’s head.',
    },
    localLawsAndScams: {
      strictLaws: [
        'During Nyepi (Balinese Day of Silence), everyone—including hotel guests—must stay indoors with zero lights/noise for 24 hours; Ngurah Rai Airport closes.',
        'International Driving Permit (motorcycle endorsement) and helmet are legally required to ride scooters—traffic checks are frequent.',
        'Never step over street-side bamboo offering baskets (Canang Sari) placed on sidewalks.',
      ],
      scamsToWatch: [
        'Side-alley money changers offering unusually high FX rates—count notes carefully yourself or use official bank/PT-authorized counters.',
        'Fake "Bluebird" taxis refusing to turn on the meter—look for the official crest & "Bluebird Group" windshield sign.',
      ],
    },
  },
};
