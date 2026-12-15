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
  ENCOURAGING_SCIENCE_ROLE_POINTS,
  INTERNATIONAL_SCORE_TABLE,
  SUPERIORITY_HUMAN_INTERNATIONAL_SCORE_TABLE,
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

  config: AwardScoreConfig | undefined;
  sections: GuideSection[] = [];
  totalEquation = '';
  isScientificPublishing = false;

  showCouncilTable = false;
  councilRows: ReadonlyArray<{ band: string; specialized: number; general: number }> = [];
  showInternationalTable = false;
  internationalRows: InternationalRow[] = [];
  showScienceTables = false;
  scienceQuartileRows: PointRow[] = [];
  scienceRoleRows: PointRow[] = [];

  ngOnChanges(_changes: SimpleChanges): void {
    this.rebuild();
  }

  trackSection = (_index: number, section: GuideSection): string => section.key;
  trackItem = (_index: number, item: GuideItem): string => item.key;
  trackRow = (_index: number, row: { id?: string; band?: string }): string => row.id ?? row.band ?? '';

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
      maxLabel: `${section.max} ${degreeSuffix(section.max)}`,
      items: section.items.map((item) => ({
        ...item,
        detail: this.detailFor(item, section, hints.councilResearch ? true : false),
        maxLabel: `${item.max} ${degreeSuffix(item.max)}`,
      })),
    }));
    this.totalEquation = `${this.config.sections.map((section) => section.max).join(' + ')} = ${this.config.total}`;

    this.showCouncilTable = !!hints.councilResearch;
    this.councilRows = COUNCIL_SCORE_TABLE;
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
