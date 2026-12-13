export const LANGUAGE_STORAGE_KEY = "tyravex.language";

export const getSavedLanguage = (): string => {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (
      saved &&
      saved.length <= 35 &&
      /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(saved)
    )
      return saved;
    return "en";
  } catch {
    return "en";
  }
};
