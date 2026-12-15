export type LanguageOption = { code: string; name: string; enabled: boolean };
export type LanguageSelectAppearance = "default" | "setup" | "profile";
export type LanguageSelectProps = {
  options: readonly LanguageOption[];
  value: string;
  label: string;
  disabledLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  onChange: (code: string) => void;
  onOpen?: () => void;
  appearance?: LanguageSelectAppearance;
};
