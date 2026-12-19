// Run: npm run check:marketplace. Offline unit & end-to-end workflow tests for the skilled workforce marketplace.
import assert from "node:assert/strict";
import {
  ASSIGNABLE_ROLES,
  canActorTransitionDaily,
  canActorTransitionMonthly,
  canTransitionDaily,
  canTransitionMonthly,
  canViewContact,
  computePaymentStatus,
  FeedbackInput,
  MonthlyVacancyInput,
  ServiceRequestInput,
} from "../src/features/marketplace/types";
import { matchWorkerToRequest, matchWorkerToVacancy } from "../src/features/marketplace/matching";
import {
  createDemoMarketplaceState,
  DEMO_WORKER_ID,
  recordDemoPayment,
  transitionDemoDaily,
  transitionDemoMonthly,
} from "../src/features/marketplace/demo-data";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

test("admin role can never be self-assigned", () => {
  assert.deepEqual(ASSIGNABLE_ROLES, ["worker", "employer"]);
  assert.ok(!(ASSIGNABLE_ROLES as readonly string[]).includes("admin"));
});

test("privacy guard hides contact info without explicit consent", () => {
  assert.equal(canViewContact({ consentAt: null, shareContact: true }), false);
  assert.equal(canViewContact({ consentAt: "2026-12-20T00:00:00.000Z", shareContact: false }), false);
  assert.equal(canViewContact({ consentAt: "2026-12-20T00:00:00.000Z", shareContact: true }), true);
});

test("daily and monthly state machines enforce valid transitions", () => {
  assert.equal(canTransitionDaily("OPEN", "WORKER_INTERESTED"), true);
  assert.equal(canTransitionDaily("WORKER_INTERESTED", "OFFERED"), true);
  assert.equal(canTransitionDaily("OFFERED", "ACCEPTED"), true);
  assert.equal(canTransitionDaily("ACCEPTED", "IN_PROGRESS"), true);
  assert.equal(canTransitionDaily("IN_PROGRESS", "COMPLETED"), true);
  assert.equal(canTransitionDaily("COMPLETED", "PAYMENT_RECORDED"), true);
  assert.equal(canTransitionDaily("PAYMENT_RECORDED", "CLOSED"), true);
  assert.equal(canTransitionDaily("OPEN", "CLOSED"), false, "cannot jump straight to CLOSED");
  assert.equal(canTransitionDaily("CLOSED", "OPEN"), false, "CLOSED is terminal");

  assert.equal(canTransitionMonthly("DRAFT", "PUBLISHED"), true);
  assert.equal(canTransitionMonthly("APPLICATIONS_RECEIVED", "SHORTLISTED"), true);
  assert.equal(canTransitionMonthly("SHORTLISTED", "OFFER_SENT"), true);
  assert.equal(canTransitionMonthly("OFFER_SENT", "ACCEPTED"), true);
  assert.equal(canTransitionMonthly("ACCEPTED", "ACTIVE_EMPLOYMENT"), true);
  assert.equal(canTransitionMonthly("ACTIVE_EMPLOYMENT", "COMPLETED"), true);
  assert.equal(canTransitionMonthly("DRAFT", "COMPLETED"), false);
});

test("payment status computation covers UNPAID, PARTIALLY_PAID, PAID, DISPUTED", () => {
  assert.equal(computePaymentStatus(1000, 0), "UNPAID");
  assert.equal(computePaymentStatus(1000, 500), "PARTIALLY_PAID");
  assert.equal(computePaymentStatus(1000, 1000), "PAID");
  assert.equal(computePaymentStatus(1000, 1200), "PAID");
  assert.equal(computePaymentStatus(1000, 500, true), "DISPUTED");
});

test("input schemas reject invalid budgets and inverted salary ranges", () => {
  assert.equal(ServiceRequestInput.safeParse({ title: "Fix wire", trade: "Electrician", requiredSkills: ["Wiring"], location: "Hyd", budgetAmount: 0 }).success, false);
  assert.equal(MonthlyVacancyInput.safeParse({ title: "Tech", trade: "Electrician", requiredSkills: ["Wiring"], location: "Hyd", salaryMin: 25000, salaryMax: 18000 }).success, false);
});

test("explainable matching provides transparent reasons without AI % claims", () => {
  const s = createDemoMarketplaceState();
  const reqMatch = matchWorkerToRequest(s.workerSelf, s.serviceRequests[0]);
  assert.equal(reqMatch.tradeMatch, true);
  assert.equal(reqMatch.locationMatch, true);
  assert.equal(reqMatch.matchedSkills.length, 2);
  assert.ok(reqMatch.reasons.every((r) => !/%/.test(r)), "no fake % accuracy claims");

  const vacMatch = matchWorkerToVacancy(s.workerSelf, s.vacancies[0]);
  assert.equal(vacMatch.experienceMatch, true);
  assert.equal(vacMatch.budgetMatch, true);
});

