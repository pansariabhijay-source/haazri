// Everything Haazri says, in three forms: Devanagari (spoken by a Hindi voice and shown big),
// roman Hinglish (spoken when the browser has no Hindi voice), English (subtitle for reviewers).
import { numberWords, hoursWords, dateShort, weekdayName, addDays, rupees, WORK_TYPES } from '/shared/hindi.js';

const L = (hi, rom, en) => ({ hi, rom, en });
const first = (name) => String(name || '').split(' ')[0];
const nm = (slot, script) => (script === 'hi' ? slot?.hi || slot?.value : slot?.value) || '';
const shortSite = (slot, script) => nm(slot, script).split(',')[0];

function dayWord(date, today, script) {
  if (date === today) return script === 'hi' ? 'आज' : script === 'rom' ? 'aaj' : 'today';
  if (date === addDays(today, -1)) return script === 'hi' ? 'कल' : script === 'rom' ? 'kal' : 'yesterday';
  if (date === addDays(today, -2)) return script === 'hi' ? 'परसों' : script === 'rom' ? 'parson' : 'day before yesterday';
  return weekdayName(date, script === 'hi' ? 'hi' : 'rom');
}

const workName = (slot, script) => {
  const w = WORK_TYPES[slot?.value] || WORK_TYPES.kaam;
  if (slot?.label) return slot.label;
  return script === 'hi' ? w.hi : script === 'rom' ? w.rom : w.en.toLowerCase();
};

export const greet = (worker) => L(
  `नमस्ते ${first(worker.name_hi)} जी। आज का काम बताइए — किस साइट पे, किसके यहाँ, कितने घंटे, कितना तय हुआ, कितना मिला।`,
  `Namaste ${first(worker.name)} ji. Aaj ka kaam bataiye — kis site pe, kiske yahan, kitne ghante, kitna tay hua, kitna mila.`,
  `Hello ${first(worker.name)}. Tell me about today's work: which site, which contractor, how many hours, the wage agreed and what you were paid.`,
);
export const goAhead = () => L('बोलिए।', 'Boliye.', 'Go ahead.');

export const ask = {
  site: () => L('किस साइट पे काम किया?', 'Kis site pe kaam kiya?', 'Which site did you work at?'),
  contractor: () => L('किस ठेकेदार के यहाँ?', 'Kis thekedar ke yahan?', 'Which contractor?'),
  hours: () => L('कितने घंटे काम किया?', 'Kitne ghante kaam kiya?', 'How many hours did you work?'),
  wage_agreed: () => L('दिन का कितना तय हुआ था?', 'Din ka kitna tay hua tha?', 'What daily wage was agreed?'),
  wage_paid: () => L('आज कितने पैसे मिले?', 'Aaj kitne paise mile?', 'How much were you paid today?'),
  work_type: () => L('क्या काम किया?', 'Kya kaam kiya?', 'What work did you do?'),
  date: () => L('किस दिन का काम है?', 'Kis din ka kaam hai?', 'Which day was this work?'),
};
export const askAgain = {
  site: () => L('साइट का नाम या सेक्टर बताइए — जैसे "सेक्टर 62"।', 'Site ka naam ya sector bataiye — jaise "Sector 62".', 'Say the site name or sector, like "Sector 62".'),
  contractor: () => L('ठेकेदार का नाम बताइए — जैसे "गुप्ता जी"।', 'Thekedar ka naam bataiye — jaise "Gupta ji".', 'Say the contractor\'s name, like "Gupta ji".'),
  hours: () => L('घंटे बताइए — जैसे "आठ घंटे"।', 'Ghante bataiye — jaise "aath ghante".', 'Say the hours, like "eight hours".'),
  wage_agreed: () => L('दिहाड़ी कितनी तय थी — जैसे "सात सौ"?', 'Dihadi kitni tay thi — jaise "saat sau"?', 'What was the agreed daily wage, like "seven hundred"?'),
  wage_paid: () => L('जितने पैसे हाथ में आए, वो बताइए — जैसे "चार सौ"। कुछ नहीं मिला तो "कुछ नहीं" बोलिए।', 'Jitne paise haath mein aaye, woh bataiye — jaise "chaar sau". Kuch nahi mila to "kuch nahi" boliye.', 'Say how much cash you got, like "four hundred", or "nothing".'),
  work_type: () => L('काम बताइए — जैसे शटरिंग, चिनाई, प्लास्टर।', 'Kaam bataiye — jaise shuttering, chinai, plaster.', 'Say the work, like shuttering, masonry or plaster.'),
  date: () => L('दिन बताइए — आज, कल, या तारीख।', 'Din bataiye — aaj, kal, ya tareekh.', 'Say the day: today, yesterday, or a date.'),
};

