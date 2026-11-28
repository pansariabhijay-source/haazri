// Vocabulary for site talk: Hindi, Bhojpuri/Maithili/Awadhi forms, English, in either script.
// Every entry is passed through the same tokenizer as the input, so spelling variants meet.
import { tokenize } from './normalize.js';

const compile = (list) => list.map((p) => tokenize(p).map((t) => t.canon)).filter((p) => p.length);

// Index of every place a phrase from `list` starts in the canonical token array.
export function findAll(C, compiled) {
  const hits = [];
  for (let i = 0; i < C.length; i++) {
    for (const p of compiled) {
      if (p.length && p.every((w, k) => C[i + k] === w)) hits.push({ start: i, end: i + p.length - 1, phrase: p.join(' ') });
    }
  }
  return hits;
}
export const has = (C, compiled) => findAll(C, compiled).length > 0;
export const set = (list) => new Set(compile(list).filter((p) => p.length === 1).map((p) => p[0]));

export const WORK = {
  shuttering: compile(['shuttering', 'shuttring', 'shatering', 'shataring', 'shutring', 'शटरिंग', 'सटरिंग', 'formwork', 'centering', 'centring', 'sentring', 'सेंटरिंग', 'farma', 'फर्मा', 'fatta', 'फट्टा', 'patla']),
  chinai: compile(['chinai', 'chinaai', 'chunai', 'चिनाई', 'चुनाई', 'int lagana', 'eent', 'int', 'ईंट', 'brick', 'bricks', 'masonry', 'mistri ka kaam', 'deewar', 'diwar', 'दीवार', 'jodai', 'जोड़ाई']),
  plaster: compile(['plaster', 'plastar', 'palastar', 'pilastar', 'प्लास्टर', 'पलस्तर', 'lepai', 'लिपाई', 'masala lagana']),
  dhalai: compile(['dhalai', 'dhalaai', 'ढलाई', 'lenter', 'lintel', 'linter', 'lintal', 'लेंटर', 'लिंटर', 'slab', 'स्लैब', 'chhat', 'छत', 'roof', 'concrete', 'kankreet', 'कंक्रीट', 'casting', 'rmc']),
  sariya: compile(['sariya', 'saria', 'sariye', 'सरिया', 'bar bending', 'bandhai', 'बँधाई', 'बंधाई', 'steel', 'rod', 'rebar']),
  tile: compile(['tile', 'tiles', 'tail', 'टाइल', 'marble', 'marbal', 'मार्बल', 'patthar', 'पत्थर', 'granite', 'flooring', 'farsh', 'फर्श']),
  putai: compile(['putai', 'putaai', 'पुताई', 'paint', 'painting', 'पेंट', 'पेंटिंग', 'putty', 'putti', 'पुट्टी', 'safedi', 'सफ़ेदी', 'rang', 'रंग', 'polish']),
  khudai: compile(['khudai', 'khodai', 'खुदाई', 'खोदाई', 'mitti', 'मिट्टी', 'neev', 'नींव', 'foundation', 'excavation', 'gaddha', 'गड्ढा', 'nali', 'नाली']),
  beldari: compile(['beldari', 'beldaari', 'बेलदारी', 'beldar', 'बेलदार', 'helper', 'हेल्पर', 'labour', 'mazdoor', 'majdur', 'मजदूर', 'मज़दूर', 'maal dhona', 'saman uthana', 'tasla', 'तसला', 'reta', 'रेता', 'bajri', 'बजरी']),
  plumbing: compile(['plumbing', 'plumber', 'plambar', 'प्लंबिंग', 'प्लंबर', 'pipe', 'पाइप', 'pipeline', 'nal', 'नल', 'fitting']),
  bijli: compile(['bijli', 'बिजली', 'wiring', 'वायरिंग', 'electric', 'electrical', 'electrician', 'ilektrishiyan', 'वायर']),
  welding: compile(['welding', 'वेल्डिंग', 'welder', 'grill', 'grille', 'ग्रिल', 'gate', 'गेट', 'jaali', 'जाली']),
  badhai: compile(['carpenter', 'carpentry', 'badhai', 'barhai', 'बढ़ई', 'बढई', 'lakdi', 'लकड़ी', 'darwaza', 'दरवाज़ा', 'chaukhat', 'चौखट', 'furniture']),
  safai: compile(['safai', 'safaai', 'सफ़ाई', 'सफाई', 'malba', 'मलबा', 'debris', 'kachra', 'कचरा']),
};

