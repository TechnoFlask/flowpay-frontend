import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NEVER } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { WalletService } from './wallet-service';

const WALLET = '/api/v1/wallets/me';

describe('WalletService', () => {
  let gateway: HttpTestingController;
  let service: WalletService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        { provide: LiveChanges, useValue: { changes: NEVER } },
      ],
    });
    gateway = TestBed.inject(HttpTestingController);
    service = TestBed.inject(WalletService);
    TestBed.tick();
  });

  afterEach(() => vi.useRealTimers());

  async function pass(seconds: number) {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    TestBed.tick();
  }

  async function answer(status: number, body: object) {
    gateway.expectOne(WALLET).flush(body, { status, statusText: 'answer' });
    await pass(0);
  }

  it('keeps trying after a failure, until it is loaded', async () => {
    await answer(503, {});
    expect(service.wallet().state).toBe('failed');

    await pass(5);
    await answer(503, {});
    await pass(5);
    await answer(200, { status: 'OPEN' });
    expect(service.wallet().state).toBe('here');

    await pass(60);
    gateway.expectNone(WALLET);
  });

  it('does not ask again when there is no Wallet yet', async () => {
    await answer(409, { code: 'WALLET_NOT_PROVISIONED' });
    expect(service.wallet().state).toBe('none');

    await pass(60);
    gateway.expectNone(WALLET);
  });
});
