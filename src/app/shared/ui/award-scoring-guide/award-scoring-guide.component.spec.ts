import { AwardScoringGuideComponent } from './award-scoring-guide.component';

const build = (kind: AwardScoringGuideComponent['kind']): AwardScoringGuideComponent => {
  const component = new AwardScoringGuideComponent();
  component.kind = kind;
  component.ngOnChanges({} as never);
  return component;
};

describe('AwardScoringGuideComponent (كيفية احتساب وتقييم الدرجات)', () => {
  const scoredKinds: AwardScoringGuideComponent['kind'][] = [
    'superiority',
    'encouraging',
    'appreciation',
    'superiorityHuman',
    'encouragingHuman',
    'appreciationHuman',
  ];

  scoredKinds.forEach((kind) => {
    it(`${kind}: مجموع الأقسام 100 وكل بند لا يتجاوز سقف قسمه`, () => {
      const component = build(kind);
      const sum = component.sections.reduce((total, section) => total + section.max, 0);
      expect(sum).toBe(component.config!.total);
      expect(component.totalEquation).toContain(`${component.config?.total}`);
      component.sections.forEach((section) => {
        section.items.forEach((item) => expect(item.max).toBeLessThanOrEqual(section.max));
        expect(itemMaxLabel(section)).toBeTruthy();
      });
    });
  });

  it('التفوق الإنساني يعرض الجدول الكسري فقط', () => {
    const component = build('superiorityHuman');
    expect(component.internationalRows.some((row) => row.specialized === 5.5)).toBeTrue();
    expect(component.showScienceTables).toBeFalse();
  });

  it('التفوق العلمي لا يعرض أي قيمة كسرية من جدول التفوق الإنساني', () => {
    const component = build('superiority');
    expect(component.showInternationalTable).toBeFalse();
    expect(component.scienceQuartileRows[0].points).toBe(4);
  });

  it('التشجيعية العلمية بجدولها الخاص 25 و10', () => {
    const component = build('encouraging');
    expect(component.scienceQuartileRows[0]).toEqual({ id: 'q1', label: 'Q1', points: 5 });
    expect(component.scienceRoleRows.map((row) => row.points)).toEqual([2, 1, 0.5]);
    const sectionB = component.sections[1];
    expect(sectionB.max).toBe(35);
    expect(sectionB.items.map((item) => item.max)).toEqual([25, 10]);
  });

  it('التشجيعية الإنسانية قسمان فقط 60 و40', () => {
    const component = build('encouragingHuman');
    expect(component.sections.map((section) => section.max)).toEqual([60, 40]);
    expect(component.sections[0].items.map((item) => item.max)).toEqual([25, 35]);
    expect(component.sections[1].displayTitle).toContain('ج-');
  });

  it('النشر العلمي بلا درجات', () => {
    const component = build('scientificPublishing');
    expect(component.isScientificPublishing).toBeTrue();
    expect(component.sections).toEqual([]);
  });
});

function itemMaxLabel(section: { items: Array<{ maxLabel: string }> }): boolean {
  return section.items.every((item) => item.maxLabel.length > 0);
}
