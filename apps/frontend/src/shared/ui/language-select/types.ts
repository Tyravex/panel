import type { LanguageOption } from "@shared/types";
export type { LanguageOption } from "@shared/types";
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
