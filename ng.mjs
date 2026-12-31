// Runs the Angular CLI with our environment variables filled into the code: `node ng.mjs serve`.
const key = process.env.STRIPE_PUBLISHABLE_KEY;
if (key) {
  process.argv.push('--define', `STRIPE_PUBLISHABLE_KEY=${JSON.stringify(key)}`);
} else {
  console.warn("STRIPE_PUBLISHABLE_KEY isn't set, so the card form won't load. See .env.example.");
}
await import('@angular/cli/bin/ng.js');
