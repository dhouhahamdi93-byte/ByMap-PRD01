import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Decision, Report } from '../core/models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-queue',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <section class="page-overview" aria-label="Queue summary">
      <div class="overview-metrics">
        <div class="metric-chip">
          <app-icon name="inbox" [size]="17" />
          <span>Reports found</span>
          <strong>{{ total }}</strong>
        </div>
      </div>
      <div class="status-legend" aria-label="Status legend">
        <span class="badge badge-open"><span class="badge-dot"></span> Open</span>
        <span class="badge badge-resolved"><span class="badge-dot"></span> Resolved</span>
      </div>
    </section>

    <section class="card queue-panel" aria-label="Reports list">
      <div class="filter-bar">
        <label class="field filter-field">
          <span class="field-label">Status</span>
          <select class="control" [(ngModel)]="status" (ngModelChange)="applyFilters()">
            <option value="">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </label>
        <label class="field filter-field">
          <span class="field-label">Reason</span>
          <select class="control" [(ngModel)]="reason" (ngModelChange)="applyFilters()">
            <option value="">All reasons</option>
            <option value="SPAM">Spam</option>
            <option value="SCAM">Scam</option>
            <option value="HATE_SPEECH">Hate speech</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
        <label class="field filter-field">
          <span class="field-label">City</span>
          <select class="control" [(ngModel)]="cityId" (ngModelChange)="applyFilters()">
            <option value="">All cities</option>
            @for (city of cities; track city._id) {
              <option [value]="city._id">{{ city.name }}</option>
            }
          </select>
        </label>
        <button class="btn btn-ghost" type="button" (click)="resetFilters()">
          <app-icon name="rotate-ccw" [size]="15" />
          <span>Reset filters</span>
        </button>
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
          <span>Loading reports...</span>
        </div>
      } @else if (reports.length === 0) {
        <div class="state-panel">
          <span class="state-icon"><app-icon name="inbox" [size]="22" /></span>
          <strong>Nothing to review</strong>
          <span>No reports match these filters.</span>
        </div>
      } @else {
        <div class="mobile-sort-bar">
          <button class="btn btn-sm" type="button" (click)="toggleSort()">
            <app-icon [name]="sort === 'oldest' ? 'arrow-up' : 'arrow-down'" [size]="14" />
            <span>Reported {{ sort === 'oldest' ? 'oldest first' : 'newest first' }}</span>
          </button>
        </div>
        <div class="table-scroll">
          <table class="data-table responsive-table">
            <thead>
              <tr>
                <th scope="col">Ref</th>
                <th scope="col">Publication</th>
                <th scope="col">Reporter</th>
                <th scope="col">Reason</th>
                <th scope="col">City</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <button class="sort-button" type="button" (click)="toggleSort()">
                    <span>Reported</span>
                    <app-icon [name]="sort === 'oldest' ? 'arrow-up' : 'arrow-down'" [size]="14" />
                  </button>
                </th>
                <th scope="col"><span class="sr-only">Open report</span></th>
              </tr>
            </thead>
            <tbody>
              @for (report of reports; track report._id) {
                <tr>
                  <td data-label="Ref"><span class="table-reference">#{{ shortId(report._id) }}</span></td>
                  <td data-label="Publication">
                    <div class="cell-content">
                      <strong class="cell-strong cell-truncate" [title]="report.publicationId?.title || 'Unavailable publication'">{{ report.publicationId?.title || 'Unavailable publication' }}</strong>
                      <span class="cell-muted">{{ report.publicationId?.authorId?.name || 'Unknown author' }}</span>
                    </div>
                  </td>
                  <td data-label="Reporter">
                    <div class="cell-content"><span>{{ report.reporterId?.name || 'Unknown reporter' }}</span></div>
                  </td>
                  <td data-label="Reason">
                    <div class="cell-content"><span class="badge" [ngClass]="reasonBadgeClass(report.reason)">{{ reasonLabel(report.reason) }}</span></div>
                  </td>
                  <td data-label="City">
                    <div class="cell-content"><span>{{ report.cityId?.name || 'Unknown' }}</span></div>
                  </td>
                  <td data-label="Status">
                    <div class="cell-content">
                      <span class="badge" [class.badge-open]="report.status === 'OPEN'" [class.badge-resolved]="report.status === 'RESOLVED'">
                        <span class="badge-dot"></span>{{ report.status === 'OPEN' ? 'Open' : 'Resolved' }}
                      </span>
                    </div>
                  </td>
                  <td data-label="Reported">
                    <div class="cell-content"><span class="cell-date">{{ report.createdAt | date:'MMM d, y' }}</span></div>
                  </td>
                  <td class="action-cell" data-label="">
                    <button class="btn btn-sm" type="button" (click)="selectReport(report)">
                      <app-icon name="eye" [size]="15" />
                      <span>Review</span>
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="pagination-bar">
          <span>Page {{ page }} of {{ pages || 1 }}</span>
          <div class="pagination-actions">
            <button class="btn btn-sm" type="button" [disabled]="page <= 1" (click)="changePage(-1)">
              <app-icon name="chevron-left" [size]="14" />
              <span>Previous</span>
            </button>
            <button class="btn btn-sm" type="button" [disabled]="page >= pages" (click)="changePage(1)">
              <span>Next</span>
              <app-icon name="chevron-right" [size]="14" />
            </button>
          </div>
        </div>
      }
    </section>

    @if (selectedReport; as report) {
      <div class="drawer-backdrop" (click)="closeDetails()" (keydown.escape)="closeDetails()">
        <aside class="drawer" aria-label="Report details" (click)="$event.stopPropagation()">
          <div class="drawer-header">
            <div>
              <p class="eyebrow">REPORT DETAILS · #{{ shortId(report._id) }}</p>
              <h2 class="drawer-title">Review report</h2>
            </div>
            <div class="drawer-header-actions">
              <span class="badge" [class.badge-open]="report.status === 'OPEN'" [class.badge-resolved]="report.status === 'RESOLVED'">
                <span class="badge-dot"></span>{{ report.status === 'OPEN' ? 'Open' : 'Resolved' }}
              </span>
              <button class="icon-btn" type="button" aria-label="Close details" (click)="closeDetails()">
                <app-icon name="close" [size]="18" />
              </button>
            </div>
          </div>

          <div class="drawer-body">
            <div class="detail-section">
              <span class="detail-label">Publication</span>
              <h3>{{ report.publicationId?.title || 'Unavailable publication' }}</h3>
              <p>{{ report.publicationId?.description || 'No description available.' }}</p>
              <div class="detail-meta">
                <span><app-icon name="user" [size]="14" /> By {{ report.publicationId?.authorId?.name || 'Unknown author' }}</span>
                <span><app-icon name="map-pin" [size]="14" /> {{ report.publicationId?.cityId?.name || report.cityId?.name }} · {{ report.publicationId?.zoneId?.name }}</span>
                @if (report.publicationId?.status) {
                  <span class="badge" [class.badge-resolved]="report.publicationId?.status === 'PUBLISHED'" [class.badge-danger]="report.publicationId?.status === 'REMOVED'">
                    {{ report.publicationId?.status }}
                  </span>
                }
                @if (report.publicationId?.authorId?.isSuspended) {
                  <span class="badge badge-danger"><app-icon name="ban" [size]="12" /> Author suspended</span>
                }
              </div>
            </div>

            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">Reported by</span>
                <span class="detail-value">{{ report.reporterId?.name }}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">Reason</span>
                <div><span class="badge" [ngClass]="reasonBadgeClass(report.reason)">{{ reasonLabel(report.reason) }}</span></div>
              </div>
              <div class="detail-item">
                <span class="detail-label">Reported</span>
                <span class="detail-value">{{ report.createdAt | date:'MMM d, y, h:mm a' }}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">Status</span>
                <div><span class="badge" [class.badge-open]="report.status === 'OPEN'" [class.badge-resolved]="report.status === 'RESOLVED'">
                  <span class="badge-dot"></span>{{ report.status }}
                </span></div>
              </div>
            </div>

            @if (report.status === 'RESOLVED') {
              <div class="notice notice-success">
                <app-icon name="check-circle" [size]="18" class="notice-icon" />
                <div>
                  <strong>{{ decisionLabel(report.decision) }}</strong>
                  <p>{{ report.decisionReason }}</p>
                  <small>Processed {{ report.processedAt | date:'MMM d, y, h:mm a' }} by {{ report.processedBy?.name }}</small>
                </div>
              </div>
            } @else {
              <div class="decision-panel">
                <span class="detail-label">Choose an action</span>
                <div class="decision-grid">
                  <button class="decision-option" type="button" [class.is-selected]="decision === 'DISMISS'" (click)="chooseDecision('DISMISS')">
                    <app-icon name="check" [size]="16" />
                    <span>Dismiss</span>
                  </button>
                  <button class="decision-option is-destructive" type="button" [class.is-selected]="decision === 'REMOVE_PUBLICATION'" (click)="chooseDecision('REMOVE_PUBLICATION')">
                    <app-icon name="trash" [size]="16" />
                    <span>Remove publication</span>
                  </button>
                  <button class="decision-option is-warning" type="button" [class.is-selected]="decision === 'WARN_AUTHOR'" (click)="chooseDecision('WARN_AUTHOR')">
                    <app-icon name="alert-triangle" [size]="16" />
                    <span>Warn author</span>
                  </button>
                  @if (auth.hasRole(['ADMIN'])) {
                    <button class="decision-option is-destructive" type="button" [class.is-selected]="decision === 'SUSPEND_AUTHOR'" (click)="chooseDecision('SUSPEND_AUTHOR')">
                      <app-icon name="ban" [size]="16" />
                      <span>Suspend author</span>
                    </button>
                  }
                </div>

                @if (decision) {
                  <label class="detail-label" for="decision-reason">Decision reason <span class="reason-required">Required</span></label>
                  <textarea
                    id="decision-reason"
                    class="control"
                    rows="4"
                    maxlength="1000"
                    [(ngModel)]="decisionReason"
                    placeholder="Explain why this action is appropriate..."
                  ></textarea>

                  @if (isDestructiveDecision(decision)) {
                    <div class="confirm-callout" role="note">
                      <app-icon name="alert-triangle" [size]="17" />
                      <div>
                        <strong>Confirm destructive action</strong>
                        <span>{{ destructiveHint(decision) }}</span>
                      </div>
                    </div>
                  }

                  <div class="decision-footer">
                    @if (decisionError) { <p class="form-error" role="alert">{{ decisionError }}</p> }
                    <button
                      class="btn"
                      [class.btn-danger]="isDestructiveDecision(decision)"
                      [class.btn-primary]="!isDestructiveDecision(decision)"
                      type="button"
                      [disabled]="saving || decisionReason.trim().length < 5"
                      (click)="submitDecision()"
                    >
                      @if (saving) { <span class="spinner spinner-light" aria-hidden="true"></span> }
                      <span>{{ saving ? 'Submitting...' : 'Submit decision' }}</span>
                    </button>
                  </div>
                }
              </div>
            }
          </div>
        </aside>
      </div>
    }
  `,
  styles: [`
    .queue-panel { min-height: 320px; }
    .drawer-header-actions { display: flex; align-items: center; gap: 10px; flex: none; }
    .spinner-light { border-color: rgba(255,255,255,.35); border-top-color: #fff; }
  `],
})
export class QueueComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  reports: Report[] = [];
  cities: { _id: string; name: string; code: string }[] = [];
  selectedReport: Report | null = null;
  status = '';
  reason = '';
  cityId = '';
  sort: 'newest' | 'oldest' = 'newest';
  page = 1;
  pages = 0;
  total = 0;
  loading = true;
  saving = false;
  error = '';
  decisionError = '';
  decision: Decision | null = null;
  decisionReason = '';

  ngOnInit(): void {
    this.api.cities().subscribe({
      next: ({ data }) => { this.cities = data; },
      error: () => { this.error = 'Cities could not be loaded. Refresh to try again.'; },
    });
    this.loadReports();
  }

  loadReports(): void {
    this.loading = true;
    this.error = '';
    this.api.reports({
      page: this.page,
      status: this.status,
      reason: this.reason,
      cityId: this.cityId,
      sort: this.sort,
    }).subscribe({
      next: (response) => {
        this.reports = response.data;
        this.pages = response.pagination.pages;
        this.total = response.pagination.total;
        this.loading = false;
      },
      error: (error: unknown) => {
        this.error = this.errorMessage(error, 'Reports could not be loaded.');
        this.loading = false;
      },
    });
  }

  applyFilters(): void {
    this.page = 1;
    this.loadReports();
  }

  resetFilters(): void {
    this.status = '';
    this.reason = '';
    this.cityId = '';
    this.applyFilters();
  }

  toggleSort(): void {
    this.sort = this.sort === 'newest' ? 'oldest' : 'newest';
    this.loadReports();
  }

  changePage(delta: number): void {
    this.page += delta;
    this.loadReports();
  }

  selectReport(report: Report): void {
    this.selectedReport = report;
    this.decision = null;
    this.decisionReason = '';
    this.decisionError = '';
  }

  closeDetails(): void {
    this.selectedReport = null;
  }

  chooseDecision(decision: Decision): void {
    this.decision = decision;
    this.decisionError = '';
  }

  submitDecision(): void {
    const report = this.selectedReport;
    if (!report || !this.decision || this.decisionReason.trim().length < 5 || this.saving) return;
    this.saving = true;
    this.decisionError = '';
    this.api.reportDecision(report._id, this.decision, this.decisionReason.trim()).subscribe({
      next: ({ data }) => {
        this.selectedReport = data;
        this.saving = false;
        this.loadReports();
      },
      error: (error: unknown) => {
        this.decisionError = this.errorMessage(error, 'The decision could not be saved.');
        this.saving = false;
      },
    });
  }

  reasonLabel(reason: string): string {
    return reason.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  decisionLabel(decision: string | null): string {
    return decision ? this.reasonLabel(decision) : 'Resolved';
  }

  /** Présentation uniquement : référence courte à partir de l'identifiant existant. */
  shortId(id: string): string {
    return id ? id.slice(-8) : '—';
  }

  /** Présentation uniquement : code couleur sémantique des motifs. */
  reasonBadgeClass(reason: string): string {
    switch (reason) {
      case 'SPAM': return 'badge-warning';
      case 'SCAM': return 'badge-danger';
      case 'HATE_SPEECH': return 'badge-navy';
      default: return 'badge-info';
    }
  }

  /** Présentation uniquement : mise en évidence des décisions destructives. */
  isDestructiveDecision(decision: Decision | null): boolean {
    return decision === 'REMOVE_PUBLICATION' || decision === 'SUSPEND_AUTHOR';
  }

  /** Présentation uniquement : rappel avant validation d'une action destructive. */
  destructiveHint(decision: Decision | null): string {
    if (decision === 'REMOVE_PUBLICATION') {
      return 'The publication will be removed and its still-open reports will be closed.';
    }
    if (decision === 'SUSPEND_AUTHOR') {
      return 'The author account will be suspended and will no longer be able to sign in.';
    }
    return '';
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const body = (error as { error?: { message?: unknown } }).error;
      if (typeof body?.message === 'string') return body.message;
    }
    return fallback;
  }
}
