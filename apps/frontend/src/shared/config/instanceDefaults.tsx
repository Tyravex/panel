import { createContext, useContext } from "react";

export const InstanceDefaultsContext = createContext({
  language: "en" as "en" | "pl",
  timeZone: "",
});
export const useInstanceDefaults = () => useContext(InstanceDefaultsContext);