function moneyLine(d, script) {
  const a = d.wage_agreed?.value;
  const p = d.wage_paid?.value;
  const due = a - p;
  if (script === 'hi') {
    if (p === 0) return `तय ${rupees(a)}, कुछ नहीं मिला, बाकी ${rupees(a)}।`;
    if (due <= 0) return `तय ${rupees(a)}, पूरा मिला।`;
    return `तय ${rupees(a)}, मिला ${rupees(p)}, बाकी ${rupees(due)}।`;
  }
  if (script === 'rom') {
    if (p === 0) return `Tay ${a}, kuch nahi mila, baaki ${a}.`;
    if (due <= 0) return `Tay ${a}, poora mila.`;
    return `Tay ${a}, mila ${p}, baaki ${due}.`;
  }
  if (p === 0) return `Agreed ${rupees(a)}, paid nothing, ${rupees(a)} due.`;
  if (due <= 0) return `Agreed ${rupees(a)}, paid in full.`;
  return `Agreed ${rupees(a)}, paid ${rupees(p)}, ${rupees(due)} due.`;
}

export function readback(d, today) {
  const date = d.date?.value || today;
  return L(
    `सुन लीजिए: ${dayWord(date, today, 'hi')}, ${dateShort(date, 'hi')}। ${nm(d.contractor, 'hi')}, ${shortSite(d.site, 'hi')}। ${d.work_type ? `${workName(d.work_type, 'hi')}, ${hoursWords(d.hours.value, 'hi')} घंटे` : `${hoursWords(d.hours.value, 'hi')} घंटे काम`}। ${moneyLine(d, 'hi')} सही है?`,
    `Sun lijiye: ${dayWord(date, today, 'rom')}, ${dateShort(date, 'rom')}. ${nm(d.contractor, 'rom')}, ${shortSite(d.site, 'rom')}. ${d.work_type ? `${workName(d.work_type, 'rom')}, ${hoursWords(d.hours.value, 'rom')} ghante` : `${hoursWords(d.hours.value, 'rom')} ghante kaam`}. ${moneyLine(d, 'rom')} Sahi hai?`,
    `${dayWord(date, today, 'en')[0].toUpperCase() + dayWord(date, today, 'en').slice(1)}, ${dateShort(date, 'en')}. ${nm(d.contractor, 'en')}, ${nm(d.site, 'en')}. ${d.work_type ? `${workName(d.work_type, 'en')}, ` : ''}${d.hours.value} hours. ${moneyLine(d, 'en')} Is that right?`,
  );
}

