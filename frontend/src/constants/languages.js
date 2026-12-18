export const QUICK_LANGUAGES = [
  { code: 'auto', label: 'Auto-Detect (Any)', native: '🌐 Auto' },
  { code: 'en-IN', label: 'English', native: 'English' },
  { code: 'or-IN', label: 'Odia', native: 'ଓଡ଼ିଆ' },
  { code: 'hi-IN', label: 'Hindi', native: 'हिन्दी' },
  { code: 'te-IN', label: 'Telugu', native: 'తెలుగు' },
  { code: 'ta-IN', label: 'Tamil', native: 'தமிழ்' },
  { code: 'ml-IN', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'kn-IN', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'mr-IN', label: 'Marathi', native: 'मराठी' },
  { code: 'bn-IN', label: 'Bengali', native: 'বাংলা' },
  { code: 'gu-IN', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'pa-IN', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
];

export const ALL_22_LANGUAGES = [
  ...QUICK_LANGUAGES,
  { code: 'as-IN', label: 'Assamese', native: 'অসমীয়া' },
  { code: 'ur-IN', label: 'Urdu', native: 'اردو' },
  { code: 'kok-IN', label: 'Konkani', native: 'कोंकणी' },
  { code: 'mai-IN', label: 'Maithili', native: 'मैथिली' },
  { code: 'mni-IN', label: 'Manipuri', native: 'মৈতৈলোন্' },
  { code: 'ne-IN', label: 'Nepali', native: 'नेपाली' },
  { code: 'sa-IN', label: 'Sanskrit', native: 'संस्कृतम्' },
  { code: 'ks-IN', label: 'Kashmiri', native: 'کٲشُر' },
  { code: 'sd-IN', label: 'Sindhi', native: 'सिन्धी' },
  { code: 'doi-IN', label: 'Dogri', native: 'डोगरी' },
  { code: 'brx-IN', label: 'Bodo', native: 'बड़ो' },
  { code: 'sat-IN', label: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ' },
];

export const SAMPLE_VOICE_PROMPTS = [
  {
    label: 'Odia (Flood)',
    lang: 'or-IN',
    text: 'ମୋର ନାମ ରମେଶ ସ୍ୱାଇଁ। ନିଆଳି, କଟକରେ ମୋର ୧.୨ ଏକର ଧାନ ଫସଲ ବନ୍ୟା ପାଣିରେ ନଷ୍ଟ ହୋଇଯାଇଛି। କ୍ଷତି ପ୍ରାୟ ୯୫୦୦ ଟଙ୍କା।',
  },
  {
    label: 'Hindi (Cyclone - Escalates)',
    lang: 'hi-IN',
    text: 'मेरा नाम रमेश स्वांई है। नियाली, कटक में चक्रवात से मेरी 3.2 एकड़ धान की फसल पूरी तरह बर्बाद हो गई है, नुकसान 28000 रुपये का है।',
  },
  {
    label: 'Transliterated Odia',
    lang: 'or-IN',
    text: 'Mo naam Ramesh Swain, Niali Cuttack re 1.1 acre dhan phasal badhya re nast heigala, khyati Rs 8000.',
  },
  {
    label: 'English (Vegetables Pest)',
    lang: 'en-IN',
    text: 'My name is Lakshmi Devi Behera in Pipili, Puri. Heavy pest attack damaged 1.2 acres of vegetables yesterday. Estimated loss Rs 8500.',
  },
];

export const CROP_CARDS = [
  { value: 'Paddy', label: 'Paddy / Rice', local: 'ଧାନ / धान', emoji: '🌾' },
  { value: 'Wheat', label: 'Wheat', local: 'ଗହମ / गेहूँ', emoji: '🌿' },
  { value: 'Cotton', label: 'Cotton', local: 'କପା / कपास', emoji: '☁️' },
  { value: 'Vegetables', label: 'Vegetables', local: 'ପରିବା / सब्ज़ी', emoji: '🍅' },
  { value: 'Pulses', label: 'Pulses', local: 'ଡ଼ାଲି / दाल', emoji: '🫘' },
  { value: 'Sugarcane', label: 'Sugarcane', local: 'ଆଖୁ / गन्ना', emoji: '🎋' },
];

export const DAMAGE_CARDS = [
  { value: 'Flood', label: 'Flood', local: 'ବନ୍ୟା / बाढ़', emoji: '🌊' },
  { value: 'Cyclone', label: 'Cyclone / Storm', local: 'ବାତ୍ୟା / तूफ़ान', emoji: '🌀' },
  { value: 'Drought', label: 'Drought', local: 'ମରୁଡ଼ି / सूखा', emoji: '☀️' },
  { value: 'Pest', label: 'Pest Attack', local: 'ପୋକ / कीट', emoji: '🐛' },
  { value: 'Hailstorm', label: 'Hailstorm', local: 'କୁଆପଥର / ओले', emoji: '🧊' },
  { value: 'Unseasonal Rain', label: 'Heavy Rain', local: 'ଅଦିନିଆ ବର୍ଷା', emoji: '🌧️' },
];

export const HELPLINE_NUMBERS = [
  {
    name: 'Kisan Call Centre (22 Indian Languages, Toll-Free)',
    number: '1800-180-1551',
    tel: '18001801551',
    desc: 'Free agricultural & crop relief guidance in your local language (6 AM – 10 PM).',
  },
  {
    name: 'PMFBY Crop Insurance Helpline',
    number: '14447',
    tel: '14447',
    desc: 'Pradhan Mantri Fasal Bima Yojana official claim & insurance status helpline.',
  },
  {
    name: 'PM-KISAN Support Helpline',
    number: '155261',
    tel: '155261',
    desc: 'Direct Benefit Transfer (DBT) & farmer registration support.',
  },
  {
    name: 'Odisha Agriculture Helpline (Krushi Samruddhi)',
    number: '155333',
    tel: '155333',
    desc: 'State agriculture officer advisory & Odisha crop damage assistance.',
  },
  {
    name: 'Emergency Disaster Response',
    number: '112',
    tel: '112',
    desc: 'Immediate flood, cyclone, or life-safety emergency rescue.',
  },
];

