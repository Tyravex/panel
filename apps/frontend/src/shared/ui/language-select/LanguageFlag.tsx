import { Languages } from "lucide-react";

const countries: Record<string, string> = { en: "gb", pl: "pl", de: "de" };
export function LanguageFlag({ code }: { code?: string }) {
  const country = code ? countries[code] : undefined;
  return country ? (
    <span
      aria-hidden="true"
      className={`fi fi-${country} shrink-0 rounded-sm shadow-sm`}
      style={{ width: 20, height: 14 }}
    />
  ) : (
    <Languages
      size={18}
      aria-hidden="true"
      className="w-5 shrink-0 text-primary"
    />
  );
}
