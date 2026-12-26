import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { IconComponent } from './shared/icon.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** État de présentation de la navigation mobile. */
  readonly mobileNavOpen = signal(false);

  get pageTitle(): string {
    const path = this.router.url.split('?')[0];
    if (path.startsWith('/audit')) return 'Audit Log';
    if (path.startsWith('/statistics')) return 'Statistics';
    return 'Moderation Queue';
  }

  get pageSubtitle(): string {
    const path = this.router.url.split('?')[0];
    if (path.startsWith('/audit')) return 'A read-only history of moderation decisions and account actions.';
    if (path.startsWith('/statistics')) return 'Report activity and team response over the last 30 days.';
    return 'Review incoming reports and take action on community content.';
  }

  toggleMobileNav(): void {
    this.mobileNavOpen.update((open) => !open);
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }
}
