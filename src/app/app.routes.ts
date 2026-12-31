import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  {
    path: 'login',
    title: 'Login | Mirrel9 CMS',
    canActivate: [guestGuard],
    loadComponent: () => import('./screens/login/login').then((m) => m.Login),
  },
  {
    path: 'logout',
    title: 'Logout | Mirrel9 CMS',
    loadComponent: () => import('./screens/logout/logout').then((m) => m.Logout),
  },
  {
    // Authenticated shell: the global top navigator wraps every CMS screen,
    // so new screens only need to be added as children below.
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shared/layout/layout').then((m) => m.Layout),
    children: [
      {
        path: 'home',
        title: 'Home | Mirrel9 CMS',
        loadComponent: () => import('./screens/home/home').then((m) => m.Home),
      },
      {
        path: 'pages',
        title: 'Pages | Mirrel9 CMS',
        loadComponent: () => import('./screens/pages/pages').then((m) => m.Pages),
      },
      {
        path: 'pages/:id/edit',
        title: 'Edit Page | Mirrel9 CMS',
        loadComponent: () =>
          import('./screens/pages/pages-detail/pages-detail').then((m) => m.PagesDetail),
      },
      {
        path: 'posts',
        title: 'Posts | Mirrel9 CMS',
        loadComponent: () => import('./screens/post/post-list/post-list').then((m) => m.PostList),
      },
      {
        // Read-only post detail, dibuka dari judul post di halaman edit Page
        // maupun dari daftar post (`/posts`).
        path: 'posts/:id',
        title: 'Post Detail | Mirrel9 CMS',
        loadComponent: () =>
          import('./screens/post/post-detail/post-detail').then((m) => m.PostDetail),
      },

      { 
        // FILE MANAGER , dummy 
        path: 'file-manager',
        title: 'File Manager | Mirrel9 CMS',
        loadComponent: () =>
          import('./screens/file-manager/file-manager').then((m) => m.FileManager),
      },
      {
        // Widget detail + form edit, dibuka dari judul widget di halaman edit Page
        // (`pages-detail`).
        path: 'widgets/:id',
        title: 'Widget Detail | Mirrel9 CMS',
        loadComponent: () =>
          import('./screens/widget/widget-detail/widget-detail').then((m) => m.WidgetDetail),
      },
    ],
  },
  { path: '**', redirectTo: 'home' },
];
