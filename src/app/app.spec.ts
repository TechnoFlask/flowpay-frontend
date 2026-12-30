import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';

describe('routes', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter(routes)] }));

  it.each(['/', '/no-such-page'])('shows the public page at %s', async (url) => {
    const page = (await RouterTestingHarness.create(url)).routeNativeElement!;

    expect(page.querySelector('h1')?.textContent).toContain(
      'Get paid without giving out your number.',
    );
    expect(page.querySelector('a')?.getAttribute('href')).toBe('/oauth2/authorization/keycloak');
  });
});
