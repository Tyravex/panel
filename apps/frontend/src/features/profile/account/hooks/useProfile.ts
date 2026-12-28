import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useState, type FormEvent } from "react";
import axios from "axios";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUser } from "@/shared/store/user";
import { updateProfileApi } from "../api/profile.api";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";

export const useProfile = () => {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);

  const [firstName, setFirstName] = useScopedState(
    [user?.id, user?.firstName, user?.lastName],
    user?.firstName ?? "",
  );
  const [lastName, setLastName] = useScopedState(
    [user?.id, user?.firstName, user?.lastName],
    user?.lastName ?? "",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [successKey, setSuccessKey] = useState<string | null>(null);
  const guard = useUnsavedChanges(
    firstName !== (user?.firstName ?? "") ||
      lastName !== (user?.lastName ?? ""),
  );

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSaving || !user) return;

    setErrorKey(null);
    setSuccessKey(null);
    setIsSaving(true);

    const sessionVersion = useAuthStore.getState().sessionVersion;
    const userId = user.id;

    try {
      const response = await updateProfileApi({
        firstName: firstName.trim() || null,
        lastName: lastName.trim() || null,
      });

      const authState = useAuthStore.getState();

      if (
        authState.sessionVersion !== sessionVersion ||
        authState.user?.id !== userId ||
        response.id !== userId
      ) {
        return;
      }

      const updatedUser = {
        ...authState.user,
        firstName: response.firstName,
        lastName: response.lastName,
      };

      authState.setUser(updatedUser);
      useUser.getState().setUser(updatedUser);
      guard.markSaved();

      setSuccessKey("profile.saved");
    } catch (err) {
      if (
        useAuthStore.getState().sessionVersion !== sessionVersion ||
        useAuthStore.getState().user?.id !== userId
      ) {
        return;
      }

      if (axios.isAxiosError(err) && err.response?.status === 400) {
        setErrorKey("profile.invalidName");
      } else {
        setErrorKey("profile.saveError");
      }
    } finally {
      setIsSaving(false);
    }
  };

  return {
    user,
    firstName,
    lastName,
    setFirstName,
    setLastName,
    isSaving,
    error: errorKey ? t(errorKey) : null,
    success: successKey ? t(successKey) : null,
    submit,
  };
};
