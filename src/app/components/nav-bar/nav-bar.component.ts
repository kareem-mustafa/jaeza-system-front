import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { User } from '../../core/models/auth';

@Component({
  selector: 'app-nav-bar',
  templateUrl: './nav-bar.component.html',
  styleUrls: ['./nav-bar.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavBarComponent implements OnInit, OnDestroy {
  /** يظهر براند «نظام الجوائز» فقط عندما يكون الشريط الجانبي مخفيًا (صفحتا اختيار الجائزة/القطاع). */
  @Input() showBrand = false;
  currentUser: User | null = null;
  showLogoutConfirm = false;

  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$
      .pipe(takeUntil(this.destroy$))
      .subscribe((user) => {
        this.currentUser = user;
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.showLogoutConfirm) this.cancelLogout();
  }

  openLogoutConfirm(): void {
    this.setConfirm(true);
  }

  cancelLogout(): void {
    this.setConfirm(false);
  }

  confirmLogout(): void {
    this.setConfirm(false);
    // الـAuthService ينفّذ الـredirect، وإذا فشل الـrequest نخرّج المستخدم محليًا
    this.authService.logout().subscribe({
      error: (err) => console.error('Logout error:', err),
    });
  }

  getfullName(): string {
    return this.currentUser?.fullName ?? '';
  }

  private setConfirm(value: boolean): void {
    this.showLogoutConfirm = value;
    this.cdr.markForCheck();
  }
}
