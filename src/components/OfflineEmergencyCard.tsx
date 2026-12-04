import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  Download,
  Flame,
  HeartPulse,
  Hospital,
  Languages,
  MapPin,
  PhoneCall,
  Printer,
  ShieldAlert,
  Siren,
  Volume2,
  WifiOff,
} from 'lucide-react';
import {
  COUNTRY_CONFIGS,
  PASSPORT_OPTIONS,
  getCountryConfig,
} from '../config/countryConfig';
import { GLOBAL_CITIES } from '../data/globalData';
import {
  loadVaultSecuritySettings,
  saveVaultSecuritySettings,
} from '../modules/travelVault/vaultCryptoService';
import type { CountryLocalizationConfig } from '../types';
import { OfflineBadge } from './OfflineBadge';
import { sanitizeTelHref } from '../utils/securityValidation';

interface OfflineEmergencyCardProps {
  selectedCityId: string;
  userId?: string;
  travelerName?: string;
  isOnline?: boolean;
  onDirectionsTo?: (label: string, coords: { lat: number; lng: number }) => void;
  compact?: boolean;
}

interface StoredEmergencyCardProfile {
  passportCode: string;
  bloodType: string;
  allergies: string;
  medications: string;
  iceName: string;
  icePhone: string;
  customEmbassyPhone: string;
  customEmbassyAddress: string;
  insurancePolicyRef: string;
  updatedAtIso: string;
}

interface EmergencyPhraseTranslation {
  languageLabel: string;
  speechLang: string;
  phrases: Array<{
    id: string;
    english: string;
    translated: string;
    phonetic: string;
  }>;
}

