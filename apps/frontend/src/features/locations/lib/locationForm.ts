export type LocationForm = {
  name: string;
  code: string;
  continent: string;
  country: string;
  state: string;
  city: string;
  regionId: string;
};

export const emptyForm: LocationForm = {
  name: "",
  code: "",
  continent: "",
  country: "",
  state: "",
  city: "",
  regionId: "",
};

export const getApiError = (error: unknown): string | null => {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (
      error as {
        response?: {
          data?: { message?: string | string[] };
        };
      }
    ).response;

    const message = response?.data?.message;

    if (typeof message === "string") return message;
    if (Array.isArray(message)) return message.join(", ");
  }

  return error instanceof Error ? error.message : null;
};
