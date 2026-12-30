import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, QueryFailedError, Repository } from 'typeorm';
import { containing } from '../../common/like.js';
import { User, UserRole } from '../../database/entities/index.js';

const UNIQUE_VIOLATION = '23505';

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string }).code === UNIQUE_VIOLATION;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** The database gives new accounts the client role and active status by default. */
  async create(data: {
    name: string;
    email: string;
    phone: string | null;
    passwordHash: string | null;
    role?: UserRole;
    isActive?: boolean;
  }): Promise<User> {
    try {
      return await this.users.save(this.users.create(data));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
      throw error;
    }
  }

  /** Updates the profile of an existing account; email uniqueness is checked by the database. */
  async update(
    id: number,
    data: { name?: string; email?: string; phone?: string },
  ): Promise<User> {
    try {
      const user = await this.users.findOneByOrFail({ id });
      if (data.name !== undefined) user.name = data.name;
      if (data.email !== undefined) user.email = data.email;
      if (data.phone !== undefined) user.phone = data.phone;
      return await this.users.save(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
      throw error;
    }
  }

  async updatePassword(id: number, passwordHash: string): Promise<void> {
    await this.users.update({ id }, { passwordHash });
  }

  findAll(): Promise<User[]> {
    return this.users.find({ order: { id: 'ASC' } });
  }

  findById(id: number): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  findByRole(roles: UserRole[]): Promise<User[]> {
    return this.users.find({
      where: { role: In(roles) },
      order: { id: 'ASC' },
    });
  }

  /** Flipping `isActive` keeps the account and all its history. */
  async setActive(id: number, isActive: boolean): Promise<User> {
    await this.users.update({ id }, { isActive });
    return this.users.findOneByOrFail({ id });
  }

  /** Changing a role takes effect on the next request: AuthGuard reloads the user. */
  async updateRole(id: number, role: UserRole): Promise<User> {
    const result = await this.users.update({ id }, { role });
    if (!result.affected) throw new NotFoundException('User not found.');
    return this.users.findOneByOrFail({ id });
  }

  /** Only these queries read the password hash. */
  findForLogin(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }

  findByIdWithPassword(id: number): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .getOne();
  }

  findActiveByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({ email, isActive: true });
  }

  /** Active client accounts matching a name, email or phone, for desk booking. */
  searchClients(query: string, limit: number): Promise<User[]> {
    const qb = this.users
      .createQueryBuilder('user')
      .where('user.role = :role', { role: UserRole.Client })
      .andWhere('user.isActive = :active', { active: true })
      .orderBy('user.name', 'ASC')
      .take(limit);
    const term = query.trim();
    if (term) {
      const like = containing(term);
      qb.andWhere(
        new Brackets((q) => {
          q.where('user.name ILIKE :like', { like })
            .orWhere('CAST(user.email AS text) ILIKE :like', { like })
            .orWhere('user.phone ILIKE :like', { like });
        }),
      );
    }
    return qb.getMany();
  }

  findActiveClientById(id: number): Promise<User | null> {
    return this.users.findOneBy({ id, role: UserRole.Client, isActive: true });
  }

  /** What the API returns: never the password hash. */
  toSafeUser(user: User) {
    return {
      id: user.id,
      nom: user.name,
      email: user.email,
      telephone: user.phone,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  /** Minimal client identity exposed to reception staff for desk booking. */
  toClientSummary(user: User) {
    return {
      id: user.id,
      nom: user.name,
      email: user.email,
      telephone: user.phone,
    };
  }
}

export type SafeUser = ReturnType<UsersService['toSafeUser']>;
