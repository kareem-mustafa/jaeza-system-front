import { Component } from '@angular/core';

/**
 * صفحة فريق العمل العامة (/team) — بدون تسجيل دخول.
 * تعيد استخدام قسم الفريق المشترك والهيدر والفوتر العموميين،
 * وبيانات البطاقات من `landing/team-members.config.ts`.
 */
@Component({
  selector: 'app-team',
  templateUrl: './team.component.html',
  styleUrls: ['./team.component.css'],
})
export class TeamComponent {}
