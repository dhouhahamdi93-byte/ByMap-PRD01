import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';

const requireRoles = (roles: Role[]): CanActivateFn => async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.user() ?? (await auth.restoreSession());
  if (!user) return router.createUrlTree(['/login']);
  if (!roles.includes(user.role)) {
    return router.createUrlTree([roles.length === 1 && roles[0] === 'ADMIN' ? '/queue' : '/login']);
  }
  return true;
};

export const moderationGuard = requireRoles(['ADMIN', 'MODERATOR']);
export const adminGuard = requireRoles(['ADMIN']);
