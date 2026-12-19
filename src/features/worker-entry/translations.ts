export type EntryLang = "en" | "te" | "hi";

export type OccupationId =
  | "mechanic"
  | "electrician"
  | "plumber"
  | "carpenter"
  | "welder"
  | "painter"
  | "driver"
  | "tailor";

export type EntryActionId = "skill" | "work" | "job" | "vox";

export const ENTRY_LANGS: { code: EntryLang; native: string; label: string }[] = [
  { code: "en", native: "English", label: "English" },
  { code: "te", native: "తెలుగు", label: "Telugu" },
  { code: "hi", native: "हिन्दी", label: "Hindi" },
];

export function resolveEntryLang(code: string | undefined): EntryLang {
  if (code === "te" || code === "hi") return code;
  return "en";
}

type Copy = {
  eyebrow: string;
  principle: string;
  sub: string;
  chooseLang: string;
  chooseStart: string;
  actions: Record<EntryActionId, { title: string; hint: string }>;
  tradesTitle: string;
  tradesHint: string;
  trades: Record<OccupationId, string>;
  typeLabel: string;
  typePlaceholder: string;
  optional: string;
  locationLabel: string;
  locationPlaceholder: string;
  locationHint: string;
  emptyHint: string;
  continueNote: string;
  back: string;
  continueBtn: string;
  studentLabel: string;
  studentCta: string;
  voxHelpBtn: string;
  voxHelpTitle: string;
  voxHelpDesc: string;
  voxHelpListen: string;
  voxHelpStop: string;
  voxHelpSlow: string;
  voxHelpNoMic: string;
  voxHelpClose: string;
};

