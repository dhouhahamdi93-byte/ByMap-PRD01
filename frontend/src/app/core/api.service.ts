import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AuditEntry,
  City,
  Decision,
  Pagination,
  Report,
  ReportReason,
  ReportStatus,
  SessionUser,
  Statistics,
} from './models';

interface ApiPage<T> {
  data: T[];
  pagination: Pagination;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  login(email: string, password: string): Observable<{ token: string; user: SessionUser }> {
    return this.http.post<{ token: string; user: SessionUser }>(`${this.baseUrl}/auth/login`, {
      email,
      password,
    });
  }

  currentUser(): Observable<{ user: SessionUser }> {
    return this.http.get<{ user: SessionUser }>(`${this.baseUrl}/auth/me`);
  }

  reports(filters: {
    page: number;
    status: string;
    reason: string;
    cityId: string;
    sort: 'newest' | 'oldest';
  }): Observable<ApiPage<Report>> {
    let params = new HttpParams()
      .set('page', filters.page)
      .set('sort', filters.sort)
      .set('limit', 10);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.reason) params = params.set('reason', filters.reason);
    if (filters.cityId) params = params.set('cityId', filters.cityId);
    return this.http.get<ApiPage<Report>>(`${this.baseUrl}/reports`, { params });
  }

  reportDecision(
    reportId: string,
    decision: Decision,
    reason: string,
  ): Observable<{ data: Report }> {
    return this.http.post<{ data: Report }>(`${this.baseUrl}/reports/${reportId}/decision`, {
      decision,
      reason,
    });
  }

  cities(): Observable<{ data: City[] }> {
    return this.http.get<{ data: City[] }>(`${this.baseUrl}/cities`);
  }

  auditLogs(page: number, action: string): Observable<ApiPage<AuditEntry>> {
    let params = new HttpParams().set('page', page).set('limit', 15);
    if (action) params = params.set('action', action);
    return this.http.get<ApiPage<AuditEntry>>(`${this.baseUrl}/audit-logs`, { params });
  }

  statistics(): Observable<{ data: Statistics }> {
    return this.http.get<{ data: Statistics }>(`${this.baseUrl}/stats`);
  }
}

export type { ApiPage };
export type { ReportReason, ReportStatus };
