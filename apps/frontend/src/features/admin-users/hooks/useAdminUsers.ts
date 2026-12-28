import { useScopedState } from "@/shared/lib/state/useScopedState";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/shared/ui/toast";
import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  getFrontendPlugins,
  PLUGINS_CHANGED_EVENT,
} from "@/features/plugins/sdk/registry";
import type {
  ActivePluginUserListExtension,
  PluginQueryState,
} from "@/features/plugins/sdk/frontend-plugin";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import {
  getAdminUsers,
  updateAdminUserStatus,
  type AdminUser,
  type UsersResponse,
} from "../api/admin-users.api";
const definitions = getFrontendPlugins().flatMap((plugin) =>
  plugin.userList ? [plugin.userList] : [],
);
export const useAdminUsers = () => {
  const { t } = useTranslation();
  const me = useAuthStore((state) => state.user);
  const actorPermissionsKey = JSON.stringify(me?.permissions ?? []);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const canManage = !!me?.permissions?.includes("user:manage");
  const canCreate = !!me?.permissions?.includes("user:create");
  const canViewRoles =
    !!me?.permissions?.includes("user:read") &&
    !!me?.permissions?.includes("role:read");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [extensionStates, setExtensionStates] = useState<
    Record<string, PluginQueryState>
  >({});
  const activeDefinitions = useMemo(
    () => definitions.filter((extension) => extension.canUse(me)),
    [me],
  );
  const extensionParams = Object.assign(
    {},
    ...activeDefinitions.map((extension) =>
      extension.params(extensionStates[extension.id] ?? {}),
    ),
  );
  const paramsKey = JSON.stringify(extensionParams);

  const [actionErrorKey, setActionErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingStatusUser, setPendingStatusUser] = useState<AdminUser | null>(
    null,
  );
  const [loading, setLoading] = useScopedState(
    [
      page,
      query,
      status,
      refreshKey,
      paramsKey,
      activeDefinitions,
      actorPermissionsKey,
      me?.id,
      sessionVersion,
    ],
    true,
  );
  const [errorKey, setErrorKey] = useScopedState<string | null>(
    [
      page,
      query,
      status,
      refreshKey,
      paramsKey,
      activeDefinitions,
      actorPermissionsKey,
      me?.id,
      sessionVersion,
    ],
    null,
  );
  const [data, setData] = useScopedState<UsersResponse | null>(
    [
      page,
      query,
      status,
      refreshKey,
      paramsKey,
      activeDefinitions,
      actorPermissionsKey,
      me?.id,
      sessionVersion,
    ],
    null,
  );
  useEffect(() => {
    const controller = new AbortController();

    getAdminUsers(page, query, status, controller.signal, JSON.parse(paramsKey))
      .then((response) => {
        if (!controller.signal.aborted) {
          setData(response);
          setExtensionStates((current) => {
            const next = Object.fromEntries(
              Object.entries(current).filter(([id]) =>
                definitions
                  .find((extension) => extension.id === id)
                  ?.available(response),
              ),
            );
            return JSON.stringify(next) === JSON.stringify(current)
              ? current
              : next;
          });
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          const code = getApiErrorMessage(cause);
          const extensionUnavailable =
            code === "PLUGIN_USER_QUERY_UNAVAILABLE" ||
            activeDefinitions.some((extension) => extension.unavailable(code));
          if (
            Object.keys(JSON.parse(paramsKey)).length &&
            extensionUnavailable
          ) {
            setExtensionStates({});
            setPage(1);
            return;
          }
          setErrorKey("adminUsers.loadError");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [
    page,
    query,
    status,
    refreshKey,
    paramsKey,
    activeDefinitions,
    actorPermissionsKey,
    me?.id,
    sessionVersion,
    setData,
    setErrorKey,
    setLoading,
  ]);
  useEffect(() => {
    const changed = () => {
      setData(null);
      setExtensionStates({});
      setPage(1);
      setRefreshKey((value) => value + 1);
    };
    window.addEventListener(PLUGINS_CHANGED_EVENT, changed);
    return () => window.removeEventListener(PLUGINS_CHANGED_EVENT, changed);
  }, [setData]);
  const reload = () => {
    setRefreshKey((value) => value + 1);
  };
  const searchUsers = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };
  const changeFilter = (value: string) => {
    setStatus(value);
    setPage(1);
  };
  const extensions: ActivePluginUserListExtension[] = activeDefinitions.map(
    (definition) => ({
      definition,
      state: extensionStates[definition.id] ?? {},
      enabled: definition.available(data),
      onChange: (state) => {
        if (!definition.canUse(me) || !definition.available(data)) return;
        setExtensionStates((current) => ({
          ...current,
          [definition.id]: state,
        }));
        setPage(1);
      },
    }),
  );
  const requestStatusChange = (user: AdminUser) => {
    if (busy || !canManage || (user.isActive && user.id === me?.id)) {
      return;
    }
    setActionErrorKey(null);
    setPendingStatusUser(user);
  };
  const cancelStatusChange = useCallback(() => {
    if (!busy) {
      setPendingStatusUser(null);
    }
  }, [busy]);
  const confirmStatusChange = async () => {
    const user = pendingStatusUser;
    if (!user || busy || !canManage || (user.isActive && user.id === me?.id)) {
      return;
    }
    setBusy(true);
    setActionErrorKey(null);
    const notice = toast.loading(t("common.saving"), {
      id: `admin-user-status:${user.id}`,
    });
    try {
      await updateAdminUserStatus(user.id, !user.isActive);
      toast.success(
        t(
          user.isActive
            ? "adminUsers.disableSuccess"
            : "adminUsers.enableSuccess",
        ),
        { id: notice },
      );
      setPendingStatusUser(null);
      reload();
    } catch {
      setActionErrorKey("adminUsers.operationError");
      toast.error(t("adminUsers.operationError"), { id: notice });
    } finally {
      setBusy(false);
    }
  };
  return {
    me,
    canManage,
    canCreate,
    canViewRoles,
    extensions,
    search,
    setSearch,
    status,
    page,
    setPage,
    data,
    loading,
    error: errorKey ? t(errorKey) : null,
    actionError: actionErrorKey ? t(actionErrorKey) : null,
    busy,
    reload,
    searchUsers,
    changeFilter,
    pendingStatusUser,
    requestStatusChange,
    cancelStatusChange,
    confirmStatusChange,
  };
};
