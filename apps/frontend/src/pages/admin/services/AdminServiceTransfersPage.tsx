import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AdminServiceHeader } from "@/features/services/components/AdminServiceHeader";
import { useAdminService } from "@/features/services/hooks/useAdminService";
import { ServiceTransfers } from "@/features/services/transfers/ServiceTransfers";

export function AdminServiceTransfersPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { service, loading, error, refresh } = useAdminService(id);
  return (
    <div className="space-y-4">
      <AdminServiceHeader id={id} title={t("services.transfers.title")} />
      {loading && <p role="status">{t("common.loading")}</p>}
      {error && <p role="alert">{error}</p>}
      {service && (
        <ServiceTransfers service={service} onTransferred={refresh} />
      )}
    </div>
  );
}
