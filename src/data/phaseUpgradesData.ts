import type {
  DietaryCardItem,
  EsimPlanItem,
  EssentialFacilityItem,
  FairPriceScamGuide,
  InclusiveFilterKey,
  PaymentAcceptanceMethod,
  TransitMobilityGuide,
  UnescoHeritageSiteItem,
  WorldScratchRegion,
} from '../types';

export const ATM_ESSENTIAL_FACILITIES: EssentialFacilityItem[] = [
  {
    id: 'fac-atm-nbo-1',
    cityId: 'nairobi',
    category: 'atm',
    name: 'KCB & Equity Multi-Currency ATM Hub (Sarit / Westlands)',
    addressHint: 'Ground floor atrium beside security desk, zero street-side exposure',
    hours: '24 Hours',
    feeLabel: 'KES / USD Visa & Mastercard',
    wheelchairAccessible: true,
    accessNote: 'Step-free indoor mall entrance; security guard present 24/7.',
    coordinates: { lat: -1.2614, lng: 36.8019 },
  },
  {
    id: 'fac-atm-nbo-2',
    cityId: 'nairobi',
    category: 'atm',
    name: 'Standard Chartered JKIA Arrivals ATM',
    addressHint: 'Terminal 1A Baggage Hall Exit before taxi rank',
    hours: '24 Hours',
    feeLabel: 'No dynamic currency markup',
    wheelchairAccessible: true,
    accessNote: 'Wide flat concourse with M-Pesa Safaricom shop next door.',
    coordinates: { lat: -1.3192, lng: 36.9278 },
  },
  {
    id: 'fac-atm-ldn-1',
    cityId: 'london',
    category: 'atm',
    name: 'Link Fee-Free Cashpoint · King’s Cross Concourse',
    addressHint: 'Western Concourse adjacent to Ticket Hall',
    hours: '24 Hours',
    feeLabel: 'Fee-Free GBP (No DCC)',
    wheelchairAccessible: true,
    accessNote: 'Audio jack & tactile keypad for visually impaired travelers.',
    coordinates: { lat: 51.5318, lng: -0.1233 },
  },
  {
    id: 'fac-atm-tok-1',
    cityId: 'tokyo',
    category: 'atm',
    name: '7-Bank International ATM · Shinjuku Station South',
    addressHint: 'Inside 7-Eleven Concourse store (16-language UI)',
    hours: '24 Hours',
    feeLabel: 'Zero foreign card surcharge (Visa/Plus)',
    wheelchairAccessible: true,
    accessNote: 'Accepts foreign Visa, Mastercard, Amex & dispenses ¥1,000 bills.',
    coordinates: { lat: 35.6892, lng: 139.7006 },
  },
  {
    id: 'fac-atm-par-1',
    cityId: 'paris',
    category: 'atm',
    name: 'BNP Paribas Branch Vestibule · Châtelet',
    addressHint: 'Place du Châtelet inside bank vestibule (tap card to enter)',
    hours: '24 Hours',
    feeLabel: 'Decline EUR conversion for bank rate',
    wheelchairAccessible: true,
    accessNote: 'Protected indoor vestibule shields from street pickpockets.',
    coordinates: { lat: 48.8584, lng: 2.3471 },
  },
  {
    id: 'fac-atm-dxb-1',
    cityId: 'dubai',
    category: 'atm',
    name: 'Emirates NBD Multi-Currency ATM · Dubai Mall',
    addressHint: 'Lower Ground Metro Link Hall',
    hours: '24 Hours',
    feeLabel: 'AED / USD dispensed',
    wheelchairAccessible: true,
    accessNote: 'Indoor air-conditioned hall with direct accessible elevator.',
    coordinates: { lat: 25.1975, lng: 55.2788 },
  },
  {
    id: 'fac-atm-nyc-1',
    cityId: 'newyork',
    category: 'atm',
    name: 'Chase Branch Vestibule ATM · Bryant Park',
    addressHint: '42nd St & 6th Ave Corner Lobby',
    hours: '24 Hours',
    feeLabel: 'Tap-to-access NFC reader',
    wheelchairAccessible: true,
    accessNote: 'Lowered screen height and headphone Braille guidance.',
    coordinates: { lat: 40.7542, lng: -73.9841 },
  },
  {
    id: 'fac-atm-cpt-1',
    cityId: 'capetown',
    category: 'atm',
    categoryLabelOverride: undefined,
    name: 'FNB / Nedbank Indoor ATM Bank · V&A Waterfront',
    addressHint: 'Victoria Wharf Center Court behind Information Desk',
    hours: '07:00 – 23:00',
    feeLabel: 'Standard ZAR Bank ATM',
    wheelchairAccessible: true,
    accessNote: 'High-security indoor corridor away from street kiosks.',
    coordinates: { lat: -33.9036, lng: 18.4207 },
  } as EssentialFacilityItem,
  {
    id: 'fac-atm-bal-1',
    cityId: 'bali',
    category: 'atm',
    name: 'BCA & Mandiri Bank Branch ATM · Ubud Central',
    addressHint: 'Inside guarded bank foyer on Jl. Raya Ubud',
    hours: '24 Hours',
    feeLabel: 'Rp 50k / 100k notes · Anti-skimmer checked',
    wheelchairAccessible: true,
    accessNote: '24h bank security guard on site; avoid standalone street ATMs.',
    coordinates: { lat: -8.5069, lng: 115.2625 },
  },
];

