import { z } from 'zod';

const Position = z.tuple([z.iso.datetime(), z.uuid()]);

export const encodeCursor = (ev) => Buffer.from(JSON.stringify([ev.starts_at, ev.id])).toString('base64url');

export function decodeCursor(cursor) {
  try {
    const [startsAt, id] = Position.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString()));
    return { startsAt, id };
  } catch {
    return null;
  }
}
