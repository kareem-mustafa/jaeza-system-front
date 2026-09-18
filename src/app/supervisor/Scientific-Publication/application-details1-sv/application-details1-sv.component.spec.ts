import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationDetails1SVComponent } from './application-details1-sv.component';

describe('ApplicationDetails1SVComponent', () => {
  let component: ApplicationDetails1SVComponent;
  let fixture: ComponentFixture<ApplicationDetails1SVComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationDetails1SVComponent]
    });
    fixture = TestBed.createComponent(ApplicationDetails1SVComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
