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
  AwardScoreItem,
  AwardScoreSection,
  COUNCIL_SCORE_TABLE,
  ENCOURAGING_SCIENCE_QUARTILE_POINTS,
  ENCOURAGING_HUMAN_SCORING_DEFINITION,
  ENCOURAGING_SCIENCE_ROLE_POINTS,
  INTERNATIONAL_SCORE_TABLE,
  SUPERIORITY_HUMAN_INTERNATIONAL_SCORE_TABLE,
  SUPERIORITY_HUMAN_ROLE_POINTS,
  SUPERIORITY_SCIENCE_QUARTILE_POINTS,
  SUPERIORITY_SCIENCE_ROLE_POINTS,
} from '../../../core/award-form/award-scoring.config';
import { awardFieldHints, categoryScoreHint } from '../../../core/award-form/award-field-hints.config';

interface GuideItem extends AwardScoreItem {
  detail: string;
  maxLabel: string;
}

interface GuideSection {
  key: string;
  displayTitle: string;
  max: number;
  maxLabel: string;
  tone: 'publishing' | 'activity';
  items: GuideItem[];
}

interface InternationalRow {
  id: string;
  quartile: string;
  roleLabel: string;
  specialized: number;
  general: number;
}

interface PointRow {
  id: string;
  label: string;
  points: number;
}

const SECTION_LETTERS = ['أ', 'ب', 'ج'];
const ROLE_LABELS: Readonly<Record<string, string>> = {
  single: 'وحيد',
  corresponding: 'مراسل',
  participant: 'مشارك',
  first_author: 'وحيد',
  corresponding_author: 'مراسل',
  other: 'مشارك',
};

/** لاحقة الدرجة حسب العدد: 1 درجة، 2 درجتان، 3-10 درجات، وما زاد عنها درجة. */
const degreeSuffix = (max: number): string =>
  max === 1 ? 'درجة' : max === 2 ? 'درجتان' : max >= 3 && max <= 10 ? 'درجات' : 'درجة';

const DEGREE_WORDS: Record<number, string> = {
  0: 'صفر درجة',
  1: 'درجة',
  2: 'درجتان',
  3: 'ثلاث درجات',
  4: 'أربع درجات',
  5: 'خمس درجات',
  6: 'ست درجات',
  7: 'سبع درجات',
  8: 'ثماني درجات',
  9: 'تسع درجات',
  10: 'عشر درجات',
  15: 'خمس عشرة درجة',
  20: 'عشرون درجة',
  25: 'خمس وعشرون درجة',
  30: 'ثلاثون درجة',
  35: 'خمس وثلاثون درجة',
  40: 'أربعون درجة',
  45: 'خمس وأربعون درجة',
  60: 'ستون درجة',
  100: 'مائة درجة',
};

/** الدرجة مكتوبة بالعربية فقط (بدون أرقام) — والكسور غير النصفية ترجع برقمها للوضوح. */
const degreeTextAr = (value: number): string => {
  if (!Number.isFinite(value)) return '—';
  const base = Math.floor(value);
  const frac = Math.round((value - base) * 100) / 100;
  const word = DEGREE_WORDS[base];
  if (word === undefined) return `${value} ${value === 1 ? 'درجة' : 'درجات'}`;
  if (frac === 0) return word;
  if (frac === 0.5) return base === 0 ? 'نصف درجة' : `${word} ونصف`;
  return `${value} درجات`;
};

