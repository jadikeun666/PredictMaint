import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getAccess, refreshAccess } from "../api/client";
import { createLive, type LiveStatus } from "./live";

// Event alert.* dan (re)koneksi hanya meng-invalidate query; REST yang mengambil data. Event work_order.* dan prediction.* belum dipakai.
export function useLive(enabled: boolean): LiveStatus {
  const qc = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>("offline");
  useEffect(() => {
    if (!enabled) return;
    const live = createLive({
      url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/live/`,
      getToken: getAccess, refresh: refreshAccess, onStatus: setStatus,
      onEvent: (ch) => { if (ch.startsWith("alert.")) void qc.invalidateQueries({ queryKey: ["alerts"] }); },
      onResync: () => void qc.invalidateQueries(),
    });
    live.start();
    return () => live.stop();
  }, [enabled, qc]);
  return status;
}
