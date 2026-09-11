import { Component, OnInit } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from './core/services/auth.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit {

  showSidebar = false;

  // الصفحات اللي ملهاش sidebar ولا navbar
  private readonly publicRoutes = [
    '/sign-in',
    '/sign-up',
    '/forgot-password'
  ];

  constructor(
    private router: Router,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.updateLayout(this.router.url);

    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe((event: any) => {
        this.updateLayout(event.urlAfterRedirects || event.url);
      });
  }

  private updateLayout(url: string): void {
    const isPublic = this.publicRoutes.some((r) => url.startsWith(r));
    this.showSidebar = !isPublic && this.authService.isAuthenticated();
  }
}
