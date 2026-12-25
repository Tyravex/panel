import {
  useCallback,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

/** Reset drafts before commit and ignore callbacks belonging to an earlier scope. */
type Scope = string | readonly unknown[];
const sameScope = (left: Scope, right: Scope) =>
  Array.isArray(left) && Array.isArray(right)
    ? left.length === right.length &&
      left.every((value, index) => Object.is(value, right[index]))
    : Object.is(left, right);

export function useScopedState<T>(
  scope: Scope,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const initialize = () =>
    typeof initial === "function" ? (initial as () => T)() : initial;
  const [stored, setStored] = useState(() => ({
    scope,
    epoch: 0,
    value: initialize(),
  }));
  const matches = sameScope(stored.scope, scope);
  const activeScope = matches ? stored.scope : scope;
  const epoch = matches ? stored.epoch : stored.epoch + 1;
  const value = matches ? stored.value : initialize();
  if (!matches) setStored({ scope, epoch, value });
  const update = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      setStored((previous) => {
        if (!sameScope(previous.scope, activeScope) || previous.epoch !== epoch)
          return previous;
        return {
          ...previous,
          value:
            typeof next === "function"
              ? (next as (value: T) => T)(previous.value)
              : next,
        };
      });
    },
    [activeScope, epoch],
  );
  return [value, update];
}
