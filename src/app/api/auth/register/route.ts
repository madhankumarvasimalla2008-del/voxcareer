// DEMO account sign-up: single auth system for both Worker and Company accounts (no email verification).
// Additive fields (`role`, `language`, `occupation`, `company`) run inside ONE PostgreSQL transaction
// so a failure in role or company profile creation rolls back demo_users atomically (no orphaned users).
// `admin` role is NEVER accepted from the client.
import { z } from "zod";
import { createSession, hashPassword, Registration, type DemoUser } from "@/lib/server/accounts";
import { setSessionCookie } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { clientIp, hit, REGISTER_IP, tooMany } from "@/lib/server/rate-limit";
import { DEFAULT, toRow } from "@/lib/cloud";
import { emptyWorkerDraft } from "@/features/worker-onboarding/model";
import { ASSIGNABLE_ROLES, CompanyInput } from "@/features/marketplace/types";
import type { OccupationId } from "@/features/worker-entry/translations";

const KNOWN_TRADES = new Set<OccupationId>(["mechanic", "electrician", "plumber", "carpenter", "welder", "painter", "driver", "tailor"]);

const RoleRegistration = Registration.extend({
  role: z.enum(ASSIGNABLE_ROLES).optional(),
  language: z.enum(["en", "te", "hi"]).optional(),
  occupation: z.string().trim().max(80).optional(),
  company: CompanyInput.optional(),
}).refine((d) => d.role !== "employer" || !!d.company, {
  message: "Company details are required for company registration.",
});

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const raw = await req.json().catch(() => null);
    if (raw && typeof raw === "object" && "role" in raw && (raw as { role?: unknown }).role === "admin") {
      throw new HttpError(403, "Admin role cannot be self-assigned.");
    }
    const body = RoleRegistration.safeParse(raw);
    if (!body.success) throw new HttpError(400, body.error.issues[0]?.message ?? "Check the form and try again.");

    const pool = db();
    const perIp = await hit(pool, REGISTER_IP, [clientIp(req)]); // counted for valid sign-up attempts, before any work
    if (!perIp.allowed) return tooMany(perIp, "new accounts from your network");

    const role = body.data.role ?? "worker";
    const hash = await hashPassword(body.data.password);
    const client = await pool.connect();
    let user: DemoUser;
    let companyCreated = false;
    try {
      await client.query("begin");
      const { rows } = await client.query<DemoUser>(
        "insert into demo_users (email, name, password_hash) values ($1, $2, $3) returning id, email, name",
        [body.data.email, body.data.name, hash],
      );
      user = rows[0];
      const lang = body.data.language ?? "en";
      const occRaw = body.data.occupation?.trim() ?? "";
      const workerDraft =
        role === "worker" && occRaw
          ? {
              ...emptyWorkerDraft(lang),
              occupation: (KNOWN_TRADES.has(occRaw as OccupationId) ? occRaw : "") as OccupationId | "",
              occupationCustom: KNOWN_TRADES.has(occRaw as OccupationId) ? "" : occRaw,
            }
          : null;
      const row = toRow({
        ...DEFAULT,
        prefs: {
          ...DEFAULT.prefs,
          name: body.data.name,
          language: lang,
        },
        workerOnboarding: workerDraft,
      });
      await client.query("insert into demo_profiles (user_id, prefs, workspace) values ($1, $2, $3)", [
        user.id,
        row.prefs,
        row.workspace,
      ]);

      // Savepoint lets minimal dev DBs without mp_* tables (42P01) still register cleanly,
      // while ANY real failure rolls back the entire transaction atomically (no orphaned user).
      await client.query("savepoint mp_setup");
      try {
        await client.query(
          "insert into mp_user_roles (user_id, role, updated_at) values ($1, $2, now()) on conflict (user_id) do nothing",
          [user.id, role],
        );
        if (role === "worker" && occRaw) {
          await client.query(
            `insert into mp_worker_availability (
               user_id, display_name, occupation, skills, experience_years, location,
               travel_radius_km, available, job_types, expected_daily_rate, expected_monthly_salary,
               languages, share_contact_consent, verification_status, updated_at
             ) values ($1, $2, $3, '[]'::jsonb, 0, '', 10, true, '["daily","monthly"]'::jsonb, 0, 0, $4::jsonb, false, 'not_verified', now())
             on conflict (user_id) do nothing`,
            [user.id, body.data.name, occRaw, JSON.stringify([lang])],
          );
        }
        if (role === "employer" && body.data.company) {
          await client.query(
            `insert into mp_company_profiles (
               owner_user_id, name, trade_focus, location, description, contact_note, verification_status, updated_at
             ) values ($1, $2, $3, $4, $5, $6, 'not_verified', now())`,
            [
              user.id,
              body.data.company.name,
              body.data.company.tradeFocus,
              body.data.company.location,
              body.data.company.description,
              body.data.company.contactNote,
            ],
          );
          companyCreated = true;
        }
        await client.query("release savepoint mp_setup");
      } catch (e) {
        if ((e as { code?: string })?.code === "42P01") {
          await client.query("rollback to savepoint mp_setup");
        } else {
          throw e;
        }
      }
      await client.query("commit");
    } catch (e) {
      await client.query("rollback").catch(() => {});
      if ((e as { code?: string }).code === "23505") {
        throw new HttpError(409, "An account with this email already exists. Log in instead.");
      }
      throw e;
    } finally {
      client.release();
    }

    // Session creation runs only after the user + role + company commit succeeded.
    await setSessionCookie(await createSession(pool, user.id));
    return Response.json(
      { user, role, companyCreated, verificationStatus: "not_verified" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return errorResponse(e, "api/auth/register");
  }
}
