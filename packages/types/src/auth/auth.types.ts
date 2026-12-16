import type { UserDTO } from "../users";

export interface AuthLoginRequest {
  usernameOrEmail: string;
  password: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  user: UserDTO;
}

export interface JWTPayload {
  sub: string | number;
  email?: string;
  // Distinguishes access tokens from refresh tokens.
  tokenType?: "access" | "refresh";
  // Server-side session identifier.
  sid?: string;
}

export interface RegistrationInput {
  username: string;
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
}
