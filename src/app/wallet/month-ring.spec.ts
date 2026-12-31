import { TestBed } from '@angular/core/testing';
import { MonthRing } from './month-ring';

const inr = (amount: string) => ({ amount, currency: 'INR' });

describe('MonthRing', () => {
  function draw(moneyIn: string, out: string, net: string) {
    const fixture = TestBed.createComponent(MonthRing);
    const totals = { month: '2026-12', in: inr(moneyIn), out: inr(out), net: inr(net) };
    fixture.componentRef.setInput('totals', totals);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    return {
      circles: page.querySelectorAll('circle').length,
      outStart: page.querySelector('.stroke-on-accent')?.getAttribute('stroke-dashoffset'),
      text: page.textContent,
      net: page.querySelector('svg')!.getAttribute('aria-label'),
      parts: [...page.querySelectorAll('.ring-part')].map((part) =>
        parseFloat(part.getAttribute('stroke-dasharray')!),
      ),
    };
  }

  it('divides the ring between in and out, and writes both beside it', () => {
    const { parts, circles, outStart, text, net } = draw('300.00', '100.00', '200.00');

    expect(parts).toEqual([74, 24]);
    expect(outStart).toBe('-75'); // So the gaps are alike: 74 to 75, and 99 to 100.
    expect(circles).toBe(2); // Nothing behind them that shows through the gaps.
    expect(text).toContain('₹300.00');
    expect(text).toContain('₹100.00');
    expect(net).toBe('Net +₹200.00');
  });

  it.each([
    ['only in', '500.00', '0.00', '500.00', [100], 'Net +₹500.00'],
    ['only out', '0.00', '500.00', '-500.00', [100], 'Net −₹500.00'],
    ['nothing', '0.00', '0.00', '0.00', [], 'Net ₹0.00'],
    ['as much out as in', '50.00', '50.00', '0.00', [49, 49], 'Net ₹0.00'],
    ['hardly anything out', '120000.00', '0.01', '119999.99', [96, 2], 'Net +₹1,19,999.99'],
  ])('%s', (_, moneyIn, out, net, parts, label) => {
    expect(draw(moneyIn, out, net)).toMatchObject({ parts, net: label });
  });
});
