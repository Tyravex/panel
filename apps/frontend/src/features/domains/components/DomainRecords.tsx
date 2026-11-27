import type { DomainRecord } from "@shared/types";
import { useTranslation } from "react-i18next";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function DomainRecords({ records }: { records: DomainRecord[] }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto rounded-xl border border-border-subtle">
      <table className="w-full text-left text-xs">
        <caption className="sr-only">{t("domains.records")}</caption>
        <thead className="bg-white/5">
          <tr>
            {["type", "name", "value"].map((key) => (
              <th className="p-3" key={key}>
                {t(`domains.${key}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr
              className="border-t border-border-subtle"
              key={`${record.type}:${record.name}`}
            >
              <td className="p-3">{record.type}</td>
              <td className="p-3 font-mono break-all">
                <PrivateValue value={record.name} />
              </td>
              <td className="p-3 font-mono break-all select-all">
                <PrivateValue value={record.content} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
