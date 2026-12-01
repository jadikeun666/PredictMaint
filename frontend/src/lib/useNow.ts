import { useEffect, useState } from "react";

// Jam yang berdetak supaya penanda "data lama" dan umur relatif tidak membeku di halaman yang dibiarkan terbuka.
export function useNow(ms = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
