// Schémas de validation Zod : ils doivent refléter ton contrat OpenAPI (components/schemas).
import { z } from 'zod';
import { decodeCursor } from './cursor.js';

const isoDateTime = z
  .string()
  .datetime({ offset: true, message: 'Date ISO 8601 attendue (ex. 2027-03-19T20:00:00Z)', abort: true })
  .refine((date) => /^\d{4}-/.test(new Date(date).toISOString()), { message: "L'année doit être entre 0000 et 9999" });

// PostgreSQL refuse le caractère nul dans un texte
const text = z.string().regex(/^[^\0]*$/, 'Caractère nul interdit');

// .strict() refuse tout champ que le contrat ne prévoit pas.
export const EventCreate = z
  .object({
    title: text.max(120).trim().min(3),
    description: text.max(2000).nullable().optional(),
    venue: text.max(120).trim().min(2),
    startsAt: isoDateTime,
    capacity: z.number().int().min(1).max(100_000),
    price: z.number().int().min(0).max(1_000_000), // en centimes
    currency: z.enum(['EUR']).optional(),
    status: z.enum(['draft', 'published']).optional(),
  })
  .strict();

const Cursor = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/)
  .max(200)
  .transform((value, ctx) => {
    const position = decodeCursor(value);
    if (!position) ctx.addIssue({ code: 'custom', message: 'Curseur invalide' });
    return position;
  });

export const EventQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: Cursor.optional(),
  status: z.enum(['draft', 'published', 'cancelled']).optional(),
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  q: text.min(1).max(60).optional(),
  sort: z.enum(['startsAt', '-startsAt']).default('startsAt'),
});

const patchOf = (schema) =>
  schema
    .partial()
    .extend({ status: z.enum(['draft', 'published', 'cancelled']).optional() })
    .refine((patch) => Object.keys(patch).length > 0, { message: 'Au moins un champ à modifier est attendu' });

export const EventPatch = patchOf(EventCreate);

const { title: name, price: amount, currency } = EventCreate.shape;

export const EventCreateV2 = EventCreate.omit({ title: true, currency: true }).extend({
  name,
  price: z.object({ amount, currency: currency.unwrap() }).strict(),
});

export const EventPatchV2 = patchOf(EventCreateV2);

export const OrderCreate = z
  .object({
    eventId: z.uuid(),
    quantity: z.number().int().min(1).max(10),
    buyerEmail: z.email().max(254),
  })
  .strict();

export const OrderPatch = z.object({ status: z.literal('cancelled') }).strict();
