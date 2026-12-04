export function environmentKeyEditable(
  name: string,
  declared: ReadonlySet<string>,
) {
  return declared.has(name) || isApplicationEnvironmentKey(name);
}
import { isApplicationEnvironmentKey } from "@shared/types";
