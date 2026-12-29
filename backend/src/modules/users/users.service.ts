import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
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
}

export type SafeUser = ReturnType<UsersService['toSafeUser']>;
