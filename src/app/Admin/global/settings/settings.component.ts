import { Component } from '@angular/core';
import { Router } from '@angular/router';

interface SettingsCard {
  title: string;
  description: string;
  icon: string;
  route: string;
  color: 'purple' | 'green';
}

@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.css'],
})
export class SettingsComponent {
  readonly cards: SettingsCard[] = [
    {
      title: 'إدارة أنواع الجوائز',
      description: 'التحكم في أنواع الجوائز المتاحة في النظام (النشر العلمي، التقديرية، ...)',
      icon: 'fa-solid fa-trophy',
      route: '/admin/prizes',
      color: 'purple',
    },
    {
      title: 'إدارة الفئات',
      description: 'إضافة فئات لكل نوع جائزة وربطها بالنظام المناسب',
      icon: 'fa-solid fa-folder-tree',
      route: '/admin/categories',
      color: 'green',
    },
  ];

  constructor(private router: Router) {}

  navigateTo(route: string): void {
    this.router.navigate([route]);
  }
}
