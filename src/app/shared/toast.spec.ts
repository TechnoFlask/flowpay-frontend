import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Toast, Toasts } from './toast';

describe('Toast', () => {
  let fixture: ComponentFixture<Toast>;
  let toasts: Toasts;

  beforeEach(() => {
    vi.useFakeTimers();
    fixture = TestBed.createComponent(Toast);
    toasts = TestBed.inject(Toasts);
  });
  afterEach(() => vi.useRealTimers());

  const text = () => {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('p')?.textContent;
  };

  it('goes away by itself after a while', () => {
    toasts.show('₹200.00 was added to your Wallet.');
    expect(text()).toBe('₹200.00 was added to your Wallet.');

    vi.advanceTimersByTime(6999);
    expect(text()).toBeDefined();
    vi.advanceTimersByTime(1);
    expect(text()).toBeUndefined();
  });

  it('gives a newer one its full time', () => {
    toasts.show('first');
    text();
    vi.advanceTimersByTime(5000);
    toasts.show('second');
    text();

    vi.advanceTimersByTime(5000);
    expect(text()).toBe('second');
  });

  it('can be closed', () => {
    toasts.show('first');
    text();
    fixture.nativeElement.querySelector('button').click();

    expect(text()).toBeUndefined();
  });
});
