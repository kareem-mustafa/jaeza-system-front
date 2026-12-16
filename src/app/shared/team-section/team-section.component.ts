import { Component, Input } from '@angular/core';

import { TEAM_MEMBERS, TeamMember } from '../../landing/team-members.config';

/**
 * قسم «فريق العمل» المشترك — يُعرض داخل الفوتر الكحلي العام
 * (app-public-footer) في آخر كل صفحة، بالصور والأسماء والمسميات.
 * `dark=true` يحوّل المظهر لثيم غامق متناسق مع خلفية الفوتر الكحلية.
 */
@Component({
  selector: 'app-team-section',
  templateUrl: './team-section.component.html',
  styleUrls: ['./team-section.component.css'],
})
export class TeamSectionComponent {
  /** true: ثيم غامق ليظهر القسم داخل الفوتر الكحلي */
  @Input() dark = false;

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
