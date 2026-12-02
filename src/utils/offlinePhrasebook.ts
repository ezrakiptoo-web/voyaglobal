export type PhraseCategory =
  | 'greetings'
  | 'transit'
  | 'lodging'
  | 'dining'
  | 'emergency';

export interface PhraseTranslation {
  text: string;
  phonetic: string;
  usageNote?: string;
}

export interface OfflinePhraseEntry {
  id: string;
  category: PhraseCategory;
  english: string;
  keywords: string[];
  translations: Record<string, PhraseTranslation>;
}

export const PHRASE_CATEGORY_LABELS: Record<PhraseCategory, string> = {
  greetings: 'Greetings & Polite',
  transit: 'Taxi & Transit',
  lodging: 'Hotel & Stays',
  dining: 'Dining & Bargaining',
  emergency: 'Medical & SOS',
};

export const OFFLINE_PHRASEBOOK: OfflinePhraseEntry[] = [
  {
    id: 'greet_hello',
    category: 'greetings',
    english: 'Hello, good morning! How are you?',
    keywords: ['hello', 'hi', 'good morning', 'how are you', 'greetings'],
    translations: {
      Swahili: {
        text: 'Habari za asubuhi! Hujambo?',
        phonetic: 'hah-BAH-ree zah ah-soo-BOO-hee! hoo-JAHM-boh?',
        usageNote: 'Standard warm greeting in Kenya & East Africa; reply with "Sijambo".',
      },
      French: {
        text: 'Bonjour ! Comment allez-vous ?',
        phonetic: 'bohn-ZHOOR! koh-mahn tah-lay VOO?',
        usageNote: 'Always start conversations in shops and cafés with "Bonjour".',
      },
      Japanese: {
        text: 'おはようございます。お元気ですか？',
        phonetic: 'Ohayou gozaimasu. O-genki desu ka?',
        usageNote: 'Use "Konnichiwa" in the afternoon alongside a slight polite bow.',
      },
      Arabic: {
        text: 'مرحباً، صباح الخير! كيف حالك؟',
        phonetic: 'Marhaban, sabah al-khayr! Kayf haluk?',
        usageNote: 'Greeting elders or hosts respectfully earns immediate warmth.',
      },
      Spanish: {
        text: '¡Hola, buenos días! ¿Cómo está?',
        phonetic: 'OH-lah, BWEH-nos DEE-ahs! KOH-moh ehs-TAH?',
      },
      Indonesian: {
        text: 'Halo, selamat pagi! Apa kabar?',
        phonetic: 'HAH-loh, seh-LAH-maht PAH-gee! AH-pah KAH-bar?',
        usageNote: 'In Bali you can also use "Om Swastiastu" as a traditional greeting.',
      },
      Zulu: {
        text: 'Sawubona, unjani?',
        phonetic: 'sah-woo-BOH-nah, oon-JAH-nee?',
        usageNote: 'Reply "Ngikhona" (I am well) when asked "Unjani?".',
      },
      German: {
        text: 'Hallo, guten Morgen! Wie geht es Ihnen?',
        phonetic: 'HAH-loh, GOO-ten MOR-gen! vee gayt es EE-nen?',
      },
      Portuguese: {
        text: 'Olá, bom dia! Tudo bem?',
        phonetic: 'oh-LAH, bohm DEE-ah! TOO-doo bayng?',
      },
      Hindi: {
        text: 'नमस्ते, सुप्रभात! आप कैसे हैं?',
        phonetic: 'Namaste, suprabhat! Aap kaise hain?',
      },
      Italian: {
        text: 'Buongiorno! Come sta?',
        phonetic: 'bwohn-JOHR-noh! KOH-meh STAH?',
      },
      Korean: {
        text: '안녕하세요! 잘 지내셨어요?',
        phonetic: 'Annyeonghaseyo! Jal jinaesyeosseoyo?',
      },
      'Chinese (Mandarin)': {
        text: '你好，早上好！你好吗？',
        phonetic: 'Nǐ hǎo, zǎoshang hǎo! Nǐ hǎo ma?',
      },
    },
  },
  {
    id: 'greet_thanks',
    category: 'greetings',
    english: 'Thank you very much. Excuse me.',
    keywords: ['thank you', 'thanks', 'excuse me', 'sorry', 'please'],
    translations: {
      Swahili: {
        text: 'Asante sana. Samahani.',
        phonetic: 'ah-SAHN-teh SAH-nah. sah-mah-HAH-nee.',
        usageNote: 'Add "tafadhali" at the end for "please".',
      },
      French: {
        text: 'Merci beaucoup. Excusez-moi.',
        phonetic: 'mehr-SEE boh-KOO. ehk-skyoo-zay MWAH.',
      },
      Japanese: {
        text: 'どうもありがとうございます。すみません。',
        phonetic: 'Doumo arigatou gozaimasu. Sumimasen.',
        usageNote: '"Sumimasen" works for both "excuse me" and polite apologies.',
      },
      Arabic: {
        text: 'شكراً جزيلاً. لو سمحت.',
        phonetic: 'Shukran jazeelan. Law samaht.',
      },
      Spanish: {
        text: 'Muchas gracias. Disculpe.',
        phonetic: 'MOO-chahs GRAH-syahs. dees-KOOL-peh.',
      },
      Indonesian: {
        text: 'Terima kasih banyak. Permisi.',
        phonetic: 'teh-REE-mah KAH-see BAH-nyahk. per-MEE-see.',
      },
      Zulu: {
        text: 'Ngiyabonga kakhulu. Uxolo.',
        phonetic: 'ngee-yah-BOHN-gah kah-KOO-loo. oo-KOH-loh.',
      },
      German: {
        text: 'Vielen Dank. Entschuldigung.',
        phonetic: 'FEE-len dahnk. ent-SHOOL-dee-gung.',
      },
      Portuguese: {
        text: 'Muito obrigado. Com licença.',
        phonetic: 'MWEE-too oh-bree-GAH-doo. kohn lee-SEN-sah.',
      },
      Hindi: {
        text: 'बहुत धन्यवाद। माफ़ कीजिए।',
        phonetic: 'Bahut dhanyavaad. Maaf kijiye.',
      },
      Italian: {
        text: 'Grazie mille. Mi scusi.',
        phonetic: 'GRAHT-syeh MEE-leh. mee SKOO-zee.',
      },
      Korean: {
        text: '대단히 감사합니다. 실례합니다.',
        phonetic: 'Daedanhi gamsahamnida. Sillyehamnida.',
      },
      'Chinese (Mandarin)': {
        text: '非常感谢。请问，不好意思。',
        phonetic: 'Fēicháng gǎnxiè. Qǐngwèn, bù hǎoyìsi.',
      },
    },
  },
  {
    id: 'greet_english',
    category: 'greetings',
    english: 'Do you speak English? I do not understand.',
    keywords: ['speak english', 'understand', 'language'],
    translations: {
      Swahili: {
        text: 'Unazungumza Kiingereza? Sielewi.',
        phonetic: 'oo-nah-zoon-GOOM-zah kee-een-geh-REH-zah? see-eh-LEH-wee.',
      },
      French: {
        text: 'Parlez-vous anglais ? Je ne comprends pas.',
        phonetic: 'par-lay-VOO ahn-GLEH? zhuh nuh kohm-prahn PAH.',
      },
      Japanese: {
        text: '英語を話せますか？分かりません。',
        phonetic: 'Eigo wo hanasemasu ka? Wakarimasen.',
      },
      Arabic: {
        text: 'هل تتحدث الإنجليزية؟ لا أفهم.',
        phonetic: 'Hal tatahadath al-ingiliziyya? La afham.',
      },
      Spanish: {
        text: '¿Habla inglés? No entiendo.',
        phonetic: 'AH-blah een-GLEHS? noh ehn-TYEHN-doh.',
      },
      Indonesian: {
        text: 'Apakah Anda bisa bahasa Inggris? Saya tidak mengerti.',
        phonetic: 'ah-PAH-kah AHN-dah BEE-sah bah-HAH-sah EENG-grees? SAH-yah TEE-dahk meng-er-TEE.',
      },
      Zulu: {
        text: 'Uyakwazi ukukhuluma isiNgisi? Angiqondi.',
        phonetic: 'oo-yah-KWAH-zee oo-koo-koo-LOO-mah ee-see-NGEE-see? ahn-gee-KOHN-dee.',
      },
      German: {
        text: 'Sprechen Sie Englisch? Ich verstehe nicht.',
        phonetic: 'SHPREK-hen zee ENG-lish? ikh fer-SHTAY-uh nikht.',
      },
      Portuguese: {
        text: 'Você fala inglês? Não entendo.',
        phonetic: 'voh-SEH FAH-lah een-GLEHS? nowng ehn-TEN-doo.',
      },
      Hindi: {
        text: 'क्या आप अंग्रेज़ी बोलते हैं? मुझे समझ नहीं आया।',
        phonetic: 'Kya aap angrezi bolte hain? Mujhe samajh nahi aaya.',
      },
      Italian: {
        text: 'Parla inglese? Non capisco.',
        phonetic: 'PAR-lah een-GLEH-zeh? nohn kah-PEES-koh.',
      },
      Korean: {
        text: '영어 하실 수 있어요? 이해하지 못했어요.',
        phonetic: 'Yeongeo hasil su isseoyo? Ihaehaji mothaesseoyo.',
      },
      'Chinese (Mandarin)': {
        text: '你会说英语吗？我听不懂。',
        phonetic: 'Nǐ huì shuō Yīngyǔ ma? Wǒ tīng bù dǒng.',
      },
    },
  },
  {
    id: 'transit_airport',
    category: 'transit',
    english: 'Excuse me, where is the airport shuttle or metro station?',
    keywords: ['airport', 'shuttle', 'departures', 'terminal', 'luggage', 'metro', 'station', 'sim'],
    translations: {
      Swahili: {
        text: 'Samahani, kituo cha basi la uwanja wa ndege au treni kiko wapi?',
        phonetic: 'sah-mah-HAH-nee, kee-TOO-oh chah BAH-see lah oo-WAHN-jah wah NDEH-geh kee-koh WAH-pee?',
        usageNote: 'Useful at JKIA terminals and SGR Nairobi Terminus.',
      },
      French: {
        text: 'Excusez-moi, où se trouve la navette aéroport ou le métro ?',
        phonetic: 'ehk-skyoo-zay-MWAH, oo suh troov lah nah-VEHT ah-eh-roh-POR oo luh may-TROH?',
      },
      Japanese: {
        text: 'すみません、空港シャトルまたは駅はどこですか？',
        phonetic: 'Sumimasen, kuukou shatoru mata wa eki wa doko desu ka?',
      },
      Arabic: {
        text: 'لو سمحت، أين حافلة المطار أو محطة المترو؟',
        phonetic: 'Law samaht, ayna hafila al-matar aw mahattat al-metro?',
      },
      Spanish: {
        text: 'Disculpe, ¿dónde está el autobús al aeropuerto o la estación de metro?',
        phonetic: 'dees-KOOL-peh, DOHN-deh ehs-TAH el ow-toh-BOOS al ah-eh-roh-PWER-toh?',
      },
      Indonesian: {
        text: 'Permisi, di mana antar-jemput bandara atau stasiun terdekat?',
        phonetic: 'per-MEE-see, dee MAH-nah AHN-tar jehm-POOT bahn-DAH-rah?',
      },
      Zulu: {
        text: 'Uxolo, likuphi ibhasi lesikhumulo sezindiza noma isiteshi?',
        phonetic: 'oo-KOH-loh, lee-KOO-pee ee-BAH-see leh-see-KOO-moo-loh?',
      },
      German: {
        text: 'Entschuldigung, wo ist der Flughafen-Shuttle oder der Bahnhof?',
        phonetic: 'ent-SHOOL-dee-gung, voh ist dehr FLOOG-hah-fen shuh-tl oh-der BAHN-hohf?',
      },
      Portuguese: {
        text: 'Com licença, onde fica o transporte para o aeroporto ou o metrô?',
        phonetic: 'kohn lee-SEN-sah, OHN-jee FEE-kah oo trahn-SPOR-chee?',
      },
      Hindi: {
        text: 'माफ़ कीजिए, एयरपोर्ट शटल या मेट्रो स्टेशन कहाँ है?',
        phonetic: 'Maaf kijiye, airport shuttle ya metro station kahaan hai?',
      },
      Italian: {
        text: 'Mi scusi, dov’è la navetta per l’aeroporto o la stazione metro?',
        phonetic: 'mee SKOO-zee, doh-VEH lah nah-VEHT-tah per lah-eh-roh-POR-toh?',
      },
      Korean: {
        text: '실례합니다, 공항 셔틀이나 지하철역이 어디에 있어요?',
        phonetic: 'Sillyehamnida, gonghang syeoteul-ina jihacheollyeogi eodie isseoyo?',
      },
      'Chinese (Mandarin)': {
        text: '请问，机场大巴或地铁站在哪里？',
        phonetic: 'Qǐngwèn, jīchǎng dàbā huò dìtiě zhàn zài nǎlǐ?',
      },
    },
  },
  {
    id: 'transit_taxi',
    category: 'transit',
    english: 'Please take me to this address. How much is the fare?',
    keywords: ['taxi', 'cab', 'hotel address', 'fare', 'how much', 'take me', 'driver'],
    translations: {
      Swahili: {
        text: 'Tafadhali nipeleke anwani hii. Nauli ni kiasi gani?',
        phonetic: 'tah-fah-DAH-lee nee-peh-LEH-keh ahn-WAH-nee HEE. nah-OO-lee nee kee-AH-see GAH-nee?',
        usageNote: 'Confirm the fare or insist on meter/app pricing before boarding.',
      },
      French: {
        text: 'Veuillez m’emmener à cette adresse. Combien coûte la course ?',
        phonetic: 'vuh-yeh mahm-nay ah seht ah-DREHS. kohm-BYEN koot lah KOORS?',
      },
      Japanese: {
        text: 'この住所までお願いします。料金はいくらですか？',
        phonetic: 'Kono juusho made onegaishimasu. Ryoukin wa ikura desu ka?',
        usageNote: 'Show the saved hotel address card in your Offline Vault.',
      },
      Arabic: {
        text: 'من فضلك خذني إلى هذا العنوان. كم الأجرة؟',
        phonetic: 'Min fadlak khudhni ila hadha al-unwan. Kam al-ujra?',
      },
      Spanish: {
        text: 'Por favor lléveme a esta dirección. ¿Cuánto cuesta el viaje?',
        phonetic: 'por fah-VOR YEH-veh-meh ah EHS-tah dee-rek-SYOHN. KWAHN-toh KWEHS-tah?',
      },
      Indonesian: {
        text: 'Tolong antar saya ke alamat ini. Berapa ongkosnya?',
        phonetic: 'TOH-long AHN-tar SAH-yah keh ah-LAH-maht EE-nee. beh-RAH-pah ong-KOS-nyah?',
      },
      Zulu: {
        text: 'Ngicela ungise kuleli kheli. Imalini indlela?',
        phonetic: 'ngee-KEH-lah oon-GEE-seh koo-LEH-lee KEH-lee. ee-mah-LEE-nee?',
      },
      German: {
        text: 'Bitte fahren Sie mich zu dieser Adresse. Wie viel kostet die Fahrt?',
        phonetic: 'BIT-teh FAH-ren zee mikh tsoo DEE-zer ah-DRES-uh.',
      },
      Portuguese: {
        text: 'Por favor, leve-me a este endereço. Quanto custa a corrida?',
        phonetic: 'por fah-VOR, LEH-vee-meh ah EHS-chee ehn-deh-REH-soo.',
      },
      Hindi: {
        text: 'कृपया मुझे इस पते पर ले चलिए। किराया कितना है?',
        phonetic: 'Kripaya mujhe is pate par le chaliye. Kiraya kitna hai?',
      },
      Italian: {
        text: 'Per favore mi porti a questo indirizzo. Quanto costa la corsa?',
        phonetic: 'per fah-VOH-reh mee POR-tee ah KWEHS-toh een-dee-REET-soh.',
      },
      Korean: {
        text: '이 주소로 가 주세요. 요금이 얼마예요?',
        phonetic: 'I jusoro ga juseyo. Yogeumi eolmayeyo?',
      },
      'Chinese (Mandarin)': {
        text: '请带我去这个地址。车费多少钱？',
        phonetic: 'Qǐng dài wǒ qù zhège dìzhǐ. Chēfèi duōshǎo qián?',
      },
    },
  },
  {
    id: 'lodging_checkin',
    category: 'lodging',
    english: 'I have a reservation. What time is check-in and what is the Wi-Fi password?',
    keywords: ['reservation', 'check-in', 'check in', 'wi-fi', 'wifi', 'password', 'hotel', 'room'],
    translations: {
      Swahili: {
        text: 'Nina uhifadhi wa chumba. Kuingia ni saa ngapi na nenosiri la Wi-Fi ni lipi?',
        phonetic: 'NEE-nah oo-hee-FAH-dee wah CHOOM-bah. koo-een-GEE-ah nee sah NGAH-pee?',
      },
      French: {
        text: 'J’ai une réservation. À quelle heure est l’enregistrement et quel est le mot de passe Wi-Fi ?',
        phonetic: 'zhay oon reh-zehr-vah-SYOHN. ah kehl uhr eh lahn-reh-zhees-truh-MAHN?',
      },
      Japanese: {
        text: '予約しています。チェックインは何時ですか？Wi-Fiのパスワードは何ですか？',
        phonetic: 'Yoyaku shite imasu. Chekku-in wa nanji desu ka? Waifai no pasuwaado wa nan desu ka?',
      },
      Arabic: {
        text: 'لدي حجز. متى وقت تسجيل الدخول وما هي كلمة سر الواي فاي؟',
        phonetic: 'Ladayya hajz. Mata waqt tasjil al-dukhul wa ma hiya kalimat sirr al-Wi-Fi?',
      },
      Spanish: {
        text: 'Tengo una reservación. ¿A qué hora es el registro y cuál es la clave del Wi-Fi?',
        phonetic: 'TEHN-goh OO-nah reh-sehr-vah-SYOHN. ah keh OH-rah ehs ehl reh-HEES-troh?',
      },
      Indonesian: {
        text: 'Saya sudah memesan kamar. Jam berapa check-in dan apa kata sandi Wi-Fi?',
        phonetic: 'SAH-yah SOO-dah meh-meh-SAHN KAH-mar. jahm beh-RAH-pah check-in?',
      },
      Zulu: {
        text: 'Nginokubhuka. Kungena nini futhi iyini iphasiwedi ye-Wi-Fi?',
        phonetic: 'ngee-noh-koo-BOO-kah. koon-GEH-nah NEE-nee?',
      },
      German: {
        text: 'Ich habe eine Reservierung. Wann ist Check-in und wie lautet das WLAN-Passwort?',
        phonetic: 'ikh HAH-buh AY-nuh reh-zer-VEE-rung.',
      },
      Portuguese: {
        text: 'Tenho uma reserva. A que horas é o check-in e qual é a senha do Wi-Fi?',
        phonetic: 'TEH-nyoo OO-mah reh-ZEHR-vah.',
      },
      Hindi: {
        text: 'मेरी बुकिंग है। चेक-इन का समय क्या है और वाई-फ़ाई पासवर्ड क्या है?',
        phonetic: 'Meri booking hai. Check-in ka samay kya hai aur Wi-Fi password kya hai?',
      },
      Italian: {
        text: 'Ho una prenotazione. A che ora è il check-in e qual è la password del Wi-Fi?',
        phonetic: 'oh OO-nah preh-noh-tah-TSYOH-neh.',
      },
      Korean: {
        text: '예약했어요. 체크인은 몇 시고 와이파이 비밀번호가 뭐예요?',
        phonetic: 'Yeyakhaesseoyo. Chekeu-ineun myeot sigo waipai bimilbeonhoga mwoyeyo?',
      },
      'Chinese (Mandarin)': {
        text: '我有预订。请问几点办理入住，Wi-Fi密码是多少？',
        phonetic: 'Wǒ yǒu yùdìng. Qǐngwèn jǐ diǎn bànlǐ rùzhù, Wi-Fi mìmǎ shì duōshǎo?',
      },
    },
  },
  {
    id: 'dining_payment',
    category: 'dining',
    english: 'Could I see the menu and pay by card or mobile money?',
    keywords: ['menu', 'pay', 'card', 'mobile money', 'bill', 'check', 'price', 'best price'],
    translations: {
      Swahili: {
        text: 'Naomba kuona menyu, na naweza kulipa kwa kadi au M-Pesa?',
        phonetic: 'nah-OHM-bah koo-OH-nah MEN-yoo, nah nah-WEH-zah koo-LEE-pah kwah KAH-dee ow M-Pesa?',
        usageNote: 'M-Pesa and cards are widely accepted in Nairobi hospitality venues.',
      },
      French: {
        text: 'Puis-je voir la carte et payer par carte bancaire ?',
        phonetic: 'pwee-zhuh VWAHR lah KART eh pay-YAY par kart bahn-KEHR?',
      },
      Japanese: {
        text: 'メニューを見せていただけますか？カードで支払えますか？',
        phonetic: 'Menyuu wo misete itadakemasu ka? Kaado de shiharaemasu ka?',
      },
      Arabic: {
        text: 'هل يمكنني رؤية القائمة والدفع بالبطاقة؟',
        phonetic: 'Hal yumkinuni ruyat al-qaima wa al-dafu bi-l-bitaqa?',
      },
      Spanish: {
        text: '¿Puedo ver el menú y pagar con tarjeta?',
        phonetic: 'PWEH-doh behr el meh-NOO ee pah-GAR kohn tar-HEH-tah?',
      },
      Indonesian: {
        text: 'Boleh lihat menunya? Bisa bayar pakai kartu?',
        phonetic: 'BOH-leh LEE-haht meh-NOO-nyah? BEE-sah BAH-yar PAH-kai KAR-too?',
      },
      Zulu: {
        text: 'Ngicela ukubona imenyu. Ngingakhokha ngekhadi?',
        phonetic: 'ngee-KEH-lah oo-koo-BOH-nah ee-MEN-yoo.',
      },
      German: {
        text: 'Kann ich die Speisekarte sehen und mit Karte bezahlen?',
        phonetic: 'kahn ikh dee SHPAY-zuh-kar-tuh ZAY-en oond mit KAR-tuh beh-TSAH-len?',
      },
      Portuguese: {
        text: 'Posso ver o cardápio e pagar com cartão?',
        phonetic: 'POH-soo behr oo kar-DAH-pyoo ee pah-GAR kohn kar-TOWNG?',
      },
      Hindi: {
        text: 'क्या मैं मेन्यू देख सकता हूँ और कार्ड से भुगतान कर सकता हूँ?',
        phonetic: 'Kya main menu dekh sakta hoon aur card se bhugtan kar sakta hoon?',
      },
      Italian: {
        text: 'Posso vedere il menù e pagare con la carta?',
        phonetic: 'POHS-soh veh-DEH-reh eel meh-NOO eh pah-GAH-reh kohn lah KAR-tah?',
      },
      Korean: {
        text: '메뉴판 좀 볼 수 있을까요? 카드로 결제할 수 있나요?',
        phonetic: 'Menyupan jom bol su isseulkkayo? Kadeuro gyeoljehal su innayo?',
      },
      'Chinese (Mandarin)': {
        text: '可以看看菜单吗？可以用银行卡或移动支付付款吗？',
        phonetic: 'Kěyǐ kànkàn càidān ma? Kěyǐ yòng yínhángkǎ fùkuǎn ma?',
      },
    },
  },
  {
    id: 'dining_bargain',
    category: 'dining',
    english: 'That is too expensive. What is your best price?',
    keywords: ['expensive', 'best price', 'discount', 'bargain', 'negotiate', 'cost'],
    translations: {
      Swahili: {
        text: 'Bei iko juu sana. Bei ya mwisho ni ngapi?',
        phonetic: 'BAY ee-koh JOO SAH-nah. BAY yah MWEE-shoh nee NGAH-pee?',
        usageNote: 'Keep bargaining friendly and smile in craft markets like Maasai Market.',
      },
      French: {
        text: 'C’est un peu cher. Quel est votre meilleur prix ?',
        phonetic: 'seh uhn puh SHEHR. kehl eh voh-truh meh-YUHR PREE?',
      },
      Japanese: {
        text: '少し高いですね。お安くなりませんか？',
        phonetic: 'Sukoshi takai desu ne. O-yasuku narimasen ka?',
        usageNote: 'Prices in Japan are almost always fixed; use only at flea markets.',
      },
      Arabic: {
        text: 'هذا غالي جداً. ما هو أفضل سعر لديك؟',
        phonetic: 'Hadha ghali jiddan. Ma huwa afdal sir ladayk?',
        usageNote: 'Normal and expected in traditional souks (Gold/Spice Souks).',
      },
      Spanish: {
        text: 'Está un poco caro. ¿Cuál es su mejor precio?',
        phonetic: 'ehs-TAH oon POH-koh KAH-roh. KWAHL ehs soo meh-HOR PREH-syoh?',
      },
      Indonesian: {
        text: 'Mahal sekali. Boleh kurang harganya?',
        phonetic: 'MAH-hal seh-KAH-lee. BOH-leh KOO-rahng har-GAH-nyah?',
        usageNote: 'Bargain politely at Balinese art markets; never haggle in fixed-price malls.',
      },
      Zulu: {
        text: 'Kuyabiza kakhulu. Intengo enhle ithini?',
        phonetic: 'koo-yah-BEE-zah kah-KOO-loo.',
      },
      German: {
        text: 'Das ist etwas teuer. Was ist Ihr bester Preis?',
        phonetic: 'dahs ist ET-vahs TOY-er.',
      },
      Portuguese: {
        text: 'Está um pouco caro. Qual é o melhor preço?',
        phonetic: 'ehs-TAH oom POH-koo KAH-roo.',
      },
      Hindi: {
        text: 'यह बहुत महंगा है। सही दाम क्या होगा?',
        phonetic: 'Yah bahut mehnga hai. Sahi daam kya hoga?',
      },
      Italian: {
        text: 'È un po’ caro. Qual è il prezzo migliore?',
        phonetic: 'eh oon poh KAH-roh.',
      },
      Korean: {
        text: '조금 비싸네요. 조금 깎아 주실 수 있나요?',
        phonetic: 'Jogeum bissaneyo. Jogeum kkakka jusil su innayo?',
      },
      'Chinese (Mandarin)': {
        text: '这太贵了，最低多少钱？',
        phonetic: 'Zhè tài guì le, zuìdī duōshǎo qián?',
      },
    },
  },
  {
    id: 'emergency_help',
    category: 'emergency',
    english: 'Please help! Call the police or medical assistance right away.',
    keywords: ['help', 'urgent', 'medical', 'police', 'ambulance', 'hospital', 'doctor', 'emergency', 'lost passport'],
    translations: {
      Swahili: {
        text: 'Tafadhali nisaidie! Piga simu polisi au ambulansi haraka.',
        phonetic: 'tah-fah-DAH-lee nee-sah-ee-DEE-eh! PEE-gah SEE-moo poh-LEE-see ow ahm-boo-LAHN-see.',
        usageNote: 'Kenya emergency number: 999 or 112.',
      },
      French: {
        text: 'Aidez-moi s’il vous plaît ! Appelez la police ou les urgences.',
        phonetic: 'eh-day MWAH seel voo PLEH! ah-play lah poh-LEES oo lay zoor-ZHAHNS.',
        usageNote: 'France emergency numbers: 112 (EU), 15 (Medical), 17 (Police).',
      },
      Japanese: {
        text: '助けてください！すぐ警察か救急車を呼んでください。',
        phonetic: 'Tasukete kudasai! Sugu keisatsu ka kyuukyuusha wo yonde kudasai.',
        usageNote: 'Japan emergency numbers: 110 (Police), 119 (Ambulance/Fire).',
      },
      Arabic: {
        text: 'النجدة من فضلك! اتصل بالشرطة أو الإسعاف فوراً.',
        phonetic: 'Al-najda min fadlak! Ittasil bi-sh-shurta aw al-isaf fawran.',
        usageNote: 'UAE emergency numbers: 999 (Police), 998 (Ambulance).',
      },
      Spanish: {
        text: '¡Ayuda por favor! Llame a la policía o a una ambulancia.',
        phonetic: 'ah-YOO-dah por fah-VOR! YAH-meh ah lah poh-lee-SEE-ah.',
      },
      Indonesian: {
        text: 'Tolong! Segera panggil polisi atau ambulans.',
        phonetic: 'TOH-long! seh-GEH-rah PAHNG-gil poh-LEE-see ah-tow ahm-BOO-lahns.',
        usageNote: 'Indonesia emergency number: 112 (General), 110 (Police), 118 (Ambulance).',
      },
      Zulu: {
        text: 'Ngicela usizo! Shayela amaphoyisa noma i-ambulensi manje.',
        phonetic: 'ngee-KEH-lah oo-SEE-zoh! shah-YEH-lah ah-mah-POY-sah.',
        usageNote: 'South Africa emergency numbers: 10111 (Police), 10177 (Ambulance), 112 (Mobile).',
      },
      German: {
        text: 'Bitte helfen Sie! Rufen Sie sofort die Polizei oder den Notarzt.',
        phonetic: 'BIT-teh HEL-fen zee! ROO-fen zee zoh-FORT dee poh-lee-TSAY.',
      },
      Portuguese: {
        text: 'Por favor, ajude! Ligue para a polícia ou ambulância imediatamente.',
        phonetic: 'por fah-VOR, ah-ZHOO-jee!',
      },
      Hindi: {
        text: 'कृपया मदद करें! तुरंत पुलिस या एम्बुलेंस को बुलाएँ।',
        phonetic: 'Kripaya madad karein! Turant police ya ambulance ko bulayein.',
      },
      Italian: {
        text: 'Aiuto per favore! Chiami subito la polizia o un’ambulanza.',
        phonetic: 'ah-YOO-toh per fah-VOH-reh!',
      },
      Korean: {
        text: '도와주세요! 지금 바로 경찰이나 구급차를 불러주세요.',
        phonetic: 'Dowajuseyo! Jigeum baro gyeongcharina gugeupchareul bulleojuseyo.',
      },
      'Chinese (Mandarin)': {
        text: '请帮帮我！请立即拨打警察或急救电话。',
        phonetic: 'Qǐng bāngbāng wǒ! Qǐng lìjí bōdǎ jǐngchá huò jíjiù diànhuà.',
      },
    },
  },
];

