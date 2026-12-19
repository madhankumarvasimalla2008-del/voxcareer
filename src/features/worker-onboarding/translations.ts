// Plain, natural English, Telugu, and Hindi copy for Phase 2 guided worker onboarding.
import type { EntryLang } from "@/features/worker-entry/translations";
import type { ExperienceBand, TravelPref, WorkType } from "./model";

export type StepCopy = {
  title: string;
  hint: string;
  placeholder?: string;
  optional?: boolean;
};

type OnboardingCopy = {
  eyebrow: string;
  stepOf: (cur: number, total: number) => string;
  back: string;
  next: string;
  skip: string;
  saveExit: string;
  savedToast: string;
  listen: string;
  stopListen: string;
  slower: string;
  speak: string;
  listening: string;
  micUnavailable: string;
  addBtn: string;
  typeOrSpeak: string;
  steps: {
    occupation: StepCopy;
    skills: StepCopy;
    experience: StepCopy;
    tasks: StepCopy;
    tools: StepCopy;
    previousWork: StepCopy;
    photos: StepCopy;
    location: StepCopy;
    travel: StepCopy;
    workTypes: StepCopy;
    languages: StepCopy;
    certs: StepCopy;
  };
  experienceLabels: Record<ExperienceBand, string>;
  travelLabels: Record<TravelPref, { title: string; desc: string }>;
  workTypeLabels: Record<WorkType, string>;
  prevWorkChips: string[];
  photoPrivacy: string;
  photoConsent: string;
  photoAdd: string;
  photoRemove: string;
  photoNotProof: string;
  nameLabel: string;
  namePlaceholder: string;
  reviewTitle: string;
  reviewDesc: string;
  edit: string;
  generateBtn: string;
  generating: string;
  generatedAiNote: string;
  generatedLocalNote: string;
  selfReportedBadge: string;
  notVerifiedBadge: string;
  confirmCheckbox: string;
  confirmSaveBtn: string;
  demoWarning: string;
  studentLink: string;
};

