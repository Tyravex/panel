import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ServiceDatabases } from "@/features/services/databases/ServiceDatabases";
export function ServiceDatabasesPage({ admin = false }: { admin?: boolean }) {
  const { id, databaseId } = useParams();
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      {admin && (
        <Link
          to={`${admin ? "/admin" : ""}/services/${id}`}
          className="text-sm text-primary"
        >
          {t("serviceMembers.back")}
        </Link>
      )}
      {id && (
        <ServiceDatabases
          serviceId={id}
          admin={admin}
          selectedId={databaseId}
        />
      )}
    </div>
  );
}
