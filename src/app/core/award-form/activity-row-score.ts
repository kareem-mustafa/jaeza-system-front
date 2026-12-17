/**
 * درجة الصف داخل مجموعات النشاط العلمي — من مصدر الدرجات المشترك
 * (award-scoring.config) بنفس القواعد التي تُحسب بها المجاميع.
 * لا رقم مكتوب يدويًا هنا: النقاط تُقرأ من rules البند.
 */
import { AWARD_SCORING } from './award-scoring.config';

const GROUP_ITEM: Readonly<Record<string, string>> = {
  agp: 'awardsGrantsPatents',
  bodies: 'scientificBodyMembership',
  conferences: 'conferenceParticipation',
  thesis: 'thesisSupervision',
  works: 'publishedWorks',
  review: 'reviewActivities',
  funded: 'fundedResearch',
  community: 'communityActivities',
  positions: 'communityActivities',
  awardsGrantsPatents: 'awardsGrantsPatents',
  scientificBodyMembership: 'scientificBodyMembership',
  conferenceParticipation: 'conferenceParticipation',
  thesisSupervision: 'thesisSupervision',
  publishedWorks: 'publishedWorks',
  reviewActivities: 'reviewActivities',
  fundedResearch: 'fundedResearch',
  communityActivities: 'communityActivities',
  administrativePositions: 'communityActivities',
};

export const activityRowScoreLabel = (
  kind: string,
  groupKey: string,
  rowIndex: number,
): string => {
  const itemKey = GROUP_ITEM[groupKey];
  if (!itemKey) return '';
  const config = AWARD_SCORING[kind];
  if (!config) return '';
  const item = config.sections.flatMap((section) => section.items).find((entry) => entry.key === itemKey);
  if (!item) return '';
  const rules = item.rules || [];
  const points = rules.length > 0 ? rules[rowIndex]?.points ?? item.max : item.max;
  if (!(points > 0)) return '';
  return `${points} درجة`;
};
