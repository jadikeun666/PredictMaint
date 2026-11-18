import { fmtLocal, fmtUtc } from "../lib/format";

export const Time = ({ iso }: { iso: string }) => <time dateTime={iso} title={fmtUtc(iso)}>{fmtLocal(iso)}</time>;
