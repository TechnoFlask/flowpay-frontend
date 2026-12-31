# FlowPay's web app

[![CI](https://github.com/TechnoFlask/flowpay-frontend/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TechnoFlask/flowpay-frontend/actions/workflows/ci.yml)

The web app of [FlowPay](https://github.com/TechnoFlask/flowpay), a digital wallet: add money by card, and send it to somebody's handle. That repository holds the services and explains the whole system.

FlowPay looks like the things a bank used to give you. Money is sent by writing a cheque and tearing it off, what happened is written down in a passbook, and the people you know are in an address book, in your own handwriting.

![The passbook, with names in ink](docs/images/passbook.png)

| Writing a cheque | The address book |
|---|---|
| ![A cheque made out to Hermione](docs/images/cheque.png) | ![The address book with letter tabs](docs/images/address-book.png) |

Angular 22 with signals and signal forms, and Tailwind CSS 4. No component library and no state library.

**To see it running**, use [the program in the main repository](https://github.com/TechnoFlask/flowpay/blob/main/try/README.md). It sets up everything, this app included.

## How a page stays up to date

![A live event makes the open page load again what it shows](docs/images/live.svg)

A live event says that something changed, never what. The page then asks for the real thing, so it can't show a balance that was put together from events, and a missed one does no harm.

## What happens to a payment without an answer

The worst moment in a payment app is a lost connection right after "Send". Did it go through?

1. Every payment gets a key before it is sent. The app keeps both in this tab, so a reload doesn't lose them.
2. Without an answer it sends **the same payment with the same key** again, after 2, 4 and 8 seconds. The backend carries out a key once, however often it arrives.
3. If there is still nothing, the page says so and offers to check again. It never claims that a payment failed when it doesn't know.
4. Only a clear "no" from the backend ends it. A new attempt is a new payment, with a new key.

## What it doesn't do

- **It never sees a token.** The login is a session cookie that scripts can't read.
- **It never sees a card number.** Stripe's own fields take it.
- **It decides nothing about money.** It checks what you type to help you, and the backend has the last word.

## Work on it

You need Node 26.

```sh
npm ci
npm start
```

Then open <http://localhost:4200>. The public page works on its own. To log in, start the services from the [main repository](https://github.com/TechnoFlask/flowpay): `proxy.conf.json` passes API calls and logins to the gateway on port 8080.

To add money by card, copy `.env.example` to `.env` and put in the publishable key (`pk_test_…`) of your own Stripe account. A `STRIPE_PUBLISHABLE_KEY` set in the shell wins over the file. The build puts the key into the app, so another key needs a new build.

### Check it

```sh
npm run format:check
npm run lint
npm test
npm run build
```

Before a deploy, also take the whole journey in Chrome, Firefox and Safari's engine. Two people sign up and pass the identity check. One adds money and sends some to the other, who writes down who it was and finds them again in the address book.

```sh
npx playwright install   # once
npm run e2e
```

It needs every service running, with `payment-service` in Stripe's test mode and `stripe listen` forwarding to it, and your test key in `.env`. Each run leaves new test people and test payments behind.

### Where things are

Everything is in `src/app`, with one folder per feature.

| Folder | What it holds |
|---|---|
| `core` | What the whole app shares and nobody sees, such as who is logged in |
| `shared` | Small visual parts used on several pages |
| `frame` | What is around every page: the signs and the name plate |
| `wallet`, `kyc` | What several pages need: the wallet, the passbook, names for handles, the identity check |
| `welcome` | The public page |
| `home` | The Customer's home |
| `send` | Sending money |
| `top-up` | Adding money by card |
| `activity` | The whole passbook, a month to a page |
| `people` | The address book |
| `notifications` | The bell, and the note when money arrives |
| `admin` | The admins' page |

A feature imports only from `core`, `shared`, `wallet`, `kyc` and its own folder, or `npm run lint` fails. All colours are in `src/styles.css`, each named by its job, with its light and dark value side by side.
