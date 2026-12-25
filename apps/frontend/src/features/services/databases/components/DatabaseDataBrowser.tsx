import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DatabaseObject, DatabaseRows } from "@shared/types";
import { api } from "@/shared/api/client";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { databaseButton, databaseField } from "./DatabaseCatalog";

export function DatabaseDataBrowser({
  base,
  userId,
}: {
  base: string;
  userId: string;
}) {
  const { t } = useTranslation();
  const generation = useRef(0);
  const mounted = useRef(false);
  const [objects, setObjects] = useState<DatabaseObject[]>([]);
  const [selected, setSelected] = useState("");
  const [rows, setRows] = useState<DatabaseRows>();
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const request = ++generation.current;
    const controller = new AbortController();
    // The parent keys this component by database and account, so each scope starts empty.
    mounted.current = true;
    if (userId)
      void api
        .post<DatabaseObject[]>(
          `${base}/browse`,
          { userId },
          { signal: controller.signal },
        )
        .then((response) => {
          if (!controller.signal.aborted && request === generation.current)
            setObjects(response.data);
        })
        .catch(() => {
          if (!controller.signal.aborted && request === generation.current)
            setError(true);
        });
    return () => {
      controller.abort();
      mounted.current = false;
    };
  }, [base, userId]);
  const load = async (page: number) => {
    const object = objects[Number(selected)];
    if (!object || !userId || busy) return;
    const request = ++generation.current;
    setBusy(true);
    setError(false);
    setRows(undefined);
    try {
      const result = await api.post<DatabaseRows>(`${base}/browse`, {
        userId,
        schema: object.schema,
        name: object.name,
        page,
        search,
      });
      if (mounted.current && request === generation.current)
        setRows(result.data);
    } catch {
      if (mounted.current && request === generation.current) setError(true);
    } finally {
      if (mounted.current && request === generation.current) setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-text-secondary">
        {t("serviceDatabases.workspace.readOnly")}
      </p>
      <div className="flex flex-wrap gap-2">
        <select
          className={`${databaseField} flex-1`}
          value={selected}
          onChange={(event) => {
            generation.current++;
            setBusy(false);
            setSelected(event.target.value);
            setRows(undefined);
          }}
          aria-label={t("serviceDatabases.workspace.object")}
        >
          <option value="">{t("serviceDatabases.workspace.object")}</option>
          {objects.map((item, index) => (
            <option value={index} key={`${item.schema}.${item.name}`}>
              {item.schema}.{item.name}
            </option>
          ))}
        </select>
        <input
          className={`${databaseField} sm:w-52`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("serviceDatabases.workspace.filter")}
        />
        <button
          className={databaseButton}
          disabled={busy || selected === "" || !userId}
          onClick={() => void load(0)}
        >
          {t("serviceDatabases.workspace.load")}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {t("serviceDatabases.workspace.errors.DATABASE_BROWSE_FAILED")}
        </p>
      )}
      {rows && (
        <>
          <div className="max-h-[32rem] overflow-auto rounded-lg border border-border-subtle">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface">
                <tr>
                  {rows.columns.map((col) => (
                    <th
                      key={col}
                      className="border-b border-border-subtle px-3 py-2"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.rows.map((row, index) => (
                  <tr key={index} className="border-b border-border-subtle/50">
                    {rows.columns.map((col) => (
                      <td
                        key={col}
                        className="max-w-64 whitespace-pre-wrap break-words px-3 py-2 align-top"
                      >
                        <PrivateValue
                          kind="secret"
                          value={
                            typeof row[col] === "string"
                              ? row[col]
                              : JSON.stringify(row[col])
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between">
            <button
              className={databaseButton}
              disabled={busy || rows.page === 0}
              onClick={() => void load(rows.page - 1)}
            >
              {t("serviceDatabases.workspace.previous")}
            </button>
            <span className="text-xs text-text-secondary">{rows.page + 1}</span>
            <button
              className={databaseButton}
              disabled={busy || !rows.hasMore}
              onClick={() => void load(rows.page + 1)}
            >
              {t("serviceDatabases.workspace.next")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
