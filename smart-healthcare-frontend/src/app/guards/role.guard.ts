import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';

function getDefaultRouteForRole(role: string): string {
  switch (role) {
    case 'PATIENT':
      return '/patient';
    case 'MEDECIN':
      return '/medecin';
    case 'ADMIN':
      return '/admin';
    default:
      return '/login';
  }
}

export const roleGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const router = inject(Router);
  const directToken = localStorage.getItem('token');
  const rawUser = localStorage.getItem('user');

  let userToken = '';
  if (rawUser) {
    try {
      userToken = JSON.parse(rawUser)?.token || '';
    } catch {
      userToken = '';
    }
  }

  const token = directToken || userToken;

  if (!token || !rawUser) {
    return router.createUrlTree(['/login']);
  }

  let role = '';
  try {
    const user = JSON.parse(rawUser);
    role = (user?.role || '').toUpperCase();
  } catch {
    return router.createUrlTree(['/login']);
  }

  const allowedRoles = (route.data?.['roles'] as string[] | undefined) || [];
  if (allowedRoles.length === 0 || allowedRoles.includes(role)) {
    return true;
  }

  return router.createUrlTree([getDefaultRouteForRole(role)]);
};
