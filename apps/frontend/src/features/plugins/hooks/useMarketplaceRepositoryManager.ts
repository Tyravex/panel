import type { MarketplaceRepository } from "@shared/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMarketplaceRepositories } from "./useMarketplaceRepositories";
function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function useMarketplaceRepositoryManager(canManage: boolean) {
  const { t } = useTranslation();
  const {
    repositories,
    loading,
    saving,
    error,
    refresh,
    createRepository,
    updateRepository,
    deleteRepository,
  } = useMarketplaceRepositories();

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [deletingRepository, setDeletingRepository] =
    useState<MarketplaceRepository | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedRepository, setSelectedRepository] =
    useState<MarketplaceRepository | null>(null);

  const isBusy = saving || busyId !== null;

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManage || isBusy || !name.trim() || !url.trim()) {
      return;
    }

    setActionError(null);

    try {
      await createRepository({
        name: name.trim(),
        url: url.trim(),
      });

      setName("");
      setUrl("");
    } catch (error) {
      setActionError(getErrorMessage(error, t("common.error")));
    }
  }

  async function handleToggle(repository: MarketplaceRepository) {
    if (!canManage || isBusy || repository.isOfficial) {
      return;
    }

    setActionError(null);
    setBusyId(repository.id);

    try {
      await updateRepository(repository.id, {
        status: repository.status === "ENABLED" ? "DISABLED" : "ENABLED",
      });
    } catch (error) {
      setActionError(getErrorMessage(error, t("common.error")));
    } finally {
      setBusyId(null);
    }
  }

  function startEditing(repository: MarketplaceRepository) {
    if (!canManage || isBusy || repository.isOfficial) {
      return;
    }

    setActionError(null);
    setEditingId(repository.id);
    setEditingName(repository.name);
  }

  async function handleRename(repository: MarketplaceRepository) {
    const trimmedName = editingName.trim();

    if (
      !canManage ||
      isBusy ||
      repository.isOfficial ||
      trimmedName.length < 2
    ) {
      return;
    }

    setActionError(null);
    setBusyId(repository.id);

    try {
      await updateRepository(repository.id, {
        name: trimmedName,
      });

      setEditingId(null);
      setEditingName("");
    } catch (error) {
      setActionError(getErrorMessage(error, t("common.error")));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete() {
    if (!canManage || !deletingRepository || isBusy) {
      return;
    }

    setActionError(null);
    setBusyId(deletingRepository.id);

    try {
      await deleteRepository(deletingRepository.id);
      setDeletingRepository(null);
    } catch (error) {
      setActionError(getErrorMessage(error, t("common.error")));
    } finally {
      setBusyId(null);
    }
  }

  return {
    t,
    repositories,
    loading,
    saving,
    error,
    refresh,
    createRepository,
    updateRepository,
    deleteRepository,
    name,
    setName,
    url,
    setUrl,
    editingId,
    setEditingId,
    editingName,
    setEditingName,
    deletingRepository,
    setDeletingRepository,
    busyId,
    setBusyId,
    actionError,
    setActionError,
    selectedRepository,
    setSelectedRepository,
    isBusy,
    handleCreate,
    handleToggle,
    startEditing,
    handleRename,
    handleDelete,
  };
}
