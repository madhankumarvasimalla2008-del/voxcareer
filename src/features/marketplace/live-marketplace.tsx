"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  Building2,
  Check,
  Clock,
  IndianRupee,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  ShieldAlert,
  Star,
  UserRound,
  Wallet,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { Card, PageHeader } from "@/components/brand";
import { PageSkeleton } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCareer } from "@/lib/store";
import { profileCompleteness } from "@/lib/trust";
import { cn } from "@/lib/utils";
import { matchWorkerToRequest, matchWorkerToVacancy } from "./matching";
import {
  canViewContact,
  type CompanyProfile,
  type DailyStatus,
  type FeedbackRecord,
  type MonthlyApplication,
  type MonthlyStatus,
  type MonthlyVacancy,
  type PaymentRecord,
  type PaymentStatus,
  type ServiceEngagement,
  type ServiceRequest,
  type UserRole,
  type WorkerAvailability,
} from "./types";

type SubTab = "daily" | "monthly" | "payments" | "profile";

const PAY_BADGE: Record<PaymentStatus, string> = {
  UNPAID: "border-border bg-secondary text-muted-foreground",
  PARTIALLY_PAID: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  PAID: "border-success/40 bg-success/10 text-success-ink",
  DISPUTED: "border-destructive/40 bg-destructive/10 text-destructive",
};

async function apiJson<T>(url: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  return { ok: res.ok, status: res.status, data };
}

/**
 * Authenticated marketplace workspace backed exclusively by protected `/api/marketplace/**` routes & Neon.
 * NEVER reads or writes `localStorage` demo keys.
 */
