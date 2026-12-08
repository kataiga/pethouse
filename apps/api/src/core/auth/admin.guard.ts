import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable,
} from '@nestjs/common';
import { User } from '@modules/users/entity/user.entity';

/**
 * Restricts a route to catalogue administrators. Runs after the global JWT guard, so
 * `request.user` is the account freshly loaded from the database: revoking the flag takes effect
 * on the next request, not when the access token expires.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate (context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: unknown }>();

    if (!(request.user instanceof User) || !request.user.isAdmin) {
      throw new ForbiddenException('This route is reserved to administrators');
    }

    return true;
  }
}
