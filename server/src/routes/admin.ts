import { Router } from "express";
import { config, useSecureCookie } from "../config";
import {
  ADMIN_COOKIE,
  adminAuth,
  clientKey,
  createLoginRateLimit,
  signAdminToken,
  verifyAdminCredentials,
} from "../auth/adminAuth";
import type { LoginAttemptStore } from "../auth/loginAttempts";
import { MemoryLoginAttemptStore } from "../auth/loginAttempts";
import type { ResponseRepository } from "../repositories/ResponseRepository";
import { streamResponsesWorkbook } from "../export/xlsxExport";
import { content, sectionAQuestions, sectionBQuestions, likertItems, sectionOrder } from "../content";
import type { ResponseFilter, ResponseStatus, Variant } from "../types/content";

function parseFilter(query: Record<string, unknown>): ResponseFilter {
  const filter: ResponseFilter = {};
  const status = String(query.status ?? "");
  const variant = String(query.variant ?? "");
  const flag = String(query.flag ?? "");

  if (["in_progress", "terminated", "completed"].includes(status)) filter.status = status as ResponseStatus;
  if (["A", "B"].includes(variant)) filter.variant = variant as Variant;
  if (["exclusion", "review", "clean"].includes(flag)) filter.flag = flag as ResponseFilter["flag"];

  return filter;
}

export function createAdminRouter(
  repository: ResponseRepository,
  loginAttempts: LoginAttemptStore = new MemoryLoginAttemptStore(),
): Router {
  const router = Router();
  const loginRateLimit = createLoginRateLimit(loginAttempts);

  router.post("/login", loginRateLimit, async (req, res, next) => {
    try {
      const username = String(req.body?.username ?? "");
      const password = String(req.body?.password ?? "");

      const valid = await verifyAdminCredentials(username, password);
      if (!valid) {
        await loginAttempts.registerFailure(clientKey(req));
        res.status(401).json({ error: "invalid_credentials", message: "Nama pengguna atau kata sandi tidak cocok." });
        return;
      }

      await loginAttempts.clear(clientKey(req));
      res.cookie(ADMIN_COOKIE, signAdminToken(username), {
        httpOnly: true,
        secure: useSecureCookie,
        sameSite: "strict",
        maxAge: config.jwtTtlSeconds * 1000,
        path: "/",
      });
      res.json({ username });
    } catch (error) {
      next(error);
    }
  });

  router.post("/logout", (_req, res) => {
    res.clearCookie(ADMIN_COOKIE, { path: "/" });
    res.json({ loggedOut: true });
  });

  router.get("/me", adminAuth, (_req, res) => {
    res.json({ username: res.locals.adminUser });
  });

  router.get("/stats", adminAuth, async (_req, res, next) => {
    try {
      res.json(await repository.getStats());
    } catch (error) {
      next(error);
    }
  });

  router.get("/responses", adminAuth, async (req, res, next) => {
    try {
      const filter = parseFilter(req.query as Record<string, unknown>);
      res.json({ items: await repository.listResponses(filter), filter });
    } catch (error) {
      next(error);
    }
  });

  router.get("/responses/:sessionId", adminAuth, async (req, res, next) => {
    try {
      const record = await repository.getResponseById(req.params.sessionId);
      if (!record) {
        res.status(404).json({ error: "not_found", message: "Respons tidak ditemukan." });
        return;
      }
      res.json({ record, sectionOrder: sectionOrder[record.variant] });
    } catch (error) {
      next(error);
    }
  });

  /**
   * Struktur instrumen untuk merender detail respons per bagian. Catatan metodologis
   * peneliti sengaja tidak ikut dikirim: dashboard hanya butuh kode, teks, dan urutan.
   */
  router.get("/instrument", adminAuth, (_req, res) => {
    res.json({
      meta: content.meta,
      consent: { code: content.consent.id, text: content.consent.statement, options: content.consent.options },
      sectionA: {
        heading: content.sectionA.heading,
        questions: sectionAQuestions.map((question) => ({
          code: question.code,
          text: question.text,
          type: question.type,
          group: question.group,
          options: question.options ?? [],
        })),
      },
      sectionB: {
        heading: content.sectionB.heading,
        questions: sectionBQuestions.map((question) => ({
          code: question.code,
          text: question.text,
          type: question.type,
          group: question.group,
          options: question.options ?? [],
        })),
      },
      sections: content.sections,
      likertItems,
      likertScale: content.likertScale.scale,
      attentionChecks: content.attentionChecks,
      referenceNote: sectionAQuestions.find((question) => question.code === "A11")?.note ?? "",
    });
  });

  router.get("/export/xlsx", adminAuth, async (req, res, next) => {
    try {
      const includeIncomplete = String(req.query.includeIncomplete ?? "false") === "true";
      const filter: ResponseFilter = includeIncomplete ? {} : { status: "completed" };
      const records = await repository.listFullResponses(filter);
      const stats = await repository.getStats();

      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="kuisioner-responses-${stamp}.xlsx"`);

      await streamResponsesWorkbook(records, stats, res);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
