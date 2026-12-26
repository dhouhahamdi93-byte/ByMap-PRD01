import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { Role, SessionUser } from './models';

const tokenKey = 'bymap_access_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly user = signal<SessionUser | null>(null);

  get token(): string | null {
    return sessionStorage.getItem(tokenKey);
  }

  async restoreSession(): Promise<SessionUser | null> {
    if (!this.token) return null;
    try {
      const response = await firstValueFrom(this.api.currentUser());
      this.user.set(response.user);
      return response.user;
    } catch {
      this.logout(false);
      return null;
    }
  }

  async signIn(email: string, password: string): Promise<void> {
    const response = await firstValueFrom(this.api.login(email, password));
    sessionStorage.setItem(tokenKey, response.token);
    this.user.set(response.user);
  }

  logout(navigate = true): void {
    sessionStorage.removeItem(tokenKey);
    this.user.set(null);
    if (navigate) void this.router.navigate(['/login']);
  }

  hasRole(roles: Role[]): boolean {
    const currentUser = this.user();
    return currentUser !== null && roles.includes(currentUser.role);
  }
}
