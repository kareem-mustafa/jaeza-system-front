import {
  scienceCitationsScore,
  scienceFinalScore,
  scienceHIndexScore,
  scienceQuartileScore,
  scienceResearchTotals,
  scienceRoleScore,
  scienceThesisSupervisionScore,
} from './award-scoring.config';

/**
 * احتساب عرض درجات القطاع العلمي (جائزة التفوق — العلوم):
 * يطابق utils/superiority/general/scoring.js في الباك.
 */
describe('احتساب درجات القطاع العلمي (التفوق)', () => {
  describe('H-index = min(H-index, 20)', () => {
    it('0 → 0', () => expect(scienceHIndexScore(0)).toBe(0));
    it('5 → 5', () => expect(scienceHIndexScore(5)).toBe(5));
    it('20 → 20', () => expect(scienceHIndexScore(20)).toBe(20));
    it('25 → 20 (سقف)', () => expect(scienceHIndexScore(25)).toBe(20));
  });

  describe('Citations = min(floor(Citations / 50), 15)', () => {
    it('0 → 0', () => expect(scienceCitationsScore(0)).toBe(0));
    it('49 → 0 (لا تُحتسب المجموعة الناقصة)', () => expect(scienceCitationsScore(49)).toBe(0));
    it('50 → 1', () => expect(scienceCitationsScore(50)).toBe(1));
    it('100 → 2', () => expect(scienceCitationsScore(100)).toBe(2));
    it('749 → 14', () => expect(scienceCitationsScore(749)).toBe(14));
    it('750 → 15 (سقف)', () => expect(scienceCitationsScore(750)).toBe(15));
    it('1000 → 15 (سقف)', () => expect(scienceCitationsScore(1000)).toBe(15));
  });

  describe('Quartile: Q1=4، Q2=3، Q3=2، Q4=1', () => {
    it('Q1 → 4', () => expect(scienceQuartileScore('Q1')).toBe(4));
    it('Q2 → 3', () => expect(scienceQuartileScore('Q2')).toBe(3));
    it('Q3 → 2', () => expect(scienceQuartileScore('Q3')).toBe(2));
    it('Q4 → 1', () => expect(scienceQuartileScore('Q4')).toBe(1));
  });

  describe('دور الباحث: وحيد=2، مراسل=1، مشارك=0.5', () => {
    it('Single → 2', () => expect(scienceRoleScore('single')).toBe(2));
    it('Corresponding → 1', () => expect(scienceRoleScore('corresponding_author')).toBe(1));
    it('Co-author → 0.5', () => expect(scienceRoleScore('coauthor')).toBe(0.5));
    it('first_author → 2', () => expect(scienceRoleScore('first_author')).toBe(2));
    it('other → 0.5', () => expect(scienceRoleScore('other')).toBe(0.5));
    it('باحث وحيد → 2', () => expect(scienceRoleScore('باحث وحيد')).toBe(2));
    it('باحث مراسل → 1', () => expect(scienceRoleScore('باحث مراسل')).toBe(1));
    it('باحث مشارك → 0.5', () => expect(scienceRoleScore('باحث مشارك')).toBe(0.5));
  });

  describe('القسم ب: أول 5 أبحاث فقط مع سقف 20 + 10 = 30', () => {
    it('5 أبحاث Q1 بدور وحيد → 20 + 10 = 30', () => {
      const rows = Array.from({ length: 5 }, () => ({ quartile: 'Q1', role: 'single' }));
      expect(scienceResearchTotals(rows)).toEqual({
        quartileScore: 20,
        researchRoleScore: 10,
        total: 30,
      });
    });

    it('6 أبحاث Q4 بدور مشارك → لا يُحتسب السادس (5 + 2.5)', () => {
      const rows = Array.from({ length: 6 }, () => ({ quartile: 'Q4', role: 'other' }));
      expect(scienceResearchTotals(rows)).toEqual({
        quartileScore: 5,
        researchRoleScore: 2.5,
        total: 7.5,
      });
    });
  });

  describe('الإشراف = floor(عدد الرسائل / 3) بحد أقصى 4', () => {
    it('2 → 0', () => expect(scienceThesisSupervisionScore(2)).toBe(0));
    it('3 → 1', () => expect(scienceThesisSupervisionScore(3)).toBe(1));
    it('9 → 3', () => expect(scienceThesisSupervisionScore(9)).toBe(3));
    it('12 → 4', () => expect(scienceThesisSupervisionScore(12)).toBe(4));
    it('30 → 4 (سقف)', () => expect(scienceThesisSupervisionScore(30)).toBe(4));
  });

  describe('الدرجة النهائية من 100', () => {
    it('35 + 30 + 35 = 100', () => expect(scienceFinalScore(35, 30, 35)).toBe(100));
    it('لا تتجاوز 100 حتى لو زادت الأقسام', () => {
      expect(scienceFinalScore(40, 40, 40)).toBe(100);
    });
    it('المجموع العادي 20 + 15 + 25 = 60', () => {
      expect(scienceFinalScore(20, 15, 25)).toBe(60);
    });
  });
});
