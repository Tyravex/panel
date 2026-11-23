import type { AvatarResponse } from "@shared/types";
import { api } from "@/shared/api/client";
export async function uploadAvatar(file: File): Promise<AvatarResponse> {
  const { data } = await api.post<AvatarResponse>("/user/avatar", file, {
    headers: { "Content-Type": file.type },
    timeout: 30000,
  });
  return data;
}
export async function removeAvatar(): Promise<AvatarResponse> {
  return (await api.delete<AvatarResponse>("/user/avatar")).data;
}
