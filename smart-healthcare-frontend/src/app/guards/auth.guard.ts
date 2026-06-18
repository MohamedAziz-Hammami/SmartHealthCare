import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

export const authGuard: CanActivateFn = () => {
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

  if (!token) {
    return router.createUrlTree(['/login']);
  }

  return true;
};