export const AGREED = compile(['tay', 'tai', 'tey', 'तय', 'tay hua', 'fix', 'fixed', 'fiks', 'फिक्स', 'rate', 'रेट', 'dihadi', 'dihari', 'dehadi', 'diyadi', 'दिहाड़ी', 'दिहाडी', 'majduri', 'majoori', 'mazdoori', 'मजदूरी', 'मज़दूरी', 'agreed', 'agree', 'deal', 'thahra', 'thehra', 'ठहरा', 'bat hui', 'baat hui', 'बात हुई', 'bola tha', 'kaha tha', 'बोला था', 'कहा था', 'tay bhail', 'tay bhel', 'tay rahe', 'promised', 'settle', 'bhav', 'भाव']);
export const PAID = compile(['mila', 'mile', 'mili', 'मिला', 'मिले', 'मिली', 'milal', 'milel', 'milalba', 'मिलल', 'bhetal', 'भेटल', 'diya', 'diye', 'dia', 'दिया', 'दिए', 'दिये', 'de diya', 'de diye', 'dihale', 'dihalas', 'dihlan', 'dihal', 'दिहले', 'paid', 'pay', 'payment', 'got', 'received', 'haath', 'hath', 'हाथ', 'nakad', 'नकद', 'cash', 'thamaya', 'pakdaya', 'mil gaya', 'mil gaye', 'mil gayi']);
export const DUE = compile(['baki', 'baaki', 'baqi', 'बाकी', 'बाक़ी', 'bakaya', 'बकाया', 'bacha', 'bache', 'बचा', 'बचे', 'udhar', 'udhaar', 'उधार', 'pending', 'due', 'owe', 'owes', 'owed', 'katke', 'kaat liya', 'kat liya', 'काट लिया', 'rakh liya', 'रख लिया', 'dena hai', 'dene hain']);
export const ZERO_PAID = compile(['kuch nahi mila', 'kuch nahin mila', 'kuchh nahi mila', 'कुछ नहीं मिला', 'kuch bhi nahi mila', 'nahi mila', 'nahin mila', 'नहीं मिला', 'nahi mile', 'नहीं मिले', 'ek paisa nahi', 'एक पैसा नहीं', 'ek rupya nahi', 'ek rupaya nahi', 'paisa nahi mila', 'paise nahi mile', 'kuchu na milal', 'kuch na milal', 'na milal', 'nahi diya', 'नहीं दिया', 'kuch nahi diya', 'nothing', 'got nothing', 'not paid', 'zero mila']);
export const FULL_PAID = compile(['pura mila', 'poora mila', 'पूरा मिला', 'pure mile', 'poore mile', 'पूरे मिले', 'pura paisa mila', 'poora paisa', 'pura paisa', 'पूरा पैसा', 'sab mil gaya', 'sab mila', 'सब मिल गया', 'full mila', 'full payment', 'paid in full', 'fully paid', 'pura de diya', 'poora de diya', 'puri dihadi', 'sara mila', 'pura mil gaya', 'poora mil gaya', 'pura milal', 'sab milal']);
export const HALF_PAID = compile(['aadha mila', 'adha mila', 'आधा मिला', 'aadhe mile', 'aadha diya', 'half mila', 'half paid']);

export const HOUR_UNITS = set(['ghante', 'ghanta', 'ghanto', 'ghanton', 'ghnte', 'घंटे', 'घंटा', 'घण्टे', 'घंटों', 'hour', 'hours', 'hr', 'hrs', 'ghanta']);
export const MONEY_UNITS = set(['rs', 'rupaye', 'rupaiye', 'rupay', 'rupae', 'rupee', 'rupees', 'rupiya', 'rupya', 'rupaya', 'rupe', 'रुपये', 'रुपए', 'रूपये', 'रुपया', 'रुपैया', 'inr', 'taka', 'टका', 'paise', 'paisa']);
export const DAY_UNITS = set(['din', 'दिन', 'dino', 'dinon', 'दिनों', 'day', 'days', 'dihadi', 'dihari']);
export const TIME_UNITS = set(['baje', 'बजे', 'bje', 'am', 'pm', 'oclock']);
export const SITE_NUM_PREFIX = set(['sector', 'sektor', 'sektar', 'sekter', 'सेक्टर', 'sec', 'phase', 'fes', 'fej', 'फेज़', 'फेज', 'block', 'ब्लॉक', 'plot', 'प्लॉट', 'gali', 'गली', 'tower', 'टावर', 'flat', 'number', 'नंबर', 'no']);
export const OVERTIME = set(['overtime', 'ot', 'ओवरटाइम', 'extra', 'upar', 'ऊपर', 'zyada', 'jyada', 'ज़्यादा']);
export const FULL_DAY = compile(['pura din', 'poora din', 'पूरा दिन', 'full day', 'puri dihadi', 'din bhar', 'दिन भर']);
export const HALF_DAY = compile(['aadha din', 'adha din', 'आधा दिन', 'half day', 'aadhe din', 'आधे दिन']);

