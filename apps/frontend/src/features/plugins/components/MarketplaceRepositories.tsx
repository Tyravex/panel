import { useAuthStore } from "@/shared/session/model/auth.store";
import { DialogFrame } from "@/shared/ui/dialog/DialogFrame";
import { Loader2, Trash2 } from "lucide-react";
import { useMarketplaceRepositoryManager } from "../hooks/useMarketplaceRepositoryManager";
import { MarketplaceRepositoryCreate } from "./MarketplaceRepositoryCreate";
import { MarketplaceRepositoryList } from "./MarketplaceRepositoryList";

import { MarketplaceRepositoryDetails } from "./MarketplaceRepositoryDetails";

export function MarketplaceRepositories() {
  const canManage = useAuthStore(
    (state) => !!state.user?.permissions?.includes("marketplace:manage"),
  );
  const {
    t,
    repositories,
    loading,
    saving,
    error,
    refresh,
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
  } = useMarketplaceRepositoryManager(canManage);
  if (selectedRepository) {
    return (
      <MarketplaceRepositoryDetails
        repository={selectedRepository}
        onBack={() => setSelectedRepository(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {canManage && (
        <MarketplaceRepositoryCreate
          t={t}
          handleCreate={handleCreate}
          name={name}
          setName={setName}
          isBusy={isBusy}
          url={url}
          setUrl={setUrl}
          saving={saving}
        />
      )}

      <MarketplaceRepositoryList
        t={t}
        refresh={refresh}
        loading={loading}
        isBusy={isBusy}
        error={error}
        actionError={actionError}
        deletingRepository={deletingRepository}
        repositories={repositories}
        editingId={editingId}
        busyId={busyId}
        handleRename={handleRename}
        editingName={editingName}
        setEditingName={setEditingName}
        setEditingId={setEditingId}
        setSelectedRepository={setSelectedRepository}
        canManage={canManage}
        startEditing={startEditing}
        handleToggle={handleToggle}
        setActionError={setActionError}
        setDeletingRepository={setDeletingRepository}
      />

      {deletingRepository && (
        <DialogFrame
          open
          onClose={() => {
            setDeletingRepository(null);
            setActionError(null);
          }}
          busy={isBusy}
          role="alertdialog"
          labelledBy="delete-repository-title"
          describedBy="delete-repository-description"
          className="w-full max-w-md rounded-xl border border-border-subtle bg-slate-900 p-6 shadow-2xl"
        >
          <h2 id="delete-repository-title" className="text-lg font-semibold">
            {t("adminPlugins.repositories.deleteTitle")}
          </h2>

          <p
            id="delete-repository-description"
            className="mt-3 text-sm text-slate-400"
          >
            {t("adminPlugins.repositories.deleteDescription", {
              name: deletingRepository.name,
            })}
          </p>

          {actionError && (
            <p role="alert" className="mt-4 text-sm text-red-400">
              {actionError}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setDeletingRepository(null);
                setActionError(null);
              }}
              className="rounded-lg border border-border-subtle px-4 py-2 text-sm disabled:opacity-50"
            >
              {t("common.cancel")}
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleDelete()}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {isBusy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Trash2 size={16} />
              )}
              {t("adminPlugins.repositories.delete")}
            </button>
          </div>
        </DialogFrame>
      )}
    </div>
  );
}
