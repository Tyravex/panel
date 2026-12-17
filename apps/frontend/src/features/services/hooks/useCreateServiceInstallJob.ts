import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "@/shared/ui/toast";
import { useNavigate } from "react-router-dom";

import {
  createServiceInstallJob,
  type UserService,
} from "@/features/services/api/services.api";
import { useUser } from "@/shared/store/user";

export const useCreateServiceInstallJob = (serviceId?: string) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const userId = useUser((state) => state.user?.id);
  const navigate = useNavigate();
  const context = serviceId
    ? {
        id: serviceId,
        name: queryClient.getQueryData<UserService>([
          "user-service",
          userId,
          serviceId,
        ])?.name,
      }
    : undefined;
  const details = serviceId
    ? {
        label: t("Navbar.Notifications.openService"),
        onClick: () => {
          void navigate(`/services/${encodeURIComponent(serviceId)}`);
        },
      }
    : undefined;

  return useMutation({
    onMutate: () =>
      toast.loading(t("services.installation.actions.requesting"), {
        id: `install-request:${serviceId}`,
        context,
      }),
    mutationFn: async () => {
      if (!serviceId?.trim()) {
        throw new Error("Service ID is missing");
      }

      return createServiceInstallJob(serviceId);
    },

    onSuccess: async (_data, _variables, notice) => {
      toast.success(t("services.installation.notifications.requested.title"), {
        id: notice,
        context,
        action: details,
        description: t(
          "services.installation.notifications.requested.description",
        ),
      });

      // A cache refresh failure does not invalidate an accepted installation request.
      await Promise.allSettled([
        queryClient.invalidateQueries({
          queryKey: ["active-service-install-job", userId, serviceId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["user-service", userId, serviceId],
        }),
      ]);
    },

    onError: (error, _variables, notice) => {
      const status = (
        error as {
          response?: {
            status?: number;
          };
        }
      )?.response?.status;

      if (status === 409) {
        toast.warning(
          t("services.installation.notifications.alreadyRequested.title"),
          {
            id: notice,
            context,
            action: details,
            description: t(
              "services.installation.notifications.alreadyRequested.description",
            ),
          },
        );

        void Promise.allSettled([
          queryClient.invalidateQueries({
            queryKey: ["active-service-install-job", userId, serviceId],
          }),
          queryClient.invalidateQueries({
            queryKey: ["user-service", userId, serviceId],
          }),
        ]);

        return;
      }

      toast.error(
        t("services.installation.notifications.requestFailed.title"),
        {
          id: notice,
          context,
          action: details,
          description: t(
            "services.installation.notifications.requestFailed.description",
          ),
        },
      );
    },
  });
};
