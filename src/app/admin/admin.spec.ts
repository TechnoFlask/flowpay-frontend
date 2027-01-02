import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Admin } from './admin';
import { Day, Summary, Total } from './summary-service';

const inr = (sum: Total['sum'], count: number): Total[] => [{ currency: 'INR', sum, count }];
const day = (day: string, payIns: Total[], transfers: Total[], partial = false): Day => ({
  day,
  payIns,
  transfers,
  partial,
});

const SUMMARY: Summary = {
  days: [
    day('2026-12-29', [], []),
    day('2026-12-30', inr('6505.10', 12), inr('4200.00', 1)),
    day('2026-12-31', inr('13010.20', 19), [], true),
  ],
  now: { wallets: 1234, walletsThisMonth: 28 },
};

/** The totals on top of each page. */
const SUMS = 'thead app-figure';
const TOTALS = ['₹19,515.30 31 top-ups', '₹4,200.00 1 payment'];

const URL = '/api/v1/admin/summary?days=31';

describe('Admin', () => {
  let harness: RouterTestingHarness;
  let gateway: HttpTestingController;

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin', component: Admin }], withComponentInputBinding()),
        provideHttpClientTesting(),
      ],
    });
    gateway = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });
  afterEach(() => gateway.verify());

  const page = () => harness.routeNativeElement!;
  /** What it says, with a space between its parts. */
  function textOf(original: Element): string {
    const element = original.cloneNode(true) as Element;
    element.querySelectorAll('[aria-hidden]').forEach((copy) => copy.remove());
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let all = '';
    while (texts.nextNode()) {
      all += ` ${texts.currentNode.textContent}`;
    }
    return all.replace(/\s+/g, ' ').trim();
  }
  /** Without what only repeats something for the eye, such as the right page's dates. */
  const words = (selector: string) =>
    [...page().querySelectorAll(selector)]
      .filter((element) => !element.closest('[aria-hidden]'))
      .map(textOf);

  async function open(url: string) {
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }
  async function answer(summary: Summary | 'failed') {
    const request = gateway.expectOne(URL);
    if (summary === 'failed') {
      request.flush({ traceId: 'abc123' }, { status: 500, statusText: 'broken' });
    } else {
      request.flush(summary);
    }
    await Promise.resolve();
    harness.detectChanges();
  }
  function click(text: string) {
    [...page().querySelectorAll('button')].find((b) => b.textContent.trim() === text)!.click();
    harness.detectChanges();
  }

  it('has a line for each day, newest first, and says that today is not over', async () => {
    await open('/admin');
    await answer(SUMMARY);

    expect(words('tbody tr')).toEqual([
      '31 Dec so far ₹13,010.20 19 top-ups Nothing',
      '30 Dec ₹6,505.10 12 top-ups ₹4,200.00 1 payment',
      '29 Dec Nothing Nothing',
    ]);
    expect(words('thead tr + tr td')).toEqual(TOTALS);
  });

  it('writes quiet days in a row on one line, but never today', async () => {
    await open('/admin');
    await answer({
      ...SUMMARY,
      days: [
        day('2026-12-29', [], []),
        day('2026-12-30', [], []),
        day('2026-12-31', inr('5.00', 1), []),
        day('2027-01-01', [], []),
        day('2027-01-02', [], []),
        day('2027-01-03', [], [], true),
      ],
    });

    expect(words('tbody tr')).toEqual([
      '3 Jan so far Nothing Nothing',
      '1–2 Jan 2 quiet days 2 quiet days',
      '31 Dec ₹5.00 1 top-up Nothing',
      '29–30 Dec 2 quiet days 2 quiet days',
    ]);
  });

  it('names both months when the quiet days run from one into the next', async () => {
    await open('/admin');
    await answer({ ...SUMMARY, days: [day('2026-12-31', [], []), day('2027-01-01', [], [])] });

    expect(words('tbody th')).toEqual(['31 Dec – 1 Jan']);
  });

  it('draws every bar to the same scale', async () => {
    await open('/admin');
    await answer(SUMMARY);

    const widths = [...page().querySelectorAll<HTMLElement>('.ink-bar')].map((bar) =>
      Math.round(parseFloat(bar.style.width)),
    );
    expect(widths).toEqual([100, 50, 32]);
  });

  it('adds up exactly, also amounts too large for a JavaScript number', async () => {
    await open('/admin');
    await answer({
      ...SUMMARY,
      days: [
        day('2026-12-30', inr('90071992547409.93', 1), inr('0.10', 1)),
        day('2026-12-31', inr('0.02', 1), inr('0.20', 1), true),
      ],
    });

    expect(words(SUMS)).toEqual(['₹9,00,71,99,25,47,409.95', '₹0.30']);
  });

  it('has the wallets on its cover: all of them, and those of this month', async () => {
    await open('/admin');
    await answer(SUMMARY);

    expect(words('header dl > div')).toEqual(['Wallets opened 1,234', 'In December 28']);
  });

  it('shows a book in which nothing has happened yet', async () => {
    await open('/admin');
    await answer({
      days: [day('2026-12-31', [], [], true)],
      now: { wallets: 0, walletsThisMonth: 0 },
    });

    expect(words('tbody tr')).toEqual(['31 Dec so far Nothing Nothing']);
    expect(words(SUMS)).toEqual(['₹0.00', '₹0.00']);
  });

  it('shows as many days as the address says, without asking again', async () => {
    const days = Array.from({ length: 31 }, (_, i) =>
      day(`2026-12-${String(i + 1).padStart(2, '0')}`, inr('1.00', 1), []),
    );
    await open('/admin');
    await answer({ ...SUMMARY, days });
    expect(words('[aria-current]')).toEqual(['7 days']);
    expect(words('tbody th')[0]).toBe('31 Dec');
    expect(words(SUMS)[0]).toBe('₹7.00');

    await open('/admin?days=31');
    expect(words('[aria-current]')).toEqual(['31 days']);
    expect(words(SUMS)[0]).toBe('₹31.00');
    expect(words('tbody th').at(-1)).toBe('1 Dec');

    await open('/admin?days=9999');
    expect(words('[aria-current]')).toEqual(['7 days']);
  });

  describe('while it lies open', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const wait = (ms: number) => {
      vi.advanceTimersByTime(ms);
      harness.detectChanges();
    };
    const printed = () => words('.just-printed');

    it('reads itself again, and prints only what changed', async () => {
      await open('/admin');
      await answer(SUMMARY);
      expect(printed()).toEqual([]);

      wait(15_000);
      const [first, second, today] = SUMMARY.days;
      await answer({
        ...SUMMARY,
        days: [first, second, { ...today, transfers: inr('100.00', 1) }],
      });
      expect(printed()).toEqual(['₹4,300.00', '₹100.00']);
    });

    it('does so in the background, so that the login still ends', async () => {
      await open('/admin');
      const request = gateway.expectOne(URL);
      expect(request.request.headers.has('X-Background')).toBe(true);
      request.flush(SUMMARY);
    });

    it('stops while nobody can see it, and reads at once when they are back', async () => {
      await open('/admin');
      await answer(SUMMARY);

      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      wait(60_000);
      gateway.expectNone(URL);

      hidden.mockRestore();
      document.dispatchEvent(new Event('visibilitychange'));
      harness.detectChanges();
      await answer(SUMMARY);
    });

    it('keeps its numbers when it could not read them again, and says so', async () => {
      await open('/admin');
      await answer(SUMMARY);
      wait(15_000);
      await answer('failed');

      expect(words('[role=alert]')[0]).toContain("We couldn't refresh the daybook");
      expect(words('thead tr + tr td')).toEqual(TOTALS);

      click('Try again');
      await answer(SUMMARY);
      expect(words('[role=alert]')).toEqual([]);
    });
  });

  it('says when it could not be read at all, and tries again', async () => {
    await open('/admin');
    await answer('failed');
    expect(page().textContent).toContain("We couldn't load the daybook");
    expect(page().textContent).toContain('abc123');

    click('Try again');
    await answer(SUMMARY);
    expect(page().querySelector('table')).not.toBeNull();
  });
});
