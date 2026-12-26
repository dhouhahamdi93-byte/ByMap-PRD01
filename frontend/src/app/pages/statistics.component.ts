import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { ApiService } from '../core/api.service';
import { Statistics } from '../core/models';
import { IconComponent } from '../shared/icon.component';

@Component({
  selector: 'app-statistics',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <section class="page-overview" aria-label="Statistics period">
      <span class="period-tag"><app-icon name="calendar" [size]="15" /> Last 30 days</span>
    </section>

    @if (error) {
      <div class="notice notice-error" role="alert">
        <app-icon name="alert-circle" [size]="17" class="notice-icon" />
        <span>{{ error }}</span>
      </div>
    }

    @if (loading) {
      <section class="card state-panel"><span class="spinner" aria-hidden="true"></span> Loading statistics...</section>
    } @else if (stats) {
      <section class="kpi-grid" aria-label="Key indicators">
        <article class="kpi-card">
          <div class="kpi-content">
            <span class="kpi-label">Reports received</span>
            <strong class="kpi-value">{{ totalReceived }}</strong>
            <span class="kpi-caption">Over the last 30 days</span>
          </div>
          <span class="kpi-icon kpi-icon--blue"><app-icon name="arrow-up-right" [size]="20" /></span>
        </article>
        <article class="kpi-card">
          <div class="kpi-content">
            <span class="kpi-label">Reports resolved</span>
            <strong class="kpi-value">{{ stats.resolvedCount }}</strong>
            <span class="kpi-caption">All recorded resolutions</span>
          </div>
          <span class="kpi-icon kpi-icon--green"><app-icon name="check-circle" [size]="20" /></span>
        </article>
        <article class="kpi-card">
          <div class="kpi-content">
            <span class="kpi-label">Avg. processing time</span>
            <strong class="kpi-value">{{ formatHours(stats.averageProcessingTimeHours) }}</strong>
            <span class="kpi-caption">From report to decision</span>
          </div>
          <span class="kpi-icon kpi-icon--navy"><app-icon name="clock" [size]="20" /></span>
        </article>
        <article class="kpi-card">
          <div class="kpi-content">
            <span class="kpi-label">Cities reporting</span>
            <strong class="kpi-value">{{ activeCities }}</strong>
            <span class="kpi-caption">With at least one report</span>
          </div>
          <span class="kpi-icon kpi-icon--amber"><app-icon name="building" [size]="20" /></span>
        </article>
      </section>

      <div class="stats-grid">
        <section class="card chart-panel">
          <div class="card-header">
            <div>
              <h2 class="card-title">Report activity</h2>
              <p class="card-subtitle">Daily reports received and resolved</p>
            </div>
            <div class="chart-legend" aria-label="Chart legend">
              <span class="legend-item"><i class="legend-swatch legend-swatch--received"></i> Received</span>
              <span class="legend-item"><i class="legend-swatch legend-swatch--resolved"></i> Resolved</span>
            </div>
          </div>
          <div class="card-body">
            @if (stats.daily.length) {
              <div class="daily-chart">
                @for (day of chartDays; track day.date) {
                  <div class="chart-row">
                    <span class="chart-date">{{ day.date | date:'MMM d' }}</span>
                    <div class="chart-bars">
                      <div class="bar-track" [attr.aria-label]="day.received + ' received'">
                        <span class="bar-fill bar-fill--received" [style.width.%]="barWidth(day.received)"></span>
                      </div>
                      <div class="bar-track" [attr.aria-label]="day.resolved + ' resolved'">
                        <span class="bar-fill bar-fill--resolved" [style.width.%]="barWidth(day.resolved)"></span>
                      </div>
                    </div>
                    <span class="chart-count" [attr.aria-label]="day.received + ' received, ' + day.resolved + ' resolved'">
                      <span class="received">{{ day.received }}</span><span class="sep">/</span><span class="resolved">{{ day.resolved }}</span>
                    </span>
                  </div>
                }
              </div>
            } @else {
              <div class="state-panel"><span>No report activity recorded.</span></div>
            }
          </div>
        </section>

        <section class="card city-panel">
          <div class="card-header">
            <div>
              <h2 class="card-title">Reports by city</h2>
              <p class="card-subtitle">Received and resolved over the last 30 days</p>
            </div>
            <div class="chart-legend" aria-label="Chart legend">
              <span class="legend-item"><i class="legend-swatch legend-swatch--received"></i> Received</span>
              <span class="legend-item"><i class="legend-swatch legend-swatch--resolved"></i> Resolved</span>
            </div>
          </div>
          <div class="card-body">
            @if (stats.receivedByCity.length) {
              <div class="city-chart">
                @for (item of stats.receivedByCity; track item.city) {
                  <div class="city-stat">
                    <div class="city-stat-heading">
                      <span>{{ item.city }}</span>
                      <span class="city-counts">
                        <span class="received">{{ item.count }} received</span>
                        <span class="resolved">{{ resolvedFor(item.city) }} resolved</span>
                      </span>
                    </div>
                    <div class="bar-track" [attr.aria-label]="item.city + ': ' + item.count + ' received'">
                      <span class="bar-fill bar-fill--received" [style.width.%]="cityWidth(item.count)"></span>
                    </div>
                    <div class="bar-track" style="margin-top: 4px;" [attr.aria-label]="item.city + ': ' + resolvedFor(item.city) + ' resolved'">
                      <span class="bar-fill bar-fill--resolved" [style.width.%]="cityWidth(resolvedFor(item.city))"></span>
                    </div>
                  </div>
                }
              </div>
            } @else {
              <div class="state-panel"><span>No cities available.</span></div>
            }
          </div>
        </section>
      </div>
    }
  `,
})
export class StatisticsComponent implements OnInit {
  private readonly api = inject(ApiService);
  stats: Statistics | null = null;
  loading = true;
  error = '';

  ngOnInit(): void {
    this.api.statistics().subscribe({
      next: ({ data }) => { this.stats = data; this.loading = false; },
      error: () => { this.error = 'Statistics could not be loaded. Check your access and try again.'; this.loading = false; },
    });
  }

  get totalReceived(): number {
    return this.stats?.daily.reduce((total, day) => total + day.received, 0) || 0;
  }

  get activeCities(): number {
    return this.stats?.byCity.filter((city) => city.count > 0).length || 0;
  }

  resolvedFor(city: string): number {
    return this.stats?.resolvedByCity.find((item) => item.city === city)?.count || 0;
  }

  get chartDays() {
    return this.stats?.daily.slice(-14) || [];
  }

  barWidth(count: number): number {
    const maximum = Math.max(1, ...this.chartDays.flatMap((day) => [day.received, day.resolved]));
    return count === 0 ? 0 : Math.max(3, (count / maximum) * 100);
  }

  cityWidth(count: number): number {
    const maximum = Math.max(1, ...(this.stats?.byCity.map((city) => city.count) || []));
    return count === 0 ? 0 : Math.max(3, (count / maximum) * 100);
  }

  formatHours(hours: number): string {
    if (hours <= 0) return '—';
    if (hours < 1) return `${Math.round(hours * 60)} min`;
    return `${hours.toFixed(1)} hrs`;
  }
}
