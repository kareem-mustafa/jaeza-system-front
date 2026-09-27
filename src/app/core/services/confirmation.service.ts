import { Injectable } from '@angular/core';

export type ConfirmationTone = 'primary' | 'danger' | 'warning';

export interface ConfirmationOptions {
  title?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: ConfirmationTone;
}

@Injectable({ providedIn: 'root' })
export class ConfirmationService {
  private activeClose: ((result: boolean) => void) | null = null;

  confirm(
    message: string,
    options: ConfirmationOptions = {}
  ): Promise<boolean> {
    if (typeof document === 'undefined') {
      return Promise.resolve(false);
    }

    this.closeActive();

    return new Promise<boolean>((resolve) => {
      const previousActiveElement = document.activeElement as HTMLElement | null;
      const titleId = `app-confirm-title-${Date.now()}`;
      const messageId = `app-confirm-message-${Date.now()}`;
      const tone = options.tone || 'primary';
      const title = options.title || 'تأكيد الإجراء';
      const confirmText = options.confirmText || 'تأكيد';
      const cancelText = options.cancelText || 'إلغاء';

      const overlay = document.createElement('div');
      overlay.className = 'app-confirm-overlay';
      overlay.setAttribute('role', 'presentation');

      const dialog = document.createElement('section');
      dialog.className = `app-confirm-dialog app-confirm-dialog--${tone}`;
      dialog.setAttribute('role', 'alertdialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-labelledby', titleId);
      dialog.setAttribute('aria-describedby', messageId);

      const icon = document.createElement('div');
      icon.className = 'app-confirm-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';

      const titleElement = document.createElement('h2');
      titleElement.className = 'app-confirm-title';
      titleElement.id = titleId;
      titleElement.textContent = title;

      const messageElement = document.createElement('p');
      messageElement.className = 'app-confirm-message';
      messageElement.id = messageId;
      messageElement.textContent = message;

      const actions = document.createElement('div');
      actions.className = 'app-confirm-actions';

      const cancelButton = document.createElement('button');
      cancelButton.type = 'button';
      cancelButton.className = 'app-confirm-button app-confirm-button--cancel';
      cancelButton.textContent = cancelText;

      const confirmButton = document.createElement('button');
      confirmButton.type = 'button';
      confirmButton.className = `app-confirm-button app-confirm-button--confirm app-confirm-button--${tone}`;
      confirmButton.textContent = confirmText;

      actions.appendChild(cancelButton);
      actions.appendChild(confirmButton);
      dialog.appendChild(icon);
      dialog.appendChild(titleElement);
      dialog.appendChild(messageElement);
      dialog.appendChild(actions);
      overlay.appendChild(dialog);
      document.body.appendChild(overlay);
      document.body.classList.add('app-confirm-open');

      let settled = false;
      const close = (result: boolean): void => {
        if (settled) return;
        settled = true;

        document.removeEventListener('keydown', onKeyDown);
        overlay.remove();
        document.body.classList.remove('app-confirm-open');
        if (this.activeClose === close) {
          this.activeClose = null;
        }
        previousActiveElement?.focus?.();
        resolve(result);
      };

      const onKeyDown = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') {
          event.preventDefault();
          close(false);
        }
      };

      this.activeClose = close;
      cancelButton.addEventListener('click', () => close(false));
      confirmButton.addEventListener('click', () => close(true));
      overlay.addEventListener('click', (event: MouseEvent) => {
        if (event.target === overlay) close(false);
      });
      document.addEventListener('keydown', onKeyDown);

      const showDialog = (): void => {
        overlay.classList.add('is-visible');
        confirmButton.focus();
      };

      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(showDialog);
      } else {
        window.setTimeout(showDialog, 0);
      }
    });
  }

  private closeActive(): void {
    this.activeClose?.(false);
  }
}