export function LiveMarketplace({ userId, expectedRole }: { userId: string; expectedRole?: "worker" | "employer" }) {
  const { profile } = useCareer();
  const [loading, setLoading] = useState(true);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>("worker");
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [availability, setAvailability] = useState<WorkerAvailability | null>(null);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [engagements, setEngagements] = useState<ServiceEngagement[]>([]);
  const [directoryWorkers, setDirectoryWorkers] = useState<WorkerAvailability[]>([]);
  const [vacancies, setVacancies] = useState<MonthlyVacancy[]>([]);
  const [applications, setApplications] = useState<MonthlyApplication[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [feedback, setFeedback] = useState<FeedbackRecord[]>([]);
  const [subTab, setSubTab] = useState<SubTab>("daily");
  const [busy, setBusy] = useState(false);

  // Forms
  const [compName, setCompName] = useState("");
  const [compLoc, setCompLoc] = useState("");
  const [compTrade, setCompTrade] = useState("");
  const [compDesc, setCompDesc] = useState("");

  const [avName, setAvName] = useState("");
  const [avOcc, setAvOcc] = useState("Electrician");
  const [avSkills, setAvSkills] = useState("");
  const [avLoc, setAvLoc] = useState("");
  const [avExp, setAvExp] = useState("0");
  const [avRadius, setAvRadius] = useState("10");
  const [avDaily, setAvDaily] = useState("800");
  const [avMonthly, setAvMonthly] = useState("18000");
  const [avAvailable, setAvAvailable] = useState(true);
  const [avShare, setAvShare] = useState(false);

  const [reqTitle, setReqTitle] = useState("");
  const [reqTrade, setReqTrade] = useState("Electrician");
  const [reqSkills, setReqSkills] = useState("");
  const [reqLoc, setReqLoc] = useState("");
  const [reqBudget, setReqBudget] = useState("1000");
  const [reqDuration, setReqDuration] = useState("1 day");
  const [reqDesc, setReqDesc] = useState("");

  const [vacTitle, setVacTitle] = useState("");
  const [vacTrade, setVacTrade] = useState("Electrician");
  const [vacSkills, setVacSkills] = useState("");
  const [vacLoc, setVacLoc] = useState("");
  const [vacMin, setVacMin] = useState("18000");
  const [vacMax, setVacMax] = useState("24000");
  const [vacMonths, setVacMonths] = useState("12");

  const [interestConsent, setInterestConsent] = useState<Record<string, boolean>>({});
  const [shareContactMap, setShareContactMap] = useState<Record<string, boolean>>({});
  const [applyConsent, setApplyConsent] = useState<Record<string, boolean>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setSchemaError(null);
    const me = await apiJson<{ role: UserRole; company: CompanyProfile | null; availability: WorkerAvailability | null }>("/api/marketplace/me");
    if (me.status === 503) {
      setSchemaError(me.data?.error ?? "Marketplace tables are not migrated yet. Your existing account data is untouched.");
      setLoading(false);
      return;
    }
    if (!me.ok || !me.data) {
      setSchemaError(me.data?.error ?? "Could not load your marketplace profile.");
      setLoading(false);
      return;
    }
    setRole(me.data.role);
    setCompany(me.data.company);
    if (me.data.company) {
      setCompName(me.data.company.name);
      setCompLoc(me.data.company.location);
      setCompTrade(me.data.company.tradeFocus);
      setCompDesc(me.data.company.description);
    }
    setAvailability(me.data.availability);
    if (me.data.availability) {
      const a = me.data.availability;
      setAvName(a.displayName);
      setAvOcc(a.occupation);
      setAvSkills(a.skills.join(", "));
      setAvLoc(a.location);
      setAvExp(String(a.experienceYears));
      setAvRadius(String(a.travelRadiusKm));
      setAvDaily(String(a.expectedDailyRate));
      setAvMonthly(String(a.expectedMonthlySalary));
      setAvAvailable(a.available);
      setAvShare(a.shareContactConsent);
    }

    const [reqRes, vacRes, payRes, fbRes] = await Promise.all([
      apiJson<{ requests: ServiceRequest[]; engagements: ServiceEngagement[]; directoryWorkers: WorkerAvailability[] }>("/api/marketplace/requests"),
      apiJson<{ vacancies: MonthlyVacancy[]; applications: MonthlyApplication[] }>("/api/marketplace/vacancies"),
      apiJson<{ payments: PaymentRecord[] }>("/api/marketplace/payments"),
      apiJson<{ feedback: FeedbackRecord[] }>("/api/marketplace/feedback"),
    ]);
    if (reqRes.ok && reqRes.data) {
      setRequests(reqRes.data.requests);
      setEngagements(reqRes.data.engagements);
      setDirectoryWorkers(reqRes.data.directoryWorkers);
    }
    if (vacRes.ok && vacRes.data) {
      setVacancies(vacRes.data.vacancies);
      setApplications(vacRes.data.applications);
    }
    if (payRes.ok && payRes.data) setPayments(payRes.data.payments);
    if (fbRes.ok && fbRes.data) setFeedback(fbRes.data.feedback);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadAll();
    });
    return () => { active = false; };
  }, [loadAll]);

  const saveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await apiJson<{ company: CompanyProfile }>("/api/marketplace/company", {
      method: "PUT",
      body: { name: compName, location: compLoc, tradeFocus: compTrade, description: compDesc, contactNote: "" },
    });
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error ?? "Could not save company profile.");
    toast.success("Company profile saved.");
    await loadAll();
  };

  const saveAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await apiJson("/api/marketplace/availability", {
      method: "PUT",
      body: {
        displayName: avName,
        occupation: avOcc,
        skills: avSkills.split(",").map((s) => s.trim()).filter(Boolean),
        experienceYears: Number(avExp) || 0,
        location: avLoc,
        travelRadiusKm: Number(avRadius) || 10,
        available: avAvailable,
        jobTypes: ["daily", "monthly"],
        expectedDailyRate: Number(avDaily) || 0,
        expectedMonthlySalary: Number(avMonthly) || 0,
        languages: ["English"],
        shareContactConsent: avShare,
      },
    });
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error ?? "Could not save availability.");
    toast.success("Availability saved.");
    await loadAll();
  };

  const postRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await apiJson("/api/marketplace/requests", {
      method: "POST",
      body: {
        title: reqTitle,
        trade: reqTrade,
        requiredSkills: reqSkills.split(",").map((s) => s.trim()).filter(Boolean),
        location: reqLoc,
        budgetAmount: Number(reqBudget),
        expectedDuration: reqDuration,
        description: reqDesc,
        urgency: "normal",
        workersNeeded: 1,
        schedule: "Flexible",
      },
    });
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error ?? "Could not create request.");
    setReqTitle("");
    setReqDesc("");
    toast.success("Service request created.");
    await loadAll();
  };

  const dailyAction = async (
    requestId: string,
    nextStatus: DailyStatus,
    extra?: { workerUserId?: string; offerAmount?: number; shareContact?: boolean },
  ) => {
    setBusy(true);
    const res = await apiJson("/api/marketplace/requests", { method: "PATCH", body: { requestId, nextStatus, ...extra } });
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error ?? "Action failed.");
    toast.success(`Updated status to ${nextStatus.replace(/_/g, " ")}.`);
    await loadAll();
  };

  const postVacancy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await apiJson("/api/marketplace/vacancies", {
      method: "POST",
      body: {
        title: vacTitle,
        trade: vacTrade,
        requiredSkills: vacSkills.split(",").map((s) => s.trim()).filter(Boolean),
        location: vacLoc,
        salaryMin: Number(vacMin),
        salaryMax: Number(vacMax),
        durationMonths: Number(vacMonths) || 12,
        workingDays: "Mon–Sat",
        workingHours: "9 AM – 6 PM",
        benefits: "",
        experienceYears: 0,
        vacanciesCount: 1,
        publishNow: true,
      },
    });
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error ?? "Could not publish vacancy.");
    setVacTitle("");
    toast.success("Monthly vacancy published.");
    await loadAll();
  };

  const monthlyAction = async (
    vacancyId: string,
    nextStatus: MonthlyStatus,
    extra?: { workerUserId?: string; offerSalary?: number; offerDurationMonths?: number; offerTerms?: string },
  ) => {
    setBusy(true);
    const res = await apiJson("/api/marketplace/vacancies", { method: "PATCH", body: { vacancyId, nextStatus, ...extra } });
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error ?? "Action failed.");
    toast.success(`Updated status to ${nextStatus.replace(/_/g, " ")}.`);
    await loadAll();
  };

  const recordPayment = async (refId: string, workerUserId: string, kind: "daily" | "monthly", label: string, agreedAmount: number, amountPaid: number) => {
    setBusy(true);
    const res = await apiJson("/api/marketplace/payments", {
      method: "POST",
      body: { workerUserId, kind, refId, label, agreedAmount, amountPaid, disputed: false, referenceNote: "Payment recorded manually (no bank transfer)" },
    });
    setBusy(false);
    if (!res.ok) return toast.error(res.data?.error ?? "Could not record payment.");
    toast.success("Payment recorded (recording only — no money transferred).");
    await loadAll();
  };

  if (loading) return <PageSkeleton />;

  if (schemaError) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Skilled workforce marketplace" title="Live marketplace" description="Authenticated server-backed workspace." />
        <Card className="space-y-3 border-amber-500/40 bg-amber-500/10">
          <p className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="size-5 text-amber-600 dark:text-amber-400" aria-hidden />
            Database migration pending
          </p>
          <p className="text-sm text-muted-foreground">{schemaError}</p>
          <Button variant="outline" onClick={() => void loadAll()}><RefreshCw className="size-4" /> Retry</Button>
        </Card>
      </div>
    );
  }

  const isEmployer = role === "employer" || role === "admin";
  const completeness = profileCompleteness(profile);

  if (expectedRole === "employer" && !isEmployer) {
    return (
      <Card className="mx-auto max-w-xl space-y-4">
        <p className="flex items-center gap-2 text-lg font-semibold">
          <ShieldAlert className="size-5 text-destructive" aria-hidden /> Company dashboard access restricted
        </p>
        <p className="text-sm text-muted-foreground">
          Your account is registered as a <strong>Worker</strong>. Workers cannot access employer-only dashboards or operations.
        </p>
        <Link href="/worker/dashboard" className={buttonVariants({ variant: "ember", size: "lg" })}>
          Go to Worker dashboard
        </Link>
      </Card>
    );
  }
  if (expectedRole === "worker" && role === "employer") {
    return (
      <Card className="mx-auto max-w-xl space-y-4">
        <p className="flex items-center gap-2 text-lg font-semibold">
          <ShieldAlert className="size-5 text-destructive" aria-hidden /> Worker dashboard access restricted
        </p>
        <p className="text-sm text-muted-foreground">
          Your account is registered as a <strong>Company / Employer</strong>. Use your Company dashboard to manage requests and hiring.
        </p>
        <Link href="/company/dashboard" className={buttonVariants({ variant: "ember", size: "lg" })}>
          Go to Company dashboard
        </Link>
      </Card>
    );
  }

  const totalAgreed = payments.reduce((n, p) => n + p.agreedAmount, 0);
  const totalPaid = payments.reduce((n, p) => n + p.amountPaid, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isEmployer ? "Company dashboard" : "Worker dashboard"}
        title={isEmployer ? (company?.name || "Company / Employer workspace") : "Worker workspace"}
        description={
          isEmployer
            ? "Manage your company profile (Not verified), daily service requests, matching workers, monthly vacancies, and payment records."
            : `Profile completeness: ${completeness}% · Verification: Not verified. Manage daily jobs, monthly opportunities, applications, and earnings.`
        }
        actions={
          <Button variant="outline" size="lg" onClick={() => void loadAll()} disabled={busy} className="min-h-11">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Refresh
          </Button>
        }
      />

      {/* Explicit server-verified role badge (no silent role overwriting) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/30 p-3.5 text-sm">
        <span className="inline-flex items-center gap-2 font-medium">
          {isEmployer ? <Building2 className="size-4 text-ember" aria-hidden /> : <Wrench className="size-4 text-ember" aria-hidden />}
          {isEmployer ? "Company / Employer account" : "Worker account"} · <span className="text-muted-foreground font-normal">Not verified</span>
        </span>
        <span className="text-xs text-muted-foreground">
          Need the other role? Register a separate account — existing roles are never overwritten automatically.
        </span>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            ["daily", "Daily service jobs", Clock],
            ["monthly", "Monthly contracts", Briefcase],
            ["payments", "Payments & feedback", Wallet],
            ["profile", isEmployer ? "Company profile" : "Availability", UserRound],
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

      {subTab === "daily" && (
        <div className="space-y-4">
          {isEmployer && (
            <Card>
              <h2 className="text-lg font-semibold">Create daily service request</h2>
              {!company && <p className="mt-1 text-sm text-amber-700 dark:text-amber-400">Save your company profile first under the Company profile tab.</p>}
              <form onSubmit={postRequest} className="mt-4 grid gap-3 sm:grid-cols-2">
                <Input placeholder="Job title" value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} required className="h-11" />
                <Input placeholder="Trade" value={reqTrade} onChange={(e) => setReqTrade(e.target.value)} required className="h-11" />
                <Input placeholder="Required skills (comma-separated)" value={reqSkills} onChange={(e) => setReqSkills(e.target.value)} required className="h-11 sm:col-span-2" />
                <Input placeholder="Location" value={reqLoc} onChange={(e) => setReqLoc(e.target.value)} required className="h-11" />
                <Input type="number" min={1} placeholder="Budget (₹)" value={reqBudget} onChange={(e) => setReqBudget(e.target.value)} required className="h-11" />
                <Input placeholder="Duration" value={reqDuration} onChange={(e) => setReqDuration(e.target.value)} className="h-11" />
                <Textarea placeholder="Description" value={reqDesc} onChange={(e) => setReqDesc(e.target.value)} rows={2} className="sm:col-span-2" />
                <Button type="submit" variant="ember" size="lg" disabled={busy || !company} className="min-h-11 sm:w-fit"><Plus className="size-4" /> Create request</Button>
              </form>
            </Card>
          )}

          {requests.length === 0 ? (
            <Card><p className="text-sm text-muted-foreground">No daily service requests yet.</p></Card>
          ) : (
            requests.map((req) => {
              const reqEngs = engagements.filter((e) => e.requestId === req.id);
              const myEng = reqEngs.find((e) => e.workerUserId === userId);
              const match = availability ? matchWorkerToRequest(availability, req) : null;
              return (
                <Card key={req.id} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-semibold">{req.title}</h3>
                      <p className="text-sm text-muted-foreground">{req.companyName} · <MapPin className="inline size-3.5" /> {req.location} · <IndianRupee className="inline size-3.5" />{req.budgetAmount}</p>
                    </div>
                    <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs">{req.status.replace(/_/g, " ")}</span>
                  </div>
                  {!isEmployer && match && (
                    <ul className="list-disc pl-5 text-xs text-muted-foreground">{match.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                  )}
                  {!isEmployer ? (
                    !myEng ? (
                      <div className="space-y-2 border-t border-border pt-3 text-sm">
                        <label className="flex items-center gap-2">
                          <input type="checkbox" checked={!!interestConsent[req.id]} onChange={(e) => setInterestConsent({ ...interestConsent, [req.id]: e.target.checked })} className="size-4 accent-ember" />
                          <span>I agree to share my trade & skills for this request.</span>
                        </label>
                        <label className="flex items-center gap-2 text-muted-foreground">
                          <input type="checkbox" checked={!!shareContactMap[req.id]} onChange={(e) => setShareContactMap({ ...shareContactMap, [req.id]: e.target.checked })} className="size-4 accent-ember" />
                          <span>Optional: allow contact sharing if offered.</span>
                        </label>
                        <Button variant="ember" size="sm" disabled={busy || !interestConsent[req.id]} onClick={() => void dailyAction(req.id, "WORKER_INTERESTED", { shareContact: !!shareContactMap[req.id] })}>
                          I&apos;m interested
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
                        <span>Status: <strong>{myEng.status.replace(/_/g, " ")}</strong></span>
                        {myEng.status === "OFFERED" && (
                          <>
                            <Button variant="ember" size="sm" disabled={busy} onClick={() => void dailyAction(req.id, "ACCEPTED")}>Accept (₹{myEng.offerAmount})</Button>
                            <Button variant="outline" size="sm" disabled={busy} onClick={() => void dailyAction(req.id, "REJECTED")}>Reject</Button>
                          </>
                        )}
                        {myEng.status === "ACCEPTED" && <Button variant="outline" size="sm" disabled={busy} onClick={() => void dailyAction(req.id, "IN_PROGRESS")}>Start work</Button>}
                        {myEng.status === "IN_PROGRESS" && <Button variant="ember" size="sm" disabled={busy} onClick={() => void dailyAction(req.id, "COMPLETED")}>Mark completed</Button>}
                      </div>
                    )
                  ) : (
                    <div className="space-y-2 border-t border-border pt-3 text-sm">
                      {directoryWorkers.length > 0 && (
                        <p className="text-xs text-muted-foreground">{directoryWorkers.length} available worker profile(s) in matching pool (contact info hidden until consent).</p>
                      )}
                      {reqEngs.map((eng) => (
                        <div key={eng.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
                          <div>
                            <p className="font-medium">{eng.workerName} · {eng.status.replace(/_/g, " ")}</p>
                            <p className="text-xs text-muted-foreground">Contact: {canViewContact(eng) ? "Worker consented" : "Hidden (no consent)"}</p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {eng.status === "WORKER_INTERESTED" && (
                              <Button variant="ember" size="sm" disabled={busy} onClick={() => void dailyAction(req.id, "OFFERED", { workerUserId: eng.workerUserId, offerAmount: req.budgetAmount })}>Send offer</Button>
                            )}
                            {eng.status === "COMPLETED" && (
                              <Button variant="ember" size="sm" disabled={busy} onClick={async () => {
                                await recordPayment(req.id, eng.workerUserId, "daily", req.title, eng.agreedAmount ?? req.budgetAmount, eng.agreedAmount ?? req.budgetAmount);
                                await dailyAction(req.id, "PAYMENT_RECORDED", { workerUserId: eng.workerUserId });
                              }}>Record payment</Button>
                            )}
                            {eng.status === "PAYMENT_RECORDED" && (
                              <Button variant="outline" size="sm" disabled={busy} onClick={() => void dailyAction(req.id, "CLOSED", { workerUserId: eng.workerUserId })}>Close</Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>
      )}

      {subTab === "monthly" && (
        <div className="space-y-4">
          {isEmployer && (
            <Card>
              <h2 className="text-lg font-semibold">Publish monthly vacancy</h2>
              <form onSubmit={postVacancy} className="mt-4 grid gap-3 sm:grid-cols-2">
                <Input placeholder="Title" value={vacTitle} onChange={(e) => setVacTitle(e.target.value)} required className="h-11" />
                <Input placeholder="Trade" value={vacTrade} onChange={(e) => setVacTrade(e.target.value)} required className="h-11" />
                <Input placeholder="Required skills (comma-separated)" value={vacSkills} onChange={(e) => setVacSkills(e.target.value)} required className="h-11 sm:col-span-2" />
                <Input placeholder="Location" value={vacLoc} onChange={(e) => setVacLoc(e.target.value)} required className="h-11" />
                <Input type="number" min={1} placeholder="Duration (months)" value={vacMonths} onChange={(e) => setVacMonths(e.target.value)} className="h-11" />
                <Input type="number" min={1} placeholder="Min salary (₹/mo)" value={vacMin} onChange={(e) => setVacMin(e.target.value)} required className="h-11" />
                <Input type="number" min={1} placeholder="Max salary (₹/mo)" value={vacMax} onChange={(e) => setVacMax(e.target.value)} required className="h-11" />
                <Button type="submit" variant="ember" size="lg" disabled={busy || !company} className="min-h-11 sm:w-fit"><Plus className="size-4" /> Publish vacancy</Button>
              </form>
            </Card>
          )}
          {vacancies.length === 0 ? (
            <Card><p className="text-sm text-muted-foreground">No monthly vacancies yet.</p></Card>
          ) : (
            vacancies.map((vac) => {
              const apps = applications.filter((a) => a.vacancyId === vac.id);
              const myApp = apps.find((a) => a.workerUserId === userId);
              const match = availability ? matchWorkerToVacancy(availability, vac) : null;
              return (
                <Card key={vac.id} className="space-y-3">
                  <div>
                    <h3 className="text-lg font-semibold">{vac.title}</h3>
                    <p className="text-sm text-muted-foreground">{vac.companyName} · {vac.location} · ₹{vac.salaryMin.toLocaleString("en-IN")}–₹{vac.salaryMax.toLocaleString("en-IN")}/mo · {vac.durationMonths} mo</p>
                  </div>
                  {!isEmployer && match && <ul className="list-disc pl-5 text-xs text-muted-foreground">{match.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>}
                  {!isEmployer ? (
                    !myApp ? (
                      <div className="space-y-2 border-t border-border pt-3 text-sm">
                        <label className="flex items-center gap-2">
                          <input type="checkbox" checked={!!applyConsent[vac.id]} onChange={(e) => setApplyConsent({ ...applyConsent, [vac.id]: e.target.checked })} className="size-4 accent-ember" />
                          <span>I reviewed salary, duration & hours and agree to apply.</span>
                        </label>
                        <Button variant="ember" size="sm" disabled={busy || !applyConsent[vac.id]} onClick={() => void monthlyAction(vac.id, "APPLICATIONS_RECEIVED")}>Apply</Button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
                        <span>Status: <strong>{myApp.status.replace(/_/g, " ")}</strong></span>
                        {myApp.status === "OFFER_SENT" && (
                          <Button variant="ember" size="sm" disabled={busy} onClick={() => void monthlyAction(vac.id, "ACCEPTED")}>Accept offer</Button>
                        )}
                        {["APPLICATIONS_RECEIVED", "SHORTLISTED", "INTERVIEW"].includes(myApp.status) && (
                          <Button variant="outline" size="sm" disabled={busy} onClick={() => void monthlyAction(vac.id, "WITHDRAWN")}>Withdraw</Button>
                        )}
                      </div>
                    )
                  ) : (
                    apps.map((app) => (
                      <div key={app.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
                        <span>{app.workerName} · {app.status.replace(/_/g, " ")}</span>
                        <div className="flex gap-2">
                          {app.status === "APPLICATIONS_RECEIVED" && <Button variant="outline" size="sm" disabled={busy} onClick={() => void monthlyAction(vac.id, "SHORTLISTED", { workerUserId: app.workerUserId })}>Shortlist</Button>}
                          {["APPLICATIONS_RECEIVED", "SHORTLISTED"].includes(app.status) && (
                            <Button variant="ember" size="sm" disabled={busy} onClick={() => void monthlyAction(vac.id, "OFFER_SENT", { workerUserId: app.workerUserId, offerSalary: vac.salaryMin, offerDurationMonths: vac.durationMonths, offerTerms: `${vac.workingDays}, ${vac.workingHours}` })}>Send offer</Button>
                          )}
                          {app.status === "ACCEPTED" && <Button variant="ember" size="sm" disabled={busy} onClick={() => void monthlyAction(vac.id, "ACTIVE_EMPLOYMENT", { workerUserId: app.workerUserId })}>Start</Button>}
                          {app.status === "ACTIVE_EMPLOYMENT" && <Button variant="outline" size="sm" disabled={busy} onClick={() => void monthlyAction(vac.id, "COMPLETED", { workerUserId: app.workerUserId })}>Complete</Button>}
                        </div>
                      </div>
                    ))
                  )}
                </Card>
              );
            })
          )}
        </div>
      )}

      {subTab === "payments" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4"><p className="text-xs uppercase text-muted-foreground">Agreed</p><p className="mt-1 text-2xl font-semibold">₹{totalAgreed.toLocaleString("en-IN")}</p></Card>
            <Card className="p-4"><p className="text-xs uppercase text-muted-foreground">Recorded paid</p><p className="mt-1 text-2xl font-semibold text-success-ink">₹{totalPaid.toLocaleString("en-IN")}</p></Card>
            <Card className="p-4"><p className="text-xs uppercase text-muted-foreground">Due</p><p className="mt-1 text-2xl font-semibold">₹{Math.max(0, totalAgreed - totalPaid).toLocaleString("en-IN")}</p></Card>
          </div>
          <p className="flex items-start gap-2 rounded-xl border border-border bg-secondary/40 p-3 text-sm text-muted-foreground">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-ember" /> Payment recording only — VOXCAREER does not process money transfers or escrow.
          </p>
          <Card className="space-y-2">
            <h2 className="font-semibold">Payment history</h2>
            {payments.length === 0 ? <p className="text-sm text-muted-foreground">No payment records yet.</p> : payments.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
                <span>{p.label}</span>
                <span className="flex items-center gap-2">
                  <span>₹{p.amountPaid} / ₹{p.agreedAmount}</span>
                  <span className={cn("rounded-full border px-2 py-0.5 text-xs font-semibold", PAY_BADGE[p.status])}>{p.status}</span>
                </span>
              </div>
            ))}
          </Card>
          <Card className="space-y-2">
            <h2 className="font-semibold">Feedback</h2>
            {feedback.length === 0 ? <p className="text-sm text-muted-foreground">No feedback yet.</p> : feedback.map((f) => (
              <div key={f.id} className="rounded-lg border border-border p-3 text-sm">
                <p className="flex items-center gap-1 font-medium"><Star className="size-3.5 fill-amber-500 text-amber-500" /> {f.rating}/5 · {f.fromName}</p>
                <p className="mt-1 text-muted-foreground">{f.comment}</p>
              </div>
            ))}
          </Card>
        </div>
      )}

      {subTab === "profile" && (
        isEmployer ? (
          <Card>
            <h2 className="text-lg font-semibold">Company profile</h2>
            <form onSubmit={saveCompany} className="mt-4 grid gap-3 sm:grid-cols-2">
              <Input placeholder="Company name" value={compName} onChange={(e) => setCompName(e.target.value)} required className="h-11" />
              <Input placeholder="Location" value={compLoc} onChange={(e) => setCompLoc(e.target.value)} required className="h-11" />
              <Input placeholder="Trade focus" value={compTrade} onChange={(e) => setCompTrade(e.target.value)} className="h-11 sm:col-span-2" />
              <Textarea placeholder="Description" value={compDesc} onChange={(e) => setCompDesc(e.target.value)} rows={3} className="sm:col-span-2" />
              <Button type="submit" variant="ember" disabled={busy} className="min-h-11 sm:w-fit">Save company profile</Button>
            </form>
            <p className="mt-3 text-xs text-muted-foreground">Verification status: <strong>Not verified</strong>.</p>
          </Card>
        ) : (
          <Card>
            <h2 className="text-lg font-semibold">Worker availability & preferences</h2>
            <form onSubmit={saveAvailability} className="mt-4 grid gap-3 sm:grid-cols-2">
              <Input placeholder="Display name (optional)" value={avName} onChange={(e) => setAvName(e.target.value)} className="h-11" />
              <Input placeholder="Occupation / trade" value={avOcc} onChange={(e) => setAvOcc(e.target.value)} required className="h-11" />
              <Input placeholder="Skills (comma-separated)" value={avSkills} onChange={(e) => setAvSkills(e.target.value)} className="h-11 sm:col-span-2" />
              <Input placeholder="Location" value={avLoc} onChange={(e) => setAvLoc(e.target.value)} required className="h-11" />
              <Input type="number" placeholder="Years experience" value={avExp} onChange={(e) => setAvExp(e.target.value)} className="h-11" />
              <Input type="number" placeholder="Travel radius (km)" value={avRadius} onChange={(e) => setAvRadius(e.target.value)} className="h-11" />
              <Input type="number" placeholder="Expected daily rate (₹)" value={avDaily} onChange={(e) => setAvDaily(e.target.value)} className="h-11" />
              <Input type="number" placeholder="Expected monthly salary (₹)" value={avMonthly} onChange={(e) => setAvMonthly(e.target.value)} className="h-11" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={avAvailable} onChange={(e) => setAvAvailable(e.target.checked)} className="size-4 accent-ember" /> Available for work</label>
              <label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={avShare} onChange={(e) => setAvShare(e.target.checked)} className="size-4 accent-ember" /> Allow contact sharing when I consent</label>
              <Button type="submit" variant="ember" disabled={busy} className="min-h-11 sm:w-fit"><Check className="size-4" /> Save availability</Button>
            </form>
            <p className="mt-3 text-xs text-muted-foreground">Verification status: <strong>Not verified</strong> (self-reported).</p>
          </Card>
        )
      )}
    </div>
  );
}
