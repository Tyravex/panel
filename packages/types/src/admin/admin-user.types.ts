export type AdminUser = {
  id: number;
  username: string;
  email: string;
  avatar?: string | null;
  firstName: string | null;
  lastName: string | null;
  isActive: boolean;
  // Absent when connected to a backend predating the 2FA status field.
  twoFactorEnabled?: boolean;
  language: string;
  createdAt: string;
  roles: Array<{
    assignedAt: string;
    role: { id: string; name: string };
  }>;
  _count: {
    services: number;
  };
};

export type UsersResponse = {
  items: AdminUser[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};

export type AdminUserFormValues = {
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
};

export type AdminUserService = {
  id: string;
  name: string;
  access: "Owner" | "Member";
};