const QUICK_WORD_GLOSSARY: Record<string, Record<string, string>> = {
  Swahili: {
    hello: 'Jambo / Habari',
    'thank you': 'Asante',
    please: 'Tafadhali',
    water: 'Maji',
    airport: 'Uwanja wa ndege',
    hotel: 'Hoteli',
    hospital: 'Hospitali',
    police: 'Polisi',
    yes: 'Ndiyo',
    no: 'Hapana',
  },
  French: {
    hello: 'Bonjour',
    'thank you': 'Merci',
    please: 'S’il vous plaît',
    water: 'Eau',
    airport: 'Aéroport',
    hotel: 'Hôtel',
    hospital: 'Hôpital',
    police: 'Police',
    yes: 'Oui',
    no: 'Non',
  },
  Japanese: {
    hello: 'Konnichiwa (こんにちは)',
    'thank you': 'Arigatou (ありがとう)',
    please: 'Onegaishimasu (お願いします)',
    water: 'Mizu (水)',
    airport: 'Kuukou (空港)',
    hotel: 'Hoteru (ホテル)',
    hospital: 'Byouin (病院)',
    police: 'Keisatsu (警察)',
    yes: 'Hai (はい)',
    no: 'Iie (いいえ)',
  },
  Arabic: {
    hello: 'Marhaban (مرحباً)',
    'thank you': 'Shukran (شكراً)',
    please: 'Min fadlak (من فضلك)',
    water: 'Maa (ماء)',
    airport: 'Matar (مطار)',
    hotel: 'Funduq (فندق)',
    hospital: 'Mustashfa (مستشفى)',
    police: 'Shurta (شرطة)',
    yes: 'Naam (نعم)',
    no: 'La (لا)',
  },
  Indonesian: {
    hello: 'Halo / Selamat pagi',
    'thank you': 'Terima kasih',
    please: 'Tolong',
    water: 'Air',
    airport: 'Bandara',
    hotel: 'Hotel',
    hospital: 'Rumah sakit',
    police: 'Polisi',
    yes: 'Ya',
    no: 'Tidak',
  },
  Spanish: {
    hello: 'Hola',
    'thank you': 'Gracias',
    please: 'Por favor',
    water: 'Agua',
    airport: 'Aeropuerto',
    hotel: 'Hotel',
    hospital: 'Hospital',
    police: 'Policía',
    yes: 'Sí',
    no: 'No',
  },
  Zulu: {
    hello: 'Sawubona',
    'thank you': 'Ngiyabonga',
    please: 'Ngicela',
    water: 'Amanzi',
    airport: 'Isikhumulo sezindiza',
    hotel: 'Ihhotela',
    hospital: 'Isibhedlela',
    police: 'Amaphoyisa',
    yes: 'Yebo',
    no: 'Cha',
  },
};

