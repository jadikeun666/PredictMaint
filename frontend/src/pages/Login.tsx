import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth";

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await login(u, p); nav("/dashboard", { replace: true }); }
    catch (x) { setErr(x instanceof ApiError ? (x.code === "no_active_account" ? "Username atau password salah." : x.detail) : "Tidak dapat menghubungi server."); }
    finally { setBusy(false); }
  }
  return (
    <main className="page narrow">
      <h1>PredictMaint</h1>
      <form className="card pad" onSubmit={submit}>
        <label>Username<input value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" required /></label>
        <label>Password<input type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" required /></label>
        {err && <p role="alert">{err}</p>}
        <button className="btn" disabled={busy}>Masuk</button>
      </form>
    </main>
  );
}
