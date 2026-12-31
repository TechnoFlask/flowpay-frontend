import { HttpClient } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { firstValueFrom, retry } from 'rxjs';
import { IN_BACKGROUND } from '../core/login-interceptor';

/** What the Customer calls the owner of a handle. Nobody else ever sees it. */
export interface Contact {
  /** `calm.mango.04821@flowpay` */
  handle: string;
  name: string;
}

const CONTACTS = '/api/v1/wallets/me/contacts';
const TRY_AGAIN_MS = 5000;
const LONGEST_WAIT_MS = 10_000;

/** As long as a name takes to write itself (`being-signed`). */
const WRITING_MS = 800;

/**
 * The Customer's own names for handles. Loaded when the first handle is shown. Until they are there,
 * and if they can't be loaded, everybody goes by their handle.
 */
@Service()
export class ContactService {
  private readonly http = inject(HttpClient);

  private readonly contacts = rxResource({
    stream: () =>
      this.http
        .get<{ contacts: Contact[] }>(CONTACTS, { headers: IN_BACKGROUND })
        .pipe(retry({ delay: TRY_AGAIN_MS })),
  });
  /** Written on this page, or crossed out (empty). They count even while the others can't be loaded. */
  private readonly written = signal<ReadonlyMap<string, string>>(new Map());

  private readonly names = computed(() => {
    const loaded = this.contacts.hasValue() ? this.contacts.value().contacts : [];
    return new Map([
      ...loaded.map(({ handle, name }) => [handle, name] as const),
      ...this.written(),
    ]);
  });

  readonly isLoaded = computed(() => this.contacts.hasValue());

  /** Everyone with a name, from A to Z. */
  readonly people = computed<Contact[]>(() =>
    [...this.names()]
      .filter(([, name]) => name)
      .map(([handle, name]) => ({ handle, name }))
      .sort(byName),
  );

  private readonly justNamed = signal<string | undefined>(undefined);

  /** With or without its `@flowpay`. */
  nameOf(handle: string): string | undefined {
    return this.names().get(full(handle)) || undefined;
  }

  /** Whether the name was written a moment ago, and is still drying. */
  isFresh(handle: string): boolean {
    return this.justNamed() === full(handle);
  }

  /** An empty name takes the old one away. Fails if the backend does. */
  async write(handle: string, name: string): Promise<void> {
    const url = `${CONTACTS}/${full(handle)}`;
    const options = { timeout: LONGEST_WAIT_MS };
    await firstValueFrom(
      name ? this.http.put(url, { name }, options) : this.http.delete(url, options),
    );
    this.written.update((names) => new Map(names).set(full(handle), name));
    this.justNamed.set(full(handle));
    setTimeout(() => this.justNamed.set(undefined), WRITING_MS);
  }
}

const LIKE_A_PERSON = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

export function byName(one: Contact, other: Contact): number {
  return LIKE_A_PERSON.compare(one.name, other.name);
}

/** Whether every word of the text is in the name or the handle, in any order: `dosa`, `rene`, `07731`. */
export function matches(text: string, { handle, name }: Contact): boolean {
  const person = plain(`${name} ${handle.split('@')[0]}`);
  const words = plain(text)
    .replace(/@flowpay\b/g, ' ')
    .split(/\s+/);
  return words.every((word) => person.includes(word));
}

/** In small letters, and without the accents that nobody types. Hindi's vowel signs stay. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function full(handle: string): string {
  return handle.endsWith('@flowpay') ? handle : `${handle}@flowpay`;
}