test("end-to-end daily service request + monthly contract + payment recording workflow", () => {
  let s = createDemoMarketplaceState();
  const req = s.serviceRequests[0];
  const now = new Date().toISOString();

  // Worker expresses interest -> Offer -> Accept -> Start -> Complete -> Payment -> Close
  s = {
    ...s,
    engagements: [
      ...s.engagements,
      {
        id: "e-test",
        requestId: req.id,
        workerUserId: DEMO_WORKER_ID,
        workerName: s.workerSelf.displayName,
        status: "WORKER_INTERESTED",
        workerNote: "",
        offerAmount: null,
        agreedAmount: null,
        consentAt: now,
        shareContact: false,
        createdAt: now,
        updatedAt: now,
        demo: true,
      },
    ],
  };
  s = transitionDemoDaily(s, "e-test", "OFFERED", { offerAmount: 1100 });
  s = transitionDemoDaily(s, "e-test", "ACCEPTED");
  assert.equal(s.engagements.find((e) => e.id === "e-test")?.agreedAmount, 1100);
  s = transitionDemoDaily(s, "e-test", "IN_PROGRESS");
  s = transitionDemoDaily(s, "e-test", "COMPLETED");
  s = recordDemoPayment(s, {
    workerUserId: DEMO_WORKER_ID,
    kind: "daily",
    refId: req.id,
    label: req.title,
    agreedAmount: 1100,
    amountPaid: 500,
  });
  assert.equal(s.payments[0].status, "PARTIALLY_PAID");
  s = transitionDemoDaily(s, "e-test", "PAYMENT_RECORDED");
  s = transitionDemoDaily(s, "e-test", "CLOSED");
  assert.equal(s.engagements.find((e) => e.id === "e-test")?.status, "CLOSED");

  // Monthly application -> Shortlist -> Offer -> Accept -> Active -> Completed
  s = {
    ...s,
    applications: [
      {
        id: "a-test",
        vacancyId: s.vacancies[0].id,
        workerUserId: DEMO_WORKER_ID,
        workerName: s.workerSelf.displayName,
        status: "APPLICATIONS_RECEIVED",
        coverNote: "",
        offerSalary: null,
        offerDurationMonths: null,
        offerTerms: "",
        consentAt: now,
        shareContact: false,
        createdAt: now,
        updatedAt: now,
        demo: true,
      },
    ],
  };
  s = transitionDemoMonthly(s, "a-test", "SHORTLISTED");
  s = transitionDemoMonthly(s, "a-test", "OFFER_SENT", { salary: 20000, durationMonths: 12, terms: "Mon–Sat" });
  s = transitionDemoMonthly(s, "a-test", "ACCEPTED");
  s = transitionDemoMonthly(s, "a-test", "ACTIVE_EMPLOYMENT");
  s = transitionDemoMonthly(s, "a-test", "COMPLETED");
  assert.equal(s.applications[0].status, "COMPLETED");
});

test("actor authorization guards prevent role spoofing on daily & monthly transitions", () => {
  // Worker cannot issue offers, record payments, or close requests
  assert.equal(canActorTransitionDaily(false, "OFFERED"), false);
  assert.equal(canActorTransitionDaily(false, "PAYMENT_RECORDED"), false);
  assert.equal(canActorTransitionDaily(false, "CLOSED"), false);
  assert.equal(canActorTransitionDaily(false, "WORKER_INTERESTED"), true);
  assert.equal(canActorTransitionDaily(false, "ACCEPTED"), true);

  // Employer cannot accept offers or apply as a worker
  assert.equal(canActorTransitionDaily(true, "WORKER_INTERESTED"), false);
  assert.equal(canActorTransitionDaily(true, "ACCEPTED"), false);
  assert.equal(canActorTransitionDaily(true, "OFFERED"), true);
  assert.equal(canActorTransitionDaily(true, "PAYMENT_RECORDED"), true);
  assert.equal(canActorTransitionDaily(true, "CLOSED"), true);

  // Monthly guards
  assert.equal(canActorTransitionMonthly(false, "OFFER_SENT"), false);
  assert.equal(canActorTransitionMonthly(false, "SHORTLISTED"), false);
  assert.equal(canActorTransitionMonthly(false, "ACCEPTED"), true);
  assert.equal(canActorTransitionMonthly(false, "WITHDRAWN"), true);
  assert.equal(canActorTransitionMonthly(true, "APPLICATIONS_RECEIVED"), false);
  assert.equal(canActorTransitionMonthly(true, "ACCEPTED"), false);
  assert.equal(canActorTransitionMonthly(true, "OFFER_SENT"), true);
  assert.equal(canActorTransitionMonthly(true, "ACTIVE_EMPLOYMENT"), true);
});

test("FeedbackInput validates rating bounds and required references", () => {
  assert.equal(FeedbackInput.safeParse({ toUserId: "u2", kind: "daily", refId: "r1", rating: 5, comment: "Great" }).success, true);
  assert.equal(FeedbackInput.safeParse({ toUserId: "u2", kind: "daily", refId: "r1", rating: 6, comment: "" }).success, false);
  assert.equal(FeedbackInput.safeParse({ toUserId: "u2", kind: "daily", refId: "r1", rating: 0, comment: "" }).success, false);
});

console.log(`check-marketplace: ${passed} passed`);
