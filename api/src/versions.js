// Ce qui change entre la v1 et la v2 : les schémas d'entrée et la représentation.
import { EventCreate, EventCreateV2, EventPatch, EventPatchV2 } from './schemas.js';
import { toEvent } from './services/events.js';

function toV2(ev) {
  const { id, title, price, currency, ...rest } = toEvent(ev);
  return { id, name: title, ...rest, price: { amount: price, currency } };
}

const fromV2 = ({ name, price, ...rest }) => ({ ...rest, title: name, price: price?.amount, currency: price?.currency });

export const v1 = { create: EventCreate, patch: EventPatch, represent: toEvent, toInput: (body) => body };
export const v2 = { create: EventCreateV2, patch: EventPatchV2, represent: toV2, toInput: fromV2 };