export const MEDICAL_EMERGENCY_CARDS: DietaryCardItem[] = [
  {
    id: 'medical_anaphylaxis',
    label: 'Severe Anaphylaxis / EpiPen',
    severity: 'medical',
    englishStatement:
      'MEDICAL EMERGENCY: Severe allergic reaction (Anaphylaxis). Check my bag/pocket for an EpiPen auto-injector. Call an ambulance immediately.',
    translations: {
      en: {
        headline: 'ANAPHYLAXIS EMERGENCY — EPIPEN NEEDED',
        statement:
          'I am having a life-threatening allergic reaction (anaphylaxis). Please inject my EpiPen into my outer thigh and call emergency medical services.',
        avoidList: 'Call local ambulance immediately · Do not leave alone',
      },
      sw: {
        headline: 'DHARURA YA MZIO MKALI — NAHITAJI EPIPEN',
        statement:
          'Nina mzio hatari unaozuia kupumua. Tafadhali nitafutie sindano ya EpiPen kwenye begi langu na piga simu ya ambulensi mara moja.',
        avoidList: 'Piga namba ya dharura / hospitali mara moja',
      },
      fr: {
        headline: 'URGENCE CHOC ANAPHYLACTIQUE — EPIPEN',
        statement:
          'Je fais une réaction allergique grave. Cherchez mon stylo EpiPen dans mon sac et appelez immédiatement le SAMU (15 / 112).',
        avoidList: 'Ne me laissez pas seul · Appelez les secours immédiatement',
      },
      ja: {
        headline: '緊急：アナフィラキシー・ショック（エピペン必要）',
        statement:
          '重度のアレルギー反応（アナフィラキシー）です。バッグの中のエピペンを確認し、すぐに救急車（119）を呼んでください。',
        avoidList: '直ちに119番通報してください',
      },
      ar: {
        headline: 'طوارئ طبية: صدمة حساسية مفرطة (إيبي بن)',
        statement:
          'أعاني من رد فعل تحسسي خطير. يرجى فحص حقيبتي بحثاً عن قلم الإيبي بن والاتصال بالإسعاف فوراً.',
        avoidList: 'اتصل بالإسعاف فوراً ولا تتركني وحدي',
      },
      es: {
        headline: 'EMERGENCIA MÉDICA: ANAFILAXIA / EPIPEN',
        statement:
          'Estoy sufriendo una reacción alérgica grave. Busque mi autoinyector EpiPen en mi bolso y llame a una ambulancia ahora mismo.',
        avoidList: 'Llame a emergencias de inmediato · Mantenga la vía aérea abierta',
      },
      id: {
        headline: 'DARURAT MEDIS: SYOK ANAFILAKSIS / EPIPEN',
        statement:
          'Saya mengalami reaksi alergi berat. Tolong cari suntikan EpiPen di tas saya dan segera panggil ambulans (112/118).',
        avoidList: 'Segera hubungi ambulans & bawa ke UGD terdekat',
      },
      zu: {
        headline: 'ISIMO ESIPHUTHUMAYO: UKUGULA KWE-ALLERGY',
        statement:
          'Nginokusabela okubi kakhulu kwe-allergy. Ngicela uhlole isikhwama sami ukuze uthole umjovo we-EpiPen bese ushayela i-ambulensi ngokushesha.',
        avoidList: 'Shayela usizo lwezimo eziphuthumayo (10177 / 112) ngokushesha',
      },
    },
  },
  {
    id: 'medical_asthma',
    label: 'Acute Asthma Attack / Inhaler',
    severity: 'medical',
    englishStatement:
      'I am having an asthma attack and struggling to breathe. Help me sit upright and find my blue rescue inhaler.',
    translations: {
      en: {
        headline: 'ASTHMA EMERGENCY — RESCUE INHALER',
        statement:
          'I cannot breathe properly due to asthma. Please help me sit upright, loosen tight clothing, and pass me my reliever inhaler.',
        avoidList: 'Do not lay me flat · Call ambulance if no relief in 5 mins',
      },
      sw: {
        headline: 'DHARURA YA PUMU (ASTHMA)',
        statement:
          'Nina shambulio la pumu na nashindwa kupumua vizuri. Tafadhali nisaidie kukaa wima na nipe kifaa changu cha kuvuta hewa (inhaler).',
        avoidList: 'Usinilaze chini · Piga simu ya dharura isipopona',
      },
      fr: {
        headline: 'CRISE D’ASTHME AIGUË — INHALATEUR',
        statement:
          'Je fais une crise d’asthme. Aidez-moi à rester assis et donnez-moi mon inhalateur bleu de secours dans mon sac.',
        avoidList: 'Ne pas allonger · Appeler le 15 si la respiration reste difficile',
      },
      ja: {
        headline: '喘息発作 — 吸入器が必要です',
        statement:
          '喘息の発作で呼吸が苦しいです。座った姿勢を保てるよう助け、バッグから吸入器を取ってください。',
        avoidList: '横に寝かせないでください · 救急要請 119',
      },
      ar: {
        headline: 'أزمة ربو حادة — أحتاج البخاخ',
        statement:
          'أعاني من نوبة ربو وصعوبة في التنفس. ساعدني على الجلوس بشكل مستقيم وأحضر لي بخاخ الربو من حقيبتي.',
        avoidList: 'لا تجعلني أستلقي · اتصل بالإسعاف إذا استمرت الحالة',
      },
      es: {
        headline: 'CRISIS DE ASMA — INHALADOR DE RESCATE',
        statement:
          'Tengo una crisis de asma y me cuesta respirar. Ayúdeme a sentarme recto y alcance mi inhalador azul.',
        avoidList: 'No acostar boca arriba · Llamar a ambulancia si empeora',
      },
      id: {
        headline: 'SERANGAN ASMA AKUT — INHALER',
        statement:
          'Saya sedang mengalami serangan asma dan sesak napas. Tolong bantu saya duduk tegak dan ambilkan inhaler di tas saya.',
        avoidList: 'Jangan dibaringkan · Panggil ambulans jika tidak membaik',
      },
      zu: {
        headline: 'ISIFO SE-ASTHMA — NGIDINGA I-INHALER',
        statement:
          'Ngihlaselwe i-asthma futhi ngiyahluleka ukuphefumula. Ngicela ungisize ngihlale ngiqonde bese unginika i-inhaler yami.',
        avoidList: 'Ungangilalisi phansi · Shayela i-ambulensi uma kungapheli',
      },
    },
  },
  {
    id: 'medical_diabetes',
    label: 'Diabetes / Hypoglycemia',
    severity: 'medical',
    englishStatement:
      'I have Diabetes. If I appear confused, dizzy, or faint, give me fast sugar (juice or glucose tablets) — NOT insulin.',
    translations: {
      en: {
        headline: 'DIABETIC LOW BLOOD SUGAR ALERT',
        statement:
          'I have Diabetes. If I am dizzy or incoherent, my blood sugar may be dangerously low. Give sugary juice or glucose — NEVER inject insulin.',
        avoidList: 'Never give insulin to an unconscious person · Call emergency',
      },
      sw: {
        headline: 'KISUKARI KIMESHUKA (HYPOGLYCEMIA)',
        statement:
          'Nina ugonjwa wa kisukari. Nikizidiwa au kuchanganyikiwa, nipe juisi yenye sukari au glukosi — USINIDUNGE insulini.',
        avoidList: 'Usidunge insulini · Piga namba ya ambulensi nikizimia',
      },
      fr: {
        headline: 'ALERTE DIABÈTE — HYPOGLYCÉMIE',
        statement:
          'Je suis diabétique. En cas de malaise ou confusion, donnez-moi du sucre rapide (jus, morceaux de sucre), JAMAIS d’insuline.',
        avoidList: 'Ne jamais administrer d’insuline en urgence',
      },
      ja: {
        headline: '糖尿病（低血糖の緊急注意）',
        statement:
          '私は糖尿病です。意識が朦朧としている場合は低血糖の恐れがあります。ブドウ糖やジュースを与えてください（インスリンは絶対禁止）。',
        avoidList: 'インスリンは投与しないでください',
      },
      ar: {
        headline: 'تنبيه سكري — هبوط حاد بالسكر',
        statement:
          'أنا مصاب بالسكري. إذا بدوت مرتبكاً أو فاقداً للوعي، أعطني عصيراً محلى أو أقراص جلوكوز — لا تحقني بالأنسولين.',
        avoidList: 'يمنع حقن الأنسولين إطلاقاً عند الإغماء',
      },
      es: {
        headline: 'ALERTA DIABETES — HIPOGLUCEMIA',
        statement:
          'Tengo diabetes. Si estoy mareado o confundido, deme jugo azucarado o tabletas de glucosa — NUNCA me ponga insulina.',
        avoidList: 'Nunca inyectar insulina · Llamar a emergencias si se desmaya',
      },
      id: {
        headline: 'DIABETES — GULA DARAH RENDAH',
        statement:
          'Saya menderita diabetes. Jika saya pusing atau lemas, berikan jus manis atau permen glukosa — JANGAN suntikkan insulin.',
        avoidList: 'Jangan pernah berikan insulin saat pingsan',
      },
      zu: {
        headline: 'ISIFO SIKASHUKELA — USHUKELA OPHANSI',
        statement:
          'Nginesifo sikashukela. Uma ngibonakala ngididekile noma ngiquleka, nginike ijusi enoshukela — UNGANGIJOVI nge-insulin.',
        avoidList: 'Ungalokothi ufake i-insulin uma umuntu equlekile',
      },
    },
  },
  {
    id: 'medical_hospital',
    label: 'Hospital & Blood Type Translator',
    severity: 'medical',
    englishStatement:
      'Please take me directly to the nearest accredited international hospital emergency room (ER) and contact my embassy/insurance.',
    translations: {
      en: {
        headline: 'TAKE ME TO NEAREST HOSPITAL EMERGENCY ROOM',
        statement:
          'I need urgent medical care. Please drive me to the nearest 24h accredited hospital emergency room and help call my emergency contact.',
        avoidList: 'Show medical insurance card in NaviaGlobal Doc Vault',
      },
      sw: {
        headline: 'NIPELEKE HOSPITALI YA KARIBU HARAKA',
        statement:
          'Nahitaji matibabu ya dharura. Tafadhali nipeleke kwenye kitengo cha dharura (Emergency Room) cha hospitali iliyo karibu zaidi.',
        avoidList: 'Onyesha kadi ya bima kwenye NaviaGlobal Doc Vault',
      },
      fr: {
        headline: 'EMMENEZ-MOI AUX URGENCES DE L’HÔPITAL',
        statement:
          'J’ai besoin de soins médicaux urgents. Conduisez-moi aux urgences de l’hôpital international le plus proche.',
        avoidList: 'Carte d’assurance voyage disponible dans Doc Vault',
      },
      ja: {
        headline: '最寄りの病院の救急外来へ連れて行ってください',
        statement:
          '緊急の診察が必要です。一番近い24時間対応の救急病院（ER）まで案内してください。',
        avoidList: '保険証はNaviaGlobal Doc Vaultに保存済み',
      },
      ar: {
        headline: 'خذني إلى أقرب قسم طوارئ مستشفى فوراً',
        statement:
          'أحتاج إلى رعاية طبية عاجلة. يرجى نقلي إلى أقرب مستشفى دولي معتمد مفتوح 24 ساعة.',
        avoidList: 'وثيقة التأمين محفوظة في خزنة Doc Vault',
      },
      es: {
        headline: 'LLÉVEME A URGENCIAS DEL HOSPITAL MÁS CERCANO',
        statement:
          'Necesito atención médica urgente. Por favor lléveme a la sala de emergencias del hospital acreditado más cercano.',
        avoidList: 'Seguro médico disponible en Doc Vault',
      },
      id: {
        headline: 'ANTAR SAYA KE UGD RUMAH SAKIT TERDEKAT',
        statement:
          'Saya membutuhkan perawatan medis darurat. Tolong antar saya ke Instalasi Gawat Darurat (UGD) rumah sakit terdekat.',
        avoidList: 'Asuransi perjalanan tersedia di Doc Vault',
      },
      zu: {
        headline: 'NGIYISE ESIBHEDLELA ESIPHUTHUMAYO ESISEDUZE',
        statement:
          'Ngidinga usizo lwezempilo oluphuthumayo. Ngicela ungiyise emnyangweni wezimo eziphuthumayo (ER) esibhedlela esiseduze.',
        avoidList: 'Ikhadi lomshwalense litholakala ku-Doc Vault',
      },
    },
  },
];

