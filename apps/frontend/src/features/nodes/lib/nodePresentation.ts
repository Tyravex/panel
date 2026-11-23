// ISO 3166-1 alpha-2 codes and commonly used country names.
// Unknown values deliberately receive no flag.
const countryCodes: Record<string, string> = {
  poland: "PL",
  polska: "PL",
  pl: "PL",
  germany: "DE",
  niemcy: "DE",
  deutschland: "DE",
  de: "DE",
  france: "FR",
  francja: "FR",
  fr: "FR",
  "united kingdom": "GB",
  "great britain": "GB",
  uk: "GB",
  gb: "GB",
  "stany zjednoczone": "US",
  "united states": "US",
  "united states of america": "US",
  usa: "US",
  us: "US",
  canada: "CA",
  kanada: "CA",
  ca: "CA",
  netherlands: "NL",
  holandia: "NL",
  nederland: "NL",
  nl: "NL",
  belgium: "BE",
  belgia: "BE",
  be: "BE",
  austria: "AT",
  at: "AT",
  switzerland: "CH",
  szwajcaria: "CH",
  schweiz: "CH",
  ch: "CH",
  czechia: "CZ",
  "czech republic": "CZ",
  czechy: "CZ",
  cz: "CZ",
  slovakia: "SK",
  slowacja: "SK",
  słowacja: "SK",
  sk: "SK",
  hungary: "HU",
  wegry: "HU",
  węgry: "HU",
  hu: "HU",
  italy: "IT",
  wlochy: "IT",
  włochy: "IT",
  it: "IT",
  spain: "ES",
  hiszpania: "ES",
  es: "ES",
  portugal: "PT",
  portugalia: "PT",
  pt: "PT",
  sweden: "SE",
  szwecja: "SE",
  se: "SE",
  norway: "NO",
  norwegia: "NO",
  no: "NO",
  denmark: "DK",
  dania: "DK",
  dk: "DK",
  finland: "FI",
  finlandia: "FI",
  fi: "FI",
  ireland: "IE",
  irlandia: "IE",
  ie: "IE",
  ukraine: "UA",
  ukraina: "UA",
  ua: "UA",
  lithuania: "LT",
  litwa: "LT",
  lt: "LT",
  latvia: "LV",
  łotwa: "LV",
  lotwa: "LV",
  lv: "LV",
  estonia: "EE",
  ee: "EE",
  romania: "RO",
  rumunia: "RO",
  ro: "RO",
  bulgaria: "BG",
  bułgaria: "BG",
  bg: "BG",
  greece: "GR",
  grecja: "GR",
  gr: "GR",
  turkey: "TR",
  turcja: "TR",
  türkiye: "TR",
  tr: "TR",
  japan: "JP",
  japonia: "JP",
  jp: "JP",
  singapore: "SG",
  singapur: "SG",
  sg: "SG",
  australia: "AU",
  au: "AU",
  brazil: "BR",
  brazylia: "BR",
  br: "BR",
  india: "IN",
  indie: "IN",
  in: "IN",
  "south korea": "KR",
  "korea południowa": "KR",
  kr: "KR",
  "united arab emirates": "AE",
  zjednoczone_emiraty_arabskie: "AE",
  ae: "AE",
};
export const countryCodeForCountry = (country: string): string | null =>
  countryCodes[country.trim().toLocaleLowerCase()] ?? null;

export const flagForCountry = (country: string): string | null => {
  const normalized = country.trim().toLocaleLowerCase();
  const code = countryCodes[normalized];
  if (!code) return null;

  return [...code]
    .map((letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)))
    .join("");
};

export const getError = (reason: unknown): string => {
  if (typeof reason === "object" && reason !== null && "response" in reason) {
    const response = (
      reason as {
        response?: { data?: { message?: string | string[] } };
      }
    ).response;

    const message = response?.data?.message;
    if (typeof message === "string") return message;
    if (Array.isArray(message)) return message.join(", ");
  }

  return reason instanceof Error ? reason.message : "Unexpected error";
};

export const formatDate = (
  value: string | null,
  locale: string,
  never: string,
): string => {
  if (!value) return never;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};