const EMERGENCY_PHRASEBOOK: Record<string, EmergencyPhraseTranslation> = {
  en: {
    languageLabel: 'English',
    speechLang: 'en-US',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'I need help! Please call the police immediately.',
        phonetic: 'Eye need help! Pleez kawl theh poh-LEES.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'Medical emergency! Please call an ambulance now.',
        phonetic: 'MEH-dih-kul ih-MUR-jen-see — kawl an AM-byoo-lens.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Please check my medical allergies and blood group on this card.',
        phonetic: 'Pleez chek my AL-er-jees and bluhd groop.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Please help me contact my home embassy or consulate.',
        phonetic: 'Pleez KON-takt my EM-buh-see.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'My passport or wallet has been lost or stolen. I need a police report.',
        phonetic: 'My PAS-port iz lost. Eye need ah poh-LEES rih-PORT.',
      },
    ],
  },
  sw: {
    languageLabel: 'Swahili (Kiswahili)',
    speechLang: 'sw-KE',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'Nahitaji msaada! Tafadhali piga simu polisi.',
        phonetic: 'Nah-hee-TAH-jee m-sah-AH-dah! Tah-fah-DHAH-lee PEE-gah SEE-moo poh-LEE-see.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'Hii ni dharura ya kiafya! Tafadhali ita ambulensi.',
        phonetic: 'Hee nee dhah-ROO-rah yah kee-AHF-yah! Tah-fah-DHAH-lee EE-tah am-boo-LEN-see.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Nina mzio wa dawa au chakula. Tafadhali soma kadi yangu ya matibabu.',
        phonetic: 'Nee-nah m-ZEE-oh wah DAH-wah. SOH-mah KAH-dee YAHN-goo.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Tafadhali nisaidie kuwasiliana na ubalozi wangu.',
        phonetic: 'Tah-fah-DHAH-lee nee-sah-ee-DEE-eh koo-wah-see-lee-AH-nah nah oo-bah-LOH-zee.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'Pasipoti au pochi yangu imepotea. Nahitaji ripoti ya polisi.',
        phonetic: 'Pah-see-POH-tee YAHN-goo ee-meh-poh-TEH-ah. Nah-hee-TAH-jee ree-POH-tee.',
      },
    ],
  },
  fr: {
    languageLabel: 'French (Français)',
    speechLang: 'fr-FR',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: "J'ai besoin d'aide ! Appelez la police s'il vous plaît.",
        phonetic: 'Zhay buh-ZWAN ded! Ah-puh-LAY lah poh-LEES seel voo play.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: "Urgence médicale ! Appelez une ambulance s'il vous plaît.",
        phonetic: 'Oor-ZHAHNS may-dee-KAL! Ah-puh-LAY oon ahm-byoo-LAHNS.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: "J'ai des allergies médicales. Lisez ma fiche médicale ci-dessous.",
        phonetic: 'Zhay day zah-ler-ZHEE may-dee-KAL. Lee-ZAY mah feesh.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Veuillez contacter mon ambassade ou mon consulat.',
        phonetic: 'Vuh-YAY kohn-tak-TAY mohn ahm-bah-SAD.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: "J'ai perdu mon passeport. J'ai besoin d'une déclaration de police.",
        phonetic: 'Zhay pair-DOO mohn pas-POR.',
      },
    ],
  },
  ja: {
    languageLabel: 'Japanese (日本語)',
    speechLang: 'ja-JP',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: '助けてください！警察を呼んでください。',
        phonetic: 'Tah-soo-keh-teh koo-dah-SAI! Kay-sah-tsoo oh yohn-deh koo-dah-SAI.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: '急病です！救急車（119番）を呼んでください。',
        phonetic: 'Kyoo-byoh dess! Kyoo-kyoo-shah (hyah-koo-joo-kyoo) oh yohn-deh koo-dah-SAI.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'アレルギーと血液型があります。このカードを見てください。',
        phonetic: 'Ah-reh-roo-gee toh keh-tsoo-eh-kee-gah-tah gah ah-ree-mahss.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: '私の国の大使館に連絡してください。',
        phonetic: 'Wah-tah-shee noh koo-nee noh tai-shee-kahn nee rehn-rah-koo shee-teh koo-dah-SAI.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'パスポート（財布）をなくしました。警察の証明書が必要です。',
        phonetic: 'Pah-soo-poh-toh oh nah-koo-shee-mah-shee-tah.',
      },
    ],
  },
  es: {
    languageLabel: 'Spanish (Español)',
    speechLang: 'es-ES',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: '¡Necesito ayuda! Por favor, llame a la policía.',
        phonetic: 'Neh-seh-SEE-toh ah-YOO-dah! Por fah-VOR, YAH-meh ah lah poh-lee-SEE-ah.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: '¡Emergencia médica! Por favor, llame a una ambulancia.',
        phonetic: 'Eh-mer-HEN-syah MEH-dee-kah! YAH-meh ah OO-nah am-boo-LAHN-syah.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Tengo alergias médicas. Por favor lea mi tarjeta médica.',
        phonetic: 'TEN-goh ah-LER-hyahs MEH-dee-kahs.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Por favor, ayúdeme a contactar con mi embajada.',
        phonetic: 'Por fah-VOR ah-YOO-deh-meh ah kohn-tak-TAR kohn mee em-bah-HAH-dah.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'Perdí mi pasaporte o cartera. Necesito un reporte policial.',
        phonetic: 'Per-DEE mee pah-sah-POR-teh.',
      },
    ],
  },
  ar: {
    languageLabel: 'Arabic (العربية)',
    speechLang: 'ar-AE',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'أحتاج إلى مساعدة! من فضلك اتصل بالشرطة.',
        phonetic: 'Ah-TAAJ ee-lah moo-SAA-ah-dah! Eet-tah-SIL bish-SHUR-tah.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'حالة طوارئ طبية! اتصل بالإسعاف فوراً.',
        phonetic: 'HAA-lat tah-WAA-ree! Eet-tah-SIL bil-iss-AAF.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'لدي حساسية طبية. يرجى قراءة بطاقتي الطبية.',
        phonetic: 'La-DAY-yah ha-saa-SEE-yah teb-BEE-yah.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'من فضلك ساعدني في الاتصال بسفارتي.',
        phonetic: 'Min FAD-lak saa-ED-nee bil-it-ti-SAAL bi-si-FAA-ra-tee.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'فقدت جواز سفري أو محفظتي. أحتاج إلى بلاغ شرطة.',
        phonetic: 'Fa-KAD-tu ja-WAAZ sa-FA-ree.',
      },
    ],
  },
  de: {
    languageLabel: 'German (Deutsch)',
    speechLang: 'de-DE',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'Ich brauche Hilfe! Bitte rufen Sie die Polizei (110).',
        phonetic: 'Ikh BROW-kheh HIL-feh! BIT-teh ROO-fen zee dee poh-lee-TSAI.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'Medizinischer Notfall! Bitte rufen Sie einen Krankenwagen (112).',
        phonetic: 'Meh-dee-TSEE-nish-er NOHT-fal! ROO-fen zee 112.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Ich habe medizinische Allergien. Bitte lesen Sie meinen Notfallpass.',
        phonetic: 'Ikh HAH-beh ah-ler-GHEE-en.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Bitte kontaktieren Sie meine Botschaft oder mein Konsulat.',
        phonetic: 'BIT-teh kohn-tak-TEE-ren zee MAI-neh BOHT-shaft.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'Mein Reisepass oder Portemonnaie ist verloren gegangen.',
        phonetic: 'Main RAI-zeh-pas ist fer-LOH-ren.',
      },
    ],
  },
  it: {
    languageLabel: 'Italian (Italiano)',
    speechLang: 'it-IT',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'Ho bisogno di aiuto! Chiami la polizia per favore (112).',
        phonetic: 'Oh bee-ZOHN-yoh dee ah-YOO-toh! KYAH-mee lah poh-leet-SEE-ah.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'Emergenza medica! Chiami un’ambulanza subito (118).',
        phonetic: 'Eh-mer-JEN-tsah MEH-dee-kah! KYAH-mee oon ahm-boo-LAHN-tsah.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Ho allergie mediche. Per favore controlli la mia scheda sanitaria.',
        phonetic: 'Oh ahl-ler-JEE-eh MEH-dee-keh.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Per favore contatti la mia ambasciata o il consolato.',
        phonetic: 'Per fah-VOH-reh kohn-TAHT-tee lah MEE-ah ahm-bah-SHAH-tah.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'Ho perso il passaporto. Ho bisogno di una denuncia della polizia.',
        phonetic: 'Oh PAIR-soh eel pahs-sah-POR-toh.',
      },
    ],
  },
  pt: {
    languageLabel: 'Portuguese (Português)',
    speechLang: 'pt-BR',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'Preciso de ajuda! Por favor, chame a polícia.',
        phonetic: 'Preh-SEE-zoo deh ah-ZHOO-dah! SHAH-meh ah poh-LEE-syah.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'Emergência médica! Por favor, chame uma ambulância.',
        phonetic: 'Eh-mer-ZHEN-syah MEH-jee-kah!',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Tenho alergias médicas. Veja meu cartão médico aqui.',
        phonetic: 'TEN-yoo ah-ler-ZHEE-ahs MEH-jee-kahs.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Por favor, ajude-me a entrar em contato com minha embaixada.',
        phonetic: 'Por fah-VOR kohn-TAH-too kohn em-bai-SHAH-dah.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'Perdi meu passaporte. Preciso de um boletim de ocorrência.',
        phonetic: 'Per-JEE meh-oo pah-sah-POR-chee.',
      },
    ],
  },
  zh: {
    languageLabel: 'Mandarin Chinese (中文)',
    speechLang: 'zh-CN',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: '我需要帮助！请帮我报警 (110)。',
        phonetic: 'Wǒ xūyào bāngzhù! Qǐng bāng wǒ bàojǐng (yāo yāo líng).',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: '医疗急救！请叫救护车 (120)。',
        phonetic: 'Yīliáo jíjiù! Qǐng jiào jiùhùchē (yāo èr líng).',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: '我有药物过敏，请查看我的血型和医疗信息卡。',
        phonetic: 'Wǒ yǒu yàowù guòmǐn, qǐng chákàn wǒ de xuèxíng.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: '请帮我联系我的国家大使馆或领事馆。',
        phonetic: 'Qǐng bāng wǒ liánxì dàshǐguǎn.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: '我的护照或钱包丢了，我需要报警证明。',
        phonetic: 'Wǒ de hùzhào diū le.',
      },
    ],
  },
  th: {
    languageLabel: 'Thai (ภาษาไทย)',
    speechLang: 'th-TH',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'ช่วยด้วย! กรุณาโทรแจ้งตำรวจ (191 / 1155)',
        phonetic: 'Chûai dûai! Kà-rú-naa toh jâeng dtam-rùat.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'เหตุฉุกเฉินทางการแพทย์! กรุณาเรียกรถพยาบาล (1669)',
        phonetic: 'Hèht chùk-chěrn! Rîak rót pá-yaa-baan (1669).',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'ฉันแพ้ยาหรืออาหาร กรุณาดูบัตรข้อมูลการแพทย์นี้',
        phonetic: 'Chǎn pháe yaa, kà-rú-naa doo bàt kâw-moon.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'กรุณาช่วยติดต่อสถานทูตของฉันด้วย',
        phonetic: 'Kà-rú-naa dtìt-dtàw sà-thǎan-thûut kǎwng chǎn.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'หนังสือเดินทางของฉันหาย ต้องการใบแจ้งความ',
        phonetic: 'Nǎng-sǔe dern-thaang hǎai.',
      },
    ],
  },
  id: {
    languageLabel: 'Indonesian (Bahasa Indonesia)',
    speechLang: 'id-ID',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'Saya butuh bantuan! Tolong panggil polisi (110).',
        phonetic: 'SAH-yah BOO-tuh bahn-TOO-ahn! TOH-long PAHNG-gil poh-LEE-see.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'Darurat medis! Tolong panggil ambulans (118 / 112).',
        phonetic: 'Dah-ROO-rat MEH-dis! PAHNG-gil am-BOO-lahns.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Saya punya alergi medis. Tolong baca kartu medis ini.',
        phonetic: 'SAH-yah POON-yah ah-LER-gee.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Tolong hubungi kedutaan besar negara saya.',
        phonetic: 'TOH-long hoo-BOO-ngee keh-doo-TAH-ahn beh-SAR.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'Paspor atau dompet saya hilang. Saya butuh surat laporan polisi.',
        phonetic: 'PAHS-por SAH-yah HEE-lahng.',
      },
    ],
  },
  tr: {
    languageLabel: 'Turkish (Türkçe)',
    speechLang: 'tr-TR',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'Yardıma ihtiyacım var! Lütfen polisi arayın (112).',
        phonetic: 'Yar-duh-MAH ih-tee-yah-JUHM var! LÜT-fen poh-lee-SEE ah-rah-YUHN.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'Acil tıbbi durum! Lütfen ambulans çağırın (112).',
        phonetic: 'Ah-JEEL tuhb-BEE doo-ROOM! Am-boo-LAHNS chah-uh-RUHN.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Tıbbi alerjilerim var. Lütfen kan grubumu ve kartımı kontrol edin.',
        phonetic: 'Tuhb-BEE ah-ler-zhee-leh-REEM var.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Lütfen ülkemin büyükelçiliği veya konsolosluğu ile iletişime geçin.',
        phonetic: 'LÜT-fen kon-soh-los-loo-OO ee-leh ih-leh-tee-shee-MEH geh-CHEEN.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'Pasaportum veya cüzdanım kayboldu. Polis tutanağına ihtiyacım var.',
        phonetic: 'Pah-sah-por-TOOM kai-bol-DOO.',
      },
    ],
  },
  hi: {
    languageLabel: 'Hindi (हिन्दी)',
    speechLang: 'hi-IN',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'मुझे मदद चाहिए! कृपया पुलिस को बुलाइए (112)।',
        phonetic: 'Moo-jheh MA-dad chaa-hee-yeh! Krip-yah poo-LIS koh boo-lai-yeh.',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'चिकित्सा आपातकाल! कृपया एम्बुलेंस बुलाइए (108 / 112)।',
        phonetic: 'Chi-KIT-saa aa-paat-kaal! Krip-yah em-byoo-LENS boo-lai-yeh.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'मुझे एलर्जी है। कृपया मेरा मेडिकल कार्ड और ब्लड ग्रुप देखें।',
        phonetic: 'Moo-jheh EH-ler-jee hai. Meh-dee-kal kaard deh-khen.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'कृपया मेरे देश के दूतावास (Embassy) से संपर्क करें।',
        phonetic: 'Krip-yah meh-reh desh keh doo-taa-VAAS seh sam-park karen.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'मेरा पासपोर्ट खो गया है। मुझे पुलिस रिपोर्ट चाहिए।',
        phonetic: 'Meh-raa paas-PORT kho gah-yaa hai.',
      },
    ],
  },
  nl: {
    languageLabel: 'Dutch (Nederlands)',
    speechLang: 'nl-NL',
    phrases: [
      {
        id: 'help_police',
        english: 'I need help! Please call the police.',
        translated: 'Ik heb hulp nodig! Bel alstublieft de politie (112).',
        phonetic: 'Ik hep hulp NOH-dikh! Bel dee poh-LEE-tsee (112).',
      },
      {
        id: 'ambulance',
        english: 'Medical emergency — call an ambulance.',
        translated: 'Medisch noodgeval! Bel een ambulance (112).',
        phonetic: 'MEH-dees NOHT-geh-fal! Bel un ahm-byoo-LAHN-seh.',
      },
      {
        id: 'allergy',
        english: 'Check my medical allergies and blood type.',
        translated: 'Ik heb medische allergieën. Bekijk mijn medische kaart.',
        phonetic: 'Ik hep MEH-dee-sheh ah-ler-KHEE-en.',
      },
      {
        id: 'embassy',
        english: 'Please contact my embassy.',
        translated: 'Neem alstublieft contact op met mijn ambassade.',
        phonetic: 'Neym kohn-TAKT op met main ahm-bah-SAH-deh.',
      },
      {
        id: 'lost_docs',
        english: 'My passport or wallet is lost.',
        translated: 'Mijn paspoort of portemonnee is kwijt.',
        phonetic: 'Main PAHS-port is kwait.',
      },
    ],
  },
};

