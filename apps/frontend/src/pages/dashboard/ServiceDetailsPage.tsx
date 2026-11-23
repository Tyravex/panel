import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";

import { ServiceFeedback } from "@/features/services/components/ServiceFeedback";
import { useServiceDetails } from "@/features/services/hooks/useServiceDetails";
import { ServiceInstallationActions } from "@/features/services/installation/components/ServiceInstallationActions";
import { ServiceWorkspace } from "@/features/services/workspace/ServiceWorkspace";
import { ServiceSupportAction } from '@/features/support-center/components/ServiceSupportAction';
import { ServiceSupportAccessBanner } from '@/features/support-center/components/ServiceSupportAccessBanner';

export const ServiceDetailsPage = () => {
    const { id } = useParams<{ id: string }>();
    const { t } = useTranslation();

    const {
        service,
        showLoading,
        showError,
        isNotFound,
        isFetching,
        refetch,
    } = useServiceDetails(id);

    return (
        <div className="space-y-5">
            <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 text-sm font-medium text-text-secondary transition-colors hover:text-primary"
            >
                <ArrowLeft size={16} aria-hidden="true" />

                {t("dashboard.services.backToDashboard", {
                    defaultValue: "Back to dashboard",
                })}
            </Link>

            {isNotFound ? (
                <ServiceFeedback
                    kind="empty"
                    title={t("dashboard.services.notFoundTitle", {
                        defaultValue: "Service not found",
                    })}
                    description={t(
                        "dashboard.services.notFoundDescription",
                        {
                            defaultValue:
                                "This service does not exist or you do not have access to it.",
                        },
                    )}
                />
            ) : showError ? (
                <ServiceFeedback
                    kind="error"
                    title={t("dashboard.services.errorTitle")}
                    retryLabel={t("dashboard.services.retry")}
                    onRetry={() => void refetch()}
                    retrying={isFetching}
                />
            ) : showLoading ? (
                <ServiceFeedback
                    kind="loading"
                    loadingLabel={t("dashboard.services.loading")}
                />
            ) : !service ? (
                <ServiceFeedback
                    kind="empty"
                    title={t("dashboard.services.notFoundTitle", {
                        defaultValue: "Service not found",
                    })}
                    description={t(
                        "dashboard.services.notFoundDescription",
                        {
                            defaultValue:
                                "This service does not exist or you do not have access to it.",
                        },
                    )}
                />
            ) : (
                <ServiceWorkspace
                    key={service.id}
                    service={service}
                    supportAction={<ServiceSupportAction service={service} />}
                    supportBanner={<ServiceSupportAccessBanner service={service} />}
                    overview={service.installStatus !== 'INSTALLED' ? <ServiceInstallationActions serviceId={service.id} installStatus={service.installStatus} /> : undefined}
                    actions={service.installStatus === 'INSTALLED' ? <ServiceInstallationActions serviceId={service.id} installStatus={service.installStatus} compact inline /> : undefined}
                />
            )}
        </div>
    );
};
