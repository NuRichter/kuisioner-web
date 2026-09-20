import { useEffect } from "react";
import { Callout } from "../../components/Callout";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { ProgressRail } from "../../components/ProgressRail";
import { SaveIndicator } from "../../components/SaveIndicator";
import { Shell } from "../../components/Shell";
import { useQuestionnaire } from "../../hooks/useQuestionnaire";
import { BasisStep } from "./steps/BasisStep";
import { ConsentStep } from "./steps/ConsentStep";
import { ProfileStep } from "./steps/ProfileStep";
import { ScreeningStep } from "./steps/ScreeningStep";
import { SectionStep } from "./steps/SectionStep";
import { FinalScreen } from "./FinalScreen";
import { ResumePrompt } from "./ResumePrompt";
import { TerminatedScreen } from "./TerminatedScreen";
import { ANSWER_KEYS } from "../../questionnaire/logic/instrument";

function focusQuestion(code: string) {
  const element = document.getElementById(`q-${code}`);
  if (!element) return;
  element.scrollIntoView({ block: "center", behavior: "smooth" });
  element.focus({ preventScroll: true });
}

export function Questionnaire() {
  const controller = useQuestionnaire();
  const {
    phase,
    step,
    steps,
    stepIndex,
    answers,
    issues,
    saveState,
    storageAvailable,
    submitting,
    submitErrors,
    submitMessage,
    blockingError,
    resumeAvailable,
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
  } = controller;

  useEffect(() => {
    document.title =
      phase === "completed"
        ? "Pengisian selesai — Kuesioner Penelitian"
        : "Kuesioner Penelitian — Kredibilitas Sumber dalam Ekosistem Investasi Digital";
  }, [phase]);

  if (phase === "loading") {
    return (
      <Shell>
        <div className="mx-auto max-w-reading px-4 py-20 text-muted sm:px-6">Memuat kuesioner.</div>
      </Shell>
    );
  }

  if (phase === "terminated") {
    return (
      <Shell>
        <TerminatedScreen />
      </Shell>
    );
  }

  if (phase === "completed") {
    return (
      <Shell>
        <FinalScreen />
      </Shell>
    );
  }

  if (resumeAvailable) {
    return (
      <Shell>
        <ResumePrompt onResume={resume} onRestart={() => void restart()} />
      </Shell>
    );
  }

  const isLastStep = stepIndex === steps.length - 1;
  const primaryLabel = step?.kind === "consent" ? "Mulai pengisian" : isLastStep ? "Kirim jawaban" : "Lanjutkan";
  const unansweredCount = issues.length;

  return (
    <Shell aside={<SaveIndicator state={saveState} />}>
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[12rem_1fr] lg:gap-12">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <ProgressRail steps={steps} stepIndex={stepIndex} />
          {!storageAvailable ? (
            <p className="mt-4 text-xs text-muted">
              Penyimpanan otomatis sementara tidak tersedia. Jawaban tetap dikirim ke server setiap kali Anda menjawab.
            </p>
          ) : null}
        </div>

        <div className="min-w-0">
          {step?.kind === "consent" ? (
            <ConsentStep
              answers={answers}
              issue={issues.find((issue) => issue.code === ANSWER_KEYS.consent)?.message}
              onChange={setAnswer}
            />
          ) : null}

          {step?.kind === "screening" ? (
            <ScreeningStep answers={answers} issues={issues} onChange={setAnswer} />
          ) : null}

          {step?.kind === "basis" ? <BasisStep answers={answers} issues={issues} onChange={setAnswer} /> : null}

          {step?.kind === "profile" ? <ProfileStep answers={answers} issues={issues} onChange={setAnswer} /> : null}

          {step?.kind === "section" ? (
            <SectionStep
              sectionId={step.sectionId}
              answers={answers}
              issues={issues}
              reference={selectedReference}
              onChange={setAnswer}
            />
          ) : null}

          {unansweredCount > 0 ? (
            <div className="mt-8">
              <Callout tone="warn" title={`Masih ada ${unansweredCount} pertanyaan yang belum dijawab.`}>
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() => focusQuestion(issues[0].code)}
                >
                  Tunjukkan pertanyaan pertama yang belum terisi
                </button>
              </Callout>
            </div>
          ) : null}

          {blockingError ? (
            <div className="mt-8">
              <Callout tone="warn" title="Jawaban Anda belum dapat dikirim ke server.">
                <p>{blockingError}</p>
                <button type="button" className="mt-2 underline underline-offset-2" onClick={() => void goNext()}>
                  Coba lagi
                </button>
              </Callout>
            </div>
          ) : null}

          {submitMessage ? (
            <div className="mt-8 space-y-3">
              <Callout tone="warn" title={submitMessage}>
                {submitErrors.length === 0 ? (
                  <button type="button" className="underline underline-offset-2" onClick={() => void retrySubmit()}>
                    Coba lagi
                  </button>
                ) : (
                  "Jawaban yang sudah Anda isi tetap tersimpan."
                )}
              </Callout>

              {submitErrors.length > 0 ? (
                <ul className="divide-y border">
                  {submitErrors.map((error) => (
                    <li key={`${error.section}-${error.codes.join("-")}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <span className="text-[0.9375rem]">
                        {error.sectionTitle} — {error.message}
                      </span>
                      <button
                        type="button"
                        className="btn btn-quiet h-9 min-h-0 px-3 text-sm"
                        onClick={() => {
                          goToSection(error.section);
                          window.setTimeout(() => focusQuestion(error.codes[0]), 60);
                        }}
                      >
                        Buka bagian
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div
            className="sticky bottom-0 z-20 mt-10 flex items-center justify-between gap-3 border-t bg-surface px-4 py-3 sm:static sm:bg-transparent sm:px-0 sm:pt-6"
            style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))" }}
          >
            <button
              type="button"
              className="btn btn-quiet"
              onClick={goBack}
              disabled={stepIndex === 0 || submitting}
            >
              Kembali
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void goNext()} disabled={submitting}>
              {submitting ? "Mengirim" : primaryLabel}
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={pendingReference !== null}
        title="Mengganti figur acuan akan menghapus jawaban Bagian C dan Bagian I"
        description={
          "Kedua bagian itu menilai figur yang Anda pilih pada A11. Karena acuannya berubah, jawaban yang sudah terisi " +
          "di sana tidak lagi sahih dan akan dikosongkan agar seluruh penilaian tetap mengacu pada satu figur yang sama."
        }
        confirmLabel="Ganti acuan dan kosongkan"
        cancelLabel="Batalkan perubahan"
        onConfirm={() => void confirmReferenceChange()}
        onCancel={cancelReferenceChange}
      />
    </Shell>
  );
}
