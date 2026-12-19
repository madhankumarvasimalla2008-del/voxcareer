// Run: npm run check:roles. Offline security tests for role selection, registration isolation, and RBAC guards.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultRouteForRole, isPublicPath, safeNext } from "../src/lib/cloud";
import {
  ASSIGNABLE_ROLES,
  canActorTransitionDaily,
  canActorTransitionMonthly,
  CompanyInput,
} from "../src/features/marketplace/types";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

test("role selection & separate registration routes are public; role dashboards are protected", () => {
  assert.equal(isPublicPath("/register"), true);
  assert.equal(isPublicPath("/register/worker"), true);
  assert.equal(isPublicPath("/register/company"), true);
  assert.equal(isPublicPath("/worker/dashboard"), false);
  assert.equal(isPublicPath("/company/dashboard"), false);
});

test("safeNext blocks redirect loops to /register/worker and /register/company", () => {
  assert.equal(safeNext("/register/worker"), "/dashboard");
  assert.equal(safeNext("/register/company"), "/dashboard");
  assert.equal(safeNext("/worker/dashboard"), "/worker/dashboard");
  assert.equal(safeNext("/company/dashboard"), "/company/dashboard");
});

test("admin role cannot be self-assigned", () => {
  assert.deepEqual(ASSIGNABLE_ROLES, ["worker", "employer"]);
  assert.ok(!(ASSIGNABLE_ROLES as readonly string[]).includes("admin"));
});

test("CompanyInput enforces business name and location", () => {
  assert.equal(CompanyInput.safeParse({ name: "", location: "Hyderabad" }).success, false);
  assert.equal(CompanyInput.safeParse({ name: "Demo Electricals", location: "" }).success, false);
  assert.equal(CompanyInput.safeParse({ name: "Demo Electricals", location: "Hyderabad" }).success, true);
});

test("server-side actor guards block cross-role operations", () => {
  assert.equal(canActorTransitionDaily(false, "OFFERED"), false);
  assert.equal(canActorTransitionDaily(false, "PAYMENT_RECORDED"), false);
  assert.equal(canActorTransitionDaily(true, "WORKER_INTERESTED"), false);
  assert.equal(canActorTransitionMonthly(false, "SHORTLISTED"), false);
  assert.equal(canActorTransitionMonthly(false, "OFFER_SENT"), false);
  assert.equal(canActorTransitionMonthly(true, "APPLICATIONS_RECEIVED"), false);
  assert.equal(canActorTransitionMonthly(true, "WITHDRAWN"), false);
});

test("API routes enforce assignInitialRole (no silent overwrite), requireRole, and block admin registration", () => {
  const meRoute = readFileSync("src/app/api/marketplace/me/route.ts", "utf8");
  assert.ok(meRoute.includes("assignInitialRole"), "me route must use assignInitialRole");
  assert.ok(!meRoute.includes("setUserRole"), "me route must not silently overwrite roles");

  const registerRoute = readFileSync("src/app/api/auth/register/route.ts", "utf8");
  assert.ok(registerRoute.includes('=== "admin"'), "register route must explicitly reject admin");
  assert.ok(registerRoute.includes("begin") && registerRoute.includes("rollback"), "register route must be atomic");
  assert.ok(registerRoute.includes("savepoint mp_setup"), "register route must isolate optional 42P01 via savepoint");
  assert.ok(registerRoute.includes("Company details are required"), "employer registration must require company profile");

  const companyRoute = readFileSync("src/app/api/marketplace/company/route.ts", "utf8");
  assert.ok(companyRoute.includes('requireRole(pool, user.id, ["employer", "admin"])'));

  const availRoute = readFileSync("src/app/api/marketplace/availability/route.ts", "utf8");
  assert.ok(availRoute.includes('requireRole(pool, user.id, ["worker", "admin"])'));

  const mpServer = readFileSync("src/lib/server/marketplace.ts", "utf8");
  assert.ok(mpServer.includes("on conflict (user_id) do nothing"), "assignInitialRole must never overwrite existing role");
});

test("role-based post-login redirects follow server-verified roles and preserve explicit safe next", () => {
  assert.equal(defaultRouteForRole("worker"), "/worker/dashboard");
  assert.equal(defaultRouteForRole("employer"), "/company/dashboard");
  assert.equal(defaultRouteForRole("admin"), "/dashboard");
  assert.equal(defaultRouteForRole(undefined), "/dashboard");
  assert.equal(defaultRouteForRole("unknown"), "/dashboard");

  // Explicit safe same-origin next wins over default
  assert.equal(safeNext("/resume"), "/resume");
  assert.equal(safeNext("//evil.example"), "/dashboard");

  const loginRoute = readFileSync("src/app/api/auth/login/route.ts", "utf8");
  assert.ok(loginRoute.includes("getUserRole(pool, user.id)"), "login must load role server-side");
  assert.ok(loginRoute.includes("{ user, role }"), "login must return server-verified role");

  const loginPage = readFileSync("src/app/(auth)/login/page.tsx", "utf8");
  assert.ok(loginPage.includes("rawNext ? safeNext(rawNext) : defaultRouteForRole(res.role)"));
});

test("worker occupation selected at registration is persisted in onboarding draft and availability", () => {
  const registerRoute = readFileSync("src/app/api/auth/register/route.ts", "utf8");
  assert.ok(registerRoute.includes("workerOnboarding: workerDraft"));
  assert.ok(registerRoute.includes("insert into mp_worker_availability"));
  assert.ok(registerRoute.includes("demo_profiles (user_id, prefs, workspace)"));
});

console.log(`check-role-security: ${passed} passed`);
