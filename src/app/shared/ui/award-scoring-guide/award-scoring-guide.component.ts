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
  /** متوسط المحكّمين كنص جاهز، أو null إذا لم تُسمح رؤيته/لم يوجد. */
  average: string | null;
}

interface GuideSectionView {
  key: string;
  title: string;
  max: number;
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
 * قسم «طريقة احتساب الدرجات» — عرض مرجعي فقط لكل الجوائز.
 * كل الأرقام تأتي من AWARD_SCORING وجداول الدرجات في award-scoring.config،
 * ولا يُكتب أي رقم درجة في هذا المكوّن أو في القالب.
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
  /** متوسطات درجات المحكّمين لكل بند (بمفتاح البند) — تُعرض داخل بطاقة كل بند. */
  @Input() averageByKey: Record<string, number | string> | null = {};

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
      items: section.items.map((item) => ({
        key: item.key,
        label: item.label,
        max: item.max,
        note: item.note,
        rules: item.rules ?? [],
        average: this.averageFor(item.key),
      })),
    }));

    this.buildTables();
  }

  private averageFor(key: string): string | null {
    const source = this.averageByKey;
    if (!source || typeof source !== 'object' || !(key in source)) return null;
    const raw = source[key];
    if (raw === null || raw === undefined || raw === '') return null;
    const value = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(value)) return null;
    return String(Math.round(value * 100) / 100);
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
    // مفاتيح الأدوار تختلف بين الجداول: إنجليزية في الدولي العام
    // (single/corresponding/participant) وعربية في جدول التفوق الإنساني
    // (وحيد/مراسل/مشارك) — أي دور ناقص يرجع [0, 0] بدل undefined حتى لا ينهار القالب.
    const pairOf = (roles: Record<string, Pair>, keys: string[]): Pair => {
      for (const key of keys) {
        const value = roles[key];
        if (Array.isArray(value)) return value;
      }
      return [0, 0];
    };
    return Object.entries(table).map(([quartile, roles]) => ({
      quartile: quartile.toUpperCase(),
      single: pairOf(roles, ['single', 'وحيد']),
      corresponding: pairOf(roles, ['corresponding', 'مراسل']),
      coauthor: pairOf(roles, ['coauthor', 'participant', 'مشارك']),
    }));
  }
}
