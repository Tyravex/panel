import { Eye, Loader2, Pencil, RefreshCw, Trash2, X } from "lucide-react";
import type { useMarketplaceRepositoryManager } from "../hooks/useMarketplaceRepositoryManager";
import { MarketplaceRepositoryStatusBadge as RepositoryStatusBadge } from "./MarketplaceRepositoryStatusBadge";

type Props = Pick<
  ReturnType<typeof useMarketplaceRepositoryManager>,
  | "t"
  | "refresh"
  | "loading"
  | "isBusy"
  | "error"
  | "actionError"
  | "deletingRepository"
  | "repositories"
  | "editingId"
  | "busyId"
  | "handleRename"
  | "editingName"
  | "setEditingName"
  | "setEditingId"
  | "setSelectedRepository"
  | "startEditing"
  | "handleToggle"
  | "setActionError"
  | "setDeletingRepository"
> & { canManage: boolean };
export function MarketplaceRepositoryList({
  t,
  refresh,
  loading,
  isBusy,
  error,
  actionError,
  deletingRepository,
  repositories,
  editingId,
  busyId,
  handleRename,
  editingName,
  setEditingName,
  setEditingId,
  setSelectedRepository,
  canManage,
  startEditing,
  handleToggle,
  setActionError,
  setDeletingRepository,
}: Props) {
  return (
    <section className="rounded-xl border border-border-subtle p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            {t("adminPlugins.repositories.title")}
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            {t("adminPlugins.repositories.help")}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading || isBusy}
          className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm transition-colors hover:bg-white/5 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          {t("common.refresh")}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
        >
          {t("adminPlugins.repositories.loadError")}
        </p>
      )}

      {actionError && !deletingRepository && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
        >
          {actionError}
        </p>
      )}

      {loading && repositories.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
          <Loader2 size={18} className="animate-spin" />
          {t("adminPlugins.repositories.loading")}
        </div>
      ) : repositories.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-subtle px-4 py-10 text-center text-sm text-slate-400">
          {t("adminPlugins.repositories.empty")}
        </div>
      ) : (
        <div className="space-y-3">
          {repositories.map((repository) => {
            const editing = editingId === repository.id;
            const repositoryBusy = isBusy || busyId === repository.id;

            return (
              <div
                key={repository.id}
                className="rounded-lg border border-border-subtle p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    {editing ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void handleRename(repository);
                        }}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={editingName}
                          onChange={(event) =>
                            setEditingName(event.target.value)
                          }
                          minLength={2}
                          maxLength={100}
                          required
                          autoFocus
                          disabled={repositoryBusy}
                          aria-label={t("adminPlugins.repositories.newName")}
                          className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />

                        <button
                          type="submit"
                          disabled={
                            repositoryBusy || editingName.trim().length < 2
                          }
                          className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50"
                        >
                          {t("common.save")}
                        </button>

                        <button
                          type="button"
                          disabled={repositoryBusy}
                          onClick={() => setEditingId(null)}
                          aria-label={t(
                            "adminPlugins.repositories.cancelRename",
                          )}
                          className="rounded-lg border border-border-subtle p-2"
                        >
                          <X size={16} />
                        </button>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{repository.name}</h3>

                        {repository.isOfficial && (
                          <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-400">
                            {t("adminPlugins.repositories.official")}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="break-all text-sm text-slate-400">
                      {repository.url}
                    </p>

                    <RepositoryStatusBadge status={repository.status} />

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRepository(repository)}
                        className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm hover:bg-white/5"
                      >
                        <Eye size={15} />
                        {t("adminPlugins.repositories.view")}
                      </button>
                    </div>
                  </div>

                  {canManage && !repository.isOfficial && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={repositoryBusy}
                        onClick={() => startEditing(repository)}
                        className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-50"
                      >
                        <Pencil size={15} />
                        {t("adminPlugins.repositories.rename")}
                      </button>

                      <button
                        type="button"
                        disabled={repositoryBusy}
                        onClick={() => void handleToggle(repository)}
                        className="rounded-lg border border-border-subtle px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-50"
                      >
                        {repository.status === "ENABLED"
                          ? t("adminPlugins.actions.disable")
                          : t("adminPlugins.actions.enable")}
                      </button>

                      <button
                        type="button"
                        disabled={repositoryBusy}
                        onClick={() => {
                          setActionError(null);
                          setDeletingRepository(repository);
                        }}
                        className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                      >
                        <Trash2 size={15} />
                        {t("common.delete")}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
