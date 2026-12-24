/**
 * Authentication data contract, following the REST API responses in `server`.
 * Envelope shape: { success, message, data, meta? } (see server/system/helper/response.js).
 */

export type UserRole = 'admin' | 'editor' | 'user';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at?: string;
  updated_at?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

/** Contents of `data` for POST /api/v1/auth/login and POST /api/v1/auth/register. */
export interface AuthPayload {
  token: string;
  tokenType: string;
  expiresIn: string;
  user: User;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: unknown;
}

export interface ApiValidationError {
  field: string;
  location: string;
  message: string;
}

export interface ApiErrorBody {
  success: false;
  message: string;
  errors?: ApiValidationError[];
}
