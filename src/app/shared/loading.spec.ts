import { TestBed } from '@angular/core/testing';
import { Loading } from './loading';

describe('Loading', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('says so when it takes long, and not before', async () => {
    const fixture = TestBed.createComponent(Loading);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(3_900);
    expect(fixture.nativeElement.textContent.trim()).toBe('');

    await vi.advanceTimersByTimeAsync(200);
    expect(fixture.nativeElement.textContent).toContain('This is taking longer than usual.');
  });
});
