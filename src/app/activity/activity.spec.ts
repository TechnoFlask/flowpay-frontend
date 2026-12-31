import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { ActivityPage } from './activity';

const ACTIVITY = '/api/v1/wallets/me/activity';

/** Twenty movements, each a minute older than the one before. */
const page = (from: number, nextCursor: string | null) => ({
  items: Array.from({ length: 20 }, (_, i) => ({
    id: `movement-${from + i}`,
    kind: 'FUNDING',
    direction: 'IN',
    status: 'COMPLETED',
    amount: { amount: '100.00', currency: 'INR' },
    occurredAt: new Date(Date.UTC(2026, 11, 30, 12, -from - i)).toISOString(),
  })),
  nextCursor,
});

describe('ActivityPage', () => {
  let fixture: ComponentFixture<ActivityPage>;
  let gateway: HttpTestingController;
  let changes: Subject<void>;

  beforeEach(() => {
    changes = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClientTesting(),
        { provide: LiveChanges, useValue: { changes } },
      ],
    });
    fixture = TestBed.createComponent(ActivityPage);
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });
  // Never a page that nobody asked for.
  afterEach(() => gateway.verify());

  async function answer(cursor: string | null, body: object, status = 200) {
    const request = gateway.expectOne(
      ({ url, params }) => url === ACTIVITY && params.get('cursor') === cursor,
    );
    request.flush(body, { status, statusText: 'answer' });
    await Promise.resolve();
    fixture.detectChanges();
    return request.request;
  }

  const rows = () => fixture.nativeElement.querySelectorAll('li').length;
  const button = () =>
    fixture.nativeElement.querySelector('button:not([aria-expanded])') as HTMLButtonElement | null;

  it('adds a page at a time, until there are no more', async () => {
    await answer(null, page(0, 'next'));
    expect(rows()).toBe(20);

    button()!.click();
    fixture.detectChanges();
    expect(rows()).toBe(20);
    expect(button()!.disabled).toBe(true);

    await answer(null, page(0, 'next'));
    await answer('next', page(20, null));
    expect(rows()).toBe(40);
    expect(button()).toBeNull();
  });

  it('keeps what is shown while checking again, in the background', async () => {
    await answer(null, page(0, 'next'));
    changes.next();
    fixture.detectChanges();
    expect(rows()).toBe(20);
    expect(button()!.disabled).toBe(false);

    const request = await answer(null, {}, 503);
    expect(request.headers.has('X-Background')).toBe(true);
    expect(rows()).toBe(20);
  });

  it('says so when showing more fails, and tries the same again', async () => {
    await answer(null, page(0, 'next'));
    button()!.click();
    fixture.detectChanges();
    await answer(null, page(0, 'next'));
    await answer('next', {}, 503);
    expect(rows()).toBe(20);
    expect(fixture.nativeElement.textContent).toContain('something may be missing');

    button()!.click();
    fixture.detectChanges();
    await answer(null, page(0, 'next'));
    await answer('next', page(20, null));
    expect(rows()).toBe(40);
    expect(fixture.nativeElement.textContent).not.toContain('something may be missing');
  });

  it('offers to try again when nothing could be loaded', async () => {
    await answer(null, {}, 503);
    expect(fixture.nativeElement.textContent).toContain("We couldn't load your passbook");

    button()!.click();
    fixture.detectChanges();
    await answer(null, page(0, null));
    expect(rows()).toBe(20);
  });
});
