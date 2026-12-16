import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  COUNCIL_SCORE_TABLE,
  INTERNATIONAL_SCORE_TABLE,
  scienceQuartileScore,
} from '../../core/award-form/award-scoring.config';

export interface ResearchEvaluationRow {
  researchId?: string | null;
  role?: string | null;
  quartile?: string | null;
  councilRating?: string | null;
  isSpecialized?: boolean | null;
  score?: number | null;
  note?: string | null;
}

export type ResearchEvaluationMode = 'international' | 'council' | 'scopus';

/**
 * صفوف تقييم المحكّم لكل بحث: الدور، Quartile/درجة المجلس، التخصص،
 * درجة البحث، وملاحظة. تُحفظ كـ researchEvaluations في التقييم.
 */
@Component({
  selector: 'app-research-evaluation',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="re-wrap" *ngIf="entries.length > 0">
      <div class="re-row re-head" [class.re-row--no-specialized]="!showSpecialized">
        <span>البحث</span>
        <span>الدور</span>
        <span>{{ mode === 'council' ? 'درجة المجلس' : mode === 'scopus' ? 'التصنيف' : 'Quartile' }}</span>
        <span *ngIf="showSpecialized">متخصص</span>
        <span>الدرجة</span>
        <span>ملاحظة</span>
      </div>
      <div class="re-row" [class.re-row--no-specialized]="!showSpecialized"
        *ngFor="let entry of entries; let i = index">
        <span class="re-title" dir="auto">{{ entry['label'] || ('بحث ' + (i + 1)) }}</span>

        <select
          [ngModel]="rows[i].role || ''"
          (ngModelChange)="update(i, 'role', $event)"
          [disabled]="disabled"
        >
          <option value="">—</option>
          <option *ngFor="let role of roleOptions" [value]="role">{{ role }}</option>
        </select>

        <select
          *ngIf="mode === 'international'"
          [ngModel]="rows[i].quartile || ''"
          (ngModelChange)="update(i, 'quartile', $event)"
          [disabled]="disabled"
        >
          <option value="">—</option>
          <option *ngFor="let quartile of quartileOptions" [value]="quartile">{{ quartile }}</option>
        </select>

        <select
          *ngIf="mode === 'council'"
          [ngModel]="rows[i].councilRating || ''"
          (ngModelChange)="update(i, 'councilRating', $event)"
          [disabled]="disabled"
        >
          <option value="">—</option>
          <option *ngFor="let band of councilOptions" [value]="band">{{ band }}</option>
        </select>

        <select
          *ngIf="mode === 'scopus'"
          [ngModel]="rows[i].councilRating || ''"
          (ngModelChange)="update(i, 'councilRating', $event)"
          [disabled]="disabled"
        >
          <option value="">—</option>
          <option *ngFor="let option of scopusOptions" [value]="option.value">{{ option.label }}</option>
        </select>

        <label class="re-specialized" *ngIf="showSpecialized">
          <input
            type="checkbox"
            [ngModel]="rows[i].isSpecialized === true"
            (ngModelChange)="update(i, 'isSpecialized', $event)"
            [disabled]="disabled"
          />
        </label>

        <input
          type="number"
          min="0"
          [max]="maxPerResearch"
          step="0.5"
          [ngModel]="rows[i].score ?? null"
          (ngModelChange)="update(i, 'score', $event)"
          [disabled]="disabled"
        />

        <input
          type="text"
          maxlength="2000"
          [ngModel]="rows[i].note || ''"
          (ngModelChange)="update(i, 'note', $event)"
          [disabled]="disabled"
          placeholder="ملاحظة المحكّم"
        />
      </div>
      <p class="re-total">
        مجموع درجات الأبحاث: <strong>{{ totalScore }}</strong>
        <span *ngIf="scoreMax !== null"> / {{ scoreMax }}</span>
      </p>
    </div>
    <p class="re-empty" *ngIf="entries.length === 0">لا توجد أبحاث للتقييم.</p>
  `,
  styles: [
    `
      .re-wrap { width: 100%; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }
      .re-row { display: grid; grid-template-columns: 2fr 1fr 1fr 0.6fr 0.7fr 2fr; gap: 8px; align-items: center; padding: 8px 10px; border-top: 1px solid #eef2f7; }
      .re-row--no-specialized { grid-template-columns: 2fr 1fr 1fr 0.7fr 2fr; }
      .re-head { background: #f8fafc; font-weight: 600; border-top: 0; }
      .re-row input, .re-row select { width: 100%; padding: 5px 6px; border: 1px solid #cbd5e1; border-radius: 6px; font: inherit; }
      .re-row select { appearance: none; -webkit-appearance: none; cursor: pointer; padding-inline-end: 28px; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8' fill='none' stroke='%231b2f5c' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: left 9px center; background-size: 11px; }
      .re-title { font-weight: 500; }
      .re-specialized { display: flex; justify-content: center; }
      .re-total { margin: 8px 10px; font-weight: 600; }
      .re-empty { margin: 8px 10px; color: #64748b; }
    `,
  ],
})
export class ResearchEvaluationRowsComponent {
  @Input() entries: Array<Record<string, any>> = [];
  @Input() evaluations: ResearchEvaluationRow[] = [];
  @Input() mode: ResearchEvaluationMode = 'international';
  /** 'science' = نموذج القطاع العلمي (Quartile فقط في درجة البحث، والدور منفصل). */
  @Input() scoreModel: 'standard' | 'science' = 'standard';
  @Input() showSpecialized = true;
  @Input() maxPerResearch = 7;
  @Input() scoreMax: number | null = null;
  @Input() disabled = false;
  @Output() evaluationsChange = new EventEmitter<ResearchEvaluationRow[]>();

  readonly roleOptions = ['باحث وحيد', 'باحث مراسل', 'باحث مشارك'];
  readonly quartileOptions = ['Q1', 'Q2', 'Q3', 'Q4'];
  readonly councilOptions = COUNCIL_SCORE_TABLE.map((row) => row.band);
  readonly scopusOptions = [
    { value: 'scopus', label: 'مفهرس Scopus = 3', score: 3 },
    { value: 'council13', label: 'المجلس 1-3 = 2', score: 2 },
    { value: 'council47', label: 'المجلس 4-7 = 2', score: 2 },
  ];

  get rows(): ResearchEvaluationRow[] {
    return this.entries.map((_, index) => this.evaluations?.[index] ?? {});
  }

  get totalScore(): number {
    return this.rows.reduce((total, row) => total + (Number(row?.score) || 0), 0);
  }

  update(index: number, field: keyof ResearchEvaluationRow, value: any): void {
    const rows = this.rows.map((row) => ({ ...row }));
    rows[index] = { ...rows[index], [field]: value };
    if (field === 'quartile' || field === 'councilRating' || field === 'role' || field === 'isSpecialized') {
      rows[index].score = this.autoScore(rows[index]);
    }
    if (field === 'score') {
      const number = Number(value);
      rows[index].score = Number.isFinite(number)
        ? Math.max(0, Math.min(number, this.maxPerResearch))
        : null;
    }
    this.evaluationsChange.emit(rows);
  }

  private autoScore(row: ResearchEvaluationRow): number | null {
    if (this.scoreModel === 'science') {
      const quartile = String(row.quartile || '').trim();
      return quartile ? scienceQuartileScore(quartile) : null;
    }
    if (this.mode === 'scopus') {
      return this.scopusOptions.find((option) => option.value === row.councilRating)?.score ?? null;
    }
    if (this.mode === 'council') {
      const found = COUNCIL_SCORE_TABLE.find((entry) => entry.band === row.councilRating);
      if (!found) return null;
      return row.isSpecialized ? found.specialized : found.general;
    }
    const quartile = String(row.quartile || '').toLowerCase();
    const table = (INTERNATIONAL_SCORE_TABLE as any)[quartile];
    if (!table) return null;
    const role = String(row.role || '');
    const key = role.includes('وحيد') ? 'single' : role.includes('مراسل') || role.includes('مُراسل') ? 'corresponding' : 'participant';
    const pair = table[key];
    if (!Array.isArray(pair)) return null;
    return row.isSpecialized ? pair[0] : pair[1];
  }
}
