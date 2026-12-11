import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';

import { NotificationService } from './notification.service';

function setupService(toastr: unknown): NotificationService {
  TestBed.configureTestingModule({
    providers: [
      NotificationService,
      { provide: ToastrService, useValue: toastr },
    ],
  });
  return TestBed.inject(NotificationService);
}

describe('NotificationService error deduplication', () => {
  it('shows one toast for the same active error and allows it after hiding', () => {
    const hidden = new Subject<void>();
    const toast = { onHidden: hidden.asObservable() };
    const toastr = {
      error: jasmine.createSpy('error').and.returnValue(toast),
    };
    const service = setupService(toastr);
    const error: any = {
      status: 409,
      error: { message: 'لا يمكن تعيين المتقدم محكمًا على بحثه الخاص' },
      url: '/api/applications/1',
    };
    const context = { method: 'POST', url: '/api/applications/1' };

    expect(service.showHttpError(error, context)).toBeTrue();
    expect(service.showHttpError({ ...error }, context)).toBeFalse();
    expect(toastr.error).toHaveBeenCalledTimes(1);

    hidden.next();
    hidden.complete();

    expect(service.showHttpError({ ...error }, context)).toBeTrue();
    expect(toastr.error).toHaveBeenCalledTimes(2);
  });

  it('does not collapse different backend messages', () => {
    const hidden = new Subject<void>();
    const toast = { onHidden: hidden.asObservable() };
    const toastr = {
      error: jasmine.createSpy('error').and.returnValue(toast),
    };
    const service = setupService(toastr);

    service.showHttpError(
      { status: 400, error: { message: 'الرسالة الأولى' } },
      { method: 'POST', url: '/api/a' }
    );
    service.showHttpError(
      { status: 400, error: { message: 'الرسالة الثانية' } },
      { method: 'POST', url: '/api/a' }
    );

    expect(toastr.error).toHaveBeenCalledTimes(2);
  });
});
