import { TestBed } from '@angular/core/testing';
import { LivePayment } from './live-payment';

describe('LivePayment', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('plays once the balance is on screen, and then stops watching', async () => {
    let scrollTo!: (balance: { isIntersecting: boolean }) => void;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = disconnect;
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          scrollTo = (balance) => callback([balance]);
        }
      },
    );
    const fixture = TestBed.createComponent(LivePayment);
    const classes = (fixture.nativeElement as HTMLElement).classList;
    await fixture.whenStable();

    scrollTo({ isIntersecting: false });
    await fixture.whenStable();
    expect(classes).not.toContain('playing');

    scrollTo({ isIntersecting: true });
    await fixture.whenStable();
    expect(classes).toContain('playing');
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
