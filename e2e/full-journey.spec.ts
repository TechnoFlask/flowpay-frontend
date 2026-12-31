import { Browser, Page, expect, test } from '@playwright/test';
import { randomInt, randomUUID } from 'node:crypto';

/** Everything a Customer can do, against the real services and Stripe's test mode. */
test('two people open wallets, and one adds money and sends some to the other', async ({
  browser,
}) => {
  const [asha, ravi] = await Promise.all([
    test.step('Asha opens a wallet', () => openWallet(browser, 'Asha')),
    test.step('Ravi opens a wallet', () => openWallet(browser, 'Ravi')),
  ]);
  const ashasHandle = await handleOf(asha);
  const ravisHandle = await handleOf(ravi);

  await test.step('Asha adds ₹500 by card', async () => {
    await asha.getByRole('link', { name: 'Add money' }).first().click();
    await asha.getByLabel('Amount in rupees').fill('500');
    const started = asha.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/top-ups') && response.request().method() === 'POST',
    );
    await asha.getByRole('button', { name: 'Continue' }).click();
    const { clientSecret } = await (await started).json();
    // Stripe's own card fields are up, and the rest of the page is ours.
    await expect(asha.locator('app-card-form iframe').first()).toBeVisible();

    await payAtStripe(clientSecret);
    await expect(asha.getByText('Paid in')).toBeVisible();
    await asha.getByRole('link', { name: 'Back home' }).click();
    await expect(balance(asha)).toHaveText('₹500.00');
  });

  await test.step('Asha sends ₹120.50 to Ravi, who sees it arrive', async () => {
    await expect(balance(ravi)).toHaveText('₹0.00');
    await send(asha, ravisHandle, '120.50', 'Lunch');

    // Ravi's page is never touched or reloaded.
    await expect(balance(ravi)).toHaveText('₹120.50');
    await asha.getByRole('link', { name: 'Back home' }).click();
    await expect(balance(asha)).toHaveText('₹379.50');
  });

  await test.step('Both passbooks have it written down', async () => {
    for (const page of [asha, ravi]) {
      await page.getByRole('link', { name: 'Passbook', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Passbook' })).toBeVisible();
    }
    await expect(rows(asha)).toHaveText([
      new RegExp(`${name(ravisHandle)}.*−₹120\\.50.*“Lunch”`),
      /Added by card.*\+₹500\.00/,
    ]);
    await expect(rows(ravi)).toHaveText([
      new RegExp(`${name(ashasHandle)}.*\\+₹120\\.50.*“Lunch”`),
    ]);
  });

  await test.step('Ravi writes down who paid him, for his eyes only', async () => {
    await rows(ravi).first().click();
    await ravi.getByLabel('Your name for').fill('Asha from work');
    await ravi.getByRole('button', { name: 'Write it in' }).click();
    await expect(rows(ravi).first()).toContainText('Asha from work');

    await ravi.reload();
    await expect(rows(ravi).first()).toContainText('Asha from work');
    await asha.reload();
    await expect(rows(asha)).toHaveCount(2);
    await expect(asha.getByText('Asha from work')).toHaveCount(0);

    await send(asha, ravisHandle, '10', 'Tea');
    await expect(ravi.locator('app-toast')).toContainText('Asha from work');
    await expect(rows(ravi)).toHaveCount(2);

    await ravi.getByRole('link', { name: 'People', exact: true }).click();
    await ravi.getByLabel('Find someone').fill('work');
    await ravi.getByRole('link', { name: 'Pay Asha from work' }).click();
    await expect(ravi.getByLabel('to this handle')).toHaveValue(ashasHandle.split('@')[0]);
    await ravi.getByRole('link', { name: 'Passbook', exact: true }).click();

    await rows(ravi).first().click();
    await ravi.getByRole('button', { name: 'Cross it out' }).click();
    await expect(rows(ravi).first()).not.toContainText('Asha from work');
  });
});

/** Writes a payment, checks it, and sends it. Ends on the receipt. */
async function send(page: Page, handle: string, amount: string, note: string): Promise<void> {
  await page.getByRole('link', { name: 'Send', exact: true }).click();
  await page.getByLabel('Amount in rupees').fill(amount);
  await page.getByLabel('to this handle').fill(handle);
  await page.getByLabel('a note they will see').fill(note);
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('button', { name: 'New payment' })).toBeVisible();
}

/** Signs up someone new, in a browser of their own, and takes them through the identity check. */
async function openWallet(browser: Browser, firstName: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  const password = randomUUID();

  await page.goto('/oauth2/authorization/keycloak?sign-up');
  await page.locator('#firstName').fill(firstName);
  await page.locator('#lastName').fill('Journey');
  await page.locator('#email').fill(`${firstName.toLowerCase()}-${randomUUID()}@example.test`);
  await page.locator('#password').fill(password);
  await page.locator('#password-confirm').fill(password);
  await page.getByRole('button', { name: 'Create your account' }).click();

  await page.getByLabel('Legal name').fill(`${firstName} Journey`);
  // Typed key by key, as the letter boxes drop what doesn't belong.
  await page.getByLabel('Date of birth').pressSequentially('14/08/1998');
  await expect(page.getByLabel('Date of birth')).toHaveValue('14081998');
  await page.getByLabel('PAN').pressSequentially(newPan());
  await page.getByRole('button', { name: 'Sign and send' }).click();

  await expect(balance(page)).toHaveText('₹0.00');
  return page;
}

/** One that nobody has used and the simulated registry verifies: it treats 0000, 9999 and a last Z apart. */
function newPan(): string {
  const letter = () => String.fromCharCode(65 + randomInt(25));
  return `${letter()}${letter()}${letter()}P${letter()}${randomInt(1000, 9999)}${letter()}`;
}

/** What the card form does once the card is filled in, with one of Stripe's test cards. */
async function payAtStripe(clientSecret: string): Promise<void> {
  const [paymentIntent] = clientSecret.split('_secret_');
  const response = await fetch(
    `https://api.stripe.com/v1/payment_intents/${paymentIntent}/confirm`,
    {
      method: 'POST',
      body: new URLSearchParams({
        key: publishableKey(),
        client_secret: clientSecret,
        payment_method: 'pm_card_visa',
        return_url: 'http://localhost:4200',
      }),
    },
  );
  const { status, error } = await response.json();
  expect(status, error?.message).toBe('succeeded');
}

function publishableKey(): string {
  const key = process.env['STRIPE_PUBLISHABLE_KEY'] ?? '';
  expect(key.startsWith('pk_test_'), 'STRIPE_PUBLISHABLE_KEY must be a test key').toBe(true);
  return key;
}

function balance(page: Page) {
  return page.locator('.wallet-pocket app-figure').first();
}

function handleOf(page: Page): Promise<string> {
  return page.locator('.wallet-card app-handle').innerText();
}

/** `calm.mango.04821`, ready for a regular expression. */
function name(handle: string): string {
  return handle.split('@')[0].replaceAll('.', '\\.');
}

function rows(page: Page) {
  return page.locator('app-passbook li > button');
}
