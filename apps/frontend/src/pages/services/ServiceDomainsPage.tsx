import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ServiceDomains } from "@/features/domains/ServiceDomains";
import { DomainEntitlementsForm } from "@/features/domains/components/DomainEntitlementsForm";
export function ServiceDomainsPage({ admin = false }: { admin?: boolean }) {
  const { id } = useParams();
  const { t } = useTranslation();
  return (
    <div className="space-y-5">
      <Link
        className="text-sm text-primary"
        to={`${admin ? "/admin" : ""}/services/${id}`}
      >
        {t("domains.back")}
      </Link>
      {id && (
        <>
          <ServiceDomains key={id} serviceId={id} admin={admin} />
          {admin && <DomainEntitlementsForm serviceId={id} />}
        </>
      )}
    </div>
  );
}
