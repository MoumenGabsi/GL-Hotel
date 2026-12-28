import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { User } from '../../database/entities/index.js';

const UNIQUE_VIOLATION = '23505';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** The database gives every new account the client role. */
  async create(data: {
    name: string;
    email: string;
    phone: string;
    passwordHash: string;
  }): Promise<User> {
    try {
      return await this.users.save(this.users.create(data));
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === UNIQUE_VIOLATION
      ) {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }
      throw error;
    }
  }

  /** The only query that reads the password hash. */
  findForLogin(email: string): Promise<User | null> {
    return this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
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
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}

export type SafeUser = ReturnType<UsersService['toSafeUser']>;
