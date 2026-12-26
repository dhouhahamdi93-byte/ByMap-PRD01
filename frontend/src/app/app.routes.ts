import { Routes } from '@angular/router';
import { adminGuard, moderationGuard } from './core/auth.guard';
import { AuditComponent } from './pages/audit.component';
import { LoginComponent } from './pages/login.component';
import { QueueComponent } from './pages/queue.component';
import { StatisticsComponent } from './pages/statistics.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'queue' },
  { path: 'login', component: LoginComponent },
  { path: 'queue', component: QueueComponent, canActivate: [moderationGuard] },
  { path: 'audit', component: AuditComponent, canActivate: [adminGuard] },
  { path: 'statistics', component: StatisticsComponent, canActivate: [adminGuard] },
  { path: '**', redirectTo: 'queue' },
];
