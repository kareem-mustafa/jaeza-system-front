import { computeDropdownPosition } from './dropdown-portal';

describe('computeDropdownPosition', () => {
  const viewport = { width: 1200, height: 800 };

  it('القائمة دايمًا تحت الحقل مباشرة مهما ضاقت المساحة تحت', () => {
    // حقل قريب من آخر الشاشة: لا انقلاب لفوق أبدًا
    const pos = computeDropdownPosition(
      { top: 700, bottom: 740, left: 100, right: 400, width: 300, height: 40 },
      viewport,
      { rtl: true },
    );
    expect(pos.top).toBe(746);
    // الارتفاع مقصوص على المتاح تحت (800 - 746 - 12 = 42) بحد أدنى 140
    expect(pos.maxBlockSize).toBe(140);
    expect(pos.width).toBe(300);
  });

  it('في RTL تتمحاذى مع يمين الحقل، وفي LTR مع شماله', () => {
    const anchor = { top: 100, bottom: 140, left: 500, right: 800, width: 300, height: 40 };
    // القائمة بنفس عرض الحقل: المحاذاة يمين/شمال تتطابق
    expect(computeDropdownPosition(anchor, viewport, { rtl: true }).left).toBe(500);
    expect(computeDropdownPosition(anchor, viewport, { rtl: false }).left).toBe(500);

    // قائمة أعرض من الحقل (minWidth): RTL تتمحاذى مع اليمين وتتسع شمالًا
    const wideRtl = computeDropdownPosition(anchor, viewport, { rtl: true, minWidth: 340 });
    expect(wideRtl.width).toBe(340);
    expect(wideRtl.left).toBe(460);
    expect(computeDropdownPosition(anchor, viewport, { rtl: false, minWidth: 340 }).left).toBe(500);

    // قرب حافة الشاشة: تُقصّ عند الهامش ولا تخرج
    const wide = computeDropdownPosition(
      { ...anchor, left: 100, right: 300, width: 200 },
      viewport,
      { rtl: true, minWidth: 340 },
    );
    expect(wide.left).toBe(12);
  });

  it('العرض لا يتجاوز أقصى حد ولا عرض الشاشة', () => {
    const pos = computeDropdownPosition(
      { top: 0, bottom: 40, left: 0, right: 900, width: 900, height: 40 },
      { width: 360, height: 640 },
      { rtl: false },
    );
    expect(pos.width).toBe(336);
    expect(pos.left).toBe(12);
  });

  it('الارتفاع يتبع المساحة المتاحة تحت الحقل حتى maxHeight', () => {
    const pos = computeDropdownPosition(
      { top: 100, bottom: 140, left: 100, right: 400, width: 300, height: 40 },
      viewport,
      {},
    );
    // المتاح: 800 - 146 - 12 = 642 → يُقصّ عند 330
    expect(pos.maxBlockSize).toBe(330);
  });
});
