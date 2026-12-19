"use client";

import { useEffect, useState } from "react";
import {
  Briefcase,
  Building2,
  Check,
  Clock,
  FlaskConical,
  IndianRupee,
  MapPin,
  Plus,
  RotateCcw,
  ShieldAlert,
  Star,
  UserRound,
  Wallet,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCareer } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  createDemoMarketplaceState,
  DEMO_COMPANY_OWNER,
  DEMO_WORKER_ID,
  MARKETPLACE_DEMO_KEY,
  recordDemoPayment,
  transitionDemoDaily,
  transitionDemoMonthly,
  type DemoMarketplaceState,
} from "./demo-data";
import { matchWorkerToRequest, matchWorkerToVacancy } from "./matching";
import { LiveMarketplace } from "./live-marketplace";
import {
  canViewContact,
  type MonthlyVacancy,
  type PaymentStatus,
  type ServiceRequest,
} from "./types";

type RoleTab = "worker" | "company";
type SubTab = "daily" | "monthly" | "payments" | "profile";

const PAY_BADGE: Record<PaymentStatus, string> = {
  UNPAID: "border-border bg-secondary text-muted-foreground",
  PARTIALLY_PAID: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  PAID: "border-success/40 bg-success/10 text-success-ink",
  DISPUTED: "border-destructive/40 bg-destructive/10 text-destructive",
};

function readDemoState(): DemoMarketplaceState {
  try {
    const raw = localStorage.getItem(MARKETPLACE_DEMO_KEY);
    if (raw) return JSON.parse(raw) as DemoMarketplaceState;
  } catch { /* fallback below */ }
  return createDemoMarketplaceState();
}

export function MarketplaceView() {
  const { hydrated, isGuest, account } = useCareer();
  if (!hydrated) return <PageSkeleton />;
  if (account && !isGuest) return <LiveMarketplace userId={account.id} />;
  return <GuestMarketplaceView />;
}

