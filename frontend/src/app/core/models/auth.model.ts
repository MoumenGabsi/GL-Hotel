export type Role = 'client' | 'receptionist' | 'admin';

export const ROLES: readonly Role[] = ['client', 'receptionist', 'admin'];

export const ROLE_LABELS: Record<Role, string> = {
  client: 'Guest',
  receptionist: 'Receptionist',
  admin: 'Administrator',
};

export interface User {
  id: number;
  nom: string;
  email: string;
  /** Null for staff accounts created without one. */
  telephone: string | null;
  role: Role;
  isActive: boolean;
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
