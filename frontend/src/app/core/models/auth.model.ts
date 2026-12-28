export type Role = 'client' | 'receptionist' | 'admin';

export interface User {
  id: number;
  nom: string;
  email: string;
  /** Null for staff accounts created without one. */
  telephone: string | null;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: User;
}

export interface MessageResponse {
  message: string;
}

export interface ProfileResponse extends AuthResponse, MessageResponse {}
