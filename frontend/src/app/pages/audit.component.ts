import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuditEntry, Pagination } from '../core/models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="page-overview" aria-label="Audit summary">
      <div class="overview-metrics">
        <div class="metric-chip">
          <app-icon name="history" [size]="17" />
          <span>Recorded actions</span>
          <strong>{{ pagination.total }}</strong>
        </div>
        <span class="read-only-tag"><app-icon name="lock" [size]="14" /> Immutable records</span>
      </div>
    </section>

    <section class="card" aria-label="Audit history">
      <div class="filter-bar">
        <label class="field filter-field">
          <span class="field-label">Action</span>
          <select class="control" [(ngModel)]="action" (ngModelChange)="load(1)">
            <option value="">All actions</option>
            <option value="REPORT_DISMISSED">Report dismissed</option>
            <option value="PUBLICATION_REMOVED">Publication removed</option>
            <option value="AUTHOR_WARNED">Author warned</option>
            <option value="AUTHOR_SUSPENDED">Author suspended</option>
          </select>
        </label>
      </div>

      @if (error) {
        <div class="notice notice-error" role="alert">
          <app-icon name="alert-circle" [size]="17" class="notice-icon" />
          <span>{{ error }}</span>
        </div>
      }

      @if (loading) {
        <div class="state-panel">
          <span class="spinner" aria-hidden="true"></span>
          <span>Loading audit history...</span>
        </div>
      } @else if (entries.length === 0) {
        <div class="state-panel">
          <span class="state-icon"><app-icon name="history" [size]="22" /></span>
          <strong>No audit entries yet</strong>
          <span>Moderation actions will appear here.</span>
        </div>
      } @else {
        <div class="table-scroll">
          <table class="data-table responsive-table audit-table">
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col">Actor</th>
                <th scope="col">Target</th>
                <th scope="col">Reason</th>
                <th scope="col">Date</th>
                <th scope="col"><span class="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody>
              @for (entry of entries; track entry._id) {
                <tr>
                  <td data-label="Action">
                    <div class="cell-content">
                      <span class="badge" [ngClass]="actionBadgeClass(entry.action)">{{ formatAction(entry.action) }}</span>
                    </div>
                  </td>
                  <td data-label="Actor">
                    <div class="cell-content">
                      <strong class="cell-strong">{{ entry.actorId?.name || 'Former user' }}</strong>
                      <span class="cell-muted">{{ entry.actorId?.role || '—' }}</span>
                    </div>
                  </td>
                  <td data-label="Target">
                    <div class="cell-content">
                      <span class="target-chip">{{ entry.targetType }}</span>
                      <span class="cell-muted">ID {{ shortId(entry.targetId) }}</span>
                    </div>
                  </td>
                  <td data-label="Reason">
                    <div class="cell-content">
                      <span class="cell-reason" [title]="entry.reason">{{ entry.reason }}</span>
                    </div>
                  </td>
                  <td data-label="Date">
                    <div class="cell-content"><span class="cell-date">{{ entry.createdAt | date:'MMM d, y, h:mm a' }}</span></div>
                  </td>
                  <td class="action-cell" data-label="">
                    <button
                      class="icon-btn"
                      type="button"
                      [attr.aria-expanded]="expandedId === entry._id"
                      [attr.aria-label]="(expandedId === entry._id ? 'Hide' : 'Show') + ' details for ' + formatAction(entry.action)"
                      (click)="toggleDetails(entry._id)"
                    >
                      <app-icon [name]="expandedId === entry._id ? 'chevron-up' : 'chevron-down'" [size]="16" />
                    </button>
                  </td>
                </tr>
                @if (expandedId === entry._id) {
                  <tr class="audit-detail-row">
                    <td colspan="6">
                      <div class="audit-diff-grid">
                        <div class="audit-diff-block">
                          <h4>Before</h4>
                          @if (entry.before) {
                            <pre>{{ entry.before | json }}</pre>
                          } @else {
                            <p class="cell-muted">No previous state recorded.</p>
                          }
                        </div>
                        <div class="audit-diff-block">
                          <h4>After</h4>
                          @if (entry.after) {
                            <pre>{{ entry.after | json }}</pre>
                          } @else {
                            <p class="cell-muted">No resulting state recorded.</p>
                          }
                        </div>
                      </div>
                      <div class="audit-diff-reason">
                        <strong>Justification</strong>
                        <p>{{ entry.reason }}</p>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="pagination-bar">
          <span>Page {{ pagination.page }} of {{ pagination.pages || 1 }}</span>
          <div class="pagination-actions">
            <button class="btn btn-sm" type="button" [disabled]="pagination.page <= 1" (click)="load(pagination.page - 1)">
              <app-icon name="chevron-left" [size]="14" />
              <span>Previous</span>
            </button>
            <button class="btn btn-sm" type="button" [disabled]="pagination.page >= pagination.pages" (click)="load(pagination.page + 1)">
              <span>Next</span>
              <app-icon name="chevron-right" [size]="14" />
            </button>
          </div>
        </div>
      }
    </section>
  `,
})
export class AuditComponent implements OnInit {
  private readonly api = inject(ApiService);
  entries: AuditEntry[] = [];
  pagination: Pagination = { page: 1, limit: 15, total: 0, pages: 0 };
  action = '';
  loading = true;
  error = '';

  /** État de présentation : affichage repliable des changements avant/après. */
  expandedId: string | null = null;

  ngOnInit(): void {
    this.load(1);
  }

  load(page: number): void {
    this.loading = true;
    this.error = '';
    this.expandedId = null;
    this.api.auditLogs(page, this.action).subscribe({
      next: (response) => {
        this.entries = response.data;
        this.pagination = response.pagination;
        this.loading = false;
      },
      error: () => {
        this.error = 'Audit history could not be loaded. Check your access and try again.';
        this.loading = false;
      },
    });
  }

  toggleDetails(id: string): void {
    this.expandedId = this.expandedId === id ? null : id;
  }

  formatAction(action: string): string {
    return action.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  shortId(id: string): string {
    return id.slice(-8);
  }

  /** Présentation uniquement : code couleur sémantique par type d'action. */
  actionBadgeClass(action: string): string {
    switch (action) {
      case 'REPORT_DISMISSED': return 'badge-info';
      case 'PUBLICATION_REMOVED': return 'badge-danger';
      case 'AUTHOR_WARNED': return 'badge-warning';
      case 'AUTHOR_SUSPENDED': return 'badge-danger';
      default: return 'badge-neutral';
    }
  }
}
