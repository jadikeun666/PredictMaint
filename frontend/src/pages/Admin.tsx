import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { loadLookups } from "../api/lookups";
import { useAuth } from "../auth/auth";
import { canAdminister } from "../auth/permissions";
import { CrudSection } from "../components/CrudSection";
import { BEARINGS, MACHINES, SENSORS, USERS } from "./adminResources";

const TABS = [{ key: "users", label: "Pengguna" }, { key: "machines", label: "Mesin" }, { key: "bearings", label: "Bearing" }, { key: "sensors", label: "Sensor" }] as const;

export default function AdminPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const isAdmin = !!user && canAdminister(user.role);
  const lookups = useQuery({ queryKey: ["lookup"], queryFn: loadLookups, staleTime: 5 * 60_000, enabled: isAdmin });
  if (!user || !isAdmin) return <section className="page"><h1>Admin</h1><p role="alert">Hanya ADMIN dapat mengakses halaman ini.</p></section>;
  const tab = TABS.find((t) => t.key === params.get("tab"))?.key ?? "users";
  const common = { lookups: lookups.data, meId: user.id };
  return (
    <section className="page">
      <div className="page-head"><h1>Admin</h1><span className="muted">Registry dan akun. Perubahan langsung berlaku di sistem.</span></div>
      <nav className="subnav" aria-label="Bagian admin">
        {TABS.map((t) => <Link key={t.key} to={`?tab=${t.key}`} aria-current={t.key === tab ? "page" : undefined}>{t.label}</Link>)}
      </nav>
      {tab === "users" && <CrudSection res={USERS} {...common} />}
      {tab === "machines" && <CrudSection res={MACHINES} {...common} />}
      {tab === "bearings" && <CrudSection res={BEARINGS} {...common} />}
      {tab === "sensors" && <CrudSection res={SENSORS} {...common} />}
    </section>
  );
}
