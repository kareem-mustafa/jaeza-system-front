import { ErrorHandler, Injectable, Injector } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';

import { NotificationService } from '../services/notification.service';
import { getSafeErrorMessage } from '../utils/error-message';
import {
  isErrorPresented,
  isErrorSilent,
} from '../utils/error-presentation';

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly globalErrorListener = (event: ErrorEvent): void => {
    this.handleError(event.error || event.message);
  };

  private readonly unhandledRejectionListener = (
    event: PromiseRejectionEvent
  ): void => {
    this.handleError(event.reason);
  };

  constructor(private injector: Injector) {
    if (typeof window !== 'undefined') {
      window.addEventListener('error', this.globalErrorListener);
      window.addEventListener(
        'unhandledrejection',
        this.unhandledRejectionListener
      );
    }
  }

  handleError(error: unknown): void {
    const safeMessage = getSafeErrorMessage(error);
    if (isErrorPresented(error) || isErrorSilent(error)) {
      console.error('[Global application error]', safeMessage);
      return;
    }

    // Resolve Toastr after the current error turn. During bootstrap, immediate
    // resolution can still create an ApplicationRef/Overlay dependency cycle.
    const showNotification = (): void => {
      if (isErrorPresented(error) || isErrorSilent(error)) return;

      try {
        // Resolve Toastr lazily. Injecting it directly into ErrorHandler causes
        // an Angular bootstrap cycle through ApplicationRef/Overlay.
        const notifications = this.injector.get(NotificationService);
        if (error instanceof HttpErrorResponse) {
          notifications.showHttpError(error);
        } else {
          notifications.showError(error);
        }
      } catch {
        // Error handling must never throw another application error.
      }
    };

    if (typeof window !== 'undefined') {
      window.setTimeout(showNotification, 0);
    } else {
      showNotification();
    }

    // Keep logs useful without printing a raw URL or a backend response body.
    console.error('[Global application error]', safeMessage);
  }
}
