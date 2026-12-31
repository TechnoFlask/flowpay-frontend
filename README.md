# FlowPay frontend

The web app for [FlowPay](https://github.com/TechnoFlask/flowpay), a demo wallet: add money by card and send it to another person's handle. The services behind it are in that repository.

Angular 22 and Tailwind CSS 4.

## Run it

Requires Node 26.

```sh
npm ci
npm start
```

Then open <http://localhost:4200>. The public page works on its own. To log in, start Keycloak and `gateway-service` from the [backend repository](https://github.com/TechnoFlask/flowpay) first: `proxy.conf.json` sends API calls and logins to the gateway on port 8080.

To add money by card, copy `.env.example` to `.env` and put in the publishable key (`pk_test_…`) of your own Stripe account. A `STRIPE_PUBLISHABLE_KEY` set in the shell wins over the file, and the build puts it into the app, so another key needs a new build.

## Check it

```sh
npm run format:check
npm run lint
npm test
npm run build
```

Before a deploy, also take the whole journey in Chrome, Firefox and Safari's engine: two people sign up, pass the identity check, and one adds money and sends some to the other.

```sh
npx playwright install   # once
npm run e2e
```

It needs every service of the backend running, with `payment-service` in Stripe's test mode and `stripe listen` forwarding to it, and your test key in `.env`. Each run leaves new test people and a test payment behind.

## Where things are

Everything is in `src/app`, with one folder per feature.

| Folder | What it holds |
|---|---|
| `core` | What the whole app shares and nobody sees, such as who is logged in |
| `shared` | Small visual parts used on several pages |
| `welcome` | The public page |
| `wallet`, `kyc` | The shared copy of the wallet, the passbook, and the latest KYC application |
| `home` | The Customer's home |
| `send` | Sending money |
| `top-up` | Adding money by card |
| `activity` | Every movement of the Customer's money |
| `notifications` | The bell, and the note when money arrives |
| `admin` | The admins' page |

A feature imports only from `core`, `shared`, `wallet`, `kyc` and its own folder; `npm run lint` fails otherwise. All colours are in `src/styles.css`, each named by its job, with its light and dark value side by side.
