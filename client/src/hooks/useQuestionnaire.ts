import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, api } from "../lib/api";
import { clearLocalSession, isStorageAvailable, loadLocalSession, saveLocalSession } from "../lib/storage";
import { evaluateEligibility } from "../questionnaire/logic/eligibility";
import { ANSWER_KEYS, instrument, likertItems, sectionB } from "../questionnaire/logic/instrument";
import { buildSteps, stepIndexForSection, type Step } from "../questionnaire/logic/steps";
import {
  validateBasis,
  validateProfile,
  validateScreening,
  validateSection,
  type FieldIssue,
} from "../questionnaire/validation/pageValidation";
import type { AnswerMap, AnswerValue, SectionId, SectionValidationError, Variant } from "../questionnaire/types/content";

export type Phase = "loading" | "ready" | "terminated" | "completed";
export type SaveState = "idle" | "saving" | "saved" | "error";

const SESSION_PARAM = "s";
const AUTOSAVE_DELAY = 1200;

function readSessionIdFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get(SESSION_PARAM);
}

function writeSessionIdToUrl(sessionId: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set(SESSION_PARAM, sessionId);
  window.history.replaceState({}, "", url.toString());
}

function removeSessionIdFromUrl(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete(SESSION_PARAM);
  window.history.replaceState({}, "", url.toString());
}

const downstreamCodes = [...sectionB.questions.map((question) => question.code), ...likertItems.map((item) => item.code)];

function clearDownstream(answers: AnswerMap): AnswerMap {
  const next: AnswerMap = {};
  for (const [key, value] of Object.entries(answers)) {
    if (downstreamCodes.includes(key)) continue;
    next[key] = value;
  }
  return next;
}

function clearSections(answers: AnswerMap, sectionIds: SectionId[]): AnswerMap {
  const codes = likertItems.filter((item) => sectionIds.includes(item.section)).map((item) => item.code);
  const next: AnswerMap = { ...answers };
  for (const code of codes) delete next[code];
  return next;
}

function hasAnswersIn(answers: AnswerMap, sectionIds: SectionId[]): boolean {
  return likertItems
    .filter((item) => sectionIds.includes(item.section))
    .some((item) => answers[item.code] !== undefined && answers[item.code] !== "");
}

export interface QuestionnaireController {
  phase: Phase;
  steps: Step[];
  step: Step | null;
  stepIndex: number;
  variant: Variant | null;
  answers: AnswerMap;
  issues: FieldIssue[];
  saveState: SaveState;
  storageAvailable: boolean;
  submitting: boolean;
  submitErrors: SectionValidationError[];
  submitMessage: string | null;
  blockingError: string | null;
  resumeAvailable: boolean;
  terminatedAtQuestion: string | null;
  selectedReference: string | null;
  pendingReference: string | null;
  setAnswer: (code: string, value: AnswerValue) => void;
  goNext: () => Promise<void>;
  goBack: () => void;
  goToSection: (sectionId: string) => void;
  resume: () => void;
  restart: () => Promise<void>;
  confirmReferenceChange: () => Promise<void>;
  cancelReferenceChange: () => void;
  retrySubmit: () => Promise<void>;
}

