export type Role = 'CLIENT';

export interface User {
  id: string;
  nom: string;
  email: string;
  telephone: string;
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