export const EXTENDED_GLOBAL_ESIM_PLANS: EsimPlanItem[] = [
  {
    id: 'esim-global-10',
    cityId: 'global',
    regionLabel: 'Global 130+ Countries (Universal Pack)',
    carrier: 'Airalo Discover · Navia Partner',
    dataLabel: '5 GB · 30 Days',
    validityDays: 30,
    priceUsd: 24,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-global-20',
    cityId: 'global',
    regionLabel: 'Global Unlimited Nomad Pack',
    carrier: 'Roamify Global Multi-IMSI',
    dataLabel: '20 GB · 30 Days',
    validityDays: 30,
    priceUsd: 49,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-eu-uk',
    cityId: 'london',
    regionLabel: 'Europe + UK Regional eSIM',
    carrier: 'Airalo Eurolink (39 Countries)',
    dataLabel: '10 GB · 30 Days',
    validityDays: 30,
    priceUsd: 22,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-kenya-ea',
    cityId: 'nairobi',
    regionLabel: 'Kenya & East Africa Safari eSIM',
    carrier: 'Safaricom Partner Roam',
    dataLabel: '10 GB · 30 Days',
    validityDays: 30,
    priceUsd: 16,
    networkSpeed: '4G LTE',
    hotspotAllowed: true,
  },
  {
    id: 'esim-asia-apac',
    cityId: 'tokyo',
    regionLabel: 'Japan, Bali & APAC eSIM',
    carrier: 'Asialink SoftBank + Telkomsel',
    dataLabel: '10 GB · 30 Days',
    validityDays: 30,
    priceUsd: 21,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-mena',
    cityId: 'dubai',
    regionLabel: 'UAE & Middle East eSIM',
    carrier: 'etisalat by e& Visitor',
    dataLabel: '10 GB · 15 Days',
    validityDays: 15,
    priceUsd: 26,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
];

export const FAIR_PRICE_SCAM_GUIDES: FairPriceScamGuide[] = [
  {
    cityId: 'nairobi',
    city: 'Nairobi',
    country: 'Kenya',
    localCurrency: 'KES',
    tippingSummary: '10% in sit-down restaurants; KES 200–500/day for safari guides; rounding up M-Pesa taxi fares appreciated.',
    scamWarnings: [
      {
        title: 'Unmetered JKIA Terminal Touts',
        riskLevel: 'high',
        description: 'Unlicensed drivers outside arrivals quote $45–$65 for Westlands/Kilimani rides.',
        avoidanceTip: 'Use official yellow-line JKIA taxi desk, Uber/Bolt pickup bay, or pre-booked NaviaGlobal Transfer ($18–$26).',
      },
      {
        title: '"M-Pesa Wrong Number" / Fake SMS',
        riskLevel: 'moderate',
        description: 'Scammers spoof confirmation SMS or ask you to dial USSD reversal strings.',
        avoidanceTip: 'Only verify M-Pesa balance inside your official Safaricom/SIM Toolkit prompt; pay inside NaviaGlobal M-Pesa tab.',
      },
    ],
    items: [
      {
        id: 'fp-nbo-taxi',
        category: 'airport_taxi',
        itemLabel: 'JKIA Airport to CBD / Westlands Taxi',
        fairMinUsd: 14,
        fairMaxUsd: 24,
        touristTrapAskUsd: 55,
        bargainingScript: '"Ninaangalia bei ya kawaida kwenye app — shilingi elfu mbili na mia tano inatosha?" (Standard app fare is ~$18–20).',
      },
      {
        id: 'fp-nbo-food',
        category: 'street_food',
        itemLabel: 'Nyama Choma platter + Ugali & Kachumbari (local joint)',
        fairMinUsd: 5,
        fairMaxUsd: 11,
        touristTrapAskUsd: 28,
        bargainingScript: 'Check printed local menu in KES before ordering; pay via Buy Goods Till.',
      },
      {
        id: 'fp-nbo-souvenir',
        category: 'souvenir',
        itemLabel: 'Handwoven Kiondo sisal basket / Maasai shuka blanket',
        fairMinUsd: 8,
        fairMaxUsd: 18,
        touristTrapAskUsd: 45,
        bargainingScript: 'Start at 45% of Maasai Market opening quote and settle near 55–65% with a warm smile.',
      },
    ],
  },
  {
    cityId: 'london',
    city: 'London',
    country: 'United Kingdom',
    localCurrency: 'GBP',
    tippingSummary: '12.5% discretionary service charge is usually pre-added on restaurant bills; never double-tip.',
    scamWarnings: [
      {
        title: 'Rickshaw / Pedicab Surge Fares in Soho',
        riskLevel: 'high',
        description: 'Neon pedicabs in Leicester Square quote "per person per minute" totaling £100+ for 5 minutes.',
        avoidanceTip: 'Use London Underground Oyster/Contactless (£2.80) or metered Black Cabs / Uber.',
      },
    ],
    items: [
      {
        id: 'fp-ldn-taxi',
        category: 'airport_taxi',
        itemLabel: 'Heathrow to Central London (Elizabeth Line vs Black Cab)',
        fairMinUsd: 17,
        fairMaxUsd: 95,
        touristTrapAskUsd: 150,
        bargainingScript: 'Elizabeth Line costs ~$17 in 32 mins; licensed Black Cabs have strict £60–£85 metered zones.',
      },
      {
        id: 'fp-ldn-food',
        category: 'street_food',
        itemLabel: 'Borough Market Gourmet Street Lunch',
        fairMinUsd: 11,
        fairMaxUsd: 18,
        touristTrapAskUsd: 35,
        bargainingScript: 'Fixed menu prices; contactless card preferred over cash.',
      },
    ],
  },
  {
    cityId: 'tokyo',
    city: 'Tokyo',
    country: 'Japan',
    localCurrency: 'JPY',
    tippingSummary: 'No tipping anywhere in Japan — leaving cash on tables is often chased back to you as forgotten change.',
    scamWarnings: [
      {
        title: 'Kabukicho / Roppongi Street Bar Touts',
        riskLevel: 'high',
        description: 'Street promoters promising "all-you-can-drink" clubs tack on hidden ¥15,000+ table charges.',
        avoidanceTip: 'Never follow street touts; book verified izakayas inside NaviaGlobal.',
      },
    ],
    items: [
      {
        id: 'fp-tok-taxi',
        category: 'airport_taxi',
        itemLabel: 'Haneda to Shinjuku (Monorail/JR vs Airport Limousine vs Taxi)',
        fairMinUsd: 5,
        fairMaxUsd: 65,
        touristTrapAskUsd: 120,
        bargainingScript: 'Take Keikyu/JR ($5) or Airport Limousine Bus ($9); fixed-fare highway taxis are ¥8,500–¥10,000.',
      },
      {
        id: 'fp-tok-food',
        category: 'street_food',
        itemLabel: 'Tsukiji/Shinjuku Ramen + Gyoza Combo',
        fairMinUsd: 7,
        fairMaxUsd: 13,
        touristTrapAskUsd: 32,
        bargainingScript: 'Use ticket vending machines at the entrance (IC Suica/Pasmo or cash yen).',
      },
    ],
  },
  {
    cityId: 'paris',
    city: 'Paris',
    country: 'France',
    localCurrency: 'EUR',
    tippingSummary: '"Service compris" (15%) is already built into menu prices; €1–€3 coin tip only for standout table service.',
    scamWarnings: [
      {
        title: 'CDG Unlicensed Terminal Drivers & Friendship Bracelets',
        riskLevel: 'high',
        description: 'Fake drivers inside CDG Baggage Claim quote €120+; bracelet tiers near Sacré-Cœur demand €20.',
        avoidanceTip: 'Follow "Taxi Parisien" floor signs for legally capped CDG flat fares (€56 Right Bank / €65 Left Bank).',
      },
    ],
    items: [
      {
        id: 'fp-par-taxi',
        category: 'airport_taxi',
        itemLabel: 'CDG Airport to Central Paris (Official Flat Rate)',
        fairMinUsd: 14,
        fairMaxUsd: 71,
        touristTrapAskUsd: 135,
        bargainingScript: 'RER B train is $14; official Paris taxi line is fixed €56 Right Bank / €65 Left Bank.',
      },
      {
        id: 'fp-par-food',
        category: 'street_food',
        itemLabel: 'Boulangerie Croissant, Baguette Sandwich & Espresso',
        fairMinUsd: 6,
        fairMaxUsd: 12,
        touristTrapAskUsd: 26,
        bargainingScript: 'Order at the counter ("au comptoir") to skip sit-down terrace surcharges.',
      },
    ],
  },
  {
    cityId: 'dubai',
    city: 'Dubai',
    country: 'UAE',
    localCurrency: 'AED',
    tippingSummary: 'Round up RTA taxi fares or tip 10% where service charge is absent.',
    scamWarnings: [
      {
        title: 'Gold & Spice Souk Inflated "First Quote"',
        riskLevel: 'moderate',
        description: 'Back-alley fragrance and pashmina sellers quote 3x–4x market value.',
        avoidanceTip: 'Check Dubai Gold price screen for gold; negotiate souk spices/scarves to 40–50% of opening quote.',
      },
    ],
    items: [
      {
        id: 'fp-dxb-taxi',
        category: 'airport_taxi',
        itemLabel: 'DXB Terminal to Downtown / Marina (RTA Metered vs Metro)',
        fairMinUsd: 3,
        fairMaxUsd: 28,
        touristTrapAskUsd: 65,
        bargainingScript: 'Verify RTA cream-roof taxi starts meter at AED 25 airport flagfall (total ~$18–$28).',
      },
      {
        id: 'fp-dxb-food',
        category: 'street_food',
        itemLabel: 'Al Rigga / Karama Shawarma + Karak Chai',
        fairMinUsd: 4,
        fairMaxUsd: 9,
        touristTrapAskUsd: 22,
        bargainingScript: 'All licensed restaurants post official AED menus.',
      },
    ],
  },
  {
    cityId: 'newyork',
    city: 'New York City',
    country: 'United States',
    localCurrency: 'USD',
    tippingSummary: '18–20% standard at sit-down dining; $1–2 per drink at bars; OMNY subway tap has zero tipping.',
    scamWarnings: [
      {
        title: 'JFK "Terminal Rideshare" Unlicensed Hustlers',
        riskLevel: 'high',
        description: 'Plainclothes drivers approach inside terminals quoting $150–$200 flat cash.',
        avoidanceTip: 'Yellow cab flat fare JFK–Manhattan is $70 (+ tolls/tip), or AirTrain + OMNY Subway ($11.40).',
      },
    ],
    items: [
      {
        id: 'fp-nyc-taxi',
        category: 'airport_taxi',
        itemLabel: 'JFK Airport to Midtown Manhattan',
        fairMinUsd: 12,
        fairMaxUsd: 88,
        touristTrapAskUsd: 185,
        bargainingScript: 'Official Yellow Taxi dispatch guarantees $70 flat + peak surcharge/tolls.',
      },
      {
        id: 'fp-nyc-food',
        category: 'street_food',
        itemLabel: 'Classic NY Bagel + Halal Cart / Dollar Slice Lunch',
        fairMinUsd: 6,
        fairMaxUsd: 14,
        touristTrapAskUsd: 30,
        bargainingScript: 'Check street cart prices posted before ordering in Midtown.',
      },
    ],
  },
  {
    cityId: 'capetown',
    city: 'Cape Town',
    country: 'South Africa',
    localCurrency: 'ZAR',
    tippingSummary: '10–15% for servers; R10–R20 for car guards; 10% for safari & wine-route guides.',
    scamWarnings: [
      {
        title: 'ATM "Helper" Shoulder Surfing',
        riskLevel: 'high',
        description: 'Overly helpful strangers at street ATMs attempt card swaps.',
        avoidanceTip: 'Use indoor mall ATMs (V&A Waterfront) and tap cards everywhere.',
      },
    ],
    items: [
      {
        id: 'fp-cpt-taxi',
        category: 'airport_taxi',
        itemLabel: 'CPT Airport to City Bowl / Sea Point',
        fairMinUsd: 14,
        fairMaxUsd: 24,
        touristTrapAskUsd: 55,
        bargainingScript: 'Book Uber Comfort or NaviaGlobal Vetted Transfer at designated airport bay.',
      },
      {
        id: 'fp-cpt-food',
        category: 'street_food',
        itemLabel: 'Gatsby Sandwich / Fish & Chips at Hout Bay or V&A',
        fairMinUsd: 6,
        fairMaxUsd: 13,
        touristTrapAskUsd: 28,
        bargainingScript: 'Tap Visa/Mastercard accepted cleanly even at food stalls.',
      },
    ],
  },
  {
    cityId: 'bali',
    city: 'Bali (Ubud & Seminyak)',
    country: 'Indonesia',
    localCurrency: 'IDR',
    tippingSummary: 'Most resorts add 10% tax + 5–11% service; Rp 50k–100k/day cash tip welcomed by private drivers.',
    scamWarnings: [
      {
        title: 'Back-Alley High-Rate Money Changers',
        riskLevel: 'high',
        description: 'Unlicensed kiosks flashing unrealistically high IDR rates palming notes under the counter.',
        avoidanceTip: 'Use only Authorized Money Changers (BMC / PT Central Kuta) or card/ATM inside banks.',
      },
    ],
    items: [
      {
        id: 'fp-bal-taxi',
        category: 'airport_taxi',
        itemLabel: 'DPS Ngurah Rai Airport to Ubud or Seminyak',
        fairMinUsd: 9,
        fairMaxUsd: 24,
        touristTrapAskUsd: 55,
        bargainingScript: 'Walk to official Grab/Gojek Lounge at Arrivals or book fixed-price Bluebird meter.',
      },
      {
        id: 'fp-bal-food',
        category: 'street_food',
        itemLabel: 'Warung Nasi Campur & Fresh Young Coconut',
        fairMinUsd: 3,
        fairMaxUsd: 7,
        touristTrapAskUsd: 18,
        bargainingScript: 'Authentic family warungs list prices clearly in thousands (e.g., 45k IDR ≈ $2.90).',
      },
    ],
  },
];

export const TRANSIT_MOBILITY_GUIDES: TransitMobilityGuide[] = [
  {
    cityId: 'nairobi',
    city: 'Nairobi',
    tapToPaySupported: false,
    localTransitCardName: 'M-Pesa Safaricom Paybill / Buy Goods + Expressway ETC',
    cardWhereToBuy: 'JKIA Arrivals Safaricom Shop or instant via NaviaGlobal M-Pesa STK',
    airportToCenterSummary: '20–30 mins via Nairobi Expressway toll road ($2.50 express fee); avoid Mombasa Rd rush-hour jams.',
    paymentAcceptanceSummary: 'M-Pesa is accepted nearly everywhere (95% of cafes, taxis, dukas). Cards work at hotels & malls; carry KES 1,000–2,000 cash for open-air markets & matatus.',
    routeExamples: [
      {
        id: 'tr-nbo-1',
        fromLabel: 'JKIA Terminal 1A',
        toLabel: 'Westlands / Kilimani',
        mode: 'Ride-Hail / Navia Transfer (via Expressway)',
        durationMins: 28,
        costMinUsd: 14,
        costMaxUsd: 22,
        paymentNote: 'Card or M-Pesa in-app',
      },
      {
        id: 'tr-nbo-2',
        fromLabel: 'Westlands',
        toLabel: 'Nairobi National Park Gate',
        mode: 'Uber / Bolt / Little Cab',
        durationMins: 25,
        costMinUsd: 7,
        costMaxUsd: 12,
        paymentNote: 'M-Pesa STK or Card',
      },
      {
        id: 'tr-nbo-3',
        fromLabel: 'CBD Archives',
        toLabel: 'Karen Blixen / Giraffe Centre',
        mode: 'Super Metro / Citi Hoppa Express Bus + Boda',
        durationMins: 42,
        costMinUsd: 1,
        costMaxUsd: 3,
        paymentNote: 'Cash KES or M-Pesa Till',
      },
    ],
    apps: [
      { appName: 'Uber / Bolt', category: 'ride_hail', availabilityNote: '24/7 citywide coverage including JKIA bay', paymentMethods: ['card', 'mpesa', 'cash'], typicalFareUsd: '$3 – $18' },
      { appName: 'Little Cab', category: 'ride_hail', availabilityNote: 'Safaricom-backed local fleet + corporate billing', paymentMethods: ['mpesa', 'card'], typicalFareUsd: '$3 – $16' },
      { appName: 'Safaricom M-Pesa', category: 'metro_card', availabilityNote: 'Universal Kenya wallet for mats, malls & tolls', paymentMethods: ['mpesa'], typicalFareUsd: 'KES 50 – 500' },
    ],
  },
  {
    cityId: 'london',
    city: 'London',
    tapToPaySupported: true,
    localTransitCardName: 'Oyster Card / Contactless Apple & Google Pay',
    cardWhereToBuy: 'All Tube station pink machines or just tap any contactless Visa/Mastercard directly at gates.',
    airportToCenterSummary: 'Elizabeth Line reaches Bond St/Liverpool St in 32 mins; Heathrow Express reaches Paddington in 15 mins.',
    paymentAcceptanceSummary: '99% Contactless Card / Apple Pay (many Tube kiosks & coffee shops are strictly cashless!). Buses DO NOT accept cash.',
    routeExamples: [
      {
        id: 'tr-ldn-1',
        fromLabel: 'Heathrow T2–T5',
        toLabel: 'Central London (Zones 1)',
        mode: 'Elizabeth Line (Contactless Tap)',
        durationMins: 32,
        costMinUsd: 16,
        costMaxUsd: 18,
        paymentNote: 'Contactless Card / Oyster only',
      },
      {
        id: 'tr-ldn-2',
        fromLabel: 'King’s Cross',
        toLabel: 'Southbank / London Eye',
        mode: 'Tube (Northern/Victoria) + Santander Bike',
        durationMins: 16,
        costMinUsd: 3.5,
        costMaxUsd: 4.5,
        paymentNote: 'Daily cap ~$11/day',
      },
    ],
    apps: [
      { appName: 'TfL Go / Citymapper', category: 'metro_card', availabilityNote: 'Live Tube disruptions & step-free accessibility filter', paymentMethods: ['card'], typicalFareUsd: '$3.50 / ride' },
      { appName: 'Lime / Forest Bikes', category: 'micromobility', availabilityNote: 'Docked & dockless e-bikes across Central London', paymentMethods: ['card'], typicalFareUsd: '$2 – $6' },
      { appName: 'Uber / Bolt / FreeNow', category: 'ride_hail', availabilityNote: 'Licensed minicabs & Black Cabs', paymentMethods: ['card'], typicalFareUsd: '$12 – $45' },
    ],
  },
  {
    cityId: 'tokyo',
    city: 'Tokyo',
    tapToPaySupported: true,
    localTransitCardName: 'Welcome Suica / PASMO (Apple Wallet Express Transit)',
    cardWhereToBuy: 'Add Digital Suica directly in Apple Wallet or buy red Welcome Suica at Haneda/Narita.',
    airportToCenterSummary: 'Tokyo Monorail (13 min to Hamamatsucho) or Keikyu Line (15 min to Shinagawa) — faster & 85% cheaper than taxis.',
    paymentAcceptanceSummary: 'Cards & IC Suica accepted at 90% of chains, stations & combinis. Always keep ¥5,000 cash for temple donations, ramen ticket kiosks & tiny izakayas.',
    routeExamples: [
      {
        id: 'tr-tok-1',
        fromLabel: 'Haneda Airport',
        toLabel: 'Shinjuku / Shibuya',
        mode: 'Keikyu Line -> JR Yamanote',
        durationMins: 35,
        costMinUsd: 4.5,
        costMaxUsd: 6,
        paymentNote: 'Suica / Pasmo tap',
      },
      {
        id: 'tr-tok-2',
        fromLabel: 'Shibuya Crossing',
        toLabel: 'Asakusa Senso-ji',
        mode: 'Tokyo Metro Ginza Line Direct',
        durationMins: 31,
        costMinUsd: 1.8,
        costMaxUsd: 2.4,
        paymentNote: 'IC Card / Cash',
      },
    ],
    apps: [
      { appName: 'GO Taxi App', category: 'ride_hail', availabilityNote: 'Japan’s #1 English taxi dispatch (foreign cards supported)', paymentMethods: ['card', 'cash'], typicalFareUsd: '$8 – $35' },
      { appName: 'LUUP Scooters & E-Bikes', category: 'micromobility', availabilityNote: 'Thousands of dock ports around Shibuya, Ginza & Shinjuku', paymentMethods: ['card'], typicalFareUsd: '$2 – $5' },
      { appName: 'Navitime Japan Travel', category: 'metro_card', availabilityNote: 'Car-by-car JR & Metro transfer guidance', paymentMethods: ['card'], typicalFareUsd: '$1.50 – $5' },
    ],
  },
  {
    cityId: 'paris',
    city: 'Paris',
    tapToPaySupported: true,
    localTransitCardName: 'Navigo Easy / Île-de-France Mobilités NFC Pass',
    cardWhereToBuy: 'Load digital t+ tickets directly inside Île-de-France Mobilités iOS/Android app.',
    airportToCenterSummary: 'RER B train runs every 10 mins from CDG straight to Châtelet–Les Halles in 32 mins (€11.80).',
    paymentAcceptanceSummary: 'Contactless Visa/Mastercard accepted at virtually all bistros, bakeries & museums; carry €20 cash only for flea market stalls.',
    routeExamples: [
      {
        id: 'tr-par-1',
        fromLabel: 'CDG Airport',
        toLabel: 'Châtelet / Saint-Michel',
        mode: 'RER B Express Train',
        durationMins: 34,
        costMinUsd: 13,
        costMaxUsd: 14,
        paymentNote: 'Navigo Easy / Card machine',
      },
      {
        id: 'tr-par-2',
        fromLabel: 'Le Marais',
        toLabel: 'Eiffel Tower / Trocadéro',
        mode: 'Metro Line 1 + 9 or Vélib’ E-Bike',
        durationMins: 22,
        costMinUsd: 2.3,
        costMaxUsd: 3.5,
        paymentNote: 'Navigo NFC / Card',
      },
    ],
    apps: [
      { appName: 'Bonjour RATP', category: 'metro_card', availabilityNote: 'Tap phone as Metro ticket + live platform alerts', paymentMethods: ['card'], typicalFareUsd: '$2.30 / ride' },
      { appName: 'G7 Taxi / Uber / Bolt', category: 'ride_hail', availabilityNote: 'G7 accesses official bus lanes for faster traffic bypass', paymentMethods: ['card', 'cash'], typicalFareUsd: '$12 – $40' },
      { appName: 'Vélib’ Métropole / Lime', category: 'micromobility', availabilityNote: '20,000+ protected bike lane network across Paris', paymentMethods: ['card'], typicalFareUsd: '$3 – $6' },
    ],
  },
  {
    cityId: 'dubai',
    city: 'Dubai',
    tapToPaySupported: true,
    localTransitCardName: 'Nol Silver Card (Dubai RTA Metro, Tram & Abra)',
    cardWhereToBuy: 'DXB Airport Metro station ticket window (AED 25 incl. AED 19 credit).',
    airportToCenterSummary: 'Red Line Metro leaves directly from DXB T1 & T3 into Burj Khalifa/Dubai Mall in 24 mins (~$2.20).',
    paymentAcceptanceSummary: 'Cards & Apple Pay accepted citywide from five-star lounges to taxis; carry AED 50 small notes for Creek wooden abra boats (AED 1–2 cash).',
    routeExamples: [
      {
        id: 'tr-dxb-1',
        fromLabel: 'DXB Terminal 3',
        toLabel: 'Burj Khalifa / Dubai Mall',
        mode: 'Dubai Metro Red Line',
        durationMins: 24,
        costMinUsd: 2,
        costMaxUsd: 3,
        paymentNote: 'Nol Card required',
      },
      {
        id: 'tr-dxb-2',
        fromLabel: 'Al Fahidi Creek',
        toLabel: 'Deira Gold Souk',
        mode: 'Traditional Wooden Abra Boat',
        durationMins: 7,
        costMinUsd: 0.3,
        costMaxUsd: 0.6,
        paymentNote: 'Cash AED 1 only',
      },
    ],
    apps: [
      { appName: 'Careem (Hala Taxi)', category: 'ride_hail', availabilityNote: 'Official RTA meter taxis + Dubai super-app', paymentMethods: ['card', 'cash'], typicalFareUsd: '$6 – $26' },
      { appName: 'S’hail (Dubai RTA)', category: 'metro_card', availabilityNote: 'Nol top-ups, Metro/Tram/Bus & Marine ferry routing', paymentMethods: ['card'], typicalFareUsd: '$1 – $4' },
      { appName: 'Tier / Lime Scooters', category: 'micromobility', availabilityNote: 'Permitted along Downtown Boulevard & JBR zones', paymentMethods: ['card'], typicalFareUsd: '$2 – $6' },
    ],
  },
  {
    cityId: 'newyork',
    city: 'New York City',
    tapToPaySupported: true,
    localTransitCardName: 'OMNY Contactless Tap (12-ride Weekly Cap at $34)',
    cardWhereToBuy: 'No card needed! Tap your contactless bank card or Apple/Google Pay directly on subway turnstiles.',
    airportToCenterSummary: 'JFK AirTrain -> LIRR Penn Station (34 mins, ~$13.50) or Yellow Cab flat rate $70 + tolls/tip.',
    paymentAcceptanceSummary: 'Tap-to-pay works on 100% of subways, buses, Citi Bikes & yellow cabs. Keep $20 cash for classic street carts & slice shops.',
    routeExamples: [
      {
        id: 'tr-nyc-1',
        fromLabel: 'JFK Terminals',
        toLabel: 'Midtown Penn Station',
        mode: 'AirTrain + LIRR Express',
        durationMins: 35,
        costMinUsd: 13,
        costMaxUsd: 16,
        paymentNote: 'OMNY / MTA eTix',
      },
      {
        id: 'tr-nyc-2',
        fromLabel: 'Midtown',
        toLabel: 'Brooklyn Bridge / DUMBO',
        mode: 'Subway A/C Line or NYC Ferry',
        durationMins: 18,
        costMinUsd: 2.9,
        costMaxUsd: 4.5,
        paymentNote: 'Tap Card / OMNY',
      },
    ],
    apps: [
      { appName: 'Curb / Uber / Lyft', category: 'ride_hail', availabilityNote: 'Curb pairs directly with official NYC Yellow Cabs', paymentMethods: ['card'], typicalFareUsd: '$14 – $75' },
      { appName: 'Citi Bike', category: 'micromobility', availabilityNote: 'Fastest Midtown-to-Waterfront crossing in rush hour', paymentMethods: ['card'], typicalFareUsd: '$4.79 – $9' },
      { appName: 'MTA App', category: 'metro_card', availabilityNote: 'Live Subway arrivals + elevator/accessibility status', paymentMethods: ['card'], typicalFareUsd: '$2.90 flat' },
    ],
  },
  {
    cityId: 'capetown',
    city: 'Cape Town',
    tapToPaySupported: true,
    localTransitCardName: 'MyCiTi myconnect Bus Card + Bank Contactless',
    cardWhereToBuy: 'Civic Centre, Waterfront & Sea Point MyCiTi kiosks.',
    airportToCenterSummary: '20-min direct Uber Comfort or Vetted Transfer along N2 ($15–$22). Avoid walking along N2 highway.',
    paymentAcceptanceSummary: 'South Africa has super smooth Tap-to-Pay Visa/Mastercard nearly everywhere (even market vendors). Keep ZAR 200 cash for mountain trail parking tips.',
    routeExamples: [
      {
        id: 'tr-cpt-1',
        fromLabel: 'V&A Waterfront',
        toLabel: 'Camps Bay / Clifton',
        mode: 'MyCiTi Bus Route 109 or Uber',
        durationMins: 18,
        costMinUsd: 2,
        costMaxUsd: 8,
        paymentNote: 'myconnect Card / In-app Card',
      },
    ],
    apps: [
      { appName: 'Uber / Bolt', category: 'ride_hail', availabilityNote: 'Primary safe evening & sightseeing transport', paymentMethods: ['card', 'cash'], typicalFareUsd: '$4 – $18' },
      { appName: 'MyCiTi App', category: 'metro_card', availabilityNote: 'Rapid dedicated coastal bus lanes to Camps Bay & Table View', paymentMethods: ['card'], typicalFareUsd: '$1 – $2.50' },
    ],
  },
  {
    cityId: 'bali',
    city: 'Bali (Ubud & Seminyak)',
    tapToPaySupported: false,
    localTransitCardName: 'GoPay / QRIS + Grab Ride-Hail (Zero Metro)',
    cardWhereToBuy: 'Link your international Visa/Mastercard inside Grab or Gojek before landing at DPS.',
    airportToCenterSummary: 'Walk to official Grab Lounge right outside Arrivals (avoid parking touts). Ubud is 75–95 mins by car.',
    paymentAcceptanceSummary: 'Cafes & resorts accept Visa/Mastercard (sometimes +2–3% fee); local warungs, temple entries & scooters require Cash IDR or QRIS.',
    routeExamples: [
      {
        id: 'tr-bal-1',
        fromLabel: 'DPS Airport',
        toLabel: 'Ubud Center',
        mode: 'GrabCar / Private Driver',
        durationMins: 80,
        costMinUsd: 16,
        costMaxUsd: 24,
        paymentNote: 'In-app Card or IDR Cash',
      },
      {
        id: 'tr-bal-2',
        fromLabel: 'Canggu / Seminyak',
        toLabel: 'Uluwatu Cliff Temple',
        mode: 'Gojek / GrabBike (Helmet included)',
        durationMins: 55,
        costMinUsd: 5,
        costMaxUsd: 9,
        paymentNote: 'Beats car gridlock by 40+ mins',
      },
    ],
    apps: [
      { appName: 'Grab & Gojek', category: 'ride_hail', availabilityNote: 'Cars & motorbike taxis with transparent fixed quotes', paymentMethods: ['card', 'cash'], typicalFareUsd: '$2 – $22' },
      { appName: 'Beam Scooters', category: 'micromobility', availabilityNote: 'Sanur beachfront & Nusa Dua resort paths', paymentMethods: ['card'], typicalFareUsd: '$2 – $5' },
    ],
  },
];

export const UNESCO_WORLD_HERITAGE_CATALOG: UnescoHeritageSiteItem[] = [
  { id: 'unesco-1', cityId: 'nairobi', name: 'Kenya Lake System & Rift Heritage', country: 'Kenya', region: 'Africa', inscribedYear: 2011, lat: -1.29, lng: 36.82, fact: 'Rift Valley paleoanthropology & Nairobi National Park urban wildlife corridor.' },
  { id: 'unesco-2', cityId: 'london', name: 'Tower of London & Maritime Greenwich', country: 'United Kingdom', region: 'Europe', inscribedYear: 1988, lat: 51.5081, lng: -0.0759, fact: 'Norman royal fortress guarding the Thames since 1066.' },
  { id: 'unesco-3', cityId: 'tokyo', name: 'National Museum of Western Art (Ueno)', country: 'Japan', region: 'Asia-Pacific', inscribedYear: 2016, lat: 35.7154, lng: 139.7758, fact: 'Le Corbusier architectural masterpiece inside historic Ueno Park.' },
  { id: 'unesco-4', cityId: 'paris', name: 'Banks of the Seine (Louvre to Eiffel Tower)', country: 'France', region: 'Europe', inscribedYear: 1991, lat: 48.8584, lng: 2.2945, fact: 'Continuous riverside architectural panorama spanning medieval to Haussmann eras.' },
  { id: 'unesco-5', cityId: 'dubai', name: 'Al Ain Oasis & Khor Dubai Heritage Creek', country: 'UAE', region: 'Middle East', inscribedYear: 2011, lat: 25.2631, lng: 55.2972, fact: 'Historic trading dhow port and ancient falaj irrigation systems.' },
  { id: 'unesco-6', cityId: 'newyork', name: 'Statue of Liberty (Liberty Island)', country: 'United States', region: 'North America', inscribedYear: 1984, lat: 40.6892, lng: -74.0445, fact: '1886 copper neoclassical monument gifted by France at New York Harbor.' },
  { id: 'unesco-7', cityId: 'capetown', name: 'Robben Island & Cape Floral Kingdom (Table Mtn)', country: 'South Africa', region: 'Africa', inscribedYear: 1999, lat: -33.9628, lng: 18.4098, fact: 'Biodiversity hotspot housing over 9,000 fynbos plant species atop sandstone cliffs.' },
  { id: 'unesco-8', cityId: 'bali', name: 'Subak Water Temples & Jatiluwih Rice Terraces', country: 'Indonesia', region: 'Asia-Pacific', inscribedYear: 2012, lat: -8.3688, lng: 115.1312, fact: '9th-century cooperative Balinese water-temple irrigation system.' },
];

export const WORLD_SCRATCH_REGIONS: WorldScratchRegion[] = [
  { id: 'reg-ke', name: 'East Africa Hub', country: 'Kenya', cityId: 'nairobi', isoCode: 'KE', lat: -1.29, lng: 36.82 },
  { id: 'reg-uk', name: 'British Isles', country: 'United Kingdom', cityId: 'london', isoCode: 'GB', lat: 51.5, lng: -0.12 },
  { id: 'reg-jp', name: 'East Asia', country: 'Japan', cityId: 'tokyo', isoCode: 'JP', lat: 35.68, lng: 139.69 },
  { id: 'reg-fr', name: 'Western Europe', country: 'France', cityId: 'paris', isoCode: 'FR', lat: 48.85, lng: 2.35 },
  { id: 'reg-ae', name: 'Arabian Gulf', country: 'UAE', cityId: 'dubai', isoCode: 'AE', lat: 25.2, lng: 55.27 },
  { id: 'reg-us', name: 'North America East', country: 'United States', cityId: 'newyork', isoCode: 'US', lat: 40.71, lng: -74.0 },
  { id: 'reg-za', name: 'Southern Africa', country: 'South Africa', cityId: 'capetown', isoCode: 'ZA', lat: -33.92, lng: 18.42 },
  { id: 'reg-id', name: 'Maritime SE Asia', country: 'Indonesia', cityId: 'bali', isoCode: 'ID', lat: -8.5, lng: 115.26 },
  { id: 'reg-tz', name: 'Serengeti & Zanzibar', country: 'Tanzania', isoCode: 'TZ', lat: -6.16, lng: 39.19 },
  { id: 'reg-it', name: 'Mediterranean', country: 'Italy', isoCode: 'IT', lat: 41.9, lng: 12.49 },
  { id: 'reg-sg', name: 'Malay Peninsula', country: 'Singapore', isoCode: 'SG', lat: 1.35, lng: 103.82 },
  { id: 'reg-br', name: 'South America Atlantic', country: 'Brazil', isoCode: 'BR', lat: -22.9, lng: -43.17 },
];

export const HISTORIAN_CREDITS_BY_STOP: Record<
  string,
  { historianName: string; historianCredentials: string }
> = {
  'audio-nbo-1': { historianName: 'Dr. Wanjiku Kamau', historianCredentials: 'Nairobi Heritage Society · Verified Guide' },
  'audio-nbo-2': { historianName: 'Benson Ochieng', historianCredentials: 'Kenya Railways Archive Historian' },
  'audio-ldn-1': { historianName: 'Dr. Alistair Finch', historianCredentials: 'Thames Archaeological Trust' },
  'audio-ldn-2': { historianName: 'Clara Pemberton', historianCredentials: 'Blue Badge London Historian' },
  'audio-tok-1': { historianName: 'Kenji Takahashi', historianCredentials: 'Edo Period Architecture Scholar' },
  'audio-par-1': { historianName: 'Camille Laurent', historianCredentials: 'Sorbonne Art & Seine Historian' },
  'audio-dxb-1': { historianName: 'Tariq Al-Mansoori', historianCredentials: 'Al Fahidi Cultural Docent' },
  'audio-nyc-1': { historianName: 'Prof. Elena Morales', historianCredentials: 'NYC Municipal Archives Fellow' },
  'audio-cpt-1': { historianName: 'Thabo Mokoena', historianCredentials: 'Cape District Six & Robben Historian' },
  'audio-bal-1': { historianName: 'Made Suryawan', historianCredentials: 'Balinese Subak & Temple Elder' },
};

export const INCLUSIVE_FILTER_LABELS: Record<InclusiveFilterKey, string> = {
  wheelchair: 'Wheelchair-Friendly',
  family: 'Family-Friendly',
  halal: 'Halal Options',
  vegan: 'Vegan-Friendly',
  senior: 'Senior-Friendly',
};

export function inferInclusiveTagsForListing(text: string): InclusiveFilterKey[] {
  const lower = text.toLowerCase();
  const tags: InclusiveFilterKey[] = [];
  if (/(elevator|lift|wheelchair|step-free|accessible|hotel|resort|business|airport|louvre|tate|mall|metro|waterfront|transfer|sedan|suv)/.test(lower)) {
    tags.push('wheelchair');
  }
  if (/(family|villa|suite|park|museum|aquarium|beach|gardens|market|house|resort|zoo|safari)/.test(lower)) {
    tags.push('family');
  }
  if (/(halal|dubai|arab|middle east|nairobi|bali|resort|hotel|spices|shawarma|biryani|moroccan|indian)/.test(lower)) {
    tags.push('halal');
  }
  if (/(vegan|plant|organic|salad|ubud|botanic|tea|market|healthy|cafe|borough|zen|ayurveda)/.test(lower)) {
    tags.push('vegan');
  }
  if (/(quiet|lounge|spa|accessible|chauffeur|executive|limo|train|museum|opera|botanic|elevator)/.test(lower)) {
    tags.push('senior');
  }
  if (tags.length === 0) {
    tags.push('family', 'wheelchair');
  }
  return Array.from(new Set(tags));
}

export function inferPaymentAcceptanceForCity(cityId: string): PaymentAcceptanceMethod[] {
  if (cityId === 'nairobi') return ['mpesa', 'card', 'cash'];
  if (cityId === 'bali') return ['card', 'cash'];
  return ['card', 'cash'];
}
