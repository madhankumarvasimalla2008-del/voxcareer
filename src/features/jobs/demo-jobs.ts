import type { JobListing } from "./types";

/**
 * FICTIONAL demo listings. Not real vacancies, not real employers, never verified.
 * Replace with a verified job source before showing these to real workers.
 */
const demo = (j: Omit<JobListing, "verified_employer" | "demo_listing" | "source">): JobListing =>
  ({ ...j, verified_employer: false, demo_listing: true, source: "seed" });

export const DEMO_JOBS: JobListing[] = [
  demo({
    id: "demo-electrician-1", title: "House Electrician", employer: "Brightline Electricals (fictional)", category: "Electrician",
    location: "Hyderabad", salary_min: 18000, salary_max: 24000, salary_period: "month", employment_type: "full_time",
    description: "Fix and install wiring, switches and fans in homes and small shops.",
    required_skills: ["House wiring", "Safety", "Fault finding"], experience_required: 1,
    responsibilities: ["Install new wiring and switch boards", "Find and repair faults", "Follow safety rules on every job"],
    working_hours: "9 am – 6 pm, Monday to Saturday", application_requirements: ["ID proof", "ITI certificate if you have one"],
  }),
  demo({
    id: "demo-plumber-1", title: "Plumber", employer: "FlowFix Services (fictional)", category: "Plumber",
    location: "Bengaluru", salary_min: 700, salary_max: 900, salary_period: "day", employment_type: "contract",
    description: "Repair taps, pipes and bathroom fittings for apartment buildings.",
    required_skills: ["Pipe fitting", "Leak repair"], experience_required: 2,
    responsibilities: ["Repair leaks", "Fit new taps and pipes", "Keep tools clean and ready"],
    working_hours: "Daily shifts, 8 hours", application_requirements: ["ID proof"],
  }),
  demo({
    id: "demo-construction-1", title: "Construction Helper", employer: "Sunrise Builders (fictional)", category: "Construction worker",
    location: "Hyderabad", salary_min: 600, salary_max: 750, salary_period: "day", employment_type: "contract",
    description: "Help the site team carry materials, mix cement and keep the site safe.",
    required_skills: ["Physical work", "Safety"], experience_required: 0,
    responsibilities: ["Carry and stack materials", "Mix cement", "Wear safety gear at all times"],
    working_hours: "8 am – 5 pm", application_requirements: ["ID proof"],
  }),
  demo({
    id: "demo-painter-1", title: "Wall Painter", employer: "ColourNest Interiors (fictional)", category: "Painter",
    location: "Chennai", salary_min: 15000, salary_max: 20000, salary_period: "month", employment_type: "full_time",
    description: "Paint walls and ceilings in new and old homes.",
    required_skills: ["Wall painting", "Surface preparation"], experience_required: 1,
    working_hours: "9 am – 6 pm", application_requirements: ["ID proof"],
  }),
  demo({
    id: "demo-driver-1", title: "Delivery Van Driver", employer: "QuickRoute Logistics (fictional)", category: "Driver",
    location: "Hyderabad", salary_min: 20000, salary_max: 26000, salary_period: "month", employment_type: "full_time",
    description: "Drive a small van to deliver parcels to shops across the city.",
    required_skills: ["Driving", "Route planning"], experience_required: 2,
    responsibilities: ["Load and deliver parcels", "Keep the van clean", "Collect delivery signatures"],
    working_hours: "7 am – 4 pm", application_requirements: ["Valid driving licence", "ID proof"],
  }),
  demo({
    id: "demo-delivery-1", title: "Bike Delivery Partner", employer: "Tiffin Express (fictional)", category: "Delivery worker",
    location: "Bengaluru", salary_min: 90, salary_max: 120, salary_period: "hour", employment_type: "part_time",
    description: "Deliver food orders on your own bike. Choose your own hours.",
    required_skills: ["Two-wheeler riding", "Smartphone use"], experience_required: 0,
    working_hours: "Flexible, minimum 4 hours a day", application_requirements: ["Two-wheeler licence", "Own bike"],
  }),
  demo({
    id: "demo-security-1", title: "Security Guard (Night)", employer: "SafeWatch Security (fictional)", category: "Security guard",
    location: "Chennai", salary_min: 14000, salary_max: 17000, salary_period: "month", employment_type: "full_time",
    description: "Guard an office building at night and keep the visitor register.",
    required_skills: ["Alertness", "Visitor register"], experience_required: 0,
    working_hours: "8 pm – 8 am, 6 nights a week", application_requirements: ["ID proof", "Police verification"],
  }),
  demo({
    id: "demo-tailor-1", title: "Tailor", employer: "StitchRight Garments (fictional)", category: "Tailor",
    location: "Hyderabad", salary_min: 12000, salary_max: 16000, salary_period: "month", employment_type: "full_time",
    description: "Stitch and alter shirts, kurtas and blouses in a small workshop.",
    required_skills: ["Stitching", "Measurement", "Sewing machine"], experience_required: 1,
    working_hours: "10 am – 7 pm", application_requirements: ["ID proof"],
  }),
  demo({
    id: "demo-farm-1", title: "Farm Worker (Harvest Season)", employer: "GreenAcre Farms (fictional)", category: "Farm worker",
    location: "Warangal", salary_min: 500, salary_max: 650, salary_period: "day", employment_type: "contract",
    description: "Help harvest and pack vegetables for three months.",
    required_skills: ["Harvesting", "Physical work"], experience_required: 0,
    working_hours: "6 am – 2 pm", application_requirements: ["ID proof"],
  }),
  demo({
    id: "demo-operator-1", title: "Computer Operator", employer: "Civic Records Office (fictional)", category: "Computer operator",
    location: "Hyderabad", salary_min: 16000, salary_max: 20000, salary_period: "month", employment_type: "full_time",
    description: "Type forms and records into the computer and print documents.",
    required_skills: ["Typing", "MS Excel", "Data entry"], experience_required: 0,
    working_hours: "10 am – 6 pm", application_requirements: ["ID proof", "10th pass certificate"],
  }),
  demo({
    id: "demo-it-1", title: "Junior Web Developer", employer: "Kite Software (fictional)", category: "Entry-level IT",
    location: "Remote", salary_min: 25000, salary_max: 35000, salary_period: "month", employment_type: "full_time",
    description: "Build and fix web pages with a small, friendly team.",
    required_skills: ["React", "TypeScript", "HTML"], experience_required: 0,
    responsibilities: ["Build web pages from designs", "Fix bugs", "Learn from code reviews"],
    working_hours: "Flexible", application_requirements: ["Resume", "Portfolio or GitHub link"],
  }),
  demo({
    id: "demo-it-2", title: "IT Support Assistant", employer: "HelpDesk Hub (fictional)", category: "Entry-level IT",
    location: "Bengaluru", salary_min: 18000, salary_max: 24000, salary_period: "month", employment_type: "part_time",
    description: "Help office staff with computer, printer and Wi-Fi problems.",
    required_skills: ["Computer basics", "Troubleshooting", "Communication"], experience_required: 0,
    working_hours: "Afternoons, 4 hours", application_requirements: ["ID proof"],
  }),
];
