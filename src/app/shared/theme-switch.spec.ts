import { TestBed } from '@angular/core/testing';
import { ThemeChoice } from '../core/theme';
import { ThemeSwitch } from './theme-switch';

describe('ThemeSwitch', () => {
  beforeEach(() => localStorage.clear());

  it('shows the current theme and changes it', async () => {
    const fixture = TestBed.createComponent(ThemeSwitch);
    await fixture.whenStable();
    const [auto, , dark] = (fixture.nativeElement as HTMLElement).querySelectorAll('input');
    expect(auto.checked).toBe(true);

    dark.click();

    expect(TestBed.inject(ThemeChoice).theme()).toBe('dark');
  });
});
