import { useActiveServiceInstallJob } from "@/features/services/hooks/useActiveServiceInstallJob";
import { useCreateServiceInstallJob } from "@/features/services/hooks/useCreateServiceInstallJob";

import { useOwnerInstallationReadiness } from "./useOwnerInstallationReadiness";

export const useServiceInstallation = (
    serviceId: string,
    installStatus?: string | null,
) => {
    const activeInstallJob = useActiveServiceInstallJob(serviceId);
    const createInstallJob = useCreateServiceInstallJob(serviceId);

    const readiness = useOwnerInstallationReadiness(serviceId);
    const job = activeInstallJob.data;

    const isInstallableStatus =
        installStatus === "DRAFT" ||
        installStatus === "FAILED";

    const isCheckingJob =
        activeInstallJob.isPending ||
        activeInstallJob.isFetching;

    const hasJobLookupError = activeInstallJob.isError;

    const hasActiveJob = job != null;

    const canRequestInstallation =
        Boolean(serviceId.trim()) &&
        isInstallableStatus &&
        readiness.data?.ready === true &&
        !readiness.isError &&
        !isCheckingJob &&
        !hasJobLookupError &&
        !hasActiveJob &&
        !createInstallJob.isPending &&
        !createInstallJob.isSuccess;

    const requestInstallation = () => {
        if (!canRequestInstallation) {
            return;
        }

        createInstallJob.mutate();
    };

    const retryJobLookup = () => {
        if (activeInstallJob.isFetching) {
            return;
        }

        void activeInstallJob.refetch();
    };

    return {
        job,
        readiness,
        activeInstallJob,
        createInstallJob,
        isCheckingJob,
        hasJobLookupError,
        hasActiveJob,
        canRequestInstallation,
        requestInstallation,
        retryJobLookup,
    };
};
