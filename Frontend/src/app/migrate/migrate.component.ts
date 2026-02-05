import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CarrierApiService, Environment } from '../services/carrier-api.service';

@Component({
  selector: 'app-migrate',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './migrate.component.html',
  styleUrls: ['./migrate.component.css']
})
export class MigrateComponent implements OnInit {
  environments: Environment[] = [];
  sourceEnv = '';
  sourceUsername = '';
  sourcePassword = '';
  carrierId = '';
  previewMessage = '';
  previewError = false;
  selectedTargetEnvIds: string[] = [];
  targetUsername = '';
  targetPassword = '';
  resultMessage = '';
  resultError = false;
  showSuccessPopup = false;

  previewLoading = false;
  migrationLoading = false;

  constructor(private api: CarrierApiService) {}

  ngOnInit(): void {
    this.api.getEnvironments().subscribe({
      next: (res) => { this.environments = res.environments || []; },
      error: () => { this.environments = []; }
    });
  }

  getCarrierIds(): string[] {
    return this.carrierId.split(',').map(s => s.trim()).filter(s => s.length > 0);
  }

  toggleTargetEnv(id: string): void {
    if (id === this.sourceEnv) return;
    const i = this.selectedTargetEnvIds.indexOf(id);
    if (i >= 0) this.selectedTargetEnvIds.splice(i, 1);
    else this.selectedTargetEnvIds.push(id);
  }

  closeSuccessPopup(): void {
    this.showSuccessPopup = false;
    window.location.reload();
  }

  preview(): void {
    this.previewMessage = '';
    this.previewError = false;
    const ids = this.getCarrierIds();
    if (!this.sourceEnv || !this.sourceUsername || !this.sourcePassword || ids.length === 0) {
      this.previewMessage = 'Please fill source env, credentials and at least one carrier _id (comma-separated for multiple).';
      this.previewError = true;
      return;
    }
    this.previewLoading = true;
    this.api.migratePreview(this.sourceEnv, this.sourceUsername, this.sourcePassword, ids[0]).subscribe({
      next: (res) => {
        this.previewLoading = false;
        const count = ids.length;
        this.previewMessage = count === 1
          ? `Carrier: ${res.carrier.displayName} (SCAC: ${res.carrier.scac ?? '—'}). Service levels: ${res.serviceLevelsCount}.`
          : `Preview (first of ${count}): ${res.carrier.displayName} (SCAC: ${res.carrier.scac ?? '—'}). Service levels: ${res.serviceLevelsCount}. Run migration to process all ${count} carriers.`;
        this.previewError = false;
      },
      error: (err) => {
        this.previewLoading = false;
        this.previewMessage = err.error?.error || err.message || 'Preview failed';
        this.previewError = true;
      }
    });
  }

  private escapeHtml(s: string): string {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  runMigration(): void {
    this.resultMessage = '';
    this.resultError = false;
    const ids = this.getCarrierIds();
    const targetIds = this.selectedTargetEnvIds.filter(t => t !== this.sourceEnv);
    if (!this.sourceEnv || !this.sourceUsername || !this.sourcePassword || !this.targetUsername || !this.targetPassword || ids.length === 0) {
      this.resultMessage = 'Please fill source, target credentials and at least one carrier _id (comma-separated for multiple).';
      this.resultError = true;
      return;
    }
    if (targetIds.length === 0) {
      this.resultMessage = 'Please select at least one target environment (and different from source).';
      this.resultError = true;
      return;
    }
    this.migrationLoading = true;
    this.api.migrate({
      sourceEnvironmentId: this.sourceEnv,
      sourceUsername: this.sourceUsername,
      sourcePassword: this.sourcePassword,
      targetEnvironmentIds: targetIds,
      targetUsername: this.targetUsername,
      targetPassword: this.targetPassword,
      carrierId: ids.join(', ')
    }).subscribe({
      next: (res: { results?: { targetEnvironmentId: string; carrierId?: string; success: boolean; result?: { carrierId: string; serviceLevelsCount: number }; error?: string }[]; summary?: { total: number; success: number; failed: number }; carrierId?: string; serviceLevelsCount?: number }) => {
        this.migrationLoading = false;
        if (res.results && res.summary) {
          const s = res.summary;
          let msg = `Migration: ${s.success} succeeded, ${s.failed} failed (of ${s.total}). _ids preserved.`;
          if (res.results.length > 0) {
            msg += '<ul class="migrate-results-list">' + res.results.map((r: { targetEnvironmentId: string; carrierId?: string; success: boolean; result?: { carrierId: string; serviceLevelsCount: number }; error?: string }) =>
              r.success
                ? `<li><strong>${this.escapeHtml(r.targetEnvironmentId)}</strong>${r.carrierId ? ` — carrier ${this.escapeHtml(r.carrierId)}` : ''}: OK — ${r.result?.serviceLevelsCount ?? 0} service levels</li>`
                : `<li><strong>${this.escapeHtml(r.targetEnvironmentId)}</strong>${r.carrierId ? ` — carrier ${this.escapeHtml(r.carrierId)}` : ''}: <span class="error">${this.escapeHtml(r.error ?? 'Failed')}</span></li>`
            ).join('') + '</ul>';
          }
          this.resultMessage = msg;
          this.resultError = (s.failed ?? 0) > 0;
          if (s.failed === 0 && s.success > 0) {
            this.showSuccessPopup = true;
          }
        } else {
          this.resultMessage = `Migration done. Carrier _id in target: ${res.carrierId}. Service levels: ${res.serviceLevelsCount}.`;
          this.resultError = false;
          this.showSuccessPopup = true;
        }
      },
      error: (err) => {
        this.migrationLoading = false;
        this.resultMessage = err.error?.error || err.message || 'Migration failed';
        this.resultError = true;
      }
    });
  }
}
