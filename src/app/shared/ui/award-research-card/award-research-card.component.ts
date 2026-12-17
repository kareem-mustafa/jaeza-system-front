import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AwardFileRef } from '../award-file-row/award-file-row.component';

/** مجموعة أبحاث واحدة (تختلف عن أختها بالعنوان والحد الأقصى فقط). */
export interface AwardResearchGroup {
  key: string;
  title: string;
  /** الحد الأقصى لدرجة المجموعة من award-scoring.config.ts (null = لا حد منفصل). */
  max?: number | null;
  /** أقصى عدد أبحاث إن عُرّف في المصدر المشترك. */
  cap?: number | null;
  entries: ReadonlyArray<any>;
}

/** نغمة الشريحة: لون واحد من لوحة الصفحة، بلا ألوان جديدة. */
export type AwardResearchChipTone = 'index' | 'quartile' | 'role' | 'impact' | 'band' | 'score' | 'neutral';

/** شريحة عرض واحدة داخل بطاقة البحث. */
export interface AwardResearchChip {
  text: string;
  tone: AwardResearchChipTone;
  /** الأرقام والرموز اللاتينية تُعرض LTR داخل سطر عربي. */
  ltr?: boolean;
}

/** مرفقات بحث جاهزة للعرض كما تبنيها الصفحة من بيانات الطلب الحالية. */
export interface AwardResearchAttachment extends AwardFileRef {
  key?: string;
}

/**
 * بطاقة بحث واحدة موحّدة لصفحات تفاصيل الجوائز الست.
 * تُعرض بحلقة ngFor واحدة على كل بحث من بيانات الطلب؛
 * لا تُنسخ البنية لكل بحث أو مجموعة أو جائزة.
 * الحقول التي لا قيمة لها في البحث لا تظهر شريحتها ولا صفّها ولا زر رابطها.
 * زر «حذف البحث» يُصدِر الحدث فقط — والصلاحية والسلوك يبقيان في الصفحة كما هما.
 */
@Component({
  selector: 'app-award-research-card',
  templateUrl: './award-research-card.component.html',
  styleUrls: ['./award-research-card.component.css'],
})
export class AwardResearchCardComponent {
  /** سجل البحث كما هو في بيانات الطلب. */
  @Input() research: Record<string, any> | null = null;
  /** ترتيب البحث داخل مجموعته (للعرض فقط). */
  @Input() index = 0;
  /** مرفقات البحث (إن وُجدت) — تُبنى في الصفحة من الحقول الحالية فقط. */
  @Input() attachments: AwardResearchAttachment[] = [];
  /** صلاحية الحذف كما تحسبها الصفحة حاليًا بالحرف. */
  @Input() canDelete = false;
  @Input() deleting = false;
  /** شريحة درجة البحث المحسوبة في الصفحة (عند توفرها) — نص جاهز لا رقم مكتوب هنا. */
  @Input() scoreLabel: string | null = null;

  @Output() previewFile = new EventEmitter<AwardFileRef>();
  @Output() downloadFile = new EventEmitter<AwardFileRef>();
  @Output() deleteResearch = new EventEmitter<Record<string, any>>();

  trackAttachment = (_index: number, att: AwardResearchAttachment): string =>
    att?.key || att?.url || att?.name || String(_index);

  get title(): string {
    return this.research?.['researchTitle'] || 'بدون عنوان';
  }

  get journalTitle(): string {
    const value = this.research?.['journalTitle'];
    return value ? String(value) : '';
  }

  /** سنة النشر (أيقونة التقويم) مشتقة من تاريخ النشر نفسه. */
  get yearLabel(): string {
    const date = this.parsedDate();
    return date ? String(date.getFullYear()) : '';
  }

