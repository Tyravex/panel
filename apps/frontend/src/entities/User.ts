import type { UserDTO } from '@shared/types';
export interface User extends Omit<UserDTO, 'avatar' | 'language' | 'createdAt' | 'updatedAt'> {
  avatar: string | null;
  language: string;

  createdAt: string;
  updatedAt?: string;
}
