export function ResumePrompt({ onResume, onRestart }: { onResume: () => void; onRestart: () => void }) {
  return (
    <div className="reveal mx-auto max-w-reading px-4 py-20 sm:px-6">
      <h1 className="text-[1.625rem]">Anda memiliki pengisian yang belum selesai.</h1>
      <p className="mt-4 text-muted">
        Jawaban yang sudah Anda isi tersimpan pada sesi sebelumnya. Anda dapat melanjutkan dari tempat terakhir
        atau memulai pengisian baru dari awal.
      </p>
      <div className="mt-8 flex flex-col gap-2 sm:flex-row">
        <button type="button" className="btn btn-primary" onClick={onResume}>
          Lanjutkan pengisian
        </button>
        <button type="button" className="btn btn-quiet" onClick={onRestart}>
          Mulai dari awal
        </button>
      </div>
    </div>
  );
}
