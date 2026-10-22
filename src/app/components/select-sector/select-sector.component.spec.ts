import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { PageSpinnerComponent } from '../../shared/ui/page-spinner/page-spinner.component';
import { SelectSectorComponent } from './select-sector.component';

describe('SelectSectorComponent', () => {
  let component: SelectSectorComponent;
  let fixture: ComponentFixture<SelectSectorComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [SelectSectorComponent, PageSpinnerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    fixture = TestBed.createComponent(SelectSectorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
