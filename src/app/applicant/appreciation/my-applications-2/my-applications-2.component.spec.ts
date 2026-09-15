import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MyApplications2Component } from './my-applications-2.component';

describe('MyApplications2Component', () => {
  let component: MyApplications2Component;
  let fixture: ComponentFixture<MyApplications2Component>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [MyApplications2Component]
    });
    fixture = TestBed.createComponent(MyApplications2Component);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
