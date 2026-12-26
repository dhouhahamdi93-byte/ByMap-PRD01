import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent],
  template: `
    <main class="login-page">
      <section class="login-brand-panel" aria-label="About ByMap">
        <div class="brand-panel-inner">
          <a class="login-brand" routerLink="/login" aria-label="ByMap moderation home">
            <span class="login-brand-mark">B</span>
            <span class="login-brand-copy">
              <strong>ByMap</strong>
              <small>Moderation Console</small>
            </span>
          </a>

          <div class="brand-panel-copy">
            <span class="brand-panel-eyebrow">TRUST &amp; SAFETY</span>
            <h2>Keep every community interaction safe and accountable.</h2>
            <p>One workspace to review incoming reports, record justified decisions and follow moderation activity.</p>
          </div>

          <ul class="brand-features">
            <li>
              <span class="feature-icon"><app-icon name="inbox" [size]="18" /></span>
              <div><strong>Moderation Queue</strong><small>Review and resolve reported publications</small></div>
            </li>
            <li>
              <span class="feature-icon"><app-icon name="history" [size]="18" /></span>
              <div><strong>Audit Log</strong><small>Immutable trace of moderation actions</small></div>
            </li>
            <li>
              <span class="feature-icon"><app-icon name="chart" [size]="18" /></span>
              <div><strong>Statistics</strong><small>Daily and city-level activity overview</small></div>
            </li>
          </ul>

          <p class="login-footer">ByMap moderation platform · Internal use</p>
        </div>
      </section>

      <section class="login-form-panel">
        <div class="login-card">
          <a class="brand mobile-brand" routerLink="/login" aria-label="ByMap moderation home">
            <span class="login-brand-mark">B</span>
            <span class="login-brand-copy">
              <strong>ByMap</strong>
              <small>Moderation Console</small>
            </span>
          </a>

          <div class="login-heading">
            <p class="eyebrow">MODERATION CONSOLE</p>
            <h1>Welcome back</h1>
            <p class="muted">Sign in to review community reports and keep ByMap safe.</p>
          </div>

          <form (ngSubmit)="submit()" #form="ngForm">
            <div class="field">
              <label class="field-label" for="email">Email address</label>
              <div class="input-wrap">
                <app-icon name="mail" [size]="17" />
                <input
                  id="email"
                  class="control"
                  name="email"
                  type="email"
                  [(ngModel)]="email"
                  autocomplete="username"
                  placeholder="you@bymap.local"
                  required
                />
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="password">Password</label>
              <div class="input-wrap">
                <app-icon name="lock" [size]="17" />
                <input
                  id="password"
                  class="control"
                  name="password"
                  type="password"
                  [(ngModel)]="password"
                  autocomplete="current-password"
                  placeholder="Enter your password"
                  required
                />
              </div>
            </div>

            @if (error) {
              <p class="notice notice-error login-error" role="alert">
                <app-icon name="alert-circle" [size]="17" class="notice-icon" />
                <span>{{ error }}</span>
              </p>
            }

            <button class="btn btn-primary sign-in" type="submit" [disabled]="loading || form.invalid">
              @if (loading) { <span class="spinner spinner-light" aria-hidden="true"></span> }
              <span>{{ loading ? 'Signing in...' : 'Sign in' }}</span>
              @if (!loading) { <app-icon name="arrow-right" [size]="16" /> }
            </button>
          </form>

          <div class="login-note">
            <span class="status-dot"></span>
            Authorized moderation staff only
          </div>
        </div>
        <p class="login-footer login-footer-mobile">ByMap moderation platform · Internal use</p>
      </section>
    </main>
  `,
  styles: [`
    .login-page { min-height: 100vh; display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(420px, .95fr); background: var(--color-bg); }
    .login-brand-panel { position: relative; display: flex; align-items: center; justify-content: center; padding: 48px 56px; overflow: hidden; background: var(--color-navy); color: #cbd5e1; }
    .login-brand-panel::before { content: ''; position: absolute; width: 520px; height: 520px; top: -240px; right: -180px; border: 1px solid rgba(255,255,255,.07); border-radius: 50%; box-shadow: 0 0 0 70px rgba(255,255,255,.02), 0 0 0 140px rgba(255,255,255,.015); pointer-events: none; }
    .brand-panel-inner { position: relative; z-index: 1; width: min(100%, 460px); display: grid; gap: 40px; }
    .login-brand, .brand { display: inline-flex; align-items: center; gap: 12px; }
    .login-brand-mark { display: grid; place-items: center; width: 40px; height: 40px; flex: none; border-radius: 10px; background: var(--color-primary); box-shadow: 0 4px 14px rgba(37,99,235,.35); color: #fff; font-size: 19px; font-weight: 800; }
    .login-brand-copy { display: grid; }
    .login-brand-copy strong { color: #fff; font-size: 18px; font-weight: 750; letter-spacing: -.02em; line-height: 1.15; }
    .login-brand-copy small { margin-top: 2px; color: #93a8c4; font-size: 11px; font-weight: 500; }
    .brand-panel-eyebrow { color: #93c5fd; font-size: 11px; font-weight: 750; letter-spacing: .1em; }
    .brand-panel-copy h2 { margin: 14px 0 14px; color: #fff; font-size: 32px; font-weight: 750; letter-spacing: -.03em; line-height: 1.2; }
    .brand-panel-copy p { color: #a9bdd6; font-size: 14px; line-height: 1.7; }
    .brand-features { display: grid; gap: 16px; margin: 0; padding: 0; list-style: none; }
    .brand-features li { display: flex; align-items: center; gap: 13px; }
    .feature-icon { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border: 1px solid rgba(255,255,255,.1); border-radius: 9px; background: rgba(255,255,255,.06); color: #bfdbfe; }
    .brand-features strong, .brand-features small { display: block; }
    .brand-features strong { color: #fff; font-size: 13px; font-weight: 650; }
    .brand-features small { margin-top: 2px; color: #93a8c4; font-size: 12px; }
    .login-footer { margin: 0; color: #7e97b8; font-size: 11px; }
    .login-form-panel { display: grid; place-items: center; padding: 40px 28px; background: var(--color-bg); }
    .login-card { width: min(100%, 420px); padding: 40px; border: 1px solid var(--color-border); border-radius: var(--radius-lg); background: var(--color-surface); box-shadow: var(--shadow-md); }
    .mobile-brand { display: none; margin-bottom: 30px; }
    .login-heading { margin-bottom: 28px; }
    .login-heading h1 { margin: 8px 0 8px; color: var(--color-ink); font-size: 27px; font-weight: 750; letter-spacing: -.03em; }
    .muted { color: var(--color-muted); font-size: 13px; line-height: 1.6; }
    form { display: grid; gap: 16px; }
    .input-wrap { position: relative; }
    .input-wrap app-icon { position: absolute; top: 50%; left: 13px; transform: translateY(-50%); color: var(--color-subtle); pointer-events: none; }
    .input-wrap .control { min-height: 46px; padding-left: 40px; font-size: 14px; }
    .login-error { margin: -2px 0 0; }
    .sign-in { width: 100%; min-height: 46px; margin-top: 4px; font-size: 14px; }
    .spinner-light { border-color: rgba(255,255,255,.35); border-top-color: #fff; }
    .login-note { display: flex; align-items: center; gap: 8px; margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--color-border-soft); color: var(--color-muted); font-size: 12px; }
    .status-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--color-success); box-shadow: 0 0 0 3px rgba(22,163,74,.14); }
    .login-footer-mobile { display: none; text-align: center; margin-top: 24px; color: var(--color-subtle); }
    @media (max-width: 980px) {
      .login-page { grid-template-columns: 1fr; }
      .login-brand-panel { display: none; }
      .login-form-panel { align-content: center; gap: 24px; padding: 32px 18px; }
      .mobile-brand { display: inline-flex; }
      .mobile-brand .login-brand-copy strong { color: var(--color-ink); }
      .mobile-brand .login-brand-copy small { color: var(--color-muted); }
      .login-footer-mobile { display: block; }
    }
    @media (max-width: 480px) {
      .login-card { padding: 28px 22px; }
      .login-heading h1 { font-size: 24px; }
    }
  `],
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  email = '';
  password = '';
  loading = false;
  error = '';

  async submit(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.error = '';
    try {
      await this.auth.signIn(this.email.trim(), this.password);
      await this.router.navigate(['/queue']);
    } catch (error: unknown) {
      this.error = this.errorMessage(error, 'Unable to sign in. Check your credentials and try again.');
    } finally {
      this.loading = false;
    }
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const body = (error as { error?: { message?: unknown } }).error;
      if (typeof body?.message === 'string') return body.message;
    }
    return fallback;
  }
}
