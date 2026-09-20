import { Router } from "express";
import type { ResponseRepository } from "../repositories/ResponseRepository";
import { sanitizeAnswers } from "../logic/answers";
import {
  deriveFlags,
  evaluateEligibility,
  scoreAttentionChecks,
  validateCompletion,
  validateStateConsistency,
} from "../logic/validation";
import { content, sectionOrder } from "../content";
import type { ResponseStatus } from "../types/content";

const DRAFT_STATUSES: ResponseStatus[] = ["in_progress", "terminated"];

export function createPublicRouter(repository: ResponseRepository): Router {
  const router = Router();

  // Metadata instrumen untuk klien yang ingin memverifikasi versi konten.
  router.get("/instrument", (_req, res) => {
    res.json({
      meta: content.meta,
      variantOrder: sectionOrder,
      totalLikertStatements: content.likertItems.length,
    });
  });

  router.post("/sessions", async (_req, res, next) => {
    try {
      const session = await repository.createSession();
      res.status(201).json({
        sessionId: session.sessionId,
        variant: session.variant,
        sectionOrder: sectionOrder[session.variant],
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/sessions/:sessionId", async (req, res, next) => {
    try {
      const record = await repository.restoreDraft(req.params.sessionId);
      if (!record) {
        res.status(404).json({ error: "not_found", message: "Sesi tidak ditemukan." });
        return;
      }
      res.json({
        sessionId: record.sessionId,
        variant: record.variant,
        status: record.status,
        terminatedAtQuestion: record.terminatedAtQuestion,
        selectedReference: record.selectedReference,
        answers: record.answers,
        currentStep: record.currentStep,
        updatedAt: record.updatedAt,
        submittedAt: record.submittedAt,
        sectionOrder: sectionOrder[record.variant],
      });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/sessions/:sessionId", async (req, res, next) => {
    try {
      const body = req.body ?? {};
      const answers = sanitizeAnswers(body.answers);
      const requestedStatus = typeof body.status === "string" ? (body.status as ResponseStatus) : undefined;

      if (requestedStatus && !DRAFT_STATUSES.includes(requestedStatus)) {
        res.status(400).json({
          error: "invalid_status",
          message: "Status hanya dapat berupa in_progress atau terminated pada penyimpanan draf.",
        });
        return;
      }

      // Terminasi hanya diterima bila memang gagal kriteria penyaringan pada data yang dikirim.
      if (requestedStatus === "terminated") {
        const eligibility = evaluateEligibility(answers);
        if (eligibility.eligible) {
          res.status(400).json({
            error: "invalid_termination",
            message: "Jawaban yang dikirim masih memenuhi kriteria kelayakan.",
          });
          return;
        }
      }

      const attention = scoreAttentionChecks(answers);
      const flags = deriveFlags(attention);
      const reference = typeof body.selectedReference === "string" ? body.selectedReference.slice(0, 300) : undefined;

      await repository.saveDraft(req.params.sessionId, {
        answers,
        status: requestedStatus,
        terminatedAtQuestion:
          typeof body.terminatedAtQuestion === "string" ? body.terminatedAtQuestion.slice(0, 20) : undefined,
        selectedReference: reference,
        attentionChecks: attention,
        exclusionFlag: flags.exclusionFlag,
        reviewFlag: flags.reviewFlag,
        currentStep: Number.isInteger(body.currentStep) ? Number(body.currentStep) : undefined,
      });

      res.json({ saved: true, savedAt: new Date().toISOString() });
    } catch (error) {
      next(error);
    }
  });

  router.post("/sessions/:sessionId/submit", async (req, res, next) => {
    try {
      const record = await repository.restoreDraft(req.params.sessionId);
      if (!record) {
        res.status(404).json({ error: "not_found", message: "Sesi tidak ditemukan." });
        return;
      }
      if (record.status === "completed") {
        res.status(409).json({ error: "already_completed", message: "Sesi ini sudah diselesaikan." });
        return;
      }

      const answers = sanitizeAnswers(req.body?.answers);
      const reference =
        typeof req.body?.selectedReference === "string"
          ? req.body.selectedReference.slice(0, 300)
          : record.selectedReference;

      const completion = validateCompletion(answers);
      const consistency = validateStateConsistency(answers, reference);
      const errors = [...completion.errors, ...consistency];

      if (errors.length > 0) {
        res.status(422).json({
          error: "validation_failed",
          message: "Beberapa bagian belum lengkap atau tidak konsisten.",
          errors,
        });
        return;
      }

      const attention = scoreAttentionChecks(answers);
      const flags = deriveFlags(attention);

      await repository.submitResponse(req.params.sessionId, {
        answers,
        selectedReference: reference,
        attentionChecks: attention,
        exclusionFlag: flags.exclusionFlag,
        reviewFlag: flags.reviewFlag,
        currentStep: Number.isInteger(req.body?.currentStep) ? Number(req.body.currentStep) : record.currentStep,
      });

      res.json({ status: "completed", submittedAt: new Date().toISOString() });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
