import { InjectionToken } from '@angular/core';
import { Appearance, CssFontSource, Stripe } from '@stripe/stripe-js';
import { loadStripe } from '@stripe/stripe-js/pure';

/** Filled in by the build, from the environment variable of the same name (see the README). */
declare const STRIPE_PUBLISHABLE_KEY: string;

/** Loads Stripe's script, which must come from Stripe itself. Only this app's card form needs it. */
export const LOAD_STRIPE = new InjectionToken<() => Promise<Stripe | null>>('LOAD_STRIPE', {
  factory: () => () => loadStripe(STRIPE_PUBLISHABLE_KEY),
});

/** Stripe draws its fields in a frame of its own, so our stylesheet and font don't reach them. */
export const FONTS: CssFontSource[] = [
  { cssSrc: 'https://fonts.googleapis.com/css2?family=Anek+Latin:wght@400;600&display=swap' },
];

/** The slip's colours from `styles.css`, which are the same in light and dark. */
export const APPEARANCE: Appearance = {
  variables: {
    fontFamily: "'Anek Latin', system-ui, sans-serif",
    fontSizeBase: '18px',
    colorPrimary: '#14223b',
    colorText: '#14223b',
    colorTextSecondary: '#4d4a43',
    colorTextPlaceholder: '#8b8474',
    colorBackground: '#fffdf9',
    colorDanger: '#b3261e',
    borderRadius: '12px',
  },
};
