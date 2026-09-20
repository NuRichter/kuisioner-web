import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AdminShell } from "./AdminShell";
import { Callout } from "../../components/Callout";
import { adminApi, type AdminResponseSummary, type AdminStats } from "../../lib/api";
import { sectionA } from "../../questionnaire/logic/instrument";

const TARGET_KEY = "kuisioner:admin:target";

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function shortId(sessionId: string): string {
  return sessionId.slice(0, 8);
}

function formatTime(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  return date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="panel px-4 py-3">
      <p className="text-xs text-faint">{label}</p>
      <p className="tabular mt-1 font-serif text-2xl">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [items, setItems] = useState<AdminResponseSummary[]>([]);
  const [filter, setFilter] = useState<{ status: string; variant: string; flag: string }>({
    status: "",
    variant: "",
    flag: "",
  });
  const [includeIncomplete, setIncludeIncomplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [target, setTarget] = useState<string>(() => {
    try {
      return window.localStorage.getItem(TARGET_KEY) ?? "";
    } catch {
      return "";
    }
  });

  const load = useCallback(async () => {
    try {
      const [statsResult, listResult] = await Promise.all([adminApi.stats(), adminApi.responses(filter)]);
      setStats(statsResult);
      setItems(listResult.items);
      setError(null);
    } catch {
      setError("Data tidak dapat dimuat. Periksa koneksi ke server lalu muat ulang halaman.");
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TARGET_KEY, target);
    } catch {
      /* diabaikan */
    }
  }, [target]);

  const targetProgress = useMemo(() => {
    const goal = Number(target);
    if (!stats || !Number.isFinite(goal) || goal <= 0) return null;
    return { goal, share: Math.min(stats.completed / goal, 1) };
  }, [stats, target]);

  async function downloadExport() {
    setDownloading(true);
    try {
      const response = await fetch(adminApi.exportUrl(includeIncomplete), { credentials: "same-origin" });
      if (!response.ok) throw new Error("gagal");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `kuisioner-responses-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Ekspor gagal diunduh. Coba ulangi beberapa saat lagi.");
    } finally {
      setDownloading(false);
    }
  }

  const referenceNote = sectionA.questions.find((question) => question.code === "A11")?.note ?? "";

  return (
    <AdminShell title="Dashboard respons">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {error ? (
          <div className="mb-6">
            <Callout tone="warn">{error}</Callout>
          </div>
        ) : null}

        {stats ? (
          <>
            <section aria-labelledby="funnel-heading">
              <h2 id="funnel-heading" className="text-lg">
                Corong kelayakan
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Sesi dimulai" value={stats.started} />
                <Stat label="Selesai" value={stats.completed} hint={`${stats.inProgress} masih berjalan`} />
                <Stat label="Terminasi" value={stats.terminated} />
                <Stat
                  label="Tingkat kelayakan"
                  value={percent(stats.eligibilityRate)}
                  hint={`${stats.eligible} dari ${stats.completed + stats.terminated} sesi tersaring`}
                />
              </div>
            </section>

            <section className="mt-8 grid gap-3 lg:grid-cols-3" aria-label="Distribusi dan kualitas respons">
              <div className="panel p-4">
                <p className="text-xs text-faint">Distribusi variant</p>
                <div className="mt-2 flex items-end gap-6">
                  <div>
                    <p className="tabular font-serif text-2xl">{stats.variantCounts.A}</p>
                    <p className="text-xs text-muted">Variant A (C lalu D)</p>
                  </div>
                  <div>
                    <p className="tabular font-serif text-2xl">{stats.variantCounts.B}</p>
                    <p className="text-xs text-muted">Variant B (D lalu C)</p>
                  </div>
                </div>
              </div>

              <div className="panel p-4">
                <p className="text-xs text-faint">Tingkat lolos attention check</p>
                <dl className="mt-2 space-y-1 text-sm">
                  {(["AC1", "AC2", "AC3"] as const).map((code) => {
                    const entry = stats.attentionChecks[code];
                    const rate = entry.answered > 0 ? entry.passed / entry.answered : 0;
                    return (
                      <div key={code} className="flex items-center justify-between gap-3">
                        <dt className="font-mono text-xs">{code}</dt>
                        <dd className="tabular text-muted">
                          {percent(rate)} <span className="text-faint">({entry.passed}/{entry.answered})</span>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>

              <div className="panel p-4">
                <p className="text-xs text-faint">Penandaan kualitas</p>
                <dl className="mt-2 space-y-1 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Eksklusi (gagal 2 atau lebih)</dt>
                    <dd className="tabular">{stats.exclusionCount}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-muted">Tinjauan longstring (gagal 1)</dt>
                    <dd className="tabular">{stats.reviewCount}</dd>
                  </div>
                </dl>
              </div>
            </section>

            <section className="panel mt-8 p-4" aria-label="Progres menuju target sampel">
              <div className="flex flex-wrap items-end gap-4">
                <div>
                  <label className="block text-xs text-faint" htmlFor="target">
                    Target sampel
                  </label>
                  <input
                    id="target"
                    className="field tabular mt-1 w-32"
                    type="number"
                    min={0}
                    placeholder="isi angka"
                    value={target}
                    onChange={(event) => setTarget(event.target.value)}
                  />
                </div>
                <div className="min-w-[12rem] flex-1">
                  {targetProgress ? (
                    <>
                      <p className="text-sm text-muted">
                        {stats.completed} dari {targetProgress.goal} sesi selesai ({percent(targetProgress.share)})
                      </p>
                      <div className="mt-2 h-[6px] w-full" style={{ backgroundColor: "var(--line)" }}>
                        <div
                          className="h-full"
                          style={{ width: `${targetProgress.share * 100}%`, backgroundColor: "var(--accent)" }}
                        />
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-muted">
                      Isi target sampel untuk menampilkan progres. Angka ini disimpan di peramban Anda saja.
                    </p>
                  )}
                </div>
              </div>
            </section>

            {stats.terminationByQuestion.length > 0 ? (
              <section className="panel mt-4 p-4" aria-label="Terminasi menurut butir">
                <p className="text-xs text-faint">Terminasi menurut butir penyaring</p>
                <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  {stats.terminationByQuestion.map((entry) => (
                    <li key={entry.code} className="flex items-baseline gap-2">
                      <span className="font-mono text-xs">{entry.code}</span>
                      <span className="tabular text-muted">{entry.count}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : (
          <p className="text-muted">Memuat statistik.</p>
        )}

        <section className="mt-10" aria-labelledby="export-heading">
          <h2 id="export-heading" className="text-lg">
            Ekspor data
          </h2>
          <div className="panel mt-3 flex flex-wrap items-center gap-4 p-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeIncomplete}
                onChange={(event) => setIncludeIncomplete(event.target.checked)}
              />
              Sertakan sesi terminasi dan belum selesai
            </label>
            <button type="button" className="btn btn-primary" onClick={() => void downloadExport()} disabled={downloading}>
              {downloading ? "Menyiapkan" : "Unduh Excel"}
            </button>
            <p className="text-xs text-muted">Tiga sheet: Responses, Codebook, Summary.</p>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="table-heading">
          <h2 id="table-heading" className="text-lg">
            Tabel respons
          </h2>

          <div className="mt-3 flex flex-wrap gap-3">
            <label className="text-sm">
              <span className="mr-2 text-muted">Status</span>
              <select
                className="field w-auto py-1"
                value={filter.status}
                onChange={(event) => setFilter({ ...filter, status: event.target.value })}
              >
                <option value="">Semua</option>
                <option value="completed">Selesai</option>
                <option value="terminated">Terminasi</option>
                <option value="in_progress">Sedang berjalan</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="mr-2 text-muted">Variant</span>
              <select
                className="field w-auto py-1"
                value={filter.variant}
                onChange={(event) => setFilter({ ...filter, variant: event.target.value })}
              >
                <option value="">Semua</option>
                <option value="A">A</option>
                <option value="B">B</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="mr-2 text-muted">Penandaan</span>
              <select
                className="field w-auto py-1"
                value={filter.flag}
                onChange={(event) => setFilter({ ...filter, flag: event.target.value })}
              >
                <option value="">Semua</option>
                <option value="exclusion">Eksklusi</option>
                <option value="review">Perlu tinjauan</option>
                <option value="clean">Tanpa penandaan</option>
              </select>
            </label>
          </div>

          <div className="panel mt-3 overflow-x-auto">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-faint">
                  <th scope="col" className="px-4 py-2 font-normal">Sesi</th>
                  <th scope="col" className="px-4 py-2 font-normal">Status</th>
                  <th scope="col" className="px-4 py-2 font-normal">Variant</th>
                  <th scope="col" className="px-4 py-2 font-normal">Dikirim</th>
                  <th scope="col" className="px-4 py-2 font-normal">Attention check gagal</th>
                  <th scope="col" className="px-4 py-2 font-normal">Penandaan</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.sessionId} className="border-b last:border-0">
                    <td className="px-4 py-2">
                      <Link className="font-mono text-xs underline underline-offset-2" to={`/admin/responses/${item.sessionId}`}>
                        {shortId(item.sessionId)}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-muted">
                      {item.status === "completed" ? "Selesai" : item.status === "terminated" ? `Terminasi${item.terminatedAtQuestion ? ` pada ${item.terminatedAtQuestion}` : ""}` : "Berjalan"}
                    </td>
                    <td className="px-4 py-2">{item.variant}</td>
                    <td className="px-4 py-2 text-muted">{formatTime(item.submittedAt)}</td>
                    <td className="tabular px-4 py-2">{item.failedAttentionChecks}</td>
                    <td className="px-4 py-2 text-muted">
                      {item.exclusionFlag ? "Eksklusi" : item.reviewFlag ? "Tinjauan" : "—"}
                    </td>
                  </tr>
                ))}
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-muted">
                      Belum ada sesi yang cocok dengan filter ini.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {referenceNote ? <p className="note mt-4 max-w-reading text-xs">{referenceNote}</p> : null}
        </section>
      </div>
    </AdminShell>
  );
}