export const HONORIFICS = set(['ji', 'jee', 'जी', 'sahab', 'saab', 'sahib', 'साहब', 'seth', 'सेठ', 'babu', 'बाबू', 'bhaiya', 'bhaiyya', 'भैया', 'bhai', 'भाई', 'sir']);
export const CONTRACTOR_TITLES = set(['thekedar', 'theekedar', 'thekedaar', 'ठेकेदार', 'contractor', 'kontraktar', 'कॉन्ट्रैक्टर', 'malik', 'मालिक', 'munshi', 'मुंशी', 'mistri', 'मिस्त्री', 'owner', 'builder']);
export const COMPANY_SUFFIX = set(['builders', 'builder', 'बिल्डर्स', 'construction', 'constructions', 'कंस्ट्रक्शन', 'infra', 'developers', 'company', 'कंपनी', 'enterprises', 'contractors']);
export const POSSESSIVE = set(['ki', 'ke', 'ka', 'की', 'के', 'का', 'kar', 'ker', 'di', 'da', 'de', "'s", 's']);
export const SITE_WORDS = set(['site', 'sait', 'साइट', 'साईट', 'project', 'प्रोजेक्ट', 'building', 'बिल्डिंग', 'kothi', 'कोठी', 'makan', 'मकान', 'ghar', 'घर']);
export const SITE_PRE = set(['wali', 'vali', 'wale', 'vale', 'वाली', 'वाले', 'wala', 'वाला']);
export const LOCATIVE = set(['pe', 'par', 'पे', 'पर', 'me', 'mein', 'main', 'में', 'mai', 'pa', 'at', 'in', 'on', 'yahan', 'यहाँ', 'yaha']);
export const SAME = set(['wahi', 'vahi', 'वही', 'usi', 'उसी', 'same', 'purani', 'पुरानी', 'pichli', 'पिछली', 'kal wali', 'roj', 'रोज़']);

export const WORK_VERBS = set(['kiya', 'kia', 'kiye', 'kari', 'kiyen', 'किया', 'किये', 'किए', 'kailin', 'kaili', 'kaile', 'kailan', 'kailen', 'कइलीं', 'कइली', 'kelaun', 'kelau', 'केलौं', 'kaam', 'kam', 'काम', 'worked', 'work', 'kaam kiya', 'lagaya', 'lagai', 'banaya', 'banai', 'chalaya']);

export const YES = compile(['han', 'haan', 'ha', 'hn', 'हाँ', 'हां', 'हा', 'ji', 'जी', 'ji han', 'jee haan', 'हाँ जी', 'han ji', 'hanji', 'theek', 'thik', 'ठीक', 'theek hai', 'thik hai', 'ठीक है', 'sahi', 'सही', 'sahi hai', 'सही है', 'bilkul', 'बिल्कुल', 'yes', 'yeah', 'yep', 'yup', 'ok', 'okay', 'okey', 'ओके', 'done', 'kar do', 'करो', 'karo', 'bana do', 'banao', 'bana', 'बना दो', 'bhej do', 'bhejo', 'भेज दो', 'acha', 'achha', 'accha', 'अच्छा', 'chalega', 'चलेगा', 'sure', 'right', 'correct', 'jarur', 'zaroor', 'ज़रूर', 'हओ', 'hau', 'haa', 'haan bhai', 'हाँ भाई', 'save', 'save karo']);
export const NO = compile(['nahi', 'nahin', 'nai', 'नहीं', 'नही', 'na', 'naa', 'ना', 'no', 'nope', 'galat', 'गलत', 'ग़लत', 'mat', 'मत', 'mana', 'मना', 'wrong', 'cancel', 'nko', 'ना ना']);