/**
 * قسم «كيفية احتساب وتقييم الدرجات» — عرض فقط.
 * كل الأرقام تأتي من AWARD_SCORING وجداول الدرجات في award-scoring.config،
 * ولا يُكتب أي رقم درجة في القالب.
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
  @Input() sectionId = 'sec-scoring-guide';
  @Input() heading = 'كيفية احتساب وتقييم الدرجات';
  /** متوسطات درجات المحكّمين لكل بند (بمفتاح البند) — تُعرض داخل بطاقة كل بند. */
  @Input() averageByKey: Record<string, number | string> = {};

  config: AwardScoreConfig | undefined;
  sections: GuideSection[] = [];
  totalEquation = '';
  isScientificPublishing = false;

  showCouncilTable = false;
  councilRows: ReadonlyArray<{ band: string; specialized: number; general: number }> = [];
  showInternationalTable = false;
  internationalRows: InternationalRow[] = [];
  encouragingHuman: typeof ENCOURAGING_HUMAN_SCORING_DEFINITION | undefined;
  rolePointRows: PointRow[] = [];
  explainLine = '';
  combinedRows: Array<{ id: string; quartile: string; single: number; corresponding: number; coauthor: number }> = [];
  showCombinedTable = false;
  councilCapLine = '';
  internationalCapLine = '';
  showScienceTables = false;
  scienceQuartileRows: PointRow[] = [];
  scienceRoleRows: PointRow[] = [];

  ngOnChanges(_changes: SimpleChanges): void {
    this.rebuild();
  }

  trackSection = (_index: number, section: GuideSection): string => section.key;
  trackItem = (_index: number, item: GuideItem): string => item.key;
  trackRow = (_index: number, row: { id?: string; band?: string }): string => row.id ?? row.band ?? '';
  trackByIndex = (index: number): number => index;

  /** تفصيل احتساب البند مقسّمًا إلى أسطر مستقلة لعرض منظم. */
  /** لفظ الدرجة المناسب للرقم: 1 درجة، 2 درجتان، 0.5 نصف درجة، غيرها درجات. */
  /** نص الدرجة بالعربية فقط لاستخدامه في القالب. */
  degreeText(value: number | string): string {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? degreeTextAr(n) : '—';
  }

  pointsWord(points: number): string {
    if (points === 1) return 'درجة';
    if (points === 2) return 'درجتان';
    if (points === 0.5) return 'نصف درجة';
    return 'درجات';
  }

  /** بنود تُعرض بمرجع لجدولها المرجعي أعلاه بدل تكرار أسطره داخل بطاقة البند. */
  isRefItem(key: string): boolean {
    return ['councilApprovedResearch', 'internationalResearchEvaluation', 'quartileScore', 'researchRoleScore'].includes(key);
  }

  detailLines(detail: string): string[] {
    return String(detail || '')
      .split('؛')
      .map((line) => line.trim())
      .filter(Boolean);
  }

  private rebuild(): void {
    const kind = this.kind;
    this.config = AWARD_SCORING[kind];
    this.isScientificPublishing = kind === 'scientificPublishing';
    if (!this.config) {
      this.sections = [];
      this.totalEquation = '';
      return;
    }

    const hints = awardFieldHints(kind);
    this.sections = this.config.sections.map((section: AwardScoreSection, index: number) => ({
      key: section.key,
      displayTitle: this.displayTitle(section, index),
      max: section.max,
      maxLabel: degreeTextAr(section.max),
      tone: /publish|publication|council|international/i.test(section.key)
        ? ('publishing' as const)
        : ('activity' as const),
      items: section.items.map((item) => ({
        ...item,
        detail: this.detailFor(item, section, hints.councilResearch ? true : false),
        maxLabel: degreeTextAr(item.max),
      })),
    }));
    this.totalEquation = `${this.config.sections.map((section) => section.max).join(' + ')} = ${this.config.total}`;

    this.encouragingHuman = kind === 'encouragingHuman' ? ENCOURAGING_HUMAN_SCORING_DEFINITION : undefined;
    if (this.encouragingHuman) {
      const definition = this.encouragingHuman;
      const roleLabels: Record<string, string> = {
        single: 'باحث وحيد',
        corresponding: 'باحث مُراسل',
        coauthor: 'باحث مُشارك',
      };
      this.rolePointRows = Object.entries(definition.rolePoints).map(([roleKey, points]) => ({
        id: roleKey,
        label: roleLabels[roleKey] ?? roleKey,
        points,
      }));
      const councilItem = definition.sections[0].items[0];
      const internationalItem = definition.sections[0].items[1];
      this.councilCapLine = `بحد أقصى ${councilItem.max} درجة وبحد أقصى ${definition.researchCap.council} أبحاث`;
      this.internationalCapLine = `بحد أقصى ${internationalItem.max} درجة وبحد أقصى ${definition.researchCap.international} أبحاث`;
    } else {
      this.rolePointRows = [];
      this.councilCapLine = '';
      this.internationalCapLine = '';
    }

    // درجات دور الباحث تظهر أيضًا في التفوق الإنساني والتقديرية الإنسانية
    if (!this.encouragingHuman && (kind === 'superiorityHuman' || kind === 'appreciationHuman')) {
      const roleLabels: Record<string, string> = {
        single: 'باحث وحيد',
        corresponding: 'باحث مُراسل',
        coauthor: 'باحث مُشارك',
        'وحيد': 'باحث وحيد',
        'مراسل': 'باحث مُراسل',
        'مشارك': 'باحث مُشارك',
      };
      const pointsByKind: Record<string, number> =
        kind === 'superiorityHuman'
          ? (Object.fromEntries(
              Object.entries(SUPERIORITY_HUMAN_ROLE_POINTS).map(([k, v]) => [
                k === 'وحيد' ? 'single' : k === 'مراسل' ? 'corresponding' : 'coauthor',
                v,
              ]),
            ) as Record<string, number>)
          : { single: 2, corresponding: 1, coauthor: 0.5 };
      this.rolePointRows = Object.entries(pointsByKind).map(([roleKey, points]) => ({
        id: roleKey,
        label: roleLabels[roleKey] ?? roleKey,
        points,
      }));
    }

    // سطور توضيحية لحدود الأبحاث وعلاقة درجة البحث بدرجة دور الباحث
    if (kind === 'superiorityHuman') {
      this.councilCapLine = 'بحد أقصى 20 درجة — بحد أقصى 4 أبحاث (آخر 5 سنوات)';
      this.internationalCapLine = 'بحد أقصى 35 درجة — بحد أقصى 5 أبحاث (آخر 5 سنوات)';
      this.explainLine =
        'قيم جدول الأبحاث الدولية شاملة درجة دور الباحث (وحيد درجتان، مراسل درجة، مشارك نصف درجة) مضافةً إلى درجة الربع والتخصص — أي إنها الدرجة النهائية للبحث الواحد.';
    } else if (kind === 'appreciationHuman') {
      this.councilCapLine = 'ضمن 35 درجة للنشر العلمي (مجلس + دولي)';
      this.internationalCapLine = 'بحد أقصى 7 أبحاث إجمالًا (مجلس + دولي) — 35 درجة';
      this.explainLine =
        'جدول النشر العلمي يجمع أبحاث المجلس الأعلى والأبحاث الدولية بحد إجمالي 35 درجة و7 أبحاث كحد أقصى؛ وقيم جدول الدولي لكل بحث تشمل أثر دور الباحث كما في سطر درجات الدور أعلاه.';
    } else if (kind === 'encouragingHuman') {
      this.explainLine =
        'قيم جدول الأبحاث الدولية نهائية لكل بحث (الربع × دور الباحث × تخصص المجلة)؛ وسطر «درجات دور الباحث» أعلاه يوضح وزن الدور داخل هذه الدرجة (وحيد درجتان، مراسل درجة، مشارك نصف درجة).';
    } else if (kind === 'superiority' || kind === 'encouraging') {
      this.explainLine =
        'درجة البحث الواحد = درجة الربع (حسب تصنيف Web of Science) + درجة دور الباحث — والجدول التالي يعرض الإجمالي لكل ربع ودور.';
    } else {
      this.explainLine = '';
    }

    // جدول إجمالي البحث الواحد للجوائز العلمية (ربع + دور)
    if (kind === 'superiority' || kind === 'encouraging') {
      const quartilePoints =
        kind === 'encouraging' ? ENCOURAGING_SCIENCE_QUARTILE_POINTS : SUPERIORITY_SCIENCE_QUARTILE_POINTS;
      const rolePoints =
        kind === 'encouraging' ? ENCOURAGING_SCIENCE_ROLE_POINTS : SUPERIORITY_SCIENCE_ROLE_POINTS;
      this.showCombinedTable = true;
      this.combinedRows = Object.entries(quartilePoints).map(([qKey, qPoints]) => ({
        id: qKey,
        quartile: qKey.toUpperCase(),
        single: qPoints + (rolePoints['first_author'] ?? 0),
        corresponding: qPoints + (rolePoints['corresponding_author'] ?? 0),
        coauthor: qPoints + (rolePoints['other'] ?? 0),
      }));
    } else {
      this.showCombinedTable = false;
      this.combinedRows = [];
    }

    this.showCouncilTable = !!hints.councilResearch;
    this.councilRows = this.encouragingHuman ? this.encouragingHuman.councilTable : COUNCIL_SCORE_TABLE;
    this.buildInternationalRows();
    this.buildScienceRows();
  }

  private displayTitle(section: AwardScoreSection, index: number): string {
    const title = section.title;
    const letterMatch = title.match(/^([أبج])(?:-\d+)?\s*[-–—]?\s*/);
    const stripped = letterMatch ? title.slice(letterMatch[0].length) : title;
    const letter =
      letterMatch?.[1] ??
      (this.kind === 'encouragingHuman' && index === 1
        ? 'ج'
        : SECTION_LETTERS[index] ?? '');
    return letter ? `${letter}- ${stripped}` : stripped;
  }

  private detailFor(item: AwardScoreItem, section: AwardScoreSection, hasCouncil: boolean): string {
    if (item.key === 'councilApprovedResearch') return 'حسب جدول المجلس الأعلى أعلاه';
    if (item.key === 'internationalResearchEvaluation') return 'حسب جدول الأبحاث الدولية أعلاه';
    if (item.key === 'quartileScore') return 'حسب جدول الربع أعلاه';
    if (item.key === 'researchRoleScore') return 'حسب جدول درجة الدور أعلاه';
    if (item.key === 'scientificPublishing') {
      return hasCouncil
        ? 'حسب جدولَي المجلس الأعلى والأبحاث الدولية أعلاه'
        : 'حسب جداول الأبحاث أعلاه';
    }
    void section;
    return categoryScoreHint(this.kind, item.key).detail;
  }

  private buildInternationalRows(): void {
    if (this.encouragingHuman) {
      const roleLabels: Record<string, string> = {
        single: 'باحث وحيد',
        corresponding: 'باحث مُراسل',
        coauthor: 'باحث مُشارك',
      };
      this.showInternationalTable = true;
      this.internationalRows = this.encouragingHuman.internationalTable.map((row) => ({
        id: `${row.quarter}-${row.role}`,
        quartile: row.quarter,
        roleLabel: roleLabels[row.role] ?? row.role,
        specialized: row.specialized,
        general: row.general,
      }));
      return;
    }
    if (this.kind === 'superiorityHuman') {
      this.showInternationalTable = true;
      this.internationalRows = (
        Object.entries(SUPERIORITY_HUMAN_INTERNATIONAL_SCORE_TABLE) as unknown as Array<
          [string, Record<string, [number, number]>]
        >
      ).flatMap(([quartile, roles]) =>
        Object.entries(roles).map(([role, [specialized, general]]) => ({
          id: `${quartile}-${role}`,
          quartile: quartile.toUpperCase(),
          roleLabel: role,
          specialized,
          general,
        })),
      );
      return;
    }
    if (this.kind === 'superiority' || this.kind === 'encouraging' || this.kind === 'appreciation') {
      this.showInternationalTable = false;
      this.internationalRows = [];
      return;
    }
    this.showInternationalTable = true;
    this.internationalRows = (
      Object.entries(INTERNATIONAL_SCORE_TABLE) as unknown as Array<
        [string, Record<string, [number, number]>]
      >
    ).flatMap(([quartile, roles]) =>
      Object.entries(roles).map(([role, [specialized, general]]) => ({
        id: `${quartile}-${role}`,
        quartile: quartile.toUpperCase(),
        roleLabel: ROLE_LABELS[role] ?? role,
        specialized,
        general,
      })),
    );
  }

  private buildScienceRows(): void {
    if (this.kind !== 'superiority' && this.kind !== 'encouraging') {
      this.showScienceTables = false;
      this.scienceQuartileRows = [];
      this.scienceRoleRows = [];
      return;
    }
    const quartilePoints =
      this.kind === 'encouraging' ? ENCOURAGING_SCIENCE_QUARTILE_POINTS : SUPERIORITY_SCIENCE_QUARTILE_POINTS;
    const rolePoints =
      this.kind === 'encouraging' ? ENCOURAGING_SCIENCE_ROLE_POINTS : SUPERIORITY_SCIENCE_ROLE_POINTS;
    this.showScienceTables = true;
    this.scienceQuartileRows = Object.entries(quartilePoints).map(([key, points]) => ({
      id: key,
      label: key.toUpperCase(),
      points,
    }));
    this.scienceRoleRows = Object.entries(rolePoints).map(([key, points]) => ({
      id: key,
      label: ROLE_LABELS[key] ?? key,
      points,
    }));
  }
}
