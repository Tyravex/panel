import type { UserDTO } from "@shared/types";

/** Account data retained by the frontend session. */
export interface SessionUser extends Omit<
  UserDTO,
  "avatar" | "language" | "createdAt" | "updatedAt"
> {
  avatar: string | null;
  language: string;
  createdAt: string;
  updatedAt?: string;
}
