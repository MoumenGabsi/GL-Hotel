import { Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: {
    nom: string;
    email: string;
    telephone: string;
    passwordHash: string;
    role?: Role;
  }) {
    return this.prisma.user.create({
      data: {
        nom: data.nom,
        email: data.email,
        telephone: data.telephone,
        passwordHash: data.passwordHash,
        role: data.role ?? Role.CLIENT,
      },
    });
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async updatePassword(userId: string, passwordHash: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  }

  toSafeUser(user: {
    id: string;
    nom: string;
    email: string;
    telephone: string;
    role: Role;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: user.id,
      nom: user.nom,
      email: user.email,
      telephone: user.telephone,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}

export type SafeUser = ReturnType<UsersService['toSafeUser']>;
