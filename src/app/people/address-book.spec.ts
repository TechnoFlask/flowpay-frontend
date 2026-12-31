import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { WalletService } from '../wallet/wallet-service';
import { AddressBook } from './address-book';

const CONTACTS = '/api/v1/wallets/me/contacts';
const HARRY = { handle: 'brisk.mocha.09973@flowpay', name: 'Harry' };
const HERMIONE = { handle: 'thriving.kettle.66401@flowpay', name: 'Hermione' };
const RENE = { handle: 'busy.dosa.07731@flowpay', name: 'René' };
const RITA = { handle: 'loud.beetle.11111@flowpay', name: 'रीता' };

describe('AddressBook', () => {
  let fixture: ComponentFixture<AddressBook>;
  let page: HTMLElement;
  let gateway: HttpTestingController;
  let wallet: WritableSignal<object>;

  let hasMouse: boolean;

  beforeEach(() => {
    hasMouse = true;
    vi.stubGlobal('matchMedia', () => ({ matches: hasMouse }));
    wallet = signal({
      state: 'here',
      value: { handle: 'calm.mango.04821@flowpay', status: 'OPEN' },
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'send', children: [] }]),
        provideHttpClientTesting(),
        { provide: WalletService, useValue: { wallet } },
      ],
    });
    fixture = TestBed.createComponent(AddressBook);
    page = fixture.nativeElement;
    gateway = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => vi.unstubAllGlobals());

  async function open(...contacts: object[]) {
    gateway.expectOne(CONTACTS).flush({ contacts });
    await fixture.whenStable();
  }

  const people = () =>
    [...page.querySelectorAll('li app-who')].map((who) => who.textContent!.trim());
  const names = () => [...page.querySelectorAll('li app-who .inked')].map((n) => n.textContent);
  const button = (name: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent!.trim() === name)!;

  async function click(name: string) {
    button(name).click();
    await fixture.whenStable();
  }

  async function write(selector: string, text: string) {
    const line = page.querySelector<HTMLInputElement>(selector)!;
    line.value = text;
    line.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  it('has everyone from A to Z, and a tab for each of their letters', async () => {
    await open(RITA, RENE, HERMIONE, HARRY);

    expect(names()).toEqual(['Harry', 'Hermione', 'René', 'रीता']);
    expect([...page.querySelectorAll('nav button')].map((tab) => tab.textContent!.trim())).toEqual([
      'H',
      'R',
      'र',
    ]);
    await click('R');
    expect(names()).toEqual(['René']);
    await click('R');
    expect(names()).toHaveLength(4);
  });

  it.each([
    { text: 'her', found: ['Hermione'] },
    { text: ' RENE ', found: ['René'] },
    { text: '07731', found: ['René'] },
    { text: 'thriving.kettle.66401@flowpay', found: ['Hermione'] },
    { text: 'mocha harry', found: ['Harry'] },
    { text: 'री', found: ['रीता'] },
    { text: 'flowpay', found: [] },
    { text: 'nobody', found: [] },
  ])('finds $found for "$text", whichever letter was open', async ({ text, found }) => {
    await open(HARRY, HERMIONE, RENE, RITA);
    await click('H');

    await write('input[type=search]', text);

    expect(names()).toEqual(found);
    expect(page.textContent!.includes('Nobody here by that name')).toBe(!found.length);
  });

  it.each([true, false])('has the search ready to type in, with a mouse: %s', async (mouse) => {
    hasMouse = mouse;
    document.body.append(page);
    await open(HARRY);

    expect(document.activeElement === page.querySelector('input[type=search]')).toBe(mouse);
    page.remove();
  });

  it('goes to the cheque on Enter, once one person is left', async () => {
    await open(HARRY, HERMIONE);
    const enter = async () => {
      page
        .querySelector('input[type=search]')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await fixture.whenStable();
      return TestBed.inject(Router).url;
    };

    await write('input[type=search]', 'h');
    expect(await enter()).toBe('/');
    await write('input[type=search]', 'herm');
    expect(await enter()).toBe('/send');
  });

  it('keeps someone who is crossed out until the page is left, as their handle may be nowhere else', async () => {
    await open(HARRY, HERMIONE);
    page.querySelector<HTMLElement>('li [aria-expanded]')!.click();
    await fixture.whenStable();

    button('Cross it out').click();
    gateway.expectOne({ method: 'DELETE', url: `${CONTACTS}/${HARRY.handle}` }).flush(null);
    await fixture.whenStable();
    expect(page.querySelector('li s')!.textContent!.trim()).toBe('Harry');
    expect(people()).toEqual(['brisk.mocha.09973', 'Hermionethriving.kettle.66401']);

    await write('li app-name-line input', 'Harry P');
    button('Write it in').click();
    gateway.expectOne({ method: 'PUT', url: `${CONTACTS}/${HARRY.handle}` }).flush(null);
    await fixture.whenStable();
    expect(page.querySelector('li s')).toBeNull();
    expect(names()).toEqual(['Harry P', 'Hermione']);
  });

  it('writes in someone no money has moved with', async () => {
    await open();
    expect(page.textContent).toContain('Nobody yet.');
    await click('Write someone in');
    await write('#name', ' Harry\tP ');
    await write('#handle', 'calm.mango.04821');
    await click('Write it in');
    expect(page.querySelector('#handle-error')!.textContent).toContain('is your own');

    await write('#handle', ' Brisk.Mocha.09973@flowpay');
    button('Write it in').click();
    await Promise.resolve();
    const put = gateway.expectOne(`${CONTACTS}/${HARRY.handle}`);
    expect(put.request.body).toEqual({ name: 'Harry P' });
    put.flush(null);
    await fixture.whenStable();

    expect(names()).toEqual(['Harry P']);
    expect(page.querySelector('app-new-person')).toBeNull();
  });

  it('says so when a handle is in it already, and keeps the slip when writing fails', async () => {
    await open(HARRY);
    await click('Write someone in');
    await write('#name', 'Potter');
    await write('#handle', 'brisk.mocha.09973');
    expect(page.querySelector('app-new-person')!.textContent).toContain(
      'already in here, as Harry',
    );

    button('Write it in').click();
    await Promise.resolve();
    gateway
      .expectOne(`${CONTACTS}/${HARRY.handle}`)
      .flush({ code: 'WALLET_TOO_MANY_CONTACTS' }, { status: 422, statusText: 'no' });
    await fixture.whenStable();

    expect(page.querySelector('app-new-person')!.textContent).toContain('more than 500 people');
    expect(names()).toEqual(['Harry']);
  });

  it('takes a person along to the cheque, and leaves them out of the address', async () => {
    await open(HARRY);
    const pay = () => page.querySelector<HTMLElement>('[aria-label="Pay Harry"]');

    let to: unknown;
    TestBed.inject(Router).events.subscribe(() => {
      to = TestBed.inject(Router).currentNavigation()?.extras.state?.['to'] ?? to;
    });

    pay()!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/send');
    expect(to).toBe('brisk.mocha.09973');

    wallet.set({ state: 'here', value: { handle: 'x@flowpay', status: 'FROZEN' } });
    await fixture.whenStable();
    expect(pay()).toBeNull();
  });
});
