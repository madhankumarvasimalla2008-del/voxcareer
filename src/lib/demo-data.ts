import type { Profile } from "./types";

export const LANGUAGES = [
  { code: "en", label: "English", native: "English" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
  { code: "es", label: "Spanish", native: "Español" },
  { code: "fr", label: "French", native: "Français" },
  { code: "ar", label: "Arabic", native: "العربية" },
  { code: "pt", label: "Portuguese", native: "Português" },
  { code: "de", label: "German", native: "Deutsch" },
  { code: "ja", label: "Japanese", native: "日本語" },
] as const;

export const GOALS = [
  { id: "first-job", title: "Land my first job", desc: "Graduates and career starters" },
  { id: "switch", title: "Switch careers", desc: "Move into a new field with transferable skills" },
  { id: "grow", title: "Grow in my field", desc: "Aim for a promotion or senior role" },
  { id: "freelance", title: "Go freelance", desc: "Package skills for independent work" },
  { id: "return", title: "Return to work", desc: "Restart after a career break" },
  { id: "explore", title: "Explore options", desc: "Not sure yet — help me discover" },
] as const;

export const languageLabel = (code: string) => LANGUAGES.find((l) => l.code === code)?.label ?? "English";

/**
 * Scripted interviewer used in demo mode (no ElevenLabs agent configured).
 * Mirrors agent/vox-system-prompt.md: warm welcome, language, one question at a time,
 * the 8 required topics, project follow-ups, and a summary the user confirms.
 */
export const INTERVIEW_QUESTIONS = [
  "Hi, I'm Vox, your career coach at VOXCAREER — I'm really glad you're here. Which language would you like us to talk in?",
  "Perfect. What's your full name?",
  "Nice to meet you. Tell me about your education — any degrees, diplomas or qualifications count.",
  "Now your work experience. Where have you worked, and what was your role?",
  "Tell me about a project you're proud of. What problem were you solving?",
  "What exactly did you contribute, and which tools or technologies did you use?",
  "What challenges did you overcome, and what was the result?",
  "Which skills would you say are your strongest — both technical and people skills?",
  "Any achievements you're proud of? Numbers help, like time saved or people reached.",
  "Do you hold any certifications?",
  "Last topic: what kind of work are you hoping to do next?",
  "Thank you. Here's what I noted: your name, education, work experience, one project in detail, your skills, achievements, certifications and goals. I've only recorded what you told me — anything unclear is flagged for you to check. Is that all correct?",
];

/** Simulated user answers for demo mode when the browser has no speech recognition. */
export const DEMO_ANSWERS = [
  "English is great, thank you.",
  "My name is Aisha Rahman.",
  "I studied Computer Science at the University of Hyderabad and focused on human-computer interaction.",
  "I'm a frontend developer at Brightpath Labs, and before that I interned in UX research at Kisan Connect.",
  "I built Saathi, because farmers near my village couldn't check crop prices without reading English.",
  "I designed and built the whole voice interface in Telugu using React and the Web Speech API.",
  "Speech recognition struggled with rural accents, so we tested with forty farmers. Now over two thousand people use it every month.",
  "React, TypeScript and accessibility, and I'm good at explaining technical ideas simply.",
  "I won the Smart India Hackathon in 2023, and my checkout redesign cut drop-off by eighteen percent.",
  "Yes, the Google UX Design certificate.",
  "I'd love a role building voice and accessibility features as a frontend engineer.",
  "Yes, that's all correct.",
];

export const CLOSING_LINE = "Thank you for sharing your story with me. Your profile is ready for review.";

/** Built-in sample profile. Only ever shown as labelled demo data, never as an extraction result. */
export const DEMO_PROFILE: Profile = {
  source: "demo",
  personal: {
    name: "Aisha Rahman",
    headline: "Frontend Engineer · Accessibility & Voice Interfaces",
    email: "aisha.rahman@example.com",
    phone: "+91 98480 12345",
    location: "Hyderabad, India",
    summary:
      "Product-minded frontend engineer who builds inclusive, voice-first interfaces. Shipped a checkout redesign that cut drop-off by 18% and built a Telugu voice assistant used by 2,000+ farmers.",
    confirmed: true,
  },
  education: [
    {
      id: "edu1",
      school: "University of Hyderabad",
      degree: "B.Tech, Computer Science",
      period: "2018 — 2022",
      detail: "Focus on human-computer interaction · CGPA 8.6/10",
      confirmed: true,
    },
  ],
  experience: [
    {
      id: "exp1",
      role: "Frontend Developer",
      company: "Brightpath Labs",
      period: "2022 — Present",
      bullets: [
        "Rebuilt the checkout flow in React and TypeScript, reducing drop-off by 18%.",
        "Led an accessibility audit and raised the Lighthouse a11y score from 71 to 98.",
        "Mentored two junior developers through weekly pairing sessions.",
      ],
      confirmed: true,
    },
    {
      id: "exp2",
      role: "UX Research Intern",
      company: "Kisan Connect",
      period: "Summer 2021",
      bullets: ["Ran 24 field interviews with farmers to shape a low-literacy mobile app."],
      confirmed: false,
    },
  ],
  projects: [
    {
      id: "pr1",
      name: "Saathi — Telugu voice assistant",
      description: "Voice assistant that helps farmers check live crop prices in Telugu. 2,000+ monthly users.",
      tech: "React, Web Speech API, Node.js",
      confirmed: true,
    },
    {
      id: "pr2",
      name: "OpenForms",
      description: "Accessible form builder with screen-reader-first validation messages.",
      tech: "Next.js, Radix, Postgres",
      confirmed: false,
    },
  ],
  skills: [
    { id: "s1", name: "React", level: 5, confirmed: true },
    { id: "s2", name: "TypeScript", level: 4, confirmed: true },
    { id: "s3", name: "Accessibility (WCAG)", level: 4, confirmed: true },
    { id: "s4", name: "User Research", level: 4, confirmed: true },
    { id: "s5", name: "Node.js", level: 3, confirmed: false },
    { id: "s6", name: "Figma", level: 3, confirmed: false },
    { id: "s7", name: "Technical Writing", level: 4, kind: "soft", confirmed: true },
  ],
  achievements: [
    { id: "a1", title: "Winner, Smart India Hackathon 2023", detail: "Built a multilingual grievance portal in 36 hours.", confirmed: true },
  ],
  certifications: [{ id: "c1", name: "Google UX Design Certificate", issuer: "Coursera", year: "2022", confirmed: false }],
  interests: [{ id: "i1", title: "Voice and accessibility features as a frontend engineer", confirmed: true }],
};