export const ENTRY_COPY: Record<EntryLang, Copy> = {
  en: {
    eyebrow: "Worker-first access",
    principle: "Every skill deserves an opportunity.",
    sub: "Use buttons, text, photos, or voice. Speaking is never required.",
    chooseLang: "Choose language",
    chooseStart: "Choose how to start",
    actions: {
      skill: { title: "I know a skill", hint: "Pick your trade or type what you do" },
      work: { title: "Show my work", hint: "Share past work & build your profile" },
      job: { title: "Find a job", hint: "See jobs that match your hands-on skills" },
      vox: { title: "Talk to VOX", hint: "Speak in your language (optional)" },
    },
    tradesTitle: "Pick your trade or type below",
    tradesHint: "Tap any trade card, or type your work in the box — no microphone needed.",
    trades: {
      mechanic: "Mechanic",
      electrician: "Electrician",
      plumber: "Plumber",
      carpenter: "Carpenter",
      welder: "Welder",
      painter: "Painter",
      driver: "Driver",
      tailor: "Tailor",
    },
    typeLabel: "Or type your skill (no speaking needed)",
    typePlaceholder: "e.g. Two-wheeler repair, house wiring, pipe fitting...",
    optional: "optional",
    locationLabel: "Where do you want to work?",
    locationPlaceholder: "e.g. Vijayawada, Hyderabad, Pune",
    locationHint: "Typed by you only: we don't use your device location. Nearby job search isn't available yet.",
    emptyHint: "Pick a trade above or type your skill to continue.",
    continueNote: "Next you'll open your Worker Hub. This choice isn't saved yet: tell Vox about your trade there to add it to your profile.",
    back: "Back",
    continueBtn: "Continue",
    studentLabel: "College student, fresher, or internship seeker?",
    studentCta: "Use the student resume path",
    voxHelpBtn: "VOX Help",
    voxHelpTitle: "VOX Help — No microphone needed",
    voxHelpDesc: "You can tap buttons, type text, or listen to instructions. Speaking is always optional.",
    voxHelpListen: "Listen",
    voxHelpStop: "Stop",
    voxHelpSlow: "Speak slower",
    voxHelpNoMic: "Everything works by tapping and typing. Choose a language below anytime.",
    voxHelpClose: "Close",
  },
  te: {
    eyebrow: "కార్మికుల కోసం సులభమైన ప్రవేశం",
    principle: "ప్రతి నైపుణ్యానికి అవకాశం ఉండాలి.",
    sub: "బటన్లు, టైపింగ్, ఫోటోలు లేదా వాయిస్ ద్వారా వాడండి. మాట్లాడటం తప్పనిసరి కాదు.",
    chooseLang: "భాషను ఎంచుకోండి",
    chooseStart: "ఎలా మొదలుపెట్టాలో ఎంచుకోండి",
    actions: {
      skill: { title: "నాకు ఒక పని వచ్చు", hint: "మీ పనిని ఎంచుకోండి లేదా టైప్ చేయండి" },
      work: { title: "నా పనిని చూపించండి", hint: "మీ అనుభవాన్ని ప్రొఫైల్‌లో చేర్చండి" },
      job: { title: "ఉద్యోగం వెతకండి", hint: "మీ నైపుణ్యానికి సరిపోయే పనులు చూడండి" },
      vox: { title: "VOX తో మాట్లాడండి", hint: "మీ భాషలో మాట్లాడండి (ఐచ్ఛికం)" },
    },
    tradesTitle: "మీ పనిని ఎంచుకోండి లేదా కింద టైప్ చేయండి",
    tradesHint: "ఏదైనా కార్డు నొక్కండి లేదా బాక్స్‌లో రాయండి — మైక్ అవసరం లేదు.",
    trades: {
      mechanic: "మెకానిక్",
      electrician: "ఎలక్ట్రీషియన్",
      plumber: "ప్లంబర్",
      carpenter: "వడ్రంగి",
      welder: "వెల్డర్",
      painter: "పెయింటర్",
      driver: "డ్రైవర్",
      tailor: "టైలర్",
    },
    typeLabel: "లేదా మీ పనిని టైప్ చేయండి (మాట్లాడాల్సిన అవసరం లేదు)",
    typePlaceholder: "ఉదా: బైక్ రిపేర్, హౌస్ వైరింగ్, పైపు పని...",
    optional: "ఐచ్ఛికం",
    locationLabel: "మీరు ఎక్కడ పని చేయాలనుకుంటున్నారు?",
    locationPlaceholder: "ఉదా: విజయవాడ, హైదరాబాద్, పూణే",
    locationHint: "మీరు టైప్ చేసింది మాత్రమే: మీ పరికర లొకేషన్ వాడము. దగ్గరలోని ఉద్యోగాల వెతుకులాట ఇంకా అందుబాటులో లేదు.",
    emptyHint: "కొనసాగడానికి పైన ఒక పనిని ఎంచుకోండి లేదా మీ నైపుణ్యాన్ని టైప్ చేయండి.",
    continueNote: "తర్వాత మీ వర్కర్ హబ్ తెరుచుకుంటుంది. ఈ ఎంపిక ఇంకా సేవ్ కాలేదు: మీ ప్రొఫైల్‌లో చేర్చడానికి అక్కడ Vox కి మీ పని గురించి చెప్పండి.",
    back: "వెనక్కి",
    continueBtn: "ముందుకు వెళ్ళండి",
    studentLabel: "కాలేజీ విద్యార్థి లేదా ఫ్రెషర్ అయితే?",
    studentCta: "స్టూడెంట్ రెజ్యూమ్ మార్గం వాడండి",
    voxHelpBtn: "VOX సహాయం",
    voxHelpTitle: "VOX సహాయం — మైక్ అవసరం లేదు",
    voxHelpDesc: "మీరు బటన్లు నొక్కి, టైప్ చేసి లేదా విని పూర్తి చేయవచ్చు. మాట్లాడటం ఐచ్ఛికం మాత్రమే.",
    voxHelpListen: "వినండి",
    voxHelpStop: "ఆపండి",
    voxHelpSlow: "నెమ్మదిగా చదవండి",
    voxHelpNoMic: "అన్నీ బటన్లు మరియు టైపింగ్‌తో పనిచేస్తాయి. ఎప్పుడైనా భాష మార్చుకోవచ్చు.",
    voxHelpClose: "మూసివేయండి",
  },
  hi: {
    eyebrow: "कारीगर और हुनरमंद साथियों के लिए",
    principle: "हर हुनर को मौका मिलना चाहिए।",
    sub: "बटन, लिखकर, फोटो या आवाज़ से इस्तेमाल करें। बोलना ज़रूरी नहीं है।",
    chooseLang: "भाषा चुनें",
    chooseStart: "शुरू करने का तरीका चुनें",
    actions: {
      skill: { title: "मुझे काम आता है", hint: "अपना काम चुनें या लिखकर बताएं" },
      work: { title: "मेरा काम दिखाएं", hint: "अपने काम की जानकारी जोड़ें" },
      job: { title: "काम खोजें", hint: "अपने हुनर के हिसाब से नौकरी देखें" },
      vox: { title: "VOX से बात करें", hint: "अपनी भाषा में बोलें (ज़रूरी नहीं)" },
    },
    tradesTitle: "अपना काम चुनें या नीचे लिखें",
    tradesHint: "किसी कार्ड पर टैप करें या बॉक्स में लिखें — माइक की ज़रूरत नहीं।",
    trades: {
      mechanic: "मैकेनिक",
      electrician: "इलेक्ट्रीशियन",
      plumber: "प्लंबर",
      carpenter: "बढ़ई",
      welder: "वेल्डर",
      painter: "पेंटर",
      driver: "ड्राइवर",
      tailor: "दर्ज़ी",
    },
    typeLabel: "या अपना हुनर लिखें (बोलना ज़रूरी नहीं)",
    typePlaceholder: "जैसे: बाइक रिपेयर, घर की वायरिंग, पाइप फिटिंग...",
    optional: "ज़रूरी नहीं",
    locationLabel: "आप कहाँ काम करना चाहते हैं?",
    locationPlaceholder: "जैसे: विजयवाड़ा, हैदराबाद, पुणे",
    locationHint: "सिर्फ़ आपका लिखा हुआ: हम आपके डिवाइस की लोकेशन इस्तेमाल नहीं करते। आस-पास की नौकरियाँ खोजने की सुविधा अभी उपलब्ध नहीं है।",
    emptyHint: "आगे बढ़ने के लिए ऊपर कोई काम चुनें या अपना हुनर लिखें।",
    continueNote: "आगे आपका वर्कर हब खुलेगा। यह चुनाव अभी सेव नहीं हुआ है: इसे प्रोफ़ाइल में जोड़ने के लिए वहाँ Vox को अपने काम के बारे में बताएं।",
    back: "पीछे",
    continueBtn: "आगे बढ़ें",
    studentLabel: "कॉलेज छात्र या फ्रेशर हैं?",
    studentCta: "स्टूडेंट रिज़्यूमे रास्ता चुनें",
    voxHelpBtn: "VOX मदद",
    voxHelpTitle: "VOX मदद — माइक ज़रूरी नहीं",
    voxHelpDesc: "आप बटन दबाकर, लिखकर या सुनकर सब काम कर सकते हैं। बोलना आपकी मर्ज़ी पर है।",
    voxHelpListen: "सुनें",
    voxHelpStop: "रोकें",
    voxHelpSlow: "धीरे बोलें",
    voxHelpNoMic: "सब कुछ टैप और टाइप से चलता है। आप कभी भी भाषा बदल सकते हैं।",
    voxHelpClose: "बंद करें",
  },
};
