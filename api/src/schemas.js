// Schémas de validation Zod : ils doivent refléter ton contrat OpenAPI (components/schemas).
import { z } from 'zod';

const isoDateTime = z.string().datetime({ offset: true, message: 'Date ISO 8601 attendue (ex. 2027-03-19T20:00:00Z)' });

// .strict() refuse tout champ que le contrat ne prévoit pas.
export const EventCreate = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().max(2000).nullable().optional(),
    venue: z.string().trim().min(2).max(120),
    startsAt: isoDateTime,
    capacity: z.number().int().min(1).max(100_000),
    price: z.number().int().min(0).max(1_000_000), // en centimes
    currency: z.enum(['EUR']).optional(),
    status: z.enum(['draft', 'published']).optional(),
  })
  .strict();

export const EventQuery = z.object({ status: z.enum(['draft', 'published', 'cancelled']).optional() });

export const EventPatch = EventCreate.partial()
  .extend({ status: z.enum(['draft', 'published', 'cancelled']).optional() })
  .refine((patch) => Object.keys(patch).length > 0, { message: 'Au moins un champ à modifier est attendu' });

export const OrderCreate = z
  .object({
    eventId: z.uuid(),
    quantity: z.number().int().min(1).max(10),
    buyerEmail: z.email().max(254),
  })
  .strict();

export const OrderPatch = z.object({ status: z.literal('cancelled') }).strict();
