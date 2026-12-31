import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { Session } from './core/session';
import { Welcome } from './welcome/welcome';

const isAdmin = () => inject(Session).isAdmin();
const isLoggedIn = () => inject(Session).me() !== undefined;
const sendAdminsToTheirPage = () => !isAdmin() || inject(Router).parseUrl('/admin');

/**
 * The first route that matches wins, and one whose canMatch says no is skipped. So `/` is a different
 * page for a Customer and a visitor, and `/admin` doesn't exist for anyone but an admin.
 * This only decides what to show: the gateway refuses the data itself.
 */
export const routes: Routes = [
  {
    path: 'admin',
    canMatch: [isAdmin],
    loadComponent: () => import('./admin/admin').then((file) => file.Admin),
  },
  {
    path: '',
    pathMatch: 'full',
    canMatch: [isLoggedIn, sendAdminsToTheirPage],
    loadComponent: () => import('./home/home').then((file) => file.Home),
  },
  {
    path: 'send',
    canMatch: [isLoggedIn, sendAdminsToTheirPage],
    loadComponent: () => import('./send/send').then((file) => file.Send),
  },
  {
    path: 'top-ups',
    canMatch: [isLoggedIn, sendAdminsToTheirPage],
    children: [
      {
        path: '',
        loadComponent: () => import('./top-up/top-up-form').then((file) => file.TopUpForm),
      },
      {
        path: ':id',
        loadComponent: () => import('./top-up/top-up').then((file) => file.TopUpPage),
      },
    ],
  },
  {
    path: 'activity',
    canMatch: [isLoggedIn, sendAdminsToTheirPage],
    loadComponent: () => import('./activity/activity').then((file) => file.ActivityPage),
  },
  {
    path: 'people',
    canMatch: [isLoggedIn, sendAdminsToTheirPage],
    loadComponent: () => import('./people/address-book').then((file) => file.AddressBook),
  },
  { path: '', pathMatch: 'full', component: Welcome },
  { path: '**', redirectTo: '' },
];
