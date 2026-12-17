import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AccountApiScope } from "@shared/types";
import { FormSection } from "@/shared/ui/form/FormSection";
import { formStyles } from "@/shared/ui/form/styles";
import { Modal } from "@/shared/ui/dialog/Modal";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import type { CredentialKind } from "../api/accountCredentials.api";
import { useAccountCredentials } from "../hooks/useAccountCredentials";
import { accountError } from "../lib/accountError";
import { defaultCredentialExpiry } from "../lib/credentialExpiry";
import { apiScopePermission } from "../config/apiScopes";
import { ApiKeyOptions } from "./ApiKeyOptions";
import { CredentialList } from "./CredentialList";
import { CredentialConfirmationFields } from "./CredentialConfirmationFields";

export function CredentialManager({ kind }: { kind: CredentialKind }) {
  const { t } = useTranslation();
  const state = useAccountCredentials(kind);
  const privateSecrets = usePrivateValue("secret");
  const [initialExpiry, setInitialExpiry] = useState(defaultCredentialExpiry);
  const [open, setOpen] = useState(false),
    [label, setLabel] = useState(""),
    [publicKey, setPublicKey] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [expiresAt, setExpiry] = useState(initialExpiry),
    [scopes, setScopes] = useState<AccountApiScope[]>(["services:read"]),
    [serviceIds, setServices] = useState<string[]>([]);
  const [token, setToken] = useState(""),
    [error, setError] = useState(""),
    [revoking, setRevoking] = useState<string | null>(null),
    [copied, setCopied] = useState(false);
  const busy = state.create.isPending || state.revoke.isPending;
  const dirty =
    !!token ||
    (open &&
      !!(
        label ||
        publicKey ||
        password ||
        code ||
        serviceIds.length ||
        scopes.join() !== "services:read" ||
        expiresAt !== initialExpiry
      ));
  const guard = useUnsavedChanges(dirty);
  const mfaReady = !!state.mfa.data && !state.mfa.isError;
  const confirmed =
    !!password && mfaReady && (!state.mfa.data?.enabled || !!code);
  const selectionAllowed = serviceIds.every((id) =>
    state.services.data?.some(
      (service) =>
        service.id === id &&
        ["service:view", ...scopes.map(apiScopePermission)].every(
          (permission) => service.permissions.includes(permission),
        ),
    ),
  );
  const reset = () => {
    setLabel("");
    setPublicKey("");
    setPassword("");
    setCode("");
    setScopes(["services:read"]);
    setServices([]);
    setExpiry(initialExpiry);
    setOpen(false);
    guard.markSaved();
  };
  return (
    <>
      <FormSection
        title={t(
          kind === "api"
            ? "profile.workspace.apiKeys"
            : "profile.workspace.sshKeys",
        )}
        description={t(
          kind === "api"
            ? "profile.account.apiHelp"
            : "profile.account.sshHelp",
        )}
        aside={
          <button
            type="button"
            className={formStyles.primary}
            disabled={busy || !state.query.data?.available || !!token}
            onClick={() => {
              if (!open && expiresAt === initialExpiry) {
                const expiry = defaultCredentialExpiry();
                setInitialExpiry(expiry);
                setExpiry(expiry);
              }
              setOpen(!open);
              setError("");
            }}
            aria-expanded={open}
          >
            {t("profile.account.newKey")}
          </button>
        }
      >
        {state.query.isPending && <p role="status">{t("common.loading")}</p>}
        {state.query.isError && (
          <p role="alert" className="text-status-danger">
            {t("profile.account.errors.failed")}{" "}
            <button
              className="text-primary"
              onClick={() => void state.query.refetch()}
            >
              {t("Navbar.Notifications.retry")}
            </button>
          </p>
        )}
        {state.query.data && !state.query.data.available && (
          <p className="rounded-xl border border-status-warning/25 bg-status-warning/5 p-3 text-status-warning">
            {t("profile.account.errors.migration")}
          </p>
        )}
        {kind === "api" && (
          <p className="text-xs leading-5 text-text-secondary">
            {t("profile.account.apiEndpointHelp")}
          </p>
        )}
        {kind === "ssh" && (
          <p className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm">
            {t("profile.account.sshAccessHelp")}
          </p>
        )}
        {token && (
          <div className="space-y-3 rounded-xl border border-status-success/25 bg-status-success/5 p-4">
            <h3 className="font-semibold">
              {t("profile.account.tokenCreated")}
            </h3>
            <p className="text-sm">{t("profile.account.tokenOnce")}</p>
            <PrivateField kind="secret">
              <code className="block select-all break-all rounded-lg bg-background p-3 text-sm">
                {token}
              </code>
            </PrivateField>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                className={formStyles.secondary}
                disabled={privateSecrets}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(token);
                    setCopied(true);
                  } catch {
                    setError(t("profile.account.copyFailed"));
                  }
                }}
              >
                {t(copied ? "profile.account.copied" : "profile.account.copy")}
              </button>
              <button
                className={formStyles.primary}
                onClick={() => {
                  setToken("");
                  setCopied(false);
                  guard.markSaved();
                }}
              >
                {t("profile.account.tokenSaved")}
              </button>
            </div>
          </div>
        )}
        {open && (
          <form
            className="space-y-4 rounded-xl border border-border-subtle bg-background/20 p-4"
            onSubmit={async (event) => {
              event.preventDefault();
              if (
                busy ||
                !confirmed ||
                !state.current() ||
                (kind === "api" &&
                  (!selectionAllowed || !serviceIds.length || !scopes.length))
              )
                return;
              setError("");
              try {
                const result = await state.create.mutateAsync({
                  label,
                  confirmationPassword: password,
                  ...(code ? { code } : {}),
                  ...(kind === "api"
                    ? {
                        scopes,
                        serviceIds,
                        expiresAt: new Date(expiresAt).toISOString(),
                      }
                    : { publicKey }),
                });
                if (!state.current()) return;
                reset();
                if (result.token) setToken(result.token);
              } catch (reason) {
                if (state.current()) setError(accountError(reason, t));
              }
            }}
          >
            <fieldset disabled={busy} className="space-y-4">
              <label className="block space-y-2 text-sm">
                <span>{t("profile.account.keyLabel")}</span>
                <input
                  required
                  maxLength={64}
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  className={formStyles.input}
                />
              </label>
              {kind === "api" ? (
                <>
                  {state.services.isError ? (
                    <p role="alert">{t("profile.account.errors.failed")}</p>
                  ) : (
                    <ApiKeyOptions
                      scopes={scopes}
                      onScopes={setScopes}
                      serviceIds={serviceIds}
                      onServices={setServices}
                      services={state.services.data ?? []}
                      expiresAt={expiresAt}
                      onExpiry={setExpiry}
                    />
                  )}
                </>
              ) : (
                <label className="block space-y-2 text-sm">
                  <span>{t("profile.account.publicKey")}</span>
                  <textarea
                    required
                    maxLength={4096}
                    rows={4}
                    value={publicKey}
                    onChange={(event) => setPublicKey(event.target.value)}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder="ssh-ed25519 AAAA..."
                    className={formStyles.input}
                  />
                  <span className="block text-xs text-text-secondary">
                    {t("profile.account.sshFormats")}
                  </span>
                </label>
              )}
              <CredentialConfirmationFields
                password={password}
                code={code}
                onPassword={setPassword}
                onCode={setCode}
                mfaEnabled={state.mfa.data?.enabled ?? false}
              />
            </fieldset>
            {state.mfa.isError && (
              <p role="alert" className="text-status-danger">
                {t("profile.security.error")}
              </p>
            )}
            <div className={formStyles.actions}>
              <button
                type="button"
                className={formStyles.secondary}
                disabled={busy}
                onClick={() => guard.requestAction(reset)}
              >
                {t("common.cancel")}
              </button>
              <button
                className={formStyles.primary}
                disabled={
                  busy ||
                  !confirmed ||
                  (kind === "api" &&
                    (!selectionAllowed ||
                      !serviceIds.length ||
                      !scopes.length ||
                      state.services.isError))
                }
              >
                {t("profile.account.createKey")}
              </button>
            </div>
          </form>
        )}
        {state.query.data?.available && (
          <CredentialList
            items={state.query.data.items}
            onRevoke={(id) => {
              setRevoking(id);
              setPassword("");
              setCode("");
              setError("");
            }}
          />
        )}
        {error && !revoking && (
          <p role="alert" className="text-sm text-status-danger">
            {error}
          </p>
        )}
      </FormSection>
      <Modal
        open={!!revoking}
        title={t("profile.account.revoke")}
        description={t("profile.account.revokeHelp")}
        busy={busy}
        onClose={() => {
          setRevoking(null);
          setPassword("");
          setCode("");
          setError("");
        }}
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!revoking || busy || !confirmed) return;
            setError("");
            try {
              await state.revoke.mutateAsync({
                id: revoking,
                confirmationPassword: password,
                ...(code ? { code } : {}),
              });
              if (state.current()) {
                setRevoking(null);
                setPassword("");
                setCode("");
              }
            } catch (reason) {
              if (state.current()) setError(accountError(reason, t));
            }
          }}
        >
          <fieldset disabled={busy}>
            <CredentialConfirmationFields
              password={password}
              code={code}
              onPassword={setPassword}
              onCode={setCode}
              mfaEnabled={state.mfa.data?.enabled ?? false}
            />
          </fieldset>
          {error && (
            <p role="alert" className="text-status-danger">
              {error}
            </p>
          )}
          <div className={formStyles.actions}>
            <button
              disabled={busy || !confirmed}
              className={formStyles.primary}
            >
              {t("profile.account.revoke")}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
