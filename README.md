# FlowPay frontend

The web app for [FlowPay](https://github.com/TechnoFlask/flowpay), a demo wallet: add money by card and send it to another person's handle. The services behind it are in that repository.

Angular 22 and Tailwind CSS 4.

## Run it

Requires Node 26.

```sh
npm ci
npm start
```

Then open <http://localhost:4200>.

## Check it

```sh
npm run format:check
npm run lint
npm test
npm run build
```

## Where things are

Everything is in `src/app`, with one folder per feature.

| Folder | What it holds |
|---|---|
| `core` | What the whole app shares and nobody sees, such as the theme choice |
| `shared` | Small visual parts used on several pages |
| `welcome` | The public page |

A feature imports only from `core`, `shared` and its own folder; `npm run lint` fails otherwise. All colours are in `src/styles.css`, each named by its job, with its light and dark value side by side.