export interface OfflineTranslateMatch {
  translatedText: string;
  detectedSourceLanguage: string;
  phoneticPronunciation: string;
  usageNote: string;
  matchedOffline: boolean;
}

export function resolveOfflineTranslation(
  inputText: string,
  targetLang: string,
  cachedHistory: Array<{
    sourceText: string;
    targetLang: string;
    translatedText: string;
    phoneticPronunciation: string;
  }> = []
): OfflineTranslateMatch {
  const clean = inputText.trim();
  const lower = clean.toLowerCase();

  // 1. Check previously cached online/offline translations in local storage
  const exactCached = cachedHistory.find(
    (h) => h.targetLang === targetLang && h.sourceText.trim().toLowerCase() === lower
  );
  if (exactCached) {
    return {
      translatedText: exactCached.translatedText,
      detectedSourceLanguage: 'Saved Offline History',
      phoneticPronunciation: exactCached.phoneticPronunciation || '',
      usageNote: 'Loaded from local device translation cache (no internet required).',
      matchedOffline: true,
    };
  }

  // 2. Reverse-lookup if input matches an offline translation back into English
  if (targetLang === 'English') {
    for (const entry of OFFLINE_PHRASEBOOK) {
      for (const [langName, tr] of Object.entries(entry.translations)) {
        if (tr.text.toLowerCase() === lower || tr.text.toLowerCase().includes(lower)) {
          return {
            translatedText: entry.english,
            detectedSourceLanguage: langName,
            phoneticPronunciation: tr.phonetic,
            usageNote: `Matched offline ${langName} → English phrasebook entry.`,
            matchedOffline: true,
          };
        }
      }
    }
  }

  // 3. Score against built-in Offline Phrasebook
  let bestEntry: OfflinePhraseEntry | null = null;
  let bestScore = 0;

  for (const entry of OFFLINE_PHRASEBOOK) {
    if (entry.english.toLowerCase() === lower) {
      bestEntry = entry;
      bestScore = 100;
      break;
    }
    let score = 0;
    for (const kw of entry.keywords) {
      if (lower.includes(kw)) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    const words = lower.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    for (const w of words) {
      if (entry.english.toLowerCase().includes(w)) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  if (bestEntry && bestScore >= 2) {
    const tr =
      bestEntry.translations[targetLang] ||
      bestEntry.translations['Spanish'] ||
      bestEntry.translations['French'];
    if (tr) {
      return {
        translatedText: tr.text,
        detectedSourceLanguage: 'English (Offline Pack)',
        phoneticPronunciation: tr.phonetic,
        usageNote:
          tr.usageNote ||
          `Offline phrasebook match for "${bestEntry.english}".`,
        matchedOffline: true,
      };
    }
  }

  // 4. Word/Token glossary fallback when short keyword typed offline
  const langGlossary = QUICK_WORD_GLOSSARY[targetLang];
  if (langGlossary) {
    for (const [engKey, localized] of Object.entries(langGlossary)) {
      if (lower.includes(engKey)) {
        return {
          translatedText: localized,
          detectedSourceLanguage: 'English (Offline Glossary)',
          phoneticPronunciation: localized,
          usageNote: `Offline essential travel word for "${engKey}" in ${targetLang}. Browse the Phrasebook tabs below for full sentences.`,
          matchedOffline: true,
        };
      }
    }
  }

  // 5. Fallback suggestion pointing to phrasebook
  return {
    translatedText:
      `Offline mode: "${clean}" is not in the compact ${targetLang} dictionary.`,
    detectedSourceLanguage: 'Offline Mode',
    phoneticPronunciation: 'Select a category in the Offline Phrasebook below for instant local phrases & audio.',
    usageNote:
      'Custom free-form translation resumes automatically when internet reconnects.',
    matchedOffline: false,
  };
}
