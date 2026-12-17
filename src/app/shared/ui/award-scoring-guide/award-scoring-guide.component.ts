import {
  ChangeDetectionStrategy,
  Component,
  Input,
  OnChanges,
  SimpleChanges,
} from '@angular/core';
import { AwardKindKey } from '../../../core/award-form/award-kinds.config';
import {
  AWARD_SCORING,
  AwardScoreConfig,
  COUNCIL_SCORE_TABLE,
  ENCOURAGING_HUMAN_SCORING_DEFINITION,
  INTERNATIONAL_SCORE_TABLE,
  ScoringRule,
  SUPERIORITY_HUMAN_INTERNATIONAL_SCORE_TABLE,
} from '../../../core/award-form/award-scoring.config';

interface GuideItemView {
  key: string;
  label: string;
  max: number;
  note?: string;
  rules: ReadonlyArray<ScoringRule>;
  /** متوسط المحكّمين كما يرسله السيرفر، أو null إذا لم يُسمح برؤيته. */
  average: string | null;
  /** نسبة المتوسط من الحد الأقصى — عرض فقط. */
  percent: number;
}

interface GuideSectionView {
  key: string;
  title: string;
  max: number;
  /** مجموع متوسطات بنود القسم كما يرسله السيرفر. */
  average: string | null;
  items: GuideItemView[];
}

type Pair = [number, number];

interface InternationalRowView {
  quartile: string;
  single: Pair;
  corresponding: Pair;
  coauthor: Pair;
}

const ROLE_COLUMNS = [
  { key: 'single', label: 'باحث وحيد' },
  { key: 'corresponding', label: 'باحث مُراسل' },
  { key: 'coauthor', label: 'باحث مُشارك' },
] as const;

/**
 * قسم «طريقة احتساب الدرجات» — جدول مرجعي لكل الجوائز.
 * كل الأرقام تأتي من AWARD_SCORING، والمتوسطات تأتي من summary.scoreAverages
 * و summary.sectionAverages القادمة من السيرفر. لا يُحسب أي متوسط هنا.
 */
