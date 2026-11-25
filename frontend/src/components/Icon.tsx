// shortcut: hanya 4 ikon yang dipakai sekarang, tambahkan entri di PATHS bila ada kebutuhan baru.
const PATHS = {
  warn: "M12 3 2 21h20L12 3Zm0 6v6m0 3v.01",
  down: "M6 9l6 6 6-6",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
} as const;

export type IconName = keyof typeof PATHS;

// Dekoratif: makna selalu dibawa label teks di sebelahnya.
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
