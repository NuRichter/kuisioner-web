import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { adminApi, ApiError } from "../../lib/api";
import { Callout } from "../../components/Callout";

export function AdminLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await adminApi.login(username, password);
      navigate("/admin/dashboard", { replace: true });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Masuk tidak berhasil.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-24 sm:px-6">
      <h1 className="text-[1.5rem]">Panel peneliti</h1>
      <p className="mt-2 text-sm text-muted">
        Halaman ini terpisah dari alur responden dan memerlukan kredensial yang dikonfigurasi di server.
      </p>

      <div className="panel mt-8 p-5">
        <label className="block text-sm text-muted" htmlFor="username">
          Nama pengguna
        </label>
        <input
          id="username"
          className="field mt-1"
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && void submit()}
        />

        <label className="mt-4 block text-sm text-muted" htmlFor="password">
          Kata sandi
        </label>
        <input
          id="password"
          className="field mt-1"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && void submit()}
        />

        {error ? (
          <div className="mt-4">
            <Callout tone="warn">{error}</Callout>
          </div>
        ) : null}

        <button type="button" className="btn btn-primary mt-5 w-full" onClick={() => void submit()} disabled={busy}>
          {busy ? "Memeriksa" : "Masuk"}
        </button>
      </div>
    </div>
  );
}
