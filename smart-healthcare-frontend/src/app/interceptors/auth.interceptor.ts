import { HttpInterceptorFn } from '@angular/common/http';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const userRaw = localStorage.getItem('user');

  // Only attach auth headers to our backend API requests.
  const isBackendRequest = req.url.startsWith('http://localhost:8080') || req.url.startsWith('/api/');
  if (!isBackendRequest) {
    return next(req);
  }

  if (!userRaw) {
    console.log('[Interceptor] token: <none>');
    console.log('[Interceptor] attaching to:', req.url);
    return next(req);
  }

  try {
    const user = JSON.parse(userRaw);
    const token = localStorage.getItem('token') || user?.token;

    console.log('[Interceptor] token:', token);
    console.log('[Interceptor] attaching to:', req.url);

    if (!token) {
      return next(req);
    }

    const authReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    });

    return next(authReq);
  } catch {
    return next(req);
  }
};