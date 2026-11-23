export interface UserDTO {
  id: number;
  username: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  avatar?: string | null;

  language?: string;

  // Global panel roles loaded from the database.
  roles: string[];

  // Combined permissions from all assigned global roles.
  permissions: string[];

  createdAt: Date;
  updatedAt?: Date;
}