export function readbackChanged(d, changed, today) {
  const hi = []; const rom = []; const en = [];
  if (changed.includes('date')) { const x = d.date.value; hi.push(`${dayWord(x, today, 'hi')}, ${dateShort(x, 'hi')}`); rom.push(`${dayWord(x, today, 'rom')}, ${dateShort(x, 'rom')}`); en.push(dateShort(x, 'en')); }
  if (changed.includes('contractor')) { hi.push(nm(d.contractor, 'hi')); rom.push(nm(d.contractor, 'rom')); en.push(nm(d.contractor, 'en')); }
  if (changed.includes('site')) { hi.push(shortSite(d.site, 'hi')); rom.push(shortSite(d.site, 'rom')); en.push(nm(d.site, 'en')); }
  if (changed.includes('work_type')) { hi.push(workName(d.work_type, 'hi')); rom.push(workName(d.work_type, 'rom')); en.push(workName(d.work_type, 'en')); }
  if (changed.includes('hours')) { hi.push(`${hoursWords(d.hours.value, 'hi')} घंटे`); rom.push(`${hoursWords(d.hours.value, 'rom')} ghante`); en.push(`${d.hours.value} hours`); }
  if (changed.includes('wage_agreed') || changed.includes('wage_paid')) { hi.push(moneyLine(d, 'hi').replace(/।$/, '')); rom.push(moneyLine(d, 'rom').replace(/\.$/, '')); en.push(moneyLine(d, 'en').replace(/\.$/, '')); }
  return L(`ठीक है, बदल दिया: ${hi.join('। ')}। सही है?`, `Theek hai, badal diya: ${rom.join('. ')}. Sahi hai?`, `Changed: ${en.join('. ')}. Is that right now?`);
}

export const whatToChange = () => L('क्या बदलना है? साइट, ठेकेदार, घंटे, या पैसे?', 'Kya badalna hai? Site, thekedar, ghante, ya paise?', 'What should I change? Site, contractor, hours or money?');
export const sayYesNo = () => L('हाँ या नहीं बोलिए — या नीचे बटन दबाइए।', 'Haan ya nahi boliye — ya neeche button dabaiye.', 'Say yes or no, or tap a button below.');
export const saved = () => L('हाज़िरी लग गई।', 'Haazri lag gayi.', 'Saved.');

const joinHi = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} और ${xs[xs.length - 1]}` : xs[0]);
const joinEn = (xs, and = 'and') => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ${and} ${xs[xs.length - 1]}` : xs[0]);

export function statusLine(log, corroborators) {
  const hiNames = corroborators.map((c) => first(c.name_hi || c.name));
  const enNames = corroborators.map((c) => first(c.name));
  if (log.status === 'pakka' && log.status_reason === 'coworkers') {
    return L(`${joinHi(hiNames)} ने भी यही बताया — दिन पक्का।`, `${joinEn(enNames, 'aur')} ne bhi yahi bataya — din pakka.`, `${joinEn(enNames)} logged the same site and contractor today — day verified (Pakka).`);
  }
  if (log.status === 'pakka') return L('ठेकेदार ने भी हाँ कहा — दिन पक्का।', 'Thekedar ne bhi haan kaha — din pakka.', 'The contractor confirmed — day verified.');
  if (log.status === 'kaccha' && corroborators.length === 1) {
    return L(`अभी ${hiNames[0]} ने बताया है। एक साथी और बताए तो दिन पक्का।`, `Abhi ${enNames[0]} ne bataya hai. Ek saathi aur bataye to din pakka.`, `${enNames[0]} has logged it too. One more co-worker and the day is verified.`);
  }
  if (log.status === 'kaccha') return L('अभी दिन कच्चा है। साथी भी हाज़िरी लगाएँ, या ठेकेदार "हाँ" बोल दें, तो पक्का होगा।', 'Abhi din kaccha hai. Saathi bhi haazri lagayein, ya thekedar "haan" bol dein, to pakka hoga.', 'Saved as unverified. It becomes verified when two co-workers log the same site, or the contractor says yes.');
  if (log.status === 'adhoora') return L('कुछ जानकारी अधूरी है — हेल्पर दीदी ठीक कर देंगी।', 'Kuch jaankari adhoori hai — helper didi theek kar dengi.', 'Some details are missing; a helper will complete them.');
  return L('ठेकेदार ने मना किया है — रिकॉर्ड सुरक्षित है।', 'Thekedar ne mana kiya hai — record surakshit hai.', 'The contractor disputes this — your record is kept safe.');
}

export function duesLine(entry) {
  const days = entry.days.length;
  return L(
    `${entry.contractor_hi || entry.contractor} पे कुल ${rupees(entry.amount)} बाकी, ${numberWords(days, 'hi')} दिन का।`,
    `${entry.contractor} pe kul ${entry.amount} baaki, ${numberWords(days, 'rom')} din ka.`,
    `${entry.contractor} owes you ${rupees(entry.amount)} in total, for ${days} day${days > 1 ? 's' : ''}.`,
  );
}

