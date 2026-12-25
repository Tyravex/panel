import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useCallback, useEffect, useState } from "react";

import type {
  CreateMarketplaceRepositoryRequest,
  MarketplaceRepository,
  UpdateMarketplaceRepositoryRequest,
} from "@shared/types";

import { marketplaceApi } from "../api/marketplaceApi";

export const useMarketplaceRepositories = () => {
  const [repositories, setRepositories] = useState<MarketplaceRepository[]>([]);

  const [saving, setSaving] = useState(false);

  const [refreshIndex, setRefreshIndex] = useState(0);

  const [loading, setLoading] = useScopedState([refreshIndex], true);
  const [error, setError] = useScopedState([refreshIndex], false);
  const refresh = useCallback(() => {
    setRefreshIndex((previous) => previous + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    void marketplaceApi
      .listRepositories(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setRepositories(result.repositories);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [refreshIndex, setError, setLoading]);

  const createRepository = useCallback(
    async (data: CreateMarketplaceRepositoryRequest) => {
      setSaving(true);

      try {
        const created = await marketplaceApi.createRepository(data);
        refresh();
        return created;
      } finally {
        setSaving(false);
      }
    },
    [refresh],
  );

  const updateRepository = useCallback(
    async (id: string, data: UpdateMarketplaceRepositoryRequest) => {
      setSaving(true);

      try {
        const updated = await marketplaceApi.updateRepository(id, data);
        refresh();
        return updated;
      } finally {
        setSaving(false);
      }
    },
    [refresh],
  );

  const deleteRepository = useCallback(
    async (id: string): Promise<void> => {
      setSaving(true);

      try {
        await marketplaceApi.deleteRepository(id);
        refresh();
      } finally {
        setSaving(false);
      }
    },
    [refresh],
  );

  return {
    repositories,
    loading,
    saving,
    error,
    refresh,
    createRepository,
    updateRepository,
    deleteRepository,
  };
};
