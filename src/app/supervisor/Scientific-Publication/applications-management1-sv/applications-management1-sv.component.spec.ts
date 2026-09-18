import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApplicationsManagement1SVComponent } from './applications-management1-sv.component';

describe('ApplicationsManagement1SVComponent', () => {
  let component: ApplicationsManagement1SVComponent;
  let fixture: ComponentFixture<ApplicationsManagement1SVComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ApplicationsManagement1SVComponent]
    });
    fixture = TestBed.createComponent(ApplicationsManagement1SVComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
