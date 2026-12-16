import { Component } from '@angular/core';

import { TEAM_MEMBERS, TeamMember } from '../../landing/team-members.config';

/**
 * قسم «فريق العمل» المشترك — يُعرض بالصور في الصفحة الرئيسية ومركز المساعدة
 * وصفحة فريق العمل (/team)، ولا يُعرض داخل الفوتر العام.
 */
@Component({
  selector: 'app-team-section',
  templateUrl: './team-section.component.html',
  styleUrls: ['./team-section.component.css'],
})
export class TeamSectionComponent {
  /** فريق العمل: رئيس الجامعة + 5 أعضاء (6 بطاقات) */
  readonly teamMembers: readonly TeamMember[] = TEAM_MEMBERS;

  /** فهرس البطاقات التي فشل تحميل صورتها → تُعرض الأيقونة البديلة */
  private readonly failedImages = new Set<number>();

  showImage(member: TeamMember, index: number): boolean {
    return !!member.image && !this.failedImages.has(index);
  }

  onImageError(index: number): void {
    this.failedImages.add(index);
  }

  trackByIndex(index: number): number {
    return index;
  }
}