  /** تاريخ النشر بصيغة موحّدة في كل الصفحات (نفس صيغة formatDate الحالية). */
  get dateLabel(): string {
    const date = this.parsedDate();
    if (!date) return '';
    return date.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  get pagesLabel(): string {
    const from = this.research?.['pageCountFrom'];
    const to = this.research?.['pageCountTo'];
    if (!from && !to) return '';
    return `${from || '—'} – ${to || '—'}`;
  }

  get researchUrl(): string {
    const value = this.research?.['researchUrl'];
    return value ? String(value) : '';
  }

  get journalUrl(): string {
    const value = this.research?.['journalUrl'];
    return value ? String(value) : '';
  }

  get issn(): string {
    const value = this.research?.['journal_ISSN'];
    return value ? String(value) : '';
  }

  get doi(): string {
    const value = this.research?.['DOIFactor'];
    return value ? String(value) : '';
  }

  get hasResearchDetails(): boolean {
    return !!this.dateLabel || !!this.pagesLabel || !!this.researchUrl;
  }

  get hasJournalDetails(): boolean {
    return !!this.issn || !!this.doi || !!this.journalUrl;
  }

  /**
   * شرائح الحالة: الفهرسة والتخصص وتقييم المجلس والدرجة.
   * تُبنى من الحقول الموجودة في السجل فقط؛ ما لا قيمة له لا يُعرض.
   */
  get statusChips(): AwardResearchChip[] {
    const entry = this.research ?? {};
    const chips: AwardResearchChip[] = [];

    if (entry['isWosIndexed'] === true) chips.push({ text: 'مصنفة في WOS', tone: 'index', ltr: true });
    else if (entry['isWosIndexed'] === false) chips.push({ text: 'غير مصنفة في WOS', tone: 'neutral' });

    if (entry['isScopusIndexed'] === true) chips.push({ text: 'Scopus', tone: 'index', ltr: true });

    if (entry['isSpecialized'] === true) chips.push({ text: 'مجلة متخصصة', tone: 'neutral' });
    else if (entry['isSpecialized'] === false) chips.push({ text: 'مجلة غير متخصصة', tone: 'neutral' });

    if (entry['councilRatingBand']) {
      chips.push({ text: `تقييم ${entry['councilRatingBand']}`, tone: 'band' });
    }

    // لا شريحة مركّبة للتصنيف والدور: الشرائح المفردة أعلاه هي العرض الوحيد.
    return chips;
  }

  /** شرائح القياس: التصنيف الربعي ومعامل التأثير ودور الباحث — الأبرز في البطاقة. */
  get metricChips(): AwardResearchChip[] {
    const entry = this.research ?? {};
    const chips: AwardResearchChip[] = [];

    if (entry['quartile']) {
      chips.push({ text: String(entry['quartile']).toUpperCase(), tone: 'quartile', ltr: true });
    }

    const impact = entry['impactFactor'];
    if (impact !== null && impact !== undefined && impact !== '') {
      chips.push({ text: `معامل التأثير: ${impact}`, tone: 'impact' });
    }

    if (entry['researcherRole']) {
      chips.push({ text: this.roleLabel(entry['researcherRole']), tone: 'role' });
    }

    return chips;
  }

  get hasChips(): boolean {
    return this.statusChips.length > 0 || this.metricChips.length > 0;
  }

  private parsedDate(): Date | null {
    const value = this.research?.['publishDate'];
    if (!value) return null;
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  private roleLabel(value: unknown): string {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    const normalized = raw.toLowerCase().replace(/[\s-]+/g, '_');
    const labels: Record<string, string> = {
      sole_author: 'باحث وحيد',
      sole: 'باحث وحيد',
      first_author: 'باحث وحيد',
      single: 'باحث وحيد',
      author: 'باحث وحيد',
      'وحيد': 'الباحث الوحيد',
      corresponding_author: 'باحث مراسل',
      corresponding: 'باحث مراسل',
      'مراسل': 'الباحث المراسل',
      other: 'باحث مشارك',
      coauthor: 'باحث مشارك',
      co_author: 'باحث مشارك',
      participant: 'باحث مشارك',
      'مشارك': 'مشارك',
    };
    return labels[normalized] ?? labels[raw] ?? raw;
  }
}
