// select-award/select-award.component.ts
import { Component } from '@angular/core';
import { Router } from '@angular/router'; // ✅ استيراد Router

@Component({
  selector: 'app-select-award',
  templateUrl: './select-award.component.html',
  styleUrls: ['./select-award.component.css']
})
export class SelectAwardComponent {

  // حقن Router في المُنشئ
  constructor(private router: Router) {}

  // بيانات الجوائز من API
  awards = [
    {
      id: 1,
      title: 'جائزة الجامعة للتطبيق',
      description: 'تُمنح للجمع بين التميز البحثي والمناصب الأكاديمية والقيادة المؤسسية.',
      icon: 'fa-solid fa-medal',
      resultsLink: '/results/1'
    },
    {
      id: 2,
      title: 'جائزة الجامعة التشجيعية',
      description: 'تُمنح لأعضاء هيئة التدريس في مراحلهم المبكرة لتشجيعهم على مواصلة البحث العلمي.',
      icon: 'fa-solid fa-star',
      resultsLink: '/results/2'
    },
    {
      id: 3,
      title: 'جائزة الجامعة التقديرية',
      description: 'تُمنح تقديراً للإسهامات البحثية المتميزة على مدى مسيرة أكاديمية متكاملة.',
      icon: 'fa-solid fa-trophy',
      resultsLink: '/results/3'
    },
    {
      id: 4,
      title: 'جائزة التميز العلمي',
      description: 'تُمنح للباحثين المتميزين في مجالات العلوم الأساسية والتطبيقية والإنسانية.',
      icon: 'fa-solid fa-shield',
      resultsLink: '/results/4'
    },
    {
      id: 5,
      title: 'جائزة النشر العلمي',
      description: 'تُمنح لأفضل الأبحاث المنشورة في المجلات العلمية المحكمة والمصنفة عالمياً.',
      icon: 'fa-solid fa-book-open',
      resultsLink: '/results/5'
    },
    {
      id: 6,
      title: 'جائزة العمل الجماعي',
      description: 'تُمنح للفرق البحثية المتميزة التي قدمت إسهامات علمية ذات أثر ملموس.',
      icon: 'fa-solid fa-users',
      resultsLink: '/results/6'
    }
  ];

  // دالة للدخول إلى الجائزة - التنقل إلى صفحة اختيار القطاع
  enterAward(awardId: number): void {
    console.log('دخول إلى الجائزة رقم:', awardId);
    // ✅ التنقل إلى صفحة اختيار القطاع
    this.router.navigate(['/select-sector']);
    // يمكنك أيضاً تمرير معرف الجائزة كمعامل
    // this.router.navigate(['/select-sector', { awardId: awardId }]);
  }

  // دالة لعرض نتائج التقديم
  viewResults(awardId: number): void {
    console.log('عرض نتائج التقديم للجائزة رقم:', awardId);
    // ✅ التنقل إلى صفحة النتائج
    this.router.navigate(['/results', awardId]);
    // أو إذا كان المسار مختلفاً
    // this.router.navigate([`/results/${awardId}`]);
  }
}
