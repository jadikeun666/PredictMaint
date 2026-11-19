import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getAccess, refreshAccess } from "../api/client";
import { throttleTrailing } from "../lib/throttle";
import { createLive, type LiveStatus } from "./live";

// Event hanya meng-invalidate query; REST yang mengambil data. prediction.created bisa datang tiap detik, jadi di-throttle 2 detik.
// work_order.* meng-invalidate Work Order, Gantt, dan stok (penyelesaian Work Order menerbitkan ISSUE).
export function useLive(enabled: boolean): LiveStatus {
  const qc = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>("offline");
  useEffect(() => {
    if (!enabled) return;
    const preds = throttleTrailing(() => void qc.invalidateQueries({ queryKey: ["predictions"] }), 2000);
    const live = createLive({
      url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/live/`,
      getToken: getAccess, refresh: refreshAccess, onStatus: setStatus,
      onEvent: (ch) => {
        if (ch.startsWith("alert.")) void qc.invalidateQueries({ queryKey: ["alerts"] });
        else if (ch === "prediction.created") preds.call();
        else if (ch.startsWith("work_order.")) { for (const k of ["work-orders", "gantt", "spare-parts", "movements"]) void qc.invalidateQueries({ queryKey: [k] }); }
      },
      onResync: () => void qc.invalidateQueries(),
    });
    live.start();
    return () => { live.stop(); preds.cancel(); };
  }, [enabled, qc]);
  return status;
}
