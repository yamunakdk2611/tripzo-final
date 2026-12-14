import { z } from "zod/v4";

import HttpError from "./HttpError.js";

export { z };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

/** Parses input with a zod schema; the first problem becomes a 400 with a readable message. */
export function parse(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, issue?.message || "Check the details and try again.");
  }
  return result.data;
}

const requiredText = (label, min, max) =>
  z
    .string({ error: `Enter ${label}.` })
    .trim()
    .min(min, min > 1 ? `${label[0].toUpperCase()}${label.slice(1)} must be at least ${min} characters.` : `Enter ${label}.`)
    .max(max, `${label[0].toUpperCase()}${label.slice(1)} must be ${max} characters or fewer.`);

const optionalText = (label, max) =>
  z.preprocess(
    (value) => (typeof value === "string" ? value.trim() || null : value ?? null),
    z.string().max(max, `${label} must be ${max} characters or fewer.`).nullable(),
  );

export const field = {
  text: requiredText,
  optionalText,
  fullName: requiredText("your full name", 2, 180),
  email: z
    .string({ error: "Enter a valid email address." })
    .trim()
    .toLowerCase()
    .max(254, "Enter a valid email address.")
    .regex(EMAIL, "Enter a valid email address."),
  phone: z.string({ error: "Enter a valid phone number." }).trim().regex(PHONE, "Enter a valid phone number."),
  optionalPhone: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() || null : value ?? null),
    z.string().regex(PHONE, "Enter a valid phone number.").nullable(),
  ),
  password: z
    .string({ error: "Enter a password." })
    .min(12, "Password must be at least 12 characters.")
    .max(200, "Password must be 200 characters or fewer."),
  latitude: z.coerce.number({ error: "Choose a location on the map." }).min(-90).max(90),
  longitude: z.coerce.number({ error: "Choose a location on the map." }).min(-180).max(180),
  id: z.coerce.number({ error: "Choose a valid record." }).int().positive("Choose a valid record."),
};

/** A positive whole-number id from a route parameter, or a 404. */
export function routeId(value, notFound = "Not found.") {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(404, notFound);
  return id;
}
