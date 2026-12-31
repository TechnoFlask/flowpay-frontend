import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChequeJourney } from './cheque-journey';

describe('ChequeJourney', () => {
  let fixture: ComponentFixture<ChequeJourney>;
  let measure: () => void;

  function open({ moves = true, isWide = true } = {}) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('motion') ? moves : isWide,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(callback: () => void) {
          measure = callback;
        }
      },
    );
    // Every stop is 1000 px below the one before.
    let stop = 0;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.localName === 'app-cheque-journey'
        ? new DOMRect(0, 0, 1000, 4000)
        : new DOMRect(0, 1000 * stop++, 400, 200);
    });
    fixture = TestBed.createComponent(ChequeJourney);
    fixture.detectChanges();
    measure();
    fixture.detectChanges();
  }
  function scrollTo(y: number) {
    vi.stubGlobal('scrollY', y);
    window.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const page = () => fixture.nativeElement as HTMLElement;
  const cheque = () => page().querySelector<HTMLElement>('.travelling-cheque');

  it('moves one cheque down the page, and writes it into the passbook at the end', () => {
    open();
    expect(cheque()!.style.translate).toContain('+ 1100px');
    expect(cheque()!.classList).not.toContain('torn-side');
    expect(page().textContent).toContain('₹1,200.00');
    expect(page().textContent).not.toContain('Paid you');

    scrollTo(1000);
    expect(cheque()!.classList).toContain('torn-side');
    expect(page().textContent).not.toContain('Paid you');

    scrollTo(10_000);
    expect(cheque()!.style.translate).toContain('+ 4100px');
    expect(cheque()!.classList).toContain('landed');
    expect(page().textContent).toContain('Paid you');
    expect(page().textContent).toContain('₹1,700.00');
  });

  it('gives each stop a cheque of its own where there is no room', () => {
    open({ isWide: false });

    expect(cheque()).toBeNull();
    expect(page().querySelectorAll('app-example-cheque:not(.invisible)').length).toBe(3);
  });

  it('is the finished picture for people who asked for no motion', () => {
    open({ moves: false });

    expect(cheque()).toBeNull();
    expect(page().textContent).toContain('Paid you');
  });
});