export const progress = (pakka) => L(
  `अब तक ${pakka} दिन पक्के। नब्बे में ${Math.max(0, 90 - pakka)} बाकी।`,
  `Ab tak ${pakka} din pakke. Nabbe mein ${Math.max(0, 90 - pakka)} baaki.`,
  `${pakka} verified days so far; ${Math.max(0, 90 - pakka)} to go for the 90-day certificate.`,
);
export const crossed90 = () => L('नब्बे दिन पक्के! सर्टिफिकेट बना दूँ?', 'Nabbe din pakke! Certificate bana doon?', '90 verified days! Shall I make your 90-day certificate?');
export const certReady = () => L('सर्टिफिकेट तैयार। व्हाट्सऐप पे भेज दूँ?', 'Certificate taiyaar. WhatsApp pe bhej doon?', 'Your certificate is ready. Send it on WhatsApp?');
export const certLater = () => L('ठीक है। जब चाहें, "सर्टिफिकेट" बोलिए।', 'Theek hai. Jab chahein, "certificate" boliye.', 'OK. Say "certificate" whenever you want it.');
export function certNotYet(s) {
  const need = Math.max(0, 90 - s.pakka);
  return L(
    `अभी ${s.pakka} दिन पक्के हैं — नब्बे में ${need} बाकी।${s.kaccha ? ` ${s.kaccha} दिन कच्चे हैं; साथी बताएँ तो पक्के होंगे।` : ''}`,
    `Abhi ${s.pakka} din pakke hain — nabbe mein ${need} baaki.${s.kaccha ? ` ${s.kaccha} din kacche hain; saathi bataayein to pakke honge.` : ''}`,
    `${s.pakka} verified days so far; ${need} more needed.${s.kaccha ? ` ${s.kaccha} days are waiting for a co-worker's or contractor's confirmation.` : ''}`,
  );
}
export const certAsk = () => L('नब्बे दिन पक्के हैं। सर्टिफिकेट बना दूँ?', 'Nabbe din pakke hain. Certificate bana doon?', 'You have 90 verified days. Shall I make the certificate?');
export const shareOpened = () => L('व्हाट्सऐप खोल दिया।', 'WhatsApp khol diya.', 'Opened WhatsApp to share.');

export function duesAnswer(dues, contractor) {
  if (contractor) {
    const e = dues.byContractor.find((x) => x.contractorId === contractor.id || x.contractor === contractor.value);
    if (!e) return L(`${nm(contractor, 'hi')} पे कुछ बाकी नहीं।`, `${nm(contractor, 'rom')} pe kuch baaki nahi.`, `${nm(contractor, 'en')} owes you nothing.`);
    return L(`${e.contractor_hi || e.contractor} पे ${rupees(e.amount)} बाकी, ${numberWords(e.days.length, 'hi')} दिन का।`, `${e.contractor} pe ${e.amount} baaki, ${numberWords(e.days.length, 'rom')} din ka.`, `${e.contractor} owes you ${rupees(e.amount)} for ${e.days.length} days.`);
  }
  if (!dues.total) return L('किसी पे कुछ बाकी नहीं।', 'Kisi pe kuch baaki nahi.', 'Nobody owes you anything.');
  const top = dues.byContractor.slice(0, 3);
  return L(
    `कुल ${rupees(dues.total)} बाकी — ${top.map((e) => `${e.contractor_hi || e.contractor} पे ${rupees(e.amount)}`).join(', ')}।`,
    `Kul ${dues.total} baaki — ${top.map((e) => `${e.contractor} pe ${e.amount}`).join(', ')}.`,
    `${rupees(dues.total)} is owed in total: ${top.map((e) => `${e.contractor} ${rupees(e.amount)}`).join(', ')}.`,
  );
}