function pickPhrasebookForCountry(cfg: CountryLocalizationConfig): EmergencyPhraseTranslation {
  for (const lang of cfg.primaryLanguages) {
    if (EMERGENCY_PHRASEBOOK[lang] && lang !== 'en') {
      return EMERGENCY_PHRASEBOOK[lang];
    }
  }
  const first = cfg.primaryLanguages[0];
  if (first && EMERGENCY_PHRASEBOOK[first]) {
    return EMERGENCY_PHRASEBOOK[first];
  }
  return EMERGENCY_PHRASEBOOK.en;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function OfflineEmergencyCard({
  selectedCityId,
  userId = 'guest',
  travelerName = 'NaviaGlobal Traveler',
  isOnline = true,
  onDirectionsTo,
  compact = false,
}: OfflineEmergencyCardProps) {
  const storageKey = `vg_emergency_card_v1_${userId || 'guest'}`;
  const allCountries = useMemo(
    () =>
      Object.values(COUNTRY_CONFIGS).sort((a, b) =>
        a.countryName.localeCompare(b.countryName)
      ),
    []
  );

  const cityMatch = useMemo(
    () => GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0],
    [selectedCityId]
  );

  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(() =>
    getCountryConfig(cityMatch.country).countryCode
  );
  useEffect(() => {
    setSelectedCountryCode(getCountryConfig(cityMatch.country).countryCode);
  }, [cityMatch.country]);

  const activeCountryCfg = useMemo(
    () => COUNTRY_CONFIGS[selectedCountryCode] || getCountryConfig(cityMatch.country),
    [selectedCountryCode, cityMatch.country]
  );

  const [profile, setProfile] = useState<StoredEmergencyCardProfile>(() => {
    const vaultSec = userId && userId !== 'guest' ? loadVaultSecuritySettings(userId) : null;
    if (typeof window !== 'undefined') {
      const legacyName = localStorage.getItem('vg_sos_contact_name');
      if (legacyName) {
        sessionStorage.setItem('vg_sos_contact_name', legacyName);
        localStorage.removeItem('vg_sos_contact_name');
      }
      const legacyPhone = localStorage.getItem('vg_sos_contact_phone');
      if (legacyPhone) {
        sessionStorage.setItem('vg_sos_contact_phone', legacyPhone);
        localStorage.removeItem('vg_sos_contact_phone');
      }
      const legacyCard = localStorage.getItem(storageKey);
      if (legacyCard) {
        sessionStorage.setItem(storageKey, legacyCard);
        localStorage.removeItem(storageKey);
      }
    }
    const base: StoredEmergencyCardProfile = {
      passportCode: 'KE',
      bloodType: vaultSec?.medicalBloodGroup || 'O+',
      allergies: vaultSec?.medicalAllergies || 'None reported',
      medications: 'None',
      iceName:
        (typeof window !== 'undefined' && sessionStorage.getItem('vg_sos_contact_name')) ||
        'Emergency Family Contact',
      icePhone:
        (typeof window !== 'undefined' && sessionStorage.getItem('vg_sos_contact_phone')) ||
        '',
      customEmbassyPhone: '',
      customEmbassyAddress: '',
      insurancePolicyRef: '',
      updatedAtIso: new Date().toISOString(),
    };
    if (typeof window === 'undefined') return base;
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<StoredEmergencyCardProfile>;
      return {
        ...base,
        ...parsed,
        bloodType: parsed.bloodType || base.bloodType,
        allergies: parsed.allergies || base.allergies,
      };
    } catch {
      return base;
    }
  });

  const [editingMedical, setEditingMedical] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [phraseLangKey, setPhraseLangKey] = useState<string>(() =>
    pickPhrasebookForCountry(activeCountryCfg) === EMERGENCY_PHRASEBOOK.en
      ? 'en'
      : Object.keys(EMERGENCY_PHRASEBOOK).find(
          (k) => EMERGENCY_PHRASEBOOK[k] === pickPhrasebookForCountry(activeCountryCfg)
        ) || 'en'
  );

  useEffect(() => {
    const picked = pickPhrasebookForCountry(activeCountryCfg);
    const matchedKey =
      Object.keys(EMERGENCY_PHRASEBOOK).find((k) => EMERGENCY_PHRASEBOOK[k] === picked) ||
      'en';
    setPhraseLangKey(matchedKey);
  }, [activeCountryCfg]);

  // Persist in sessionStorage for active offline/emergency access without leaving plain-text medical PII in localStorage
  const persistOfflineCard = (next: StoredEmergencyCardProfile) => {
    const stamped = { ...next, updatedAtIso: new Date().toISOString() };
    setProfile(stamped);
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(storageKey);
        localStorage.removeItem('vg_sos_contact_name');
        localStorage.removeItem('vg_sos_contact_phone');
        sessionStorage.setItem(storageKey, JSON.stringify(stamped));
        if (stamped.iceName) sessionStorage.setItem('vg_sos_contact_name', stamped.iceName);
        if (stamped.icePhone) sessionStorage.setItem('vg_sos_contact_phone', stamped.icePhone);
      } catch {
        // Ignore storage quota restrictions
      }
    }
    if (userId && userId !== 'guest') {
      const vaultSec = loadVaultSecuritySettings(userId);
      saveVaultSecuritySettings(userId, {
        ...vaultSec,
        medicalBloodGroup: stamped.bloodType,
        medicalAllergies: stamped.allergies,
        emergencyContactSummary: stamped.icePhone
          ? `${stamped.iceName} (${stamped.icePhone})`
          : vaultSec.emergencyContactSummary,
      });
    }
  };

  const activePhraseSet =
    EMERGENCY_PHRASEBOOK[phraseLangKey] || pickPhrasebookForCountry(activeCountryCfg);

  const selectedPassportLabel =
    PASSPORT_OPTIONS.find((p) => p.code === profile.passportCode)?.label ||
    'Traveler Passport';

  const emergency = activeCountryCfg.emergency;
  const resolvedEmbassyPhone =
    profile.customEmbassyPhone.trim() || emergency.embassySupport;
  const nearestHospitals = emergency.hospitals || [];

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const handleSpeakPhrase = (text: string, speechLang: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = speechLang;
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  };

  const handleDownloadOfflineHtmlCard = () => {
    const hospitalRows = nearestHospitals
      .map(
        (h) =>
          `<li><strong>${escapeHtml(h.name)}</strong> (${escapeHtml(
            h.district
          )}) — <a href="tel:${escapeHtml(h.phone.replace(/\s+/g, ''))}">${escapeHtml(
            h.phone
          )}</a> ${h.open24h ? '[24h Emergency]' : ''}</li>`
      )
      .join('');
    const phraseRows = activePhraseSet.phrases
      .map(
        (p) =>
          `<div style="margin-bottom:10px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">
            <div style="font-size:12px;color:#475569;">${escapeHtml(p.english)}</div>
            <div style="font-size:15px;font-weight:700;color:#0f172a;margin:2px 0;">${escapeHtml(
              p.translated
            )}</div>
            <div style="font-size:12px;color:#0d9488;">Pronunciation: ${escapeHtml(
              p.phonetic
            )}</div>
          </div>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>NaviaGlobal Offline Emergency & Embassy Card - ${escapeHtml(
      activeCountryCfg.countryName
    )}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 20px; color: #0f172a; background: #fff; max-width: 720px; }
  h1 { font-size: 20px; margin: 0 0 6px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-bottom: 16px; }
  .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; background: #f8fafc; }
  .label { font-size: 11px; text-transform: uppercase; color: #64748b; }
  .val { font-size: 16px; font-weight: 700; font-family: ui-monospace, monospace; margin-top: 2px; }
  h2 { font-size: 15px; margin: 16px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
</style>
</head>
<body>
  <h1>NaviaGlobal Offline Emergency &amp; Embassy Card · ${escapeHtml(
    activeCountryCfg.countryName
  )}</h1>
  <div class="meta">Traveler: ${escapeHtml(travelerName)} · Passport: ${escapeHtml(
      selectedPassportLabel
    )} · Cached: ${escapeHtml(profile.updatedAtIso)}</div>
  <div class="grid">
    <div class="card"><div class="label">Police</div><div class="val">${escapeHtml(
      emergency.police
    )}</div></div>
    <div class="card"><div class="label">Ambulance</div><div class="val">${escapeHtml(
      emergency.ambulance
    )}</div></div>
    <div class="card"><div class="label">Fire</div><div class="val">${escapeHtml(
      emergency.fire
    )}</div></div>
    <div class="card"><div class="label">Tourist Police</div><div class="val">${escapeHtml(
      emergency.touristPolice
    )}</div></div>
    <div class="card"><div class="label">Embassy / Consulate</div><div class="val">${escapeHtml(
      resolvedEmbassyPhone
    )}</div></div>
  </div>
  <h2>Medical Profile &amp; ICE Contact</h2>
  <p><strong>Blood Type:</strong> ${escapeHtml(
    profile.bloodType || 'Not listed'
  )} &nbsp;|&nbsp; <strong>Allergies:</strong> ${escapeHtml(
      profile.allergies || 'None'
    )} &nbsp;|&nbsp; <strong>Medications:</strong> ${escapeHtml(
      profile.medications || 'None'
    )}</p>
  <p><strong>Emergency ICE Contact:</strong> ${escapeHtml(profile.iceName)} (${escapeHtml(
      profile.icePhone || 'Not set'
    )})${
      profile.insurancePolicyRef
        ? ` | <strong>Insurance Policy:</strong> ${escapeHtml(profile.insurancePolicyRef)}`
        : ''
    }</p>
  ${
    profile.customEmbassyAddress
      ? `<p><strong>Embassy Address:</strong> ${escapeHtml(profile.customEmbassyAddress)}</p>`
      : ''
  }
  <h2>Nearest 24h Hospitals</h2>
  <ul>${hospitalRows}</ul>
  <h2>Local Emergency Phrases (${escapeHtml(activePhraseSet.languageLabel)})</h2>
  ${phraseRows}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `navia-emergency-card-${activeCountryCfg.countryCode.toLowerCase()}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setSavedNotice(
      `Offline emergency card saved for ${activeCountryCfg.countryName} (opens without Wi-Fi or data).`
    );
  };

  return (
    <section
      aria-label="Offline Emergency and Embassy Card"
      className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A]/95 p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
            <Siren className="w-4 h-4 shrink-0" />
            <span>Offline Emergency &amp; Embassy Safety Card</span>
            <span className="text-slate-400">·</span>
            <OfflineBadge
              label={isOnline ? 'Cached Offline Ready' : 'Offline Mode Active'}
              compact
            />
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1D3A] dark:text-white">
            {activeCountryCfg.countryName} · Emergency Dispatch, Embassy &amp; Medical ID
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Stored directly on this device for zero-signal emergencies — one-tap local dispatch numbers, 24h hospitals, embassy line, blood type &amp; instant translated help phrases.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedCountryCode}
            onChange={(e) => setSelectedCountryCode(e.target.value)}
            aria-label="Emergency Card Country"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
          >
            {allCountries.map((cfg) => (
              <option key={cfg.countryCode} value={cfg.countryCode}>
                {cfg.countryName} ({cfg.countryCode})
              </option>
            ))}
          </select>

          <select
            value={profile.passportCode}
            onChange={(e) =>
              persistOfflineCard({ ...profile, passportCode: e.target.value })
            }
            aria-label="Traveler Passport Nationality"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
          >
            {PASSPORT_OPTIONS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownloadOfflineHtmlCard}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save Offline Card</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] hover:border-[#0D9488] text-xs font-semibold text-[#0B1D3A] dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="px-3.5 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{savedNotice}</span>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* One-Tap Dispatch Numbers Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          {
            id: 'police',
            label: 'Police',
            number: emergency.police,
            icon: ShieldAlert,
            tone: 'border-rose-300/70 dark:border-rose-500/35 bg-rose-50/70 dark:bg-rose-950/25 text-rose-700 dark:text-rose-300',
          },
          {
            id: 'ambulance',
            label: 'Ambulance / EMS',
            number: emergency.ambulance,
            icon: HeartPulse,
            tone: 'border-red-300/70 dark:border-red-500/35 bg-red-50/70 dark:bg-red-950/25 text-red-700 dark:text-red-300',
          },
          {
            id: 'fire',
            label: 'Fire & Rescue',
            number: emergency.fire,
            icon: Flame,
            tone: 'border-amber-300/70 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 text-amber-700 dark:text-amber-300',
          },
          {
            id: 'tourist',
            label: 'Tourist Police',
            number: emergency.touristPolice,
            icon: Siren,
            tone: 'border-sky-300/70 dark:border-sky-500/35 bg-sky-50/70 dark:bg-sky-950/25 text-sky-700 dark:text-sky-300',
          },
          {
            id: 'embassy',
            label: 'Embassy Line',
            number: resolvedEmbassyPhone,
            icon: Building2,
            tone: 'border-teal-300/70 dark:border-teal-500/35 bg-teal-50/70 dark:bg-teal-950/25 text-teal-800 dark:text-teal-300',
          },
        ].map((item) => {
          const Icon = item.icon;
          const telTarget = item.number.split('/')[0].replace(/[^\d+]/g, '');
          return (
            <a
              key={item.id}
              href={sanitizeTelHref(telTarget)}
              className={`p-3.5 rounded-xl border transition-colors hover:brightness-95 flex flex-col justify-between gap-2 ${item.tone}`}
            >
              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                <span>{item.label}</span>
                <Icon className="w-3.5 h-3.5 shrink-0" />
              </div>
              <div className="font-mono tabular-nums text-sm font-bold text-[#0B1D3A] dark:text-white break-words">
                {item.number}
              </div>
              <div className="text-[11px] font-semibold inline-flex items-center gap-1">
                <PhoneCall className="w-3 h-3" />
                <span>Tap to Call</span>
              </div>
            </a>
          );
        })}
      </div>

      {/* Country Advisory Note */}
      {emergency.safetyNote && (
        <div className="px-3.5 py-2.5 rounded-xl border border-amber-200 dark:border-amber-500/25 bg-amber-50/60 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>{emergency.safetyNote}</span>
        </div>
      )}

      {/* Medical ID, Embassy Customizer & Nearest Hospitals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Medical ID + Embassy Contact */}
        <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#061021]/85 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <h3 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                Medical ID, Blood Type &amp; Embassy Profile
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setEditingMedical((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[11px] font-semibold text-[#0D9488] dark:text-teal-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              {editingMedical ? 'Done Editing' : 'Edit Card'}
            </button>
          </div>

          {!editingMedical ? (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Traveler</div>
                <div className="font-semibold text-[#0B1D3A] dark:text-white mt-0.5 truncate">
                  {travelerName}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Blood Type</div>
                <div className="font-mono font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                  {profile.bloodType || 'Not set'}
                </div>
              </div>
              <div className="col-span-2 p-2.5 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Allergies &amp; Medications
                </div>
                <div className="font-medium text-[#0B1D3A] dark:text-slate-100 mt-0.5">
                  Allergies: {profile.allergies || 'None'} · Meds: {profile.medications || 'None'}
                </div>
              </div>
              <div className="col-span-2 p-2.5 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    ICE Contact · {selectedPassportLabel}
                  </div>
                  <div className="font-medium text-[#0B1D3A] dark:text-slate-100 truncate mt-0.5">
                    {profile.iceName} ·{' '}
                    <span className="font-mono tabular-nums">
                      {profile.icePhone || 'Add ICE phone'}
                    </span>
                  </div>
                  {profile.customEmbassyAddress && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      Embassy: {profile.customEmbassyAddress}
                    </div>
                  )}
                </div>
                {profile.icePhone && (
                  <a
                    href={sanitizeTelHref(profile.icePhone)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0D9488] text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
                  >
                    Call ICE
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Blood Type
                </label>
                <select
                  value={profile.bloodType}
                  onChange={(e) => persistOfflineCard({ ...profile, bloodType: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white font-mono"
                >
                  {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((bt) => (
                    <option key={bt} value={bt}>
                      {bt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Travel Insurance Policy #
                </label>
                <input
                  type="text"
                  value={profile.insurancePolicyRef}
                  onChange={(e) =>
                    persistOfflineCard({ ...profile, insurancePolicyRef: e.target.value })
                  }
                  placeholder="Optional policy reference"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Allergies &amp; Medical Conditions
                </label>
                <input
                  type="text"
                  value={profile.allergies}
                  onChange={(e) => persistOfflineCard({ ...profile, allergies: e.target.value })}
                  placeholder="e.g. Penicillin allergy, Peanut allergy, Asthma"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Daily Medications
                </label>
                <input
                  type="text"
                  value={profile.medications}
                  onChange={(e) =>
                    persistOfflineCard({ ...profile, medications: e.target.value })
                  }
                  placeholder="e.g. EpiPen, Insulin"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  ICE Contact Name
                </label>
                <input
                  type="text"
                  value={profile.iceName}
                  onChange={(e) => persistOfflineCard({ ...profile, iceName: e.target.value })}
                  placeholder="Next of kin name"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  ICE Contact Phone
                </label>
                <input
                  type="tel"
                  value={profile.icePhone}
                  onChange={(e) => persistOfflineCard({ ...profile, icePhone: e.target.value })}
                  placeholder="+254 7xx xxx xxx"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Custom Embassy Hotline Override
                </label>
                <input
                  type="tel"
                  value={profile.customEmbassyPhone}
                  onChange={(e) =>
                    persistOfflineCard({ ...profile, customEmbassyPhone: e.target.value })
                  }
                  placeholder={emergency.embassySupport}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Embassy Address Note
                </label>
                <input
                  type="text"
                  value={profile.customEmbassyAddress}
                  onChange={(e) =>
                    persistOfflineCard({ ...profile, customEmbassyAddress: e.target.value })
                  }
                  placeholder={`Your consulate address in ${activeCountryCfg.countryName}`}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white"
                />
              </div>
            </div>
          )}
        </div>

        {/* Nearest 24h Hospitals */}
        <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#061021]/85 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Hospital className="w-4 h-4 text-[#0D9488] shrink-0" />
              <h3 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                Nearest 24h Hospitals · {activeCountryCfg.countryName}
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              Cached Offline
            </span>
          </div>

          <div className="space-y-2">
            {nearestHospitals.map((h) => (
              <div
                key={h.name}
                className="p-3 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#0B1D3A] dark:text-white truncate">
                    {h.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {h.district} · {h.open24h ? '24/7 Emergency A&E' : 'Medical Clinic'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`tel:${h.phone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-mono font-semibold whitespace-nowrap"
                  >
                    <PhoneCall className="w-3 h-3" />
                    <span>{h.phone}</span>
                  </a>
                  {onDirectionsTo && activeCountryCfg.countryName === cityMatch.country && (
                    <button
                      type="button"
                      onClick={() => onDirectionsTo(h.name, cityMatch.center)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-[#0B1D3A] dark:text-slate-200 hover:border-[#0D9488] cursor-pointer whitespace-nowrap"
                    >
                      <MapPin className="w-3 h-3 text-[#0D9488]" />
                      <span>Map</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Instant Translated "I Need Help" Phrase Card */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#061021]/85 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-[#0D9488] shrink-0" />
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                Instant Translated &ldquo;I Need Help&rdquo; Cards
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Show screen to bystanders, taxi drivers, or police — works 100% offline with built-in voice pronunciation.
              </p>
            </div>
          </div>

          <select
            value={phraseLangKey}
            onChange={(e) => setPhraseLangKey(e.target.value)}
            aria-label="Emergency Phrase Language"
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
          >
            {Object.entries(EMERGENCY_PHRASEBOOK).map(([code, entry]) => (
              <option key={code} value={code}>
                {entry.languageLabel}
              </option>
            ))}
          </select>
        </div>

        <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'} gap-3`}>
          {activePhraseSet.phrases.map((phrase) => (
            <div
              key={phrase.id}
              className="p-3.5 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {phrase.english}
                </div>
                <div className="text-sm font-bold text-[#0B1D3A] dark:text-white leading-snug">
                  {phrase.translated}
                </div>
                <div className="text-[11px] text-[#0D9488] dark:text-teal-300 font-medium">
                  Say: {phrase.phonetic}
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleSpeakPhrase(phrase.translated, activePhraseSet.speechLang)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Speak</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyText(phrase.id, phrase.translated)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  {copiedId === phrase.id ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            Last offline snapshot synced {new Date(profile.updatedAtIso).toLocaleDateString()} · Available anytime in Offline Mode &amp; Doc Vault.
          </span>
        </div>
      </div>
    </section>
  );
}
