import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import type {
  MinecraftExtensionKind,
  MinecraftExtensionManagerView,
  MinecraftExtensionSearchHit,
  MinecraftExtensionSort,
} from "@shared/types";
import { ListPagination } from "@/shared/ui/pagination/ListPagination";
import { MinecraftActionFeedback } from "../../tools/components/MinecraftActionFeedback";
import { minecraftExtensionsApi } from "../api/minecraftExtensionsApi";
import { ExtensionCatalogCard } from "./ExtensionCatalogCard";

export function ExtensionCatalog({
  id,
  admin,
  scope,
  view,
  category,
  busy,
  onSelect,
}: {
  id: string;
  admin: boolean;
  scope: string;
  view: MinecraftExtensionManagerView;
  category: MinecraftExtensionKind;
  busy: boolean;
  onSelect: (hit: MinecraftExtensionSearchHit) => void;
}) {
  const { t } = useTranslation();
  const api = minecraftExtensionsApi(id, admin);
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [offset, setOffset] = useState(0);
  const [sort, setSort] = useState<MinecraftExtensionSort>("relevance");
  const search = useQuery({
    queryKey: [
      "minecraft-extension-search",
      id,
      admin,
      scope,
      view?.engine,
      view?.gameVersion,
      category,
      term,
      sort,
      offset,
    ],
    queryFn: ({ signal }) =>
      api.search({ q: term, kind: category, offset, sort }, signal),
    retry: false,
  });
  return (
    <>
      <MinecraftActionFeedback error={search.error} />
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setTerm(query.trim());
          setOffset(0);
        }}
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">
            {t("services.minecraftExtensions.searchPlaceholder")}
          </span>
          <Search
            className="absolute left-3 top-3 text-text-secondary"
            size={14}
          />
          <input
            className="mc-input w-full pl-9"
            maxLength={100}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("services.minecraftExtensions.searchPlaceholder")}
          />
        </label>
        <select
          className="mc-input"
          aria-label={t("services.minecraftExtensions.sort")}
          value={sort}
          onChange={(event) => {
            setSort(event.target.value as MinecraftExtensionSort);
            setOffset(0);
          }}
        >
          {(["relevance", "downloads", "newest", "updated"] as const).map(
            (value) => (
              <option key={value} value={value}>
                {t(`services.minecraftExtensions.sorts.${value}`)}
              </option>
            ),
          )}
        </select>
        <button type="submit" className="mc-primary">
          {t("common.search")}
        </button>
      </form>
      <p className="text-xs text-text-secondary">
        {t(
          view?.gameVersion === "proxy"
            ? "services.minecraftExtensions.proxyFiltered"
            : "services.minecraftExtensions.filtered",
          {
            engine: view?.engine,
            version: view?.gameVersion,
          },
        )}
      </p>
      {search.isFetching && (
        <p role="status" className="text-xs text-text-secondary">
          {t("common.loading")}
        </p>
      )}
      {search.data?.hits.length === 0 && (
        <p className="rounded-xl border border-dashed border-border-subtle p-6 text-sm text-text-secondary">
          {t("services.minecraftExtensions.noResults")}
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {search.data?.hits.map((hit) => (
          <ExtensionCatalogCard
            key={hit.projectId}
            hit={hit}
            installed={
              view?.installed.some(
                (file) => file.projectId === hit.projectId,
              ) ?? false
            }
            busy={busy}
            onSelect={() => {
              onSelect(hit);
            }}
          />
        ))}
      </div>
      {search.data && (
        <ListPagination
          total={Math.min(search.data.total, 2020)}
          page={offset / 20 + 1}
          pageSize={20}
          busy={search.isFetching}
          onPage={(page) => setOffset((page - 1) * 20)}
        />
      )}
    </>
  );
}
