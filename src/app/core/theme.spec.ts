import { TestBed } from '@angular/core/testing';
import { ThemeChoice } from './theme';

describe('ThemeChoice', () => {
  beforeEach(() => localStorage.clear());

  it('follows the device until someone chooses', () => {
    expect(TestBed.inject(ThemeChoice).theme()).toBe('auto');
  });

  it('applies a choice and remembers it', () => {
    TestBed.inject(ThemeChoice).theme.set('dark');
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');

    TestBed.resetTestingModule(); // Stands in for the next visit.
    expect(TestBed.inject(ThemeChoice).theme()).toBe('dark');
  });

  it('ignores a saved value it does not know', () => {
    localStorage.setItem('theme', 'purple');
    expect(TestBed.inject(ThemeChoice).theme()).toBe('auto');
  });
});
