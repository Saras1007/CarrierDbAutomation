import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./home/home.component').then(m => m.HomeComponent) },
  { path: 'create', loadComponent: () => import('./create/create.component').then(m => m.CreateComponent) },
  { path: 'migrate', loadComponent: () => import('./migrate/migrate.component').then(m => m.MigrateComponent) },
  { path: '**', redirectTo: '' }
];
