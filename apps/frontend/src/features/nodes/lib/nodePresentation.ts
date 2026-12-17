export {
  countryCodeForCountry,
  flagForCountry,
} from "@/shared/lib/geography/countries";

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