export const QUESTION = set(['kitna', 'kitne', 'kitni', 'कितना', 'कितने', 'कितनी', 'kya', 'क्या', 'how', 'batao', 'bataiye', 'bata', 'बताओ', 'बताइए', 'बताइये', 'बता', 'what', 'kaun', 'kab', 'kahan', 'tell', 'kitanna', 'kekra']);
export const DUES_WORDS = compile(['baki', 'baaki', 'बाकी', 'बाक़ी', 'bakaya', 'बकाया', 'dena', 'देना', 'lena', 'लेना', 'paisa', 'paise', 'पैसा', 'पैसे', 'hisab', 'hisaab', 'हिसाब', 'owe', 'owes', 'due', 'dues', 'balance', 'udhar', 'udhaar', 'उधार', 'pending', 'kitna mila', 'payment']);
export const HISAB = compile(['hisab', 'hisaab', 'हिसाब', 'hisab kitab', 'hisaab kitaab', 'खाता', 'khata', 'ledger', 'dues', 'my dues']);
export const DAYS_QUERY = compile(['kitne din', 'kitna din', 'कितने दिन', 'how many days', 'kitne pakke', 'din pakke', 'kitne din pakke', 'kitne din hue', 'days count', 'kitni haziri', 'kitni haazri', 'kitni hajri', 'कितनी हाज़िरी']);
export const CERTIFICATE = compile(['certificate', 'sartifiket', 'satifiket', 'saratifiket', 'सर्टिफिकेट', 'सर्टिफ़िकेट', 'praman', 'pramaan', 'प्रमाण', 'praman patra', 'प्रमाण पत्र', 'pramanpatra', 'proof', 'saboot', 'सबूत', 'registration', 'panjikaran', 'पंजीकरण', 'renewal', 'navinikaran', 'नवीनीकरण', 'labour card', 'labor card', 'लेबर कार्ड', 'shramik card', 'श्रमिक कार्ड', '90 din', 'nabbe din', 'नब्बे दिन']);
export const COMPLAINT = compile(['shikayat', 'sikayat', 'shikayt', 'shikaayat', 'शिकायत', 'complaint', 'complain', 'कंप्लेंट', 'शिकायत करो', 'report karo', 'case karo', 'nalish', 'नालिश', 'labour office', 'labour court', 'लेबर ऑफिस', 'एफआईआर', 'police complaint', 'thana', 'थाना']); // not "fir": phir/fir also means "then"
export const DELETE = compile(['hata do', 'hatao', 'hata', 'हटा दो', 'हटाओ', 'mita do', 'mitao', 'मिटा दो', 'delete', 'remove', 'kat do', 'काट दो', 'galat entry', 'entry hatao']);
export const HELP = compile(['madad', 'मदद', 'help', 'kaise', 'कैसे', 'kya bolun', 'kya bolu', 'kya bolna', 'क्या बोलूं', 'samjhao', 'samajh nahi', 'समझ नहीं']);
export const REPEAT = compile(['dobara', 'दोबारा', 'phir se', 'fir se', 'फिर से', 'repeat', 'kya bola', 'kya kaha', 'sunai nahi', 'suna nahi', 'सुनाई नहीं']);
export const STOP = compile(['band karo', 'बंद करो', 'ruko', 'रुको', 'stop', 'bas', 'बस', 'rehne do', 'रहने दो', 'chhodo', 'छोड़ो', 'baad me', 'बाद में', 'later']);
export const NEXT_JOB = compile(['phir', 'fir', 'फिर', 'uske baad', 'uske bad', 'उसके बाद', 'then', 'after that', 'baad me', 'aur phir', 'dopahar ke baad', 'shaam ko', 'शाम को', 'dusri site', 'दूसरी साइट', 'doosri site']);

export const NO_WORK = compile(['kaam nahi mila', 'kam nahi mila', 'काम नहीं मिला', 'kaam nahin mila', 'aaj kaam nahi', 'koi kaam nahi', 'कोई काम नहीं', 'kaam nahi tha', 'no work', 'did not get work', 'chhutti', 'छुट्टी', 'khali baithe', 'खाली बैठे', 'kaam na milal']);

export const FILLERS = set(['matlab', 'मतलब', 'umm', 'um', 'hmm', 'uh', 'aa', 'arey', 'arre', 'अरे', 'toh', 'to', 'तो', 'bhai', 'yaar', 'यार', 'sir', 'madam', 'ki', 'ke', 'na', 'hai', 'है', 'tha', 'था', 'the', 'थे', 'hua', 'हुआ', 'hui', 'हुई', 'aur', 'और', 'bhi', 'भी', 'abhi', 'अभी', 'aaj', 'आज', 'ek', 'एक']);

// Words that can sit in front of "ji"/"sahab" but are not people's names.
export const NOT_NAMES = set(['han', 'haan', 'हाँ', 'ji', 'nahi', 'nahin', 'theek', 'thik', 'sahi', 'acha', 'achha', 'aap', 'आप', 'main', 'mai', 'मैं', 'hum', 'ham', 'हम', 'mera', 'mere', 'meri', 'hamara', 'hamra', 'unka', 'uska', 'apna', 'aaj', 'आज', 'kal', 'कल', 'site', 'साइट', 'sector', 'सेक्टर', 'kaam', 'काम', 'paisa', 'paise', 'ghante', 'din', 'rupaye', 'wale', 'wali', 'vale', 'vali', 'thekedar', 'ठेकेदार', 'malik', 'kya', 'kitna', 'kitne', 'aur', 'phir', 'fir', 'bhai', 'bhaiya', 'sahab', 'mistri', 'mazdoor', 'labour', 'sab', 'sabhi', 'koi', 'wahi', 'vahi', 'वही', 'usi', 'woh', 'vo', 'वो', 'ye', 'yeh', 'ये', 'jo', 'to', 'toh', 'na', 'ek', 'do', 'नमस्ते', 'namaste', 'pranam', 'shukriya', 'dhanyavad', 'sir', 'madam']);
