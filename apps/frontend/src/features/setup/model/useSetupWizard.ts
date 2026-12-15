import { SETUP_LOGIN_PATH } from "./setupNavigation";
import { useEffect, useRef, useState } from "react";
import type { SetupChecks, SetupInput } from "@shared/types";
import { finishSetup, setupChecks, setupStatus } from "../api/setup.api";
import { getSavedLanguage } from "@/shared/i18n/model/languageStorage";
import { setupRequestFailure } from "./setupRequestFailure";
import { useSetupCooldown } from "./useSetupCooldown";
export function useSetupWizard() {
  const cooldown = useSetupCooldown();
  const pendingRequest = useRef(false);
  const [step, setStep] = useState(0);
  const [token, updateToken] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [input, setInput] = useState<SetupInput>({
    owner: { username: "", email: "", password: "" },
    panelName: "Tyravex",
    language: getSavedLanguage() === "pl" ? "pl" : "en",
    timeZone: "UTC",
    registrationEnabled: false,
    defaultRole: "User",
    preferences: {
      plugins: [],
      eggs: [],
      smtp: false,
      mfa: false,
      officialAddons: false,
    },
  });
  const [checks, setChecks] = useState<SetupChecks | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const setToken = (value: string) => {
    updateToken(value);
    setChecks(null);
    setError((current) => (current === "tokenInvalid" ? "" : current));
  };
  const fail = (cause: unknown) => {
    const failure = setupRequestFailure(cause);
    setError(failure.code);
    if (failure.code === "rateLimited")
      cooldown.wait(failure.retryAfterSeconds);
  };
  async function check() {
    if (pendingRequest.current || cooldown.isBlocked()) return;
    pendingRequest.current = true;
    setBusy(true);
    setError("");
    setChecks(null);
    try {
      setChecks(await setupChecks(token));
    } catch (cause) {
      fail(cause);
    } finally {
      pendingRequest.current = false;
      setBusy(false);
    }
  }
  function next() {
    setError((current) => (current === "rateLimited" ? current : ""));
    if (step === 0 && !checks?.ready) return;
    if (
      step === 1 &&
      (!/^[a-zA-Z0-9_-]{3,32}$/.test(input.owner.username) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.owner.email) ||
        input.owner.password.length < 12 ||
        new TextEncoder().encode(input.owner.password).length > 72 ||
        input.owner.password !== repeatPassword)
    ) {
      setError("invalid");
      return;
    }
    if (
      step === 2 &&
      (!input.panelName.trim() ||
        input.panelName.length > 60 ||
        !input.timeZone)
    ) {
      setError("invalid");
      return;
    }
    setStep((value) => Math.min(4, value + 1));
  }
  async function submit() {
    if (pendingRequest.current || cooldown.isBlocked()) return;
    pendingRequest.current = true;
    setBusy(true);
    setError("");
    const accepted = () => {
      updateToken("");
      setRepeatPassword("");
      setInput((value) => ({
        ...value,
        owner: { ...value.owner, password: "" },
      }));
      setComplete(true);
    };
    try {
      await finishSetup(token, { ...input, panelName: input.panelName.trim() });
      accepted();
    } catch (cause) {
      const failure = setupRequestFailure(cause);
      if (failure.code !== "error") {
        fail(cause);
        return;
      }
      // Reconcile an uncertain response without automatically replaying a mutation.
      try {
        const status = await setupStatus();
        if (!status.required) accepted();
        else fail(cause);
      } catch {
        fail(cause);
      }
    } finally {
      pendingRequest.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!complete) return;
    let active = true;
    let pending = false;
    const timer = window.setInterval(() => {
      if (pending) return;
      pending = true;
      void setupStatus()
        .then((status) => {
          if (active && !status.required && status.ready)
            window.location.assign(SETUP_LOGIN_PATH);
        })
        .catch(() => undefined)
        .finally(() => {
          pending = false;
        });
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [complete]);
  return {
    step,
    setStep,
    token,
    setToken,
    repeatPassword,
    setRepeatPassword,
    input,
    setInput,
    checks,
    busy,
    error,
    retrySeconds: cooldown.retrySeconds,
    complete,
    check,
    next,
    submit,
  };
}
