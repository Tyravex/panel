import { Loader2, Plus } from "lucide-react";
import type { useMarketplaceRepositoryManager } from "../hooks/useMarketplaceRepositoryManager";

type Props = Pick<
  ReturnType<typeof useMarketplaceRepositoryManager>,
  | "t"
  | "handleCreate"
  | "name"
  | "setName"
  | "isBusy"
  | "url"
  | "setUrl"
  | "saving"
>;
export function MarketplaceRepositoryCreate({
  t,
  handleCreate,
  name,
  setName,
  isBusy,
  url,
  setUrl,
  saving,
}: Props) {
  return (
    <section className="rounded-xl border border-border-subtle p-5">
      <div className="mb-5">
        <h2 className="text-lg font-semibold">
          {t("adminPlugins.repositories.add")}
        </h2>

        <p className="mt-1 text-sm text-slate-400">
          {t("adminPlugins.repositories.addHelp")}
        </p>
      </div>

      <form
        onSubmit={(event) => void handleCreate(event)}
        className="space-y-4"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label
              htmlFor="repository-name"
              className="block text-sm font-medium"
            >
              {t("adminPlugins.repositories.name")}
            </label>

            <input
              id="repository-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("adminPlugins.repositories.namePlaceholder")}
              minLength={2}
              maxLength={100}
              required
              disabled={isBusy}
              className="w-full rounded-lg border border-border-subtle bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:opacity-50"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="repository-url"
              className="block text-sm font-medium"
            >
              {t("adminPlugins.repositories.url")}
            </label>

            <input
              id="repository-url"
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://plugins.example.org/registry.json"
              required
              disabled={isBusy}
              className="w-full rounded-lg border border-border-subtle bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:opacity-50"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isBusy || name.trim().length < 2 || !url.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Plus size={16} />
            )}

            {t("adminPlugins.repositories.add")}
          </button>
        </div>
      </form>
    </section>
  );
}