export const complaintAsk = (e) => L(
  `${e.contractor_hi || e.contractor} पे ${numberWords(e.days.length, 'hi')} दिन का ${rupees(e.amount)} बाकी। लेबर डिपार्टमेंट को शिकायत भेजूँ?`,
  `${e.contractor} pe ${numberWords(e.days.length, 'rom')} din ka ${e.amount} baaki. Labour Department ko shikayat bhejoon?`,
  `${e.contractor} owes ${rupees(e.amount)} for ${e.days.length} days. Shall I prepare a complaint to the Labour Department?`,
);
export const complaintDone = () => L('शिकायत की चिट्ठी तैयार है — हर दिन का हिसाब साथ में। व्हाट्सऐप पे भेज दूँ?', 'Shikayat ki chitthi taiyaar hai — har din ka hisaab saath mein. WhatsApp pe bhej doon?', 'The complaint letter is ready, with the day-by-day record. Share it on WhatsApp?');
export const daysAnswer = (s) => L(`पिछले बारह महीने में ${s.pakka} दिन पक्के, ${s.kaccha} कच्चे।`, `Pichhle baarah mahine mein ${s.pakka} din pakke, ${s.kaccha} kacche.`, `In the last 12 months: ${s.pakka} verified days, ${s.kaccha} unverified.`);

export const notUnderstood = (example) => L(
  `माफ़ कीजिए, समझ नहीं आया। ऐसे बोलिए: "आज ${example || 'गुप्ता जी'} की साइट पे आठ घंटे काम किया, सात सौ तय, चार सौ मिले।"`,
  `Maaf kijiye, samajh nahi aaya. Aise boliye: "Aaj ${example || 'Gupta ji'} ki site pe aath ghante kaam kiya, saat sau tay, chaar sau mile."`,
  `Sorry, I didn't get that. Try: "Today I worked 8 hours at Gupta ji's site, 700 agreed, 400 paid."`,
);
export const noise = () => L('थोड़ा शोर है। फ़ोन मुँह के पास लाकर दोबारा बोलिए।', 'Thoda shor hai. Phone munh ke paas laakar dobara boliye.', 'It\'s noisy. Hold the phone closer and say it again.');
export const stepByStep = () => L('चलिए, एक-एक करके बताइए।', 'Chaliye, ek-ek karke bataiye.', 'Let\'s go one thing at a time.');
export const keypadOffer = () => L('बटन से भर दीजिए — स्क्रीन पर है। फिर मैं पढ़कर सुनाऊँगा।', 'Button se bhar dijiye — screen par hai. Phir main padhkar sunaunga.', 'Please use the buttons on screen; I\'ll read it back to you.');
export const areYouThere = () => L('क्या आप सुन रहे हैं?', 'Kya aap sun rahe hain?', 'Are you there?');
export const laterBye = () => L('ठीक है, बाद में पूरा कर लेंगे — जो बताया वो रख लिया है।', 'Theek hai, baad mein poora kar lenge — jo bataya woh rakh liya hai.', 'OK, we\'ll finish later. I\'ve kept what you said.');
export const micBlocked = () => L('माइक बंद है। बटन से भर दीजिए।', 'Mic band hai. Button se bhar dijiye.', 'The microphone is blocked. Please use the buttons.');
export const noSpeechSupport = () => L('इस ब्राउज़र में बोलकर नहीं चलेगा — बटन से भरिए या लिखिए।', 'Is browser mein bolkar nahi chalega — button se bhariye ya likhiye.', 'This browser can\'t recognise speech. Use the buttons or type.');
export const netProblem = () => L('आवाज़ नहीं पहुँची। दोबारा बोलिए।', 'Awaaz nahi pahunchi. Dobara boliye.', 'Your voice didn\'t get through. Please say it again.');
export const offlineQueued = () => L('नेट नहीं है। हाज़िरी फ़ोन में रख ली — नेट आते ही भेज देंगे।', 'Net nahi hai. Haazri phone mein rakh li — net aate hi bhej denge.', 'No internet. Saved on the phone; it will be sent when you\'re back online.');
export const duplicate = () => L('इस दिन की हाज़िरी पहले से लगी है। बदलनी है?', 'Is din ki haazri pehle se lagi hai. Badalni hai?', 'This day is already logged for this site. Replace it?');
export const keptOld = () => L('ठीक है, पुरानी हाज़िरी रहने दी।', 'Theek hai, purani haazri rehne di.', 'OK, I kept the earlier entry.');
export const deleteAsk = (log) => L(`${dateShort(log.date, 'hi')} की ${log.contractor_name_hi || log.contractor_name || ''} वाली हाज़िरी हटाऊँ?`, `${dateShort(log.date, 'rom')} ki ${log.contractor_name || ''} wali haazri hataoon?`, `Delete the entry for ${dateShort(log.date, 'en')} (${log.contractor_name || ''})?`);
export const deleted = () => L('हटा दी।', 'Hata di.', 'Deleted.');
export const nothingToDelete = () => L('हटाने के लिए कोई हाज़िरी नहीं मिली।', 'Hatane ke liye koi haazri nahi mili.', 'There\'s no entry to delete.');
export const cancelled = () => L('ठीक है, ये हाज़िरी नहीं लगाई।', 'Theek hai, yeh haazri nahi lagayi.', 'OK, this entry was not saved.');
export const noWork = () => L('कोई बात नहीं। कल काम मिले तो बताइए।', 'Koi baat nahi. Kal kaam mile to bataiye.', 'No problem. Tell me when you get work.');
export const bye = () => L('ठीक है, फिर मिलते हैं।', 'Theek hai, phir milte hain.', 'OK, see you later.');
export const help = () => L('आप आज का काम बोल सकते हैं, या "हिसाब बताओ", "शिकायत करो", "सर्टिफिकेट बनाओ" बोलिए।', 'Aap aaj ka kaam bol sakte hain, ya "hisaab batao", "shikayat karo", "certificate banao" boliye.', 'Say today\'s work, or "hisaab batao" (dues), "shikayat karo" (complaint), "certificate banao" (certificate).');
export const nextJob = () => L('अब दूसरा काम।', 'Ab doosra kaam.', 'Now the second job.');
export const resumeAsk = () => L('पिछली अधूरी हाज़िरी पूरी करें?', 'Pichhli adhoori haazri poori karein?', 'Finish the entry you started earlier?');

