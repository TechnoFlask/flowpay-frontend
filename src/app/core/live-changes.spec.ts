import { TestBed } from '@angular/core/testing';
import { Subscription } from 'rxjs';
import { LiveChanges } from './live-changes';

/** The browser's EventSource, driven by the test. */
class FakeStream {
  static readonly CLOSED = 2;
  static opened: FakeStream[] = [];

  readyState = 0;
  onopen?: () => void;
  onmessage?: () => void;
  onerror?: () => void;

  constructor(readonly url: string) {
    FakeStream.opened.push(this);
  }

  /** `givesUp`: after an error answer. Otherwise the browser is already reconnecting. */
  fail({ givesUp }: { givesUp: boolean }) {
    this.readyState = givesUp ? FakeStream.CLOSED : 0;
    this.onerror?.();
  }

  close() {
    this.readyState = FakeStream.CLOSED;
  }
}

describe('LiveChanges', () => {
  const heard = vi.fn();
  let live: LiveChanges;
  let listening: Subscription;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', FakeStream);
    FakeStream.opened = [];
    heard.mockClear();
    live = TestBed.inject(LiveChanges);
    listening = live.changes.subscribe(heard);
  });

  afterEach(() => {
    listening.unsubscribe();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('counts each connection and each event as a change', () => {
    const [stream] = FakeStream.opened;
    expect(stream.url).toBe('/api/v1/events');

    stream.onopen?.();
    stream.onmessage?.();
    stream.fail({ givesUp: false });
    stream.onopen?.();

    expect(heard).toHaveBeenCalledTimes(3);
    expect(FakeStream.opened).toHaveLength(1);
  });

  it('opens a new stream half a minute after the browser gave up, as often as needed', () => {
    FakeStream.opened[0].fail({ givesUp: true });
    vi.advanceTimersByTime(29_999);
    expect(FakeStream.opened).toHaveLength(1);
    vi.advanceTimersByTime(1);
    FakeStream.opened[1].fail({ givesUp: true });
    vi.advanceTimersByTime(30_000);

    FakeStream.opened[2].onopen?.();
    expect(heard).toHaveBeenCalledOnce();
  });

  it('shares one stream, and closes it when nobody listens', () => {
    const another = live.changes.subscribe();
    expect(FakeStream.opened).toHaveLength(1);

    another.unsubscribe();
    expect(FakeStream.opened[0].readyState).not.toBe(FakeStream.CLOSED);
    listening.unsubscribe();
    expect(FakeStream.opened[0].readyState).toBe(FakeStream.CLOSED);
  });
});
