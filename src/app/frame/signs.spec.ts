import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Latest } from '../core/latest';
import { Wallet, WalletService } from '../wallet/wallet-service';
import { Signs } from './signs';

describe('Signs', () => {
  async function open(wallet: Partial<Latest<Partial<Wallet>>>, url = '/') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: WalletService, useValue: { wallet: signal(wallet) } },
      ],
    });
    const fixture = TestBed.createComponent(Signs);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).querySelectorAll('a');
  }

  const names = (links: NodeListOf<HTMLAnchorElement>) =>
    [...links].map((link) => link.textContent.trim());

  it.each([
    ['here', { value: { status: 'OPEN' } }, ['Wallet', 'Send', 'Add money', 'Passbook', 'People']],
    ['here', { value: { status: 'FROZEN' } }, ['Wallet', 'Passbook', 'People']],
    ['failed', {}, ['Wallet', 'Send', 'Add money', 'Passbook', 'People']],
    ['none', {}, []],
    ['unknown', {}, []],
  ] as const)('with a wallet that is %s %o: %o', async (state, wallet, expected) => {
    expect(names(await open({ state, ...wallet }))).toEqual(expected);
  });

  it.each([
    ['/', 'Wallet'],
    ['/send', 'Send'],
    ['/top-ups/top-up-1', 'Add money'],
    ['/activity?month=2026-12', 'Passbook'],
    ['/people', 'People'],
  ])('marks where %s is', async (url, name) => {
    const links = await open({ state: 'here', value: { status: 'OPEN' } }, url);
    const marked = [...links].filter((link) => link.getAttribute('aria-current') === 'page');

    expect(marked.map((link) => link.textContent.trim())).toEqual([name]);
  });
});
