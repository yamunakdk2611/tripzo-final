import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import HttpError from "./HttpError.js";

/*
 * Private uploads (driver documents, support evidence). Files are written outside public/, under a random
 * name, and are only ever read back through an API route that checks who is asking. The type is decided by
 * the file's own bytes, never by its name or the browser's Content-Type.
 */

const ROOT = path.join(process.cwd(), "storage", "uploads");
const AREAS = new Set(["driver-documents", "support", "banners"]);
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const SIGNATURES = [
  { mime: "application/pdf", extension: "pdf", test: (bytes) => bytes.subarray(0, 5).toString("latin1") === "%PDF-" },
  { mime: "image/jpeg", extension: "jpg", test: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  {
    mime: "image/png",
    extension: "png",
    test: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: "image/webp",
    extension: "webp",
    test: (bytes) => bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP",
  },
];

const STORED_NAME = /^[a-f0-9]{32}\.(pdf|jpg|png|webp)$/;

function areaPath(area) {
  if (!AREAS.has(area)) throw new Error(`Unknown upload area ${area}`);
  return path.join(ROOT, area);
}

/** Display name for a download: letters, digits, dots, dashes and spaces only. */
export function safeFileName(name, fallback = "file") {
  const cleaned = String(name || "")
    .replace(/[^\w.\- ]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

/** Checks an uploaded file's size and real type. Returns the detected type. */
export function inspectUpload(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) throw new HttpError(400, "Choose a file to upload.");
  if (file.buffer.length === 0) throw new HttpError(400, "The file is empty.");
  if (file.buffer.length > MAX_UPLOAD_BYTES) throw new HttpError(413, "Files can be at most 5 MB.");
  const kind = SIGNATURES.find((signature) => signature.test(file.buffer));
  if (!kind) throw new HttpError(415, "Upload a PDF, JPG, PNG or WebP file.");
  return kind;
}

export async function saveUpload(area, file) {
  const kind = inspectUpload(file);
  const directory = areaPath(area);
  await mkdir(directory, { recursive: true });
  const storedName = `${randomBytes(16).toString("hex")}.${kind.extension}`;
  await writeFile(path.join(directory, storedName), file.buffer, { flag: "wx" });
  return {
    storedName,
    mimeType: kind.mime,
    sizeBytes: file.buffer.length,
    originalName: safeFileName(file.name, `upload.${kind.extension}`),
  };
}

export async function readUpload(area, storedName) {
  if (!STORED_NAME.test(String(storedName))) throw new HttpError(404, "File not found.");
  try {
    return await readFile(path.join(areaPath(area), storedName));
  } catch (error) {
    if (error.code === "ENOENT") throw new HttpError(404, "The file is no longer available.");
    throw error;
  }
}

/** Removes a file written for a database insert that then failed. */
export async function discardUpload(area, storedName) {
  if (!STORED_NAME.test(String(storedName))) return;
  await unlink(path.join(areaPath(area), storedName)).catch(() => {});
}
