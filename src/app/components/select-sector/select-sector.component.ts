import { Component } from '@angular/core';

@Component({
  selector: 'app-select-sector',
  templateUrl: './select-sector.component.html',
  styleUrls: ['./select-sector.component.css']
})
export class SelectSectorComponent {

  selectSector(sector: string): void {
    console.log(`تم اختيار القطاع: ${sector}`);
    // هنا يمكنك إضافة منطق التنقل أو معالجة اختيار القطاع
    // مثلاً: this.router.navigate(['/application-form', sector]);
    alert(`تم اختيار قطاع: ${sector === 'humanities' ? 'العلوم الإنسانية والتربوية والتجارية' : 'العلوم والبحوث العلمية التطبيقية'}`);
  }
}
