import { useMutation } from "@tanstack/react-query";
import type { MinecraftToolInput } from "@shared/types";
import { minecraftToolsApi } from "../api/minecraftToolsApi";
import { useRefreshMinecraft } from "./useMinecraftTools";
export function useMinecraftAction(id: string, admin = false) {
  const refresh = useRefreshMinecraft(id);
  return useMutation({
    mutationFn: ({
      operation,
      input,
    }: {
      operation: string;
      input: MinecraftToolInput;
    }) => minecraftToolsApi.write(id, operation, input, admin),
    onSuccess: refresh,
    onError: refresh,
  });
}
