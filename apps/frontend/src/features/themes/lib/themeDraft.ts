import { colorKeys, type PanelTheme } from "../theme";

/** Compare values that the API actually persists, rather than remembering whether a control was touched. */
export function sameThemeDraft(before: PanelTheme, after: PanelTheme): boolean {
  return (
    before.name.trim() === after.name.trim() &&
    (before.description ?? "") === (after.description ?? "") &&
    before.isEnabled === after.isEnabled &&
    before.userSelectable === after.userSelectable &&
    before.tokens.radius === after.tokens.radius &&
    colorKeys.every(
      (key) =>
        before.tokens[key].toLowerCase() === after.tokens[key].toLowerCase(),
    )
  );
}
