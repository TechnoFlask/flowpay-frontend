import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER } from 'rxjs';
import { LiveChanges } from '../core/live-changes';
import { KycForm } from './kyc-form';
import { KycService } from './kyc-service';

const SUBMIT = { method: 'POST', url: '/api/v1/kyc/applications' };
const CURRENT = '/api/v1/kyc/applications/current';

describe('KycForm', () => {
  let fixture: ComponentFixture<KycForm>;
  let page: HTMLElement;
  let gateway: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        { provide: LiveChanges, useValue: { changes: NEVER } },
      ],
    });
    fixture = TestBed.createComponent(KycForm);
    page = fixture.nativeElement;
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    // Where someone sees the form: no Wallet, and never applied.
    gateway
      .expectOne('/api/v1/wallets/me')
      .flush({ code: 'WALLET_NOT_PROVISIONED' }, { status: 409, statusText: 'Conflict' });
    await settle();
    gateway.expectOne(CURRENT).flush(null, { status: 404, statusText: 'Not Found' });
    await settle();
  });

  afterEach(() => gateway.verify());

  async function settle() {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  function type(id: string, value: string) {
    const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function send() {
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  async function fillAndSend() {
    type('legalName', 'Asha Rao');
    type('dateOfBirth', '1990-01-01');
    type('pan', 'abcpe1234f');
    await send();
  }

  async function answer(status: number, body: object | null) {
    gateway.expectOne(SUBMIT).flush(body, { status, statusText: 'answer' });
    await settle();
  }

  const errorOf = (id: string) => page.querySelector(`#${id}-error`)!.textContent.trim();
  const button = () => page.querySelector('button')!;

  it('asks for every field before sending anything', async () => {
    await send();

    expect(errorOf('legalName')).toBe('Legal name is required');
    expect(errorOf('dateOfBirth')).toBe('Date of birth is required');
    expect(errorOf('pan')).toBe('PAN is required');
    expect(page.querySelectorAll('input[aria-invalid=true]').length).toBe(3);
  });

  it.each(['ABCDE1234F', 'ABCPE1234', '12345'])('does not send %s as a PAN', async (pan) => {
    type('legalName', 'Asha Rao');
    type('dateOfBirth', '1990-01-01');
    type('pan', pan);
    await send();

    expect(errorOf('pan')).toBe('PAN must look like ABCPE1234F');
  });

  it('sends the details once, and takes the answer as the application', async () => {
    await fillAndSend();
    expect(button().disabled).toBe(true);
    await send();

    const request = gateway.expectOne(SUBMIT);
    expect(request.request.body).toEqual({
      legalName: 'Asha Rao',
      dateOfBirth: '1990-01-01',
      pan: 'abcpe1234f',
    });
    request.flush({ status: 'SUBMITTED', reviewRequired: false });
    await settle();

    expect(TestBed.inject(KycService).application()).toMatchObject({
      state: 'here',
      value: { status: 'SUBMITTED' },
    });
  });

  it("shows the backend's message next to its field until that field changes", async () => {
    await fillAndSend();
    await answer(422, {
      errors: [{ pointer: '#/dateOfBirth', detail: 'must be at least 18 years ago' }],
    });

    expect(errorOf('dateOfBirth')).toBe('Date of birth must be at least 18 years ago');
    expect(errorOf('pan')).toBe('');

    type('dateOfBirth', '1980-01-01');
    await settle();
    expect(errorOf('dateOfBirth')).toBe('');
  });

  it('after an outage, keeps what was typed and can send it again', async () => {
    await fillAndSend();
    await answer(503, null);

    expect(page.textContent).toContain("We couldn't send your details");
    expect(page.querySelector<HTMLInputElement>('#legalName')!.value).toBe('Asha Rao');

    await send();
    expect(page.textContent).not.toContain("We couldn't send your details");
    await answer(201, { status: 'SUBMITTED' });
  });

  it.each([409, 429])('after a %s, says why and loads where they stand', async (status) => {
    await fillAndSend();
    await answer(status, { detail: 'Your KYC application is still being processed.' });

    expect(page.textContent).toContain('still being processed');
    gateway.expectOne(CURRENT).flush({ status: 'SUBMITTED' });
  });
});