function GuestMarketplaceView() {
  const [roleTab, setRoleTab] = useState<RoleTab>("worker");
  const [subTab, setSubTab] = useState<SubTab>("daily");
  const [demo, setDemo] = useState<DemoMarketplaceState>(() => createDemoMarketplaceState());
  const [loaded, setLoaded] = useState(false);

  // Explicit consent checkboxes (never share private info silently)
  const [interestConsent, setInterestConsent] = useState<Record<string, boolean>>({});
  const [shareContactMap, setShareContactMap] = useState<Record<string, boolean>>({});
  const [applyConsent, setApplyConsent] = useState<Record<string, boolean>>({});

  // Daily request creation form (Company)
  const [reqTitle, setReqTitle] = useState("");
  const [reqTrade, setReqTrade] = useState("Electrician");
  const [reqSkills, setReqSkills] = useState("House wiring, Fault finding");
  const [reqLocation, setReqLocation] = useState("Hyderabad");
  const [reqBudget, setReqBudget] = useState("1000");
  const [reqDuration, setReqDuration] = useState("1 day");
  const [reqUrgency, setReqUrgency] = useState<"low" | "normal" | "urgent">("normal");
  const [reqDesc, setReqDesc] = useState("");

  // Monthly vacancy creation form (Company)
  const [vacTitle, setVacTitle] = useState("");
  const [vacTrade, setVacTrade] = useState("Electrician");
  const [vacSkills, setVacSkills] = useState("House wiring, Inverter setup");
  const [vacLocation, setVacLocation] = useState("Hyderabad");
  const [vacMin, setVacMin] = useState("18000");
  const [vacMax, setVacMax] = useState("24000");
  const [vacMonths, setVacMonths] = useState("12");
  const [vacHours, setVacHours] = useState("9 AM – 6 PM");
  const [vacDays, setVacDays] = useState("Mon–Sat");
  const [vacExp, setVacExp] = useState("2");

  // Payment recording form
  const [payLabel, setPayLabel] = useState("");
  const [payAgreed, setPayAgreed] = useState("1200");
  const [payPaid, setPayPaid] = useState("600");
  const [payRef, setPayRef] = useState("");
  const [payDisputed, setPayDisputed] = useState(false);

  // Feedback form
  const [fbRating, setFbRating] = useState(5);
  const [fbComment, setFbComment] = useState("");

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setDemo(readDemoState());
      setLoaded(true);
    });
    return () => { active = false; };
  }, []);

  const updateDemo = (fn: (s: DemoMarketplaceState) => DemoMarketplaceState) => {
    setDemo((prev) => {
      const next = fn(prev);
      try { localStorage.setItem(MARKETPLACE_DEMO_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  if (!loaded) return <PageSkeleton />;

  const resetDemo = () => {
    const fresh = createDemoMarketplaceState();
    try { localStorage.setItem(MARKETPLACE_DEMO_KEY, JSON.stringify(fresh)); } catch { /* ignore */ }
    setDemo(fresh);
    toast.success("DEMO marketplace reset to fictional sample records.");
  };

  // ---------------- Daily service request handlers
  const createRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const skills = reqSkills.split(",").map((s) => s.trim()).filter(Boolean);
    const budget = Number(reqBudget);
    if (!reqTitle.trim() || !skills.length || !(budget > 0)) {
      toast.error("Enter a title, at least one skill, and a valid budget.");
      return;
    }
    const now = new Date().toISOString();
    const created: ServiceRequest = {
      id: `demo-req-${Date.now().toString(36)}`,
      companyId: demo.company.id,
      companyName: demo.company.name,
      ownerUserId: DEMO_COMPANY_OWNER,
      title: `${reqTitle.trim()} (DEMO)`,
      trade: reqTrade.trim(),
      requiredSkills: skills,
      description: reqDesc.trim() || "Sample daily service request created in DEMO mode.",
      location: reqLocation.trim(),
      urgency: reqUrgency,
      expectedDuration: reqDuration.trim() || "1 day",
      budgetAmount: budget,
      workersNeeded: 1,
      schedule: "Flexible",
      status: "OPEN",
      createdAt: now,
      updatedAt: now,
      demo: true,
    };
    updateDemo((s) => ({ ...s, serviceRequests: [created, ...s.serviceRequests] }));
    setReqTitle("");
    setReqDesc("");
    toast.success("DEMO service request created (browser only).");
  };

  const expressInterest = (req: ServiceRequest) => {
    if (!interestConsent[req.id]) {
      toast.error("Please tick the consent box before expressing interest.");
      return;
    }
    const now = new Date().toISOString();
    updateDemo((s) => {
      if (s.engagements.some((e) => e.requestId === req.id && e.workerUserId === DEMO_WORKER_ID)) return s;
      return {
        ...s,
        serviceRequests: s.serviceRequests.map((r) => (r.id === req.id ? { ...r, status: "WORKER_INTERESTED", updatedAt: now } : r)),
        engagements: [
          {
            id: `demo-eng-${Date.now().toString(36)}`,
            requestId: req.id,
            workerUserId: DEMO_WORKER_ID,
            workerName: demo.workerSelf.displayName,
            status: "WORKER_INTERESTED",
            workerNote: "Interested in this job (DEMO).",
            offerAmount: null,
            agreedAmount: null,
            consentAt: now,
            shareContact: !!shareContactMap[req.id],
            createdAt: now,
            updatedAt: now,
            demo: true,
          },
          ...s.engagements,
        ],
      };
    });
    toast.success("Interest recorded (DEMO only — no real employer contacted).");
  };

  // ---------------- Monthly vacancy handlers
  const createVacancy = (e: React.FormEvent) => {
    e.preventDefault();
    const min = Number(vacMin);
    const max = Number(vacMax);
    const skills = vacSkills.split(",").map((s) => s.trim()).filter(Boolean);
    if (!vacTitle.trim() || !skills.length || !(min > 0) || max < min) {
      toast.error("Enter a title, required skills, and a valid monthly salary range.");
      return;
    }
    const now = new Date().toISOString();
    const vac: MonthlyVacancy = {
      id: `demo-vac-${Date.now().toString(36)}`,
      companyId: demo.company.id,
      companyName: demo.company.name,
      ownerUserId: DEMO_COMPANY_OWNER,
      title: `${vacTitle.trim()} (DEMO)`,
      trade: vacTrade.trim(),
      description: "Sample monthly contract listing (DEMO only — not a guaranteed real job).",
      requiredSkills: skills,
      location: vacLocation.trim(),
      salaryMin: min,
      salaryMax: max,
      durationMonths: Math.max(1, Number(vacMonths) || 12),
      workingDays: vacDays.trim() || "Mon–Sat",
      workingHours: vacHours.trim() || "9 AM – 6 PM",
      benefits: "Sample terms only",
      experienceYears: Math.max(0, Number(vacExp) || 0),
      vacanciesCount: 1,
      status: "PUBLISHED",
      createdAt: now,
      updatedAt: now,
      demo: true,
    };
    updateDemo((s) => ({ ...s, vacancies: [vac, ...s.vacancies] }));
    setVacTitle("");
    toast.success("DEMO monthly vacancy published (browser only).");
  };

  const applyMonthly = (vac: MonthlyVacancy) => {
    if (!applyConsent[vac.id]) {
      toast.error("Please confirm consent before applying.");
      return;
    }
    const now = new Date().toISOString();
    updateDemo((s) => {
      if (s.applications.some((a) => a.vacancyId === vac.id && a.workerUserId === DEMO_WORKER_ID)) return s;
      return {
        ...s,
        applications: [
          {
            id: `demo-app-${Date.now().toString(36)}`,
            vacancyId: vac.id,
            workerUserId: DEMO_WORKER_ID,
            workerName: demo.workerSelf.displayName,
            status: "APPLICATIONS_RECEIVED",
            coverNote: "Interested in monthly role (DEMO).",
            offerSalary: null,
            offerDurationMonths: null,
            offerTerms: "",
            consentAt: now,
            shareContact: false,
            createdAt: now,
            updatedAt: now,
            demo: true,
          },
          ...s.applications,
        ],
      };
    });
    toast.success("DEMO application saved (no real employer received it).");
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const agreed = Number(payAgreed);
    const paid = Number(payPaid);
    if (!payLabel.trim() || agreed < 0 || paid < 0) {
      toast.error("Enter a valid job label and amounts.");
      return;
    }
    updateDemo((s) =>
      recordDemoPayment(s, {
        workerUserId: DEMO_WORKER_ID,
        kind: "daily",
        refId: `demo-ref-${Date.now().toString(36)}`,
        label: `${payLabel.trim()} (DEMO)`,
        agreedAmount: agreed,
        amountPaid: paid,
        disputed: payDisputed,
        referenceNote: payRef.trim() || "DEMO payment record only — no real money transfer",
      }),
    );
    setPayLabel("");
    setPayRef("");
    setPayDisputed(false);
    toast.success("Payment RECORDED (no money transferred).");
  };

  const submitFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbComment.trim()) return;
    updateDemo((s) => ({
      ...s,
      feedback: [
        {
          id: `demo-fb-${Date.now().toString(36)}`,
          fromUserId: DEMO_COMPANY_OWNER,
          fromName: demo.company.name,
          toUserId: DEMO_WORKER_ID,
          kind: "daily",
          refId: "demo-manual",
          rating: fbRating,
          comment: `${fbComment.trim()} (DEMO)`,
          createdAt: new Date().toISOString(),
          demo: true,
        },
        ...s.feedback,
      ],
    }));
    setFbComment("");
    toast.success("DEMO feedback saved.");
  };

  const totalAgreed = demo.payments.reduce((n, p) => n + p.agreedAmount, 0);
  const totalPaid = demo.payments.reduce((n, p) => n + p.amountPaid, 0);
  const totalDue = Math.max(0, totalAgreed - totalPaid);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Skilled workforce marketplace"
        title="Daily jobs & monthly contracts"
        description="Two-sided workflow for skilled trades: service requests, explainable matching, offers, contracts, and transparent payment recording."
        actions={
          <Button variant="outline" size="lg" onClick={resetDemo} className="min-h-11">
            <RotateCcw className="size-4" aria-hidden /> Reset DEMO data
          </Button>
        }
      />

      {/* Explicit DEMO & truthfulness banner */}
      <div role="note" className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
        <div className="space-y-1">
          <p className="font-semibold">DEMO MARKETPLACE — Fictional sample records only</p>
          <p className="text-muted-foreground">
            All companies, workers, jobs, and payment records shown here are browser-local sample data. No real employer is contacted, no phone numbers are shared without consent, and payments are <strong>recording only</strong> (no escrow or bank transfer).
          </p>
        </div>
      </div>

      {/* Role switcher */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Marketplace workspace role">
        <button
          type="button"
          role="tab"
          aria-selected={roleTab === "worker"}
          onClick={() => setRoleTab("worker")}
          className={cn(
            "inline-flex min-h-12 items-center gap-2 rounded-full border px-5 py-2 text-base font-medium transition-colors",
            roleTab === "worker" ? "border-ember bg-ember text-ember-foreground" : "border-border bg-card hover:border-foreground/30",
          )}
        >
          <Wrench className="size-4" aria-hidden /> Worker workspace
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={roleTab === "company"}
          onClick={() => setRoleTab("company")}
          className={cn(
            "inline-flex min-h-12 items-center gap-2 rounded-full border px-5 py-2 text-base font-medium transition-colors",
            roleTab === "company" ? "border-ember bg-ember text-ember-foreground" : "border-border bg-card hover:border-foreground/30",
          )}
        >
          <Building2 className="size-4" aria-hidden /> Company / Employer workspace
        </button>
      </div>

      {/* Section tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            ["daily", "Daily service jobs", Clock],
            ["monthly", "Monthly contracts", Briefcase],
            ["payments", "Payments & feedback", Wallet],
            ["profile", roleTab === "worker" ? "Availability & preferences" : "Company profile", UserRound],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={cn(
              "inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors",
              subTab === id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      {/* ---------------- DAILY SERVICE WORKFLOW ---------------- */}
      {subTab === "daily" && (
        <div className="space-y-6">
          {roleTab === "company" && (
            <Card>
              <h2 className="text-lg font-semibold">Create daily service request (DEMO)</h2>
              <form onSubmit={createRequest} className="mt-4 grid gap-3 sm:grid-cols-2">
                <Input placeholder="Job title (e.g. Ceiling fan wiring)" value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} className="h-11" required />
                <Input placeholder="Trade (e.g. Electrician)" value={reqTrade} onChange={(e) => setReqTrade(e.target.value)} className="h-11" required />
                <Input placeholder="Skills (comma-separated)" value={reqSkills} onChange={(e) => setReqSkills(e.target.value)} className="h-11 sm:col-span-2" required />
                <Input placeholder="Location" value={reqLocation} onChange={(e) => setReqLocation(e.target.value)} className="h-11" required />
                <Input type="number" min={1} placeholder="Budget (₹)" value={reqBudget} onChange={(e) => setReqBudget(e.target.value)} className="h-11" required />
                <Input placeholder="Duration (e.g. 4 hours)" value={reqDuration} onChange={(e) => setReqDuration(e.target.value)} className="h-11" />
                <select value={reqUrgency} onChange={(e) => setReqUrgency(e.target.value as "low" | "normal" | "urgent")} className="h-11 rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="low">Low urgency</option>
                  <option value="normal">Normal urgency</option>
                  <option value="urgent">Urgent</option>
                </select>
                <Textarea placeholder="Service description" value={reqDesc} onChange={(e) => setReqDesc(e.target.value)} rows={2} className="sm:col-span-2" />
                <Button type="submit" variant="ember" size="lg" className="min-h-11 sm:col-span-2 sm:w-fit">
                  <Plus className="size-4" aria-hidden /> Create request (DEMO)
                </Button>
              </form>
            </Card>
          )}

          <div className="grid gap-4">
            {demo.serviceRequests.map((req) => {
              const myMatch = matchWorkerToRequest(demo.workerSelf, req);
              const engs = demo.engagements.filter((e) => e.requestId === req.id);
              const myEng = engs.find((e) => e.workerUserId === DEMO_WORKER_ID);
              const rankedWorkers = [...demo.directoryWorkers]
                .map((w) => ({ w, m: matchWorkerToRequest(w, req) }))
                .sort((a, b) => b.m.rankKey - a.m.rankKey);

              return (
                <Card key={req.id} className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold">{req.title}</h3>
                        <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs font-medium">{req.status.replace(/_/g, " ")}</span>
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">DEMO</span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {req.companyName} · <MapPin className="inline size-3.5" aria-hidden /> {req.location} · {req.expectedDuration} · <IndianRupee className="inline size-3.5" aria-hidden />{req.budgetAmount}
                      </p>
                      <p className="text-sm text-muted-foreground">{req.description}</p>
                    </div>
                  </div>

                  {roleTab === "worker" ? (
                    <div className="space-y-3 rounded-xl border border-border bg-background p-4 text-sm">
                      <p className="font-medium">Why this matches your profile (transparent rules)</p>
                      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                        {myMatch.reasons.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                      {!myEng ? (
                        <div className="space-y-2 border-t border-border pt-3">
                          <label className="flex cursor-pointer items-center gap-2">
                            <input type="checkbox" className="size-4 accent-ember" checked={!!interestConsent[req.id]} onChange={(e) => setInterestConsent({ ...interestConsent, [req.id]: e.target.checked })} />
                            <span>I agree to share my trade & skills for this request (DEMO).</span>
                          </label>
                          <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                            <input type="checkbox" className="size-4 accent-ember" checked={!!shareContactMap[req.id]} onChange={(e) => setShareContactMap({ ...shareContactMap, [req.id]: e.target.checked })} />
                            <span>Optional: allow contact sharing if offered (off by default).</span>
                          </label>
                          <Button variant="ember" size="lg" className="min-h-11" onClick={() => expressInterest(req)}>
                            I&apos;m interested
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                          <span className="text-xs font-medium text-muted-foreground">Your status: <strong className="text-foreground">{myEng.status.replace(/_/g, " ")}</strong></span>
                          {myEng.status === "OFFERED" && (
                            <>
                              <Button variant="ember" size="sm" onClick={() => updateDemo((s) => transitionDemoDaily(s, myEng.id, "ACCEPTED"))}>Accept offer (₹{myEng.offerAmount})</Button>
                              <Button variant="outline" size="sm" onClick={() => updateDemo((s) => transitionDemoDaily(s, myEng.id, "REJECTED"))}>Reject</Button>
                            </>
                          )}
                          {myEng.status === "ACCEPTED" && (
                            <Button variant="outline" size="sm" onClick={() => updateDemo((s) => transitionDemoDaily(s, myEng.id, "IN_PROGRESS"))}>Start work</Button>
                          )}
                          {myEng.status === "IN_PROGRESS" && (
                            <Button variant="ember" size="sm" onClick={() => updateDemo((s) => transitionDemoDaily(s, myEng.id, "COMPLETED"))}>Mark completed</Button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-xl border border-border bg-background p-4 text-sm">
                      <p className="font-medium">Matching workers (no invented AI % scores)</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {rankedWorkers.slice(0, 2).map(({ w, m }) => (
                          <div key={w.userId} className="rounded-lg border border-border p-3 space-y-1">
                            <p className="font-medium">{w.displayName} · <span className="text-xs text-muted-foreground">Not verified</span></p>
                            <p className="text-xs text-muted-foreground">{w.occupation} · {w.location} · {w.experienceYears} yr exp</p>
                            <p className="text-xs text-muted-foreground">{m.reasons.slice(0, 2).join(" ")}</p>
                          </div>
                        ))}
                      </div>
                      {engs.length > 0 && (
                        <div className="space-y-2 border-t border-border pt-3">
                          <p className="font-medium">Worker engagements ({engs.length})</p>
                          {engs.map((eng) => (
                            <div key={eng.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                              <div>
                                <p className="font-medium">{eng.workerName} · {eng.status.replace(/_/g, " ")}</p>
                                <p className="text-xs text-muted-foreground">
                                  Contact: {canViewContact(eng) ? "Worker consented to share" : "Hidden (no consent)"}
                                </p>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {eng.status === "WORKER_INTERESTED" && (
                                  <Button variant="ember" size="sm" onClick={() => updateDemo((s) => transitionDemoDaily(s, eng.id, "OFFERED", { offerAmount: req.budgetAmount }))}>
                                    Send offer (₹{req.budgetAmount})
                                  </Button>
                                )}
                                {eng.status === "COMPLETED" && (
                                  <Button
                                    variant="ember"
                                    size="sm"
                                    onClick={() =>
                                      updateDemo((s) => {
                                        const paid = recordDemoPayment(s, {
                                          workerUserId: eng.workerUserId,
                                          kind: "daily",
                                          refId: req.id,
                                          label: req.title,
                                          agreedAmount: eng.agreedAmount ?? req.budgetAmount,
                                          amountPaid: eng.agreedAmount ?? req.budgetAmount,
                                        });
                                        return transitionDemoDaily(paid, eng.id, "PAYMENT_RECORDED");
                                      })
                                    }
                                  >
                                    Record full payment
                                  </Button>
                                )}
                                {eng.status === "PAYMENT_RECORDED" && (
                                  <Button variant="outline" size="sm" onClick={() => updateDemo((s) => transitionDemoDaily(s, eng.id, "CLOSED"))}>Close request</Button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------------- MONTHLY EMPLOYMENT WORKFLOW ---------------- */}
      {subTab === "monthly" && (
        <div className="space-y-6">
          {roleTab === "company" && (
            <Card>
              <h2 className="text-lg font-semibold">Publish monthly contract (DEMO)</h2>
              <form onSubmit={createVacancy} className="mt-4 grid gap-3 sm:grid-cols-2">
                <Input placeholder="Role title" value={vacTitle} onChange={(e) => setVacTitle(e.target.value)} className="h-11" required />
                <Input placeholder="Trade" value={vacTrade} onChange={(e) => setVacTrade(e.target.value)} className="h-11" required />
                <Input placeholder="Required skills (comma-separated)" value={vacSkills} onChange={(e) => setVacSkills(e.target.value)} className="h-11 sm:col-span-2" required />
                <Input placeholder="Location" value={vacLocation} onChange={(e) => setVacLocation(e.target.value)} className="h-11" required />
                <Input type="number" min={0} placeholder="Experience (years)" value={vacExp} onChange={(e) => setVacExp(e.target.value)} className="h-11" />
                <Input type="number" min={1} placeholder="Min monthly salary (₹)" value={vacMin} onChange={(e) => setVacMin(e.target.value)} className="h-11" required />
                <Input type="number" min={1} placeholder="Max monthly salary (₹)" value={vacMax} onChange={(e) => setVacMax(e.target.value)} className="h-11" required />
                <Input type="number" min={1} placeholder="Duration (months)" value={vacMonths} onChange={(e) => setVacMonths(e.target.value)} className="h-11" />
                <Input placeholder="Working days (e.g. Mon–Sat)" value={vacDays} onChange={(e) => setVacDays(e.target.value)} className="h-11" />
                <Input placeholder="Working hours (e.g. 9 AM – 6 PM)" value={vacHours} onChange={(e) => setVacHours(e.target.value)} className="h-11 sm:col-span-2" />
                <Button type="submit" variant="ember" size="lg" className="min-h-11 sm:col-span-2 sm:w-fit">
                  <Plus className="size-4" aria-hidden /> Publish vacancy (DEMO)
                </Button>
              </form>
            </Card>
          )}

          {demo.vacancies.map((vac) => {
            const m = matchWorkerToVacancy(demo.workerSelf, vac);
            const apps = demo.applications.filter((a) => a.vacancyId === vac.id);
            const myApp = apps.find((a) => a.workerUserId === DEMO_WORKER_ID);

            return (
              <Card key={vac.id} className="space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold">{vac.title}</h3>
                    <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs">{vac.status}</span>
                    <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">DEMO</span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {vac.companyName} · {vac.location} · ₹{vac.salaryMin.toLocaleString("en-IN")}–₹{vac.salaryMax.toLocaleString("en-IN")}/month · {vac.durationMonths} mo · {vac.workingDays}, {vac.workingHours}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">No guaranteed monthly wage until an actual employer contract is signed.</p>
                </div>

                {roleTab === "worker" ? (
                  <div className="space-y-3 rounded-xl border border-border bg-background p-4 text-sm">
                    <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                      {m.reasons.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                    {!myApp ? (
                      <div className="space-y-2 border-t border-border pt-3">
                        <label className="flex cursor-pointer items-center gap-2">
                          <input type="checkbox" className="size-4 accent-ember" checked={!!applyConsent[vac.id]} onChange={(e) => setApplyConsent({ ...applyConsent, [vac.id]: e.target.checked })} />
                          <span>I reviewed the salary, duration & hours and agree to apply (DEMO).</span>
                        </label>
                        <Button variant="ember" size="lg" className="min-h-11" onClick={() => applyMonthly(vac)}>Apply now (DEMO)</Button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <span className="text-xs">Status: <strong>{myApp.status.replace(/_/g, " ")}</strong></span>
                        {myApp.status === "OFFER_SENT" && (
                          <>
                            <span className="text-xs text-muted-foreground">Offer: ₹{myApp.offerSalary}/mo for {myApp.offerDurationMonths} mo</span>
                            <Button variant="ember" size="sm" onClick={() => updateDemo((s) => transitionDemoMonthly(s, myApp.id, "ACCEPTED"))}>Accept offer</Button>
                            <Button variant="outline" size="sm" onClick={() => updateDemo((s) => transitionDemoMonthly(s, myApp.id, "REJECTED"))}>Decline</Button>
                          </>
                        )}
                        {["APPLICATIONS_RECEIVED", "SHORTLISTED", "INTERVIEW"].includes(myApp.status) && (
                          <Button variant="outline" size="sm" onClick={() => updateDemo((s) => transitionDemoMonthly(s, myApp.id, "WITHDRAWN"))}>Withdraw</Button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 rounded-xl border border-border bg-background p-4 text-sm">
                    <p className="font-medium">Applications ({apps.length})</p>
                    {apps.length === 0 ? (
                      <p className="text-muted-foreground">No applications yet. Switch to Worker workspace to submit a DEMO application.</p>
                    ) : (
                      apps.map((app) => (
                        <div key={app.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                          <span>{app.workerName} · <strong>{app.status.replace(/_/g, " ")}</strong></span>
                          <div className="flex flex-wrap gap-2">
                            {app.status === "APPLICATIONS_RECEIVED" && (
                              <Button variant="outline" size="sm" onClick={() => updateDemo((s) => transitionDemoMonthly(s, app.id, "SHORTLISTED"))}>Shortlist</Button>
                            )}
                            {["APPLICATIONS_RECEIVED", "SHORTLISTED"].includes(app.status) && (
                              <Button
                                variant="ember"
                                size="sm"
                                onClick={() => updateDemo((s) => transitionDemoMonthly(s, app.id, "OFFER_SENT", { salary: vac.salaryMin, durationMonths: vac.durationMonths, terms: `${vac.workingDays}, ${vac.workingHours}` }))}
                              >
                                Send offer (₹{vac.salaryMin}/mo)
                              </Button>
                            )}
                            {app.status === "ACCEPTED" && (
                              <Button variant="ember" size="sm" onClick={() => updateDemo((s) => transitionDemoMonthly(s, app.id, "ACTIVE_EMPLOYMENT"))}>Start employment</Button>
                            )}
                            {app.status === "ACTIVE_EMPLOYMENT" && (
                              <Button variant="outline" size="sm" onClick={() => updateDemo((s) => transitionDemoMonthly(s, app.id, "COMPLETED"))}>Complete contract</Button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* ---------------- PAYMENTS & FEEDBACK ---------------- */}
      {subTab === "payments" && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4"><p className="text-xs uppercase text-muted-foreground">Agreed (DEMO)</p><p className="mt-1 text-2xl font-semibold tabular-nums">₹{totalAgreed.toLocaleString("en-IN")}</p></Card>
            <Card className="p-4"><p className="text-xs uppercase text-muted-foreground">Recorded paid</p><p className="mt-1 text-2xl font-semibold tabular-nums text-success-ink">₹{totalPaid.toLocaleString("en-IN")}</p></Card>
            <Card className="p-4"><p className="text-xs uppercase text-muted-foreground">Balance due</p><p className="mt-1 text-2xl font-semibold tabular-nums">₹{totalDue.toLocaleString("en-IN")}</p></Card>
          </div>

          <p className="flex items-start gap-2 rounded-xl border border-border bg-secondary/40 p-3.5 text-sm text-muted-foreground">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-ember" aria-hidden />
            <span><strong>Payment recording only:</strong> VOXCAREER does not transfer money, hold escrow, or issue automatic payroll.</span>
          </p>

          {roleTab === "company" && (
            <Card>
              <h2 className="text-lg font-semibold">Record a payment (DEMO)</h2>
              <form onSubmit={handleRecordPayment} className="mt-3 grid gap-3 sm:grid-cols-2">
                <Input placeholder="Work / contract label" value={payLabel} onChange={(e) => setPayLabel(e.target.value)} className="h-11" required />
                <Input placeholder="Reference note (optional)" value={payRef} onChange={(e) => setPayRef(e.target.value)} className="h-11" />
                <Input type="number" min={0} placeholder="Agreed amount (₹)" value={payAgreed} onChange={(e) => setPayAgreed(e.target.value)} className="h-11" required />
                <Input type="number" min={0} placeholder="Amount paid (₹)" value={payPaid} onChange={(e) => setPayPaid(e.target.value)} className="h-11" required />
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input type="checkbox" checked={payDisputed} onChange={(e) => setPayDisputed(e.target.checked)} className="size-4 accent-ember" />
                  Mark as DISPUTED
                </label>
                <Button type="submit" variant="ember" size="lg" className="min-h-11 sm:w-fit">Record payment</Button>
              </form>
            </Card>
          )}

          <Card className="space-y-3">
            <h2 className="text-lg font-semibold">Payment history (DEMO)</h2>
            {demo.payments.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm">
                <div>
                  <p className="font-medium">{p.label}</p>
                  <p className="text-xs text-muted-foreground">{p.paymentDate ?? "—"} · {p.referenceNote}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums font-medium">₹{p.amountPaid} / ₹{p.agreedAmount}</span>
                  <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-semibold", PAY_BADGE[p.status])}>{p.status}</span>
                </div>
              </div>
            ))}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-lg font-semibold">Employer feedback (DEMO)</h2>
            {roleTab === "company" && (
              <form onSubmit={submitFeedback} className="flex flex-col gap-2 sm:flex-row">
                <select value={fbRating} onChange={(e) => setFbRating(Number(e.target.value))} className="h-11 rounded-lg border border-input bg-background px-3 text-sm">
                  {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
                </select>
                <Input placeholder="Write short work feedback" value={fbComment} onChange={(e) => setFbComment(e.target.value)} className="h-11 flex-1" required />
                <Button type="submit" variant="outline" className="min-h-11">Save feedback</Button>
              </form>
            )}
            {demo.feedback.map((f) => (
              <div key={f.id} className="rounded-xl border border-border p-3 text-sm">
                <p className="flex items-center gap-1 font-medium">
                  <Star className="size-3.5 fill-amber-500 text-amber-500" aria-hidden /> {f.rating}/5 · {f.fromName}
                </p>
                <p className="mt-1 text-muted-foreground">{f.comment}</p>
              </div>
            ))}
          </Card>
        </div>
      )}

      {/* ---------------- AVAILABILITY / COMPANY PROFILE ---------------- */}
      {subTab === "profile" && (
        roleTab === "worker" ? (
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">Worker availability & preferences (DEMO)</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input value={demo.workerSelf.occupation} onChange={(e) => updateDemo((s) => ({ ...s, workerSelf: { ...s.workerSelf, occupation: e.target.value } }))} placeholder="Occupation" className="h-11" />
              <Input value={demo.workerSelf.location} onChange={(e) => updateDemo((s) => ({ ...s, workerSelf: { ...s.workerSelf, location: e.target.value } }))} placeholder="Preferred location" className="h-11" />
              <Input type="number" value={demo.workerSelf.travelRadiusKm} onChange={(e) => updateDemo((s) => ({ ...s, workerSelf: { ...s.workerSelf, travelRadiusKm: Number(e.target.value) || 0 } }))} placeholder="Travel radius (km)" className="h-11" />
              <Input type="number" value={demo.workerSelf.expectedDailyRate} onChange={(e) => updateDemo((s) => ({ ...s, workerSelf: { ...s.workerSelf, expectedDailyRate: Number(e.target.value) || 0 } }))} placeholder="Expected daily rate (₹)" className="h-11" />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={demo.workerSelf.available} onChange={(e) => updateDemo((s) => ({ ...s, workerSelf: { ...s.workerSelf, available: e.target.checked } }))} className="size-4 accent-ember" />
                Available for work now
              </label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input type="checkbox" checked={demo.workerSelf.shareContactConsent} onChange={(e) => updateDemo((s) => ({ ...s, workerSelf: { ...s.workerSelf, shareContactConsent: e.target.checked } }))} className="size-4 accent-ember" />
                Share contact only after I accept an offer
              </label>
            </div>
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Check className="size-3.5 text-success" aria-hidden /> Verification status: <strong>Not verified</strong> (self-reported demo profile).
            </p>
          </Card>
        ) : (
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">Company profile (DEMO)</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input value={demo.company.name} onChange={(e) => updateDemo((s) => ({ ...s, company: { ...s.company, name: e.target.value } }))} placeholder="Company name" className="h-11" />
              <Input value={demo.company.location} onChange={(e) => updateDemo((s) => ({ ...s, company: { ...s.company, location: e.target.value } }))} placeholder="Location" className="h-11" />
              <Textarea value={demo.company.description} onChange={(e) => updateDemo((s) => ({ ...s, company: { ...s.company, description: e.target.value } }))} rows={3} className="sm:col-span-2" />
            </div>
            <p className="text-xs text-muted-foreground">Verification status: <strong>Not verified</strong>. No real employer verification has occurred.</p>
          </Card>
        )
      )}
    </div>
  );
}
