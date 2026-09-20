import { instrument } from "../../questionnaire/logic/instrument";

export function FinalScreen() {
  return (
    <div className="reveal mx-auto max-w-reading px-4 py-20 sm:px-6">
      <h1 className="text-[1.625rem]">Pengisian selesai</h1>
      <p className="statement mt-4">{instrument.finalPage.text}</p>
      <p className="mt-6 text-muted">
        Jawaban Anda sudah tersimpan. Anda dapat menutup halaman ini.
      </p>
    </div>
  );
}