export const choiceOf = (a, b) => L(`${a} या ${b}?`, `${a} ya ${b}?`, `${a} or ${b}?`);
export const confirmValue = (field, v) => ({
  wage_agreed: L(`${rupees(v)} तय हुआ था — सही है?`, `${v} tay hua tha — sahi hai?`, `${rupees(v)} agreed — is that right?`),
  wage_paid: L(`${rupees(v)} मिले — सही है?`, `${v} mile — sahi hai?`, `You got ${rupees(v)} — is that right?`),
  hours: L(`${hoursWords(v, 'hi')} घंटे — सही है?`, `${hoursWords(v, 'rom')} ghante — sahi hai?`, `${v} hours — is that right?`),
}[field] || L('सही है?', 'Sahi hai?', 'Is that right?'));
export const swapCheck = (a, p) => L(`तय ${rupees(a)} और मिला ${rupees(p)} — तय से ज़्यादा मिला? उल्टा तो नहीं — तय ${rupees(p)}, मिला ${rupees(a)}?`, `Tay ${a} aur mila ${p} — tay se zyada mila? Ulta to nahi — tay ${p}, mila ${a}?`, `Agreed ${rupees(a)} but paid ${rupees(p)}? Did you mean agreed ${rupees(p)}, paid ${rupees(a)}?`);
export const siteCheck = (slot) => L(`${nm(slot, 'hi')} — सही है?`, `${nm(slot, 'rom')} — sahi hai?`, `${nm(slot, 'en')} — is that right?`);
export const futureDate = () => L('वो दिन तो अभी आया नहीं। किस दिन का काम है?', 'Woh din to abhi aaya nahi. Kis din ka kaam hai?', 'That date is in the future. Which day was this?');