@Component({
  selector: 'app-award-scoring-guide',
  templateUrl: './award-scoring-guide.component.html',
  styleUrls: ['./award-scoring-guide.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AwardScoringGuideComponent implements OnChanges {
  @Input({ required: true }) kind!: AwardKindKey;
  @Input() compact = false;
  @Input() sectionId = 'sec-scoring';
  @Input() heading = 'طريقة احتساب الدرجات';
  /** متوسط درجات المحكّمين لكل بند (بمفتاح البند) — من السيرفر. */
  @Input() averageByKey: Record<string, number | string> | null = {};
  /** مجموع متوسطات بنود كل قسم (بمفتاح القسم) — من السيرفر. */
  @Input() sectionAverageByKey: Record<string, number | string> | null = {};
  /** إظهار عمود المتوسطات: يُفتح بعد انتهاء الطلب فقط. */
  @Input() showAverages = false;

  config: AwardScoreConfig | undefined;
  sections: GuideSectionView[] = [];
  isScientificPublishing = false;

  councilRows: ReadonlyArray<{ band: string; specialized: number; general: number }> = [];
  internationalRows: InternationalRowView[] = [];
  roleColumns = ROLE_COLUMNS;
  councilTableTitle = 'جدول أبحاث المجلس الأعلى للجامعات';
  internationalTableTitle = 'جدول الأبحاث الدولية (الربع × الدور × التخصص)';
  internationalNote = '';

  ngOnChanges(_changes: SimpleChanges): void {
    this.rebuild();
  }

  trackSection = (_index: number, section: GuideSectionView): string => section.key;
  trackItem = (_index: number, item: GuideItemView): string => item.key;
  trackRule = (index: number, rule: ScoringRule): string => `${index}-${rule.label}`;
  trackQuartile = (_index: number, row: InternationalRowView): string => row.quartile;
  trackBand = (_index: number, row: { band: string }): string => row.band;

  private rebuild(): void {
    const kind = this.kind;
    this.config = AWARD_SCORING[kind];
    this.isScientificPublishing = kind === 'scientificPublishing' || !this.config?.sections.length;

    this.sections = (this.config?.sections ?? []).map((section) => ({
      key: section.key,
      title: section.title,
      max: section.max,
      average: this.sectionAverageFor(section.key),
      items: section.items.map((item) => {
        const average = this.averageFor(item.key);
        const numeric = average === null ? null : Number(average);
        return {
          key: item.key,
          label: item.label,
          max: item.max,
          note: item.note,
          rules: item.rules ?? [],
          average,
          percent:
            numeric !== null && Number.isFinite(numeric) && item.max > 0
              ? Math.min(100, Math.max(0, Math.round((numeric / item.max) * 100)))
              : 0,
        };
      }),
    }));

    this.buildTables();
  }

  private numberFrom(source: Record<string, number | string> | null, key: string): string | null {
    if (!source || typeof source !== 'object' || !(key in source)) return null;
    const raw = source[key];
    if (raw === null || raw === undefined || raw === '') return null;
    const value = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(value)) return null;
    // متوسط بعُشر واحد ثابت في كل الصفحات — عرض فقط، لا حساب.
    return value.toFixed(1);
  }

  private averageFor(key: string): string | null {
    if (!this.showAverages) return null;
    return this.numberFrom(this.averageByKey, key);
  }

  private sectionAverageFor(key: string): string | null {
    if (!this.showAverages) return null;
    return this.numberFrom(this.sectionAverageByKey, key);
  }

  private buildTables(): void {
    const kind = this.kind;
    this.councilRows = [];
    this.internationalRows = [];
    this.internationalNote = '';

    if (kind === 'superiorityHuman' || kind === 'encouragingHuman' || kind === 'appreciationHuman') {
      this.councilRows = COUNCIL_SCORE_TABLE;
    }

    if (kind === 'superiorityHuman') {
      this.internationalRows = this.rowsFromPairs(
        SUPERIORITY_HUMAN_INTERNATIONAL_SCORE_TABLE as unknown as Record<string, Record<string, Pair>>,
      );
      return;
    }

    if (kind === 'encouragingHuman') {
      const table = ENCOURAGING_HUMAN_SCORING_DEFINITION.internationalTable;
      const quartiles = Array.from(new Set(table.map((row) => row.quarter)));
      this.internationalRows = quartiles.map((quarter) => {
        const pairOf = (role: string): Pair => {
          const found = table.find((row) => row.quarter === quarter && row.role === role);
          return [found?.specialized ?? 0, found?.general ?? 0];
        };
        return {
          quartile: quarter,
          single: pairOf('single'),
          corresponding: pairOf('corresponding'),
          coauthor: pairOf('coauthor'),
        };
      });
      this.councilRows = ENCOURAGING_HUMAN_SCORING_DEFINITION.councilTable;
      return;
    }

    if (kind === 'appreciationHuman') {
      this.internationalRows = this.rowsFromPairs(
        INTERNATIONAL_SCORE_TABLE as unknown as Record<string, Record<string, Pair>>,
      );
      this.internationalNote = 'قيم الجدول شاملة درجة دور الباحث (وحيد / مراسل / مشارك) حسب تخصص المجلة.';
    }
  }

  private rowsFromPairs(table: Record<string, Record<string, Pair>>): InternationalRowView[] {
    const pick = (roles: Record<string, Pair>, keys: string[]): Pair =>
      (keys.map((key) => roles?.[key]).find(Boolean) as Pair) ?? [0, 0];

    return Object.entries(table).map(([quartile, roles]) => ({
      quartile: quartile.toUpperCase(),
      single: pick(roles, ['single', 'وحيد']),
      corresponding: pick(roles, ['corresponding', 'مراسل']),
      coauthor: pick(roles, ['coauthor', 'participant', 'مشارك']),
    }));
  }
}
