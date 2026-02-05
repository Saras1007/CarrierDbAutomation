import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <header class="app-header">
      <div class="header-inner">
        <a routerLink="/" class="brand">Piyovi</a>
        <span class="header-divider">/</span>
        <span class="header-context">Carrier DB Tool</span>
      </div>
    </header>
    <div class="app-layout">
      <aside class="sidebar">
        <nav class="sidebar-nav">
          <div class="nav-section">
            <div class="nav-section-title">Guides</div>
            <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{exact: true}" class="nav-link">Get Started</a>
            <a routerLink="/create" routerLinkActive="active" class="nav-link">Create New</a>
            <a routerLink="/migrate" routerLinkActive="active" class="nav-link">Migration</a>
          </div>
        </nav>
      </aside>
      <main class="main-content">
        <router-outlet></router-outlet>
      </main>
    </div>
  `,
  styles: [`
    .app-header { position: fixed; top: 0; left: 0; right: 0; height: 56px; background: #fff; border-bottom: 1px solid #e1e4e8; z-index: 50; display: flex; align-items: center; }
    .header-inner { padding: 0 1.5rem; display: flex; align-items: center; gap: 0.5rem; }
    .brand { font-weight: 600; font-size: 1.125rem; color: #24292f; text-decoration: none; }
    .brand:hover { color: #0969da; }
    .header-divider { color: #57606a; }
    .header-context { color: #57606a; font-size: 0.9rem; }
    .app-layout { display: flex; padding-top: 56px; min-height: 100vh; }
    .sidebar { position: fixed; left: 0; top: 56px; bottom: 0; width: 240px; background: #fff; border-right: 1px solid #e1e4e8; overflow-y: auto; padding: 1.5rem 0; }
    .sidebar-nav { padding: 0 0.75rem; }
    .nav-section { margin-bottom: 1.5rem; }
    .nav-section-title { font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; color: #57606a; padding: 0 0.75rem; margin-bottom: 0.5rem; }
    .nav-link { display: block; padding: 0.4rem 0.75rem; color: #24292f; text-decoration: none; border-radius: 6px; font-size: 0.9rem; margin-bottom: 0.125rem; }
    .nav-link:hover { background: #f6f8fa; color: #0969da; }
    .nav-link.active { background: #ddf4ff; color: #0969da; font-weight: 500; }
    .main-content { flex: 1; margin-left: 240px; min-width: 0; padding: 2rem; }
  `]
})
export class AppComponent {}