export const ONBOARDING_COPY: Record<EntryLang, OnboardingCopy> = {
  en: {
    eyebrow: "Guided worker setup",
    stepOf: (c, t) => `Step ${c} of ${t}`,
    back: "Back",
    next: "Continue",
    skip: "Skip for now",
    saveExit: "Save & finish later",
    savedToast: "Your progress is saved. You can continue anytime.",
    listen: "Listen",
    stopListen: "Stop",
    slower: "Slower",
    speak: "Speak (optional)",
    listening: "Listening… tap to stop",
    micUnavailable: "Voice typing isn't available in this browser. You can tap or type instead.",
    addBtn: "Add",
    typeOrSpeak: "Or type here (no speaking needed)",
    steps: {
      occupation: {
        title: "What kind of work do you do?",
        hint: "Pick a trade below, or type or speak your work. You can change this later.",
        placeholder: "e.g. Bike mechanic, AC repair, tile fitter",
      },
      skills: {
        title: "Which skills do you know?",
        hint: "Tap the ones you can do, or add your own. These start as self-reported.",
        placeholder: "e.g. Engine tuning, inverter wiring",
      },
      experience: {
        title: "How long have you been doing this work?",
        hint: "Count all hands-on work — workshop, shop, site, or independent.",
      },
      tasks: {
        title: "What practical tasks can you do on your own?",
        hint: "Pick tasks you have done before, or type/speak them.",
        placeholder: "e.g. Full bike service, bathroom leak fix",
      },
      tools: {
        title: "Which tools or machines do you know how to use?",
        hint: "Tap any tools you have used at work.",
        placeholder: "e.g. Multimeter, welding rod, drill",
      },
      previousWork: {
        title: "Where have you worked before?",
        hint: "Workshop name, contractor, self-employed, or area — skip if you prefer.",
        placeholder: "e.g. Sri Sai Bike Garage, 3 years",
        optional: true,
      },
      photos: {
        title: "Want to add photos of your work? (Optional)",
        hint: "Up to 3 photos (JPG, PNG, WebP, max 5 MB each). You can skip this completely.",
        optional: true,
      },
      location: {
        title: "Where do you want to work?",
        hint: "Tap a city or type your town / area.",
        placeholder: "e.g. Kukatpally, Hyderabad",
      },
      travel: {
        title: "How far can you travel for work?",
        hint: "Choose what is comfortable for your daily routine.",
      },
      workTypes: {
        title: "What type of work do you want?",
        hint: "You can pick more than one option.",
      },
      languages: {
        title: "Which languages can you speak or understand?",
        hint: "Pick every language you are comfortable using at work.",
      },
      certs: {
        title: "Any certificates or training? (Optional)",
        hint: "Skip if none — hands-on skill matters. Never add anything you don't hold.",
        placeholder: "e.g. ITI Electrician (2021), safety course",
        optional: true,
      },
    },
    experienceLabels: {
      "0-1": "Less than 1 year",
      "1-3": "1 to 3 years",
      "3-5": "3 to 5 years",
      "5-10": "5 to 10 years",
      "10+": "More than 10 years",
    },
    travelLabels: {
      nearby: { title: "Nearby only", desc: "Close to my home (under 5 km)" },
      city: { title: "Across my city", desc: "Daily bus, metro, or bike commute" },
      district: { title: "Nearby towns", desc: "Within my district or state" },
      relocate: { title: "Open to moving", desc: "Can relocate for a good job" },
    },
    workTypeLabels: {
      full_time: "Full-time job",
      part_time: "Part-time work",
      daily_wage: "Daily wage",
      contract: "Contract / project",
      self_employed: "Self-employed / freelance",
    },
    prevWorkChips: ["Local workshop / shop", "Contractor / site work", "Self-employed", "Factory / company", "Family business"],
    photoPrivacy: "Photos stay only in your session/account preview and are never shared without your permission.",
    photoConsent: "I confirm these are my own work photos and I want to attach them as optional samples.",
    photoAdd: "Choose photo",
    photoRemove: "Remove photo",
    photoNotProof: "Photos are self-reported work samples, not proof of qualification.",
    nameLabel: "Your name (optional until applying for a job)",
    namePlaceholder: "e.g. Ramesh Kumar",
    reviewTitle: "Check your answers & confirm your profile",
    reviewDesc: "Edit anything below. Your profile will only be saved after you check the box and confirm.",
    edit: "Edit",
    generateBtn: "Build profile preview",
    generating: "Building your profile…",
    generatedAiNote: "Structured from your own answers using AI (still needs your confirmation). Nothing was invented.",
    generatedLocalNote: "Structured directly from your exact answers (AI unavailable right now). Nothing was invented.",
    selfReportedBadge: "Self-reported",
    notVerifiedBadge: "Not yet verified credential",
    confirmCheckbox: "I have checked all details above. They are my own self-reported facts — save them to my profile.",
    confirmSaveBtn: "Confirm & save profile",
    demoWarning: "DEMO mode: saved only in this browser, not a real employment record or employer-verified account.",
    studentLink: "Student or fresher? Use the student resume path",
  },
  te: {
    eyebrow: "కార్మికుడి ప్రొఫైల్ గైడ్",
    stepOf: (c, t) => `అడుగు ${c} / ${t}`,
    back: "వెనక్కి",
    next: "ముందుకు",
    skip: "ఇప్పుడు దాటవేయండి",
    saveExit: "సేవ్ చేసి తర్వాత పూర్తి చేయండి",
    savedToast: "మీ వివరాలు సేవ్ అయ్యాయి. ఎప్పుడైనా కొనసాగవచ్చు.",
    listen: "వినండి",
    stopListen: "ఆపండి",
    slower: "నెమ్మదిగా",
    speak: "మాట్లాడండి (ఐచ్ఛికం)",
    listening: "వింటున్నాం… ఆపడానికి నొక్కండి",
    micUnavailable: "ఈ బ్రౌజర్‌లో వాయిస్ టైపింగ్ అందుబాటులో లేదు. మీరు ట్యాప్ లేదా టైప్ చేయవచ్చు.",
    addBtn: "చేర్చండి",
    typeOrSpeak: "లేదా ఇక్కడ టైప్ చేయండి (మాట్లాడాల్సిన అవసరం లేదు)",
    steps: {
      occupation: {
        title: "మీరు ఏ పని చేస్తారు?",
        hint: "కింద ఒక పనిని ఎంచుకోండి, లేదా టైప్ చేయండి / మాట్లాడండి.",
        placeholder: "ఉదా: బైక్ మెకానిక్, AC రిపేర్, టైల్ పని",
      },
      skills: {
        title: "మీకు ఏ నైపుణ్యాలు వచ్చు?",
        hint: "మీకు వచ్చిన వాటిని నొక్కండి లేదా మీరే చేర్చండి.",
        placeholder: "ఉదా: ఇంజిన్ రిపేర్, ఇన్వర్టర్ వైరింగ్",
      },
      experience: {
        title: "ఈ పనిని ఎన్ని ఏళ్లుగా చేస్తున్నారు?",
        hint: "వర్క్‌షాప్, షాప్, సైట్ లేదా సొంత పని — మొత్తం అనుభవం చెప్పండి.",
      },
      tasks: {
        title: "మీరు స్వయంగా చేయగల పనులు ఏవి?",
        hint: "మీరు ఇప్పటికే చేసిన పనులను ఎంచుకోండి లేదా రాయండి.",
        placeholder: "ఉదా: ఫుల్ బైక్ సర్వీస్, బాత్రూమ్ లీక్ రిపేర్",
      },
      tools: {
        title: "మీకు ఏ పనిముట్లు లేదా మెషీన్లు వాడటం వచ్చు?",
        hint: "పనిలో మీరు వాడే పరికరాలను ఎంచుకోండి.",
        placeholder: "ఉదా: మల్టీమీటర్, వెల్డింగ్ రాడ్, డ్రిల్",
      },
      previousWork: {
        title: "ఇంతకు ముందు ఎక్కడ పనిచేశారు?",
        hint: "షాప్ పేరు, కాంట్రాక్టర్, సొంత పని — లేదంటే దాటవేయవచ్చు.",
        placeholder: "ఉదా: శ్రీ సాయి బైక్ గ్యారేజ్, 3 ఏళ్లు",
        optional: true,
      },
      photos: {
        title: "మీ పని ఫోటోలు చేర్చాలా? (ఐచ్ఛికం)",
        hint: "గరిష్టంగా 3 ఫోటోలు (JPG, PNG, WebP, ఒక్కోటి 5 MB లోపు). దాటవేయవచ్చు.",
        optional: true,
      },
      location: {
        title: "మీరు ఎక్కడ పని చేయాలనుకుంటున్నారు?",
        hint: "నగరాన్ని ఎంచుకోండి లేదా మీ ఊరు / ఏరియా రాయండి.",
        placeholder: "ఉదా: కూకట్‌పల్లి, హైదరాబాద్",
      },
      travel: {
        title: "పని కోసం ఎంత దూరం వెళ్లగలరు?",
        hint: "మీ రోజువారీ ప్రయాణానికి అనుకూలమైనది ఎంచుకోండి.",
      },
      workTypes: {
        title: "మీకు ఎలాంటి పని కావాలి?",
        hint: "ఒకటి కంటే ఎక్కువ ఎంచుకోవచ్చు.",
      },
      languages: {
        title: "మీరు ఏ భాషలు మాట్లాడగలరు / అర్థం చేసుకోగలరు?",
        hint: "పనిలో వాడగల ప్రతి భాషను ఎంచుకోండి.",
      },
      certs: {
        title: "ఏవైనా సర్టిఫికేట్లు లేదా శిక్షణ ఉందా? (ఐచ్ఛికం)",
        hint: "లేకపోతే దాటవేయండి — మీ చేతి నైపుణ్యమే ముఖ్యం.",
        placeholder: "ఉదా: ITI ఎలక్ట్రీషియన్ (2021)",
        optional: true,
      },
    },
    experienceLabels: {
      "0-1": "1 ఏడాది కంటే తక్కువ",
      "1-3": "1 నుండి 3 ఏళ్లు",
      "3-5": "3 నుండి 5 ఏళ్లు",
      "5-10": "5 నుండి 10 ఏళ్లు",
      "10+": "10 ఏళ్లకు పైగా",
    },
    travelLabels: {
      nearby: { title: "దగ్గర్లోనే", desc: "ఇంటికి 5 కి.మీ లోపు" },
      city: { title: "నా నగరంలో ఎక్కడైనా", desc: "రోజువారీ ప్రయాణం చేయగలను" },
      district: { title: "దగ్గరి పట్టణాలు", desc: "జిల్లా / రాష్ట్రంలో" },
      relocate: { title: "వేరే ఊరికి వెళ్లగలను", desc: "మంచి పని కోసం మారగలను" },
    },
    workTypeLabels: {
      full_time: "ఫుల్-టైమ్ ఉద్యోగం",
      part_time: "పార్ట్-టైమ్ పని",
      daily_wage: "రోజువారీ కూలీ",
      contract: "కాంట్రాక్ట్ / ప్రాజెక్ట్",
      self_employed: "స్వయం ఉపాధి",
    },
    prevWorkChips: ["స్థానిక వర్క్‌షాప్ / షాప్", "కాంట్రాక్టర్ / సైట్ పని", "సొంత పని", "ఫ్యాక్టరీ / కంపెనీ", "కుటుంబ వ్యాపారం"],
    photoPrivacy: "ఫోటోలు మీ సెషన్/అకౌంట్‌లో మాత్రమే ఉంటాయి; మీ అనుమతి లేకుండా ఎవరికీ పంపబడవు.",
    photoConsent: "ఇవి నా స్వంత పని ఫోటోలు, వీటిని ఐచ్ఛిక నమూనాలుగా జత చేయాలని అంగీకరిస్తున్నాను.",
    photoAdd: "ఫోటో ఎంచుకోండి",
    photoRemove: "ఫోటో తొలగించండి",
    photoNotProof: "ఫోటోలు పని నమూనాలు మాత్రమే; అధికారిక సర్టిఫికేట్ కాదు.",
    nameLabel: "మీ పేరు (ఉద్యోగానికి దరఖాస్తు చేసే వరకు ఐచ్ఛికం)",
    namePlaceholder: "ఉదా: రమేష్ కుమార్",
    reviewTitle: "మీ వివరాలను చూసి నిర్ధారించండి",
    reviewDesc: "మార్చాల్సినవి కింద ఎడిట్ చేయండి. మీరు అంగీకరించి నిర్ధారించిన తర్వాతే సేవ్ అవుతాయి.",
    edit: "మార్చండి",
    generateBtn: "ప్రొఫైల్ ప్రివ్యూ తయారు చేయండి",
    generating: "ప్రొఫైల్ తయారవుతోంది…",
    generatedAiNote: "మీ జవాబుల నుండే AI తో అమర్చబడింది (మీ నిర్ధారణ అవసరం). ఏదీ కల్పించలేదు.",
    generatedLocalNote: "మీ జవాబుల నుండే నేరుగా తయారు చేయబడింది (ఇప్పుడు AI అందుబాటులో లేదు).",
    selfReportedBadge: "స్వయంగా తెలిపినవి",
    notVerifiedBadge: "ఇంకా ధృవీకరించబడలేదు",
    confirmCheckbox: "పైన ఉన్న వివరాలన్నీ చూశాను. ఇవి నా స్వంత సమాచారం — నా ప్రొఫైల్‌లో సేవ్ చేయండి.",
    confirmSaveBtn: "నిర్ధారించి ప్రొఫైల్ సేవ్ చేయండి",
    demoWarning: "DEMO మోడ్: ఈ బ్రౌజర్‌లో మాత్రమే సేవ్ అవుతుంది; నిజమైన ఉద్యోగ రికార్డు కాదు.",
    studentLink: "విద్యార్థి లేదా ఫ్రెషర్? స్టూడెంట్ రెజ్యూమ్ మార్గం వాడండి",
  },
  hi: {
    eyebrow: "कारीगर प्रोफ़ाइल गाइड",
    stepOf: (c, t) => `कदम ${c} / ${t}`,
    back: "पीछे",
    next: "आगे बढ़ें",
    skip: "अभी छोड़ें",
    saveExit: "सेव करें और बाद में पूरा करें",
    savedToast: "आपकी जानकारी सेव हो गई। कभी भी आगे बढ़ सकते हैं।",
    listen: "सुनें",
    stopListen: "रोकें",
    slower: "धीरे",
    speak: "बोलें (ज़रूरी नहीं)",
    listening: "सुन रहे हैं… रोकने के लिए टैप करें",
    micUnavailable: "इस ब्राउज़र में वॉइस टाइपिंग नहीं है। आप टैप या टाइप कर सकते हैं।",
    addBtn: "जोड़ें",
    typeOrSpeak: "या यहां लिखें (बोलना ज़रूरी नहीं)",
    steps: {
      occupation: {
        title: "आप कौन-सा काम करते हैं?",
        hint: "नीचे से काम चुनें, या लिखकर / बोलकर बताएं।",
        placeholder: "जैसे: बाइक मैकेनिक, AC रिपेयर, टाइल फिटिंग",
      },
      skills: {
        title: "आपको कौन-से हुनर आते हैं?",
        hint: "जो काम आता है उसे टैप करें या खुद लिखें।",
        placeholder: "जैसे: इंजन रिपेयर, इन्वर्टर वायरिंग",
      },
      experience: {
        title: "यह काम कितने साल से कर रहे हैं?",
        hint: "वर्कशॉप, दुकान, साइट या खुद का काम — कुल अनुभव बताएं।",
      },
      tasks: {
        title: "आप खुद से कौन-से काम कर लेते हैं?",
        hint: "जो काम पहले किए हैं उन्हें चुनें या लिखें।",
        placeholder: "जैसे: फुल बाइक सर्विस, नल लीकेज ठीक करना",
      },
      tools: {
        title: "कौन-से औज़ार या मशीनें चला लेते हैं?",
        hint: "काम में इस्तेमाल होने वाले औज़ार चुनें।",
        placeholder: "जैसे: मल्टीमीटर, वेल्डिंग रॉड, ड्रिल",
      },
      previousWork: {
        title: "पहले कहां काम किया है?",
        hint: "दुकान, ठेकेदार, खुद का काम — चाहें तो छोड़ सकते हैं।",
        placeholder: "जैसे: श्री साईं बाइक गैराज, 3 साल",
        optional: true,
      },
      photos: {
        title: "अपने काम की फोटो जोड़ना चाहते हैं? (ज़रूरी नहीं)",
        hint: "अधिकतम 3 फोटो (JPG, PNG, WebP, 5 MB तक)। आप इसे छोड़ भी सकते हैं।",
        optional: true,
      },
      location: {
        title: "आप कहां काम करना चाहते हैं?",
        hint: "शहर चुनें या अपने इलाके का नाम लिखें।",
        placeholder: "जैसे: कुकटपल्ली, हैदराबाद",
      },
      travel: {
        title: "काम के लिए कितनी दूर जा सकते हैं?",
        hint: "रोज़ आने-जाने के लिए जो सही लगे उसे चुनें।",
      },
      workTypes: {
        title: "कैसा काम चाहिए?",
        hint: "एक से ज़्यादा विकल्प चुन सकते हैं।",
      },
      languages: {
        title: "आप कौन-सी भाषाएं बोल या समझ सकते हैं?",
        hint: "काम में सहज सभी भाषाएं चुनें।",
      },
      certs: {
        title: "कोई सर्टिफिकेट या ट्रेनिंग है? (ज़रूरी नहीं)",
        hint: "न हो तो छोड़ दें — आपके हाथ का हुनर ही सबसे अहम है।",
        placeholder: "जैसे: ITI इलेक्ट्रीशियन (2021)",
        optional: true,
      },
    },
    experienceLabels: {
      "0-1": "1 साल से कम",
      "1-3": "1 से 3 साल",
      "3-5": "3 से 5 साल",
      "5-10": "5 से 10 साल",
      "10+": "10 साल से ज़्यादा",
    },
    travelLabels: {
      nearby: { title: "आस-पास ही", desc: "घर से 5 कि.मी. के अंदर" },
      city: { title: "मेरे शहर में कहीं भी", desc: "रोज़ बस/मेट्रो/बाइक से" },
      district: { title: "नज़दीकी शहर", desc: "ज़िले या राज्य में" },
      relocate: { title: "दूसरी जगह जा सकता/सकती हूँ", desc: "अच्छे काम के लिए शिफ्ट हो सकते हैं" },
    },
    workTypeLabels: {
      full_time: "फुल-टाइम नौकरी",
      part_time: "पार्ट-टाइम काम",
      daily_wage: "दिहाड़ी / रोज़ाना काम",
      contract: "कॉन्ट्रैक्ट / प्रोजेक्ट",
      self_employed: "खुद का काम / फ्रीलांस",
    },
    prevWorkChips: ["लोकल वर्कशॉप / दुकान", "ठेकेदार / साइट काम", "खुद का काम", "फैक्ट्री / कंपनी", "परिवार का काम"],
    photoPrivacy: "फोटो केवल आपके सेशन/अकाउंट में रहेंगी और आपकी अनुमति के बिना किसी को नहीं भेजी जाएंगी।",
    photoConsent: "मैं पुष्टि करता/करती हूँ कि ये मेरे काम की फोटो हैं और इन्हें वैकल्पिक नमूने के तौर पर जोड़ना चाहता/चाहती हूँ।",
    photoAdd: "फोटो चुनें",
    photoRemove: "फोटो हटाएं",
    photoNotProof: "फोटो केवल काम का नमूना हैं, किसी योग्यता का प्रमाण नहीं।",
    nameLabel: "आपका नाम (आवेदन करने तक ज़रूरी नहीं)",
    namePlaceholder: "जैसे: रमेश कुमार",
    reviewTitle: "अपनी जानकारी जांचें और पुष्टि करें",
    reviewDesc: "कुछ बदलना हो तो एडिट करें। बॉक्स टिक करके पुष्टि करने पर ही प्रोफ़ाइल सेव होगी।",
    edit: "बदलें",
    generateBtn: "प्रोफ़ाइल प्रीव्यू बनाएं",
    generating: "प्रोफ़ाइल बन रही है…",
    generatedAiNote: "आपके जवाबों से AI द्वारा तैयार (आपकी पुष्टि बाकी)। कुछ भी मन से नहीं जोड़ा गया।",
    generatedLocalNote: "आपके जवाबों से सीधे तैयार (अभी AI उपलब्ध नहीं है)। कुछ भी मन से नहीं जोड़ा गया।",
    selfReportedBadge: "स्वयं बताया गया",
    notVerifiedBadge: "अभी सत्यापित नहीं",
    confirmCheckbox: "मैंने सभी जानकारी देख ली है। यह मेरी अपनी दी हुई जानकारी है — इसे प्रोफ़ाइल में सेव करें।",
    confirmSaveBtn: "पुष्टि करें और सेव करें",
    demoWarning: "DEMO मोड: केवल इस ब्राउज़र में सेव होगा; यह वास्तविक रोज़गार रिकॉर्ड नहीं है।",
    studentLink: "छात्र या फ्रेशर हैं? स्टूडेंट रिज़्यूमे रास्ता चुनें",
  },
};
