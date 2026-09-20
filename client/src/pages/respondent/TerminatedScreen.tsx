export function TerminatedScreen() {
  return (
    <div className="reveal mx-auto max-w-reading px-4 py-20 sm:px-6">
      <h1 className="text-[1.625rem]">Pengisian tidak dapat dilanjutkan</h1>
      <p className="statement mt-4">Terima kasih atas kesediaan Anda berpartisipasi.</p>
      <p className="statement mt-3">
        Berdasarkan jawaban pada tahap penyaringan, Anda tidak memenuhi seluruh kriteria penelitian.
      </p>
      <p className="mt-6 text-muted">Tidak ada tindakan lebih lanjut yang diperlukan.</p>
    </div>
  );
}