export function useQuestionnaire(): QuestionnaireController {
  const [phase, setPhase] = useState<Phase>("loading");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [variant, setVariant] = useState<Variant | null>(null);
  const [sectionOrder, setSectionOrder] = useState<SectionId[]>(instrument.randomization.variantA);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [stepIndex, setStepIndex] = useState(0);
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [submitting, setSubmitting] = useState(false);
  const [submitErrors, setSubmitErrors] = useState<SectionValidationError[]>([]);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [blockingError, setBlockingError] = useState<string | null>(null);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [terminatedAtQuestion, setTerminatedAtQuestion] = useState<string | null>(null);
  const [selectedReference, setSelectedReference] = useState<string | null>(null);
  const [pendingReference, setPendingReference] = useState<string | null>(null);

  const storageAvailable = useMemo(() => isStorageAvailable(), []);
  const steps = useMemo(() => buildSteps(sectionOrder), [sectionOrder]);
  const step = phase === "ready" ? (steps[stepIndex] ?? null) : null;
  const autosaveTimer = useRef<number | null>(null);
  const dirty = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function restore() {
      const candidate = readSessionIdFromUrl() ?? loadLocalSession()?.sessionId ?? null;
      if (!candidate) {
        setPhase("ready");
        return;
      }
      try {
        const state = await api.getSession(candidate);
        if (cancelled) return;

        setSessionId(state.sessionId);
        setVariant(state.variant);
        setSectionOrder(state.sectionOrder);
        setAnswers(state.answers ?? {});
        setSelectedReference(state.selectedReference ?? null);
        writeSessionIdToUrl(state.sessionId);
        saveLocalSession({ sessionId: state.sessionId, variant: state.variant, updatedAt: state.updatedAt });

        if (state.status === "completed") {
          setPhase("completed");
          return;
        }
        if (state.status === "terminated") {
          setTerminatedAtQuestion(state.terminatedAtQuestion ?? null);
          setPhase("terminated");
          return;
        }

        const answered = Object.keys(state.answers ?? {}).length > 0;
        setStepIndex(Math.min(state.currentStep ?? 0, buildSteps(state.sectionOrder).length - 1));
        setResumeAvailable(answered);
        setPhase("ready");
      } catch {
        if (cancelled) return;
        clearLocalSession();
        removeSessionIdFromUrl();
        setPhase("ready");
      }
    }

    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback(
    async (override?: { answers?: AnswerMap; currentStep?: number; reference?: string | null }) => {
      if (!sessionId) return;
      setSaveState("saving");
      try {
        await api.saveDraft(sessionId, {
          answers: override?.answers ?? answers,
          currentStep: override?.currentStep ?? stepIndex,
          selectedReference: (override?.reference ?? selectedReference) ?? undefined,
        });
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    },
    [answers, sessionId, stepIndex, selectedReference],
  );

  // Autosave hibrida: localStorage menyimpan penanda sesi, server menyimpan isinya.
  useEffect(() => {
    if (!sessionId || phase !== "ready" || !dirty.current) return;
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => {
      void persist();
    }, AUTOSAVE_DELAY);

    return () => {
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
  }, [answers, stepIndex, sessionId, phase, persist]);

  const setAnswer = useCallback((code: string, value: AnswerValue) => {
    dirty.current = true;
    setAnswers((current) => ({ ...current, [code]: value }));
    setIssues((current) => current.filter((issue) => issue.code !== code));
  }, []);

  const ensureSession = useCallback(async (): Promise<string> => {
    if (sessionId) return sessionId;
    const created = await api.createSession();
    setSessionId(created.sessionId);
    setVariant(created.variant);
    setSectionOrder(created.sectionOrder);
    writeSessionIdToUrl(created.sessionId);
    saveLocalSession({ sessionId: created.sessionId, variant: created.variant, updatedAt: new Date().toISOString() });
    return created.sessionId;
  }, [sessionId]);

  const terminate = useCallback(
    async (code: string, currentAnswers: AnswerMap) => {
      const pruned = clearDownstream(currentAnswers);
      setAnswers(pruned);
      setTerminatedAtQuestion(code);
      setPhase("terminated");
      clearLocalSession();

      const id = sessionId ?? (await ensureSession());
      try {
        await api.saveDraft(id, {
          answers: pruned,
          status: "terminated",
          terminatedAtQuestion: code,
          currentStep: stepIndex,
        });
      } catch {
        setSaveState("error");
      }
    },
    [ensureSession, sessionId, stepIndex],
  );

  const submit = useCallback(
    async (finalAnswers: AnswerMap) => {
      const id = sessionId ?? (await ensureSession());
      setSubmitting(true);
      setSubmitMessage(null);
      try {
        await api.submit(id, finalAnswers, selectedReference ?? undefined, stepIndex);
        setSubmitErrors([]);
        clearLocalSession();
        setPhase("completed");
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
          const payload = error.payload as { errors?: SectionValidationError[] };
          setSubmitErrors(payload.errors ?? []);
          setSubmitMessage("Beberapa bagian belum lengkap. Periksa daftar di bawah ini.");
        } else if (error instanceof ApiError && error.status === 409) {
          setPhase("completed");
        } else {
          setSubmitMessage("Jawaban Anda belum berhasil dikirim.");
        }
      } finally {
        setSubmitting(false);
      }
    },
    [ensureSession, selectedReference, sessionId, stepIndex],
  );

  const advance = useCallback(
    async (nextIndex: number, nextAnswers?: AnswerMap, reference?: string | null) => {
      setIssues([]);
      setStepIndex(nextIndex);
      window.scrollTo({ top: 0, behavior: "auto" });
      await persist({ answers: nextAnswers, currentStep: nextIndex, reference });
    },
    [persist],
  );

  const runNext = useCallback(async () => {
    const current = steps[stepIndex];
    if (!current) return;

    if (current.kind === "consent") {
      const consentValue = String(answers[ANSWER_KEYS.consent] ?? "");
      if (!consentValue) {
        setIssues([{ code: ANSWER_KEYS.consent, message: "Pilih salah satu untuk melanjutkan." }]);
        return;
      }
      await ensureSession();
      if (consentValue !== "setuju") {
        await terminate(ANSWER_KEYS.consent, answers);
        return;
      }
      await advance(stepIndex + 1);
      return;
    }

    if (current.kind === "screening") {
      const found = validateScreening(answers);
      if (found.length > 0) {
        setIssues(found);
        return;
      }
      const eligibility = evaluateEligibility(answers);
      if (!eligibility.eligible) {
        await terminate(eligibility.failedAt ?? "A", answers);
        return;
      }
      await advance(stepIndex + 1);
      return;
    }

    if (current.kind === "basis") {
      const found = validateBasis(answers);
      if (found.length > 0) {
        setIssues(found);
        return;
      }
      if (String(answers.A11 ?? "") === "tidak") {
        await terminate("A11", answers);
        return;
      }
      const reference = String(answers[ANSWER_KEYS.reference] ?? "").trim();
      const changed = selectedReference !== null && reference !== selectedReference;
      if (changed && hasAnswersIn(answers, ["C", "I"])) {
        setPendingReference(reference);
        return;
      }
      setSelectedReference(reference);
      await advance(stepIndex + 1, answers, reference);
      return;
    }

    if (current.kind === "profile") {
      const found = validateProfile(answers);
      if (found.length > 0) {
        setIssues(found);
        return;
      }
      await advance(stepIndex + 1);
      return;
    }

    const found = validateSection(current.sectionId, answers);
    if (found.length > 0) {
      setIssues(found);
      return;
    }

    const isLast = stepIndex === steps.length - 1;
    if (isLast) {
      await submit(answers);
      return;
    }
    await advance(stepIndex + 1);
  }, [advance, answers, ensureSession, selectedReference, stepIndex, steps, submit, terminate]);

  /**
   * Kegagalan di dalam runNext sebelumnya hilang tanpa jejak. Tombol memanggilnya
   * dengan void, jadi promise yang ditolak tidak pernah ditangani dan tombol tampak
   * mati tanpa satu pesan pun. Titik paling rawan adalah langkah persetujuan, karena
   * di situlah aplikasi melakukan permintaan API pertamanya lewat ensureSession:
   * kesalahan konfigurasi server justru paling mungkin muncul tepat di sana.
   */
  const goNext = useCallback(async () => {
    setBlockingError(null);
    try {
      await runNext();
    } catch (error) {
      setSaveState("error");
      setBlockingError(
        error instanceof ApiError
          ? `Server membalas ${error.status}. ${error.message}`
          : "Tidak dapat menghubungi server. Periksa koneksi Anda lalu coba lagi.",
      );
    }
  }, [runNext]);

  const goBack = useCallback(() => {
    if (stepIndex === 0) return;
    setIssues([]);
    setSubmitErrors([]);
    setSubmitMessage(null);
    setBlockingError(null);
    setStepIndex(stepIndex - 1);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [stepIndex]);

  const goToSection = useCallback(
    (sectionId: string) => {
      const index = stepIndexForSection(steps, sectionId);
      if (index < 0) return;
      setIssues([]);
      setStepIndex(index);
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [steps],
  );

  const resume = useCallback(() => {
    setResumeAvailable(false);
  }, []);

  const restart = useCallback(async () => {
    clearLocalSession();
    removeSessionIdFromUrl();
    setSessionId(null);
    setVariant(null);
    setAnswers({});
    setSelectedReference(null);
    setTerminatedAtQuestion(null);
    setSubmitErrors([]);
    setSubmitMessage(null);
    setIssues([]);
    setStepIndex(0);
    setResumeAvailable(false);
    setSaveState("idle");
    dirty.current = false;
    setPhase("ready");
  }, []);

  const confirmReferenceChange = useCallback(async () => {
    if (pendingReference === null) return;
    const cleared = clearSections(answers, ["C", "I"]);
    dirty.current = true;
    setAnswers(cleared);
    setSelectedReference(pendingReference);
    setPendingReference(null);
    await advance(stepIndex + 1, cleared, pendingReference);
  }, [advance, answers, pendingReference, stepIndex]);

  const cancelReferenceChange = useCallback(() => {
    if (selectedReference !== null) {
      setAnswers((current) => ({ ...current, [ANSWER_KEYS.reference]: selectedReference }));
    }
    setPendingReference(null);
  }, [selectedReference]);

  const retrySubmit = useCallback(async () => {
    await submit(answers);
  }, [answers, submit]);

  return {
    phase,
    steps,
    step,
    stepIndex,
    variant,
    answers,
    issues,
    saveState,
    storageAvailable,
    submitting,
    submitErrors,
    submitMessage,
    blockingError,
    resumeAvailable,
    terminatedAtQuestion,
    selectedReference,
    pendingReference,
    setAnswer,
    goNext,
    goBack,
    goToSection,
    resume,
    restart,
    confirmReferenceChange,
    cancelReferenceChange,
    retrySubmit,
  };
}
