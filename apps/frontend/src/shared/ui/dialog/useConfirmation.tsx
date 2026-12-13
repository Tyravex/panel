import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../ConfirmDialog";

/** A dismissed or unmounted confirmation never authorizes an operation. */
export function useConfirmation() {
  const { t } = useTranslation();
  const [description, setDescription] = useState<string | null>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.(false);
      pending.current = null;
    };
  }, []);
  const confirm = useCallback((message: string): Promise<boolean> => {
    if (!mounted.current || pending.current) return Promise.resolve(false);
    setDescription(message);
    return new Promise((resolve) => {
      pending.current = resolve;
    });
  }, []);
  const finish = (accepted: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setDescription(null);
    resolve?.(accepted);
  };
  return {
    confirm,
    confirmationDialog: (
      <ConfirmDialog
        open={description !== null}
        title={t("common.confirm")}
        description={description}
        confirmLabel={t("common.confirm")}
        onConfirm={() => finish(true)}
        onCancel={() => finish(false)}
      />
    ),
  };
}
