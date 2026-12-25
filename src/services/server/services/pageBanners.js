import PageBanner from "../models/PageBanner.js";
import HttpError from "../utils/HttpError.js";
import { field, parse, routeId, z } from "../utils/validate.js";
import { inspectUpload, readUpload, saveUpload } from "../utils/storage.js";
import { PAGE_BANNER_PAGES } from "../../../lib/banner-pages.js";

export const BANNER_AREA = "banners";
const BANNER_PAGE_KEYS = PAGE_BANNER_PAGES.map((page) => page.key);

const pageKeySchema = z.enum(BANNER_PAGE_KEYS, { error: "Choose a valid page." });
const emptyToNull = (value) => (value === "" || value === undefined ? null : value);

function isLocalImagePath(value) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    value.includes("%") ||
    value.includes("?") ||
    value.includes("#") ||
    value.split("/").some((part) => part === "." || part === "..")
  ) {
    return false;
  }
  if (value.startsWith("/images/")) return /\.(jpe?g|png|webp)$/i.test(value);
  return /^\/api\/media\/banners\/[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(value);
}

const imagePath = (label, required = false) => {
  const schema = z
    .string({ error: `Choose a valid ${label.toLowerCase()}.` })
    .trim()
    .max(500, `${label} path must be 500 characters or fewer.`)
    .refine(isLocalImagePath, `${label} must be a site image or an uploaded banner image.`);
  return required ? schema : z.preprocess(emptyToNull, schema.nullable());
};

const localDateTime = z.preprocess(
  emptyToNull,
  z
    .string()
    .regex(
      /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/,
      "Enter a valid start or end date.",
    )
    .refine((value) => {
      const [date, time] = value.split("T");
      const [year, month, day] = date.split("-").map(Number);
      const [hour, minute, second = 0] = time.split(":").map(Number);
      const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
      return (
        check.getUTCFullYear() === year &&
        check.getUTCMonth() === month - 1 &&
        check.getUTCDate() === day &&
        check.getUTCHours() === hour &&
        check.getUTCMinutes() === minute &&
        check.getUTCSeconds() === second
      );
    }, "Enter a valid start or end date.")
    .nullable(),
);

const optionalLink = (label) =>
  z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .max(500, `${label} must be 500 characters or fewer.`)
      .refine((value) => {
        if (value.startsWith("/") && !value.startsWith("//") && !/[\u0000-\u001f\\]/.test(value)) {
          return true;
        }
        try {
          return ["http:", "https:"].includes(new URL(value).protocol);
        } catch {
          return false;
        }
      }, `${label} must be a site path or an http(s) URL.`)
      .nullable(),
  );

const httpUrl = (label) =>
  z.preprocess(
    emptyToNull,
    z
      .string()
      .max(1000, `${label} must be 1000 characters or fewer.`)
      .refine((value) => {
        if (value === null) return true;
        try {
          return ["http:", "https:"].includes(new URL(value).protocol);
        } catch {
          return false;
        }
      }, `${label} must be an http(s) URL.`)
      .nullable(),
  );

const bannerSchema = z.object({
  pageKey: pageKeySchema,
  title: field.text("banner title", 1, 180),
  subtitle: field.optionalText("Description", 600),
  backgroundImage: imagePath("Background image", true),
  foregroundImage: imagePath("Foreground image"),
  backgroundImageCredit: field.optionalText("Image credit", 255),
  backgroundImageSourceUrl: httpUrl("Image source"),
  buttonText: field.optionalText("Button text", 80),
  buttonLink: optionalLink("Button link"),
  secondaryButtonText: field.optionalText("Secondary button text", 80),
  secondaryButtonLink: optionalLink("Secondary button link"),
  isActive: z.preprocess(
    (value) => {
      if (value === true || value === 1 || value === "1" || value === "true") return true;
      if (value === false || value === 0 || value === "0" || value === "false") return false;
      return value;
    },
    z.boolean({ error: "Choose whether the banner is active." }),
  ),
  displayOrder: z.coerce.number().int().min(0).max(100000),
  startAt: localDateTime,
  endAt: localDateTime,
});

function sqlDateTime(value) {
  if (!value) return null;
  return `${value.replace("T", " ")}${value.length === 16 ? ":00" : ""}`;
}

function validatedBanner(input) {
  const banner = parse(bannerSchema, input);
  if (Boolean(banner.buttonText) !== Boolean(banner.buttonLink)) {
    throw new HttpError(400, "Set both the primary button text and link, or leave both blank.");
  }
  if (Boolean(banner.secondaryButtonText) !== Boolean(banner.secondaryButtonLink)) {
    throw new HttpError(400, "Set both the secondary button text and link, or leave both blank.");
  }
  if (banner.startAt && banner.endAt && sqlDateTime(banner.endAt) < sqlDateTime(banner.startAt)) {
    throw new HttpError(400, "The end date must be after the start date.");
  }
  return {
    ...banner,
    startAt: sqlDateTime(banner.startAt),
    endAt: sqlDateTime(banner.endAt),
  };
}

function withBooleanStatus(banner) {
  return banner ? { ...banner, isActive: Boolean(banner.isActive) } : null;
}

const PageBanners = {
  async activeForPage(pageKey) {
    const key = parse(pageKeySchema, pageKey);
    return withBooleanStatus(await PageBanner.activeForPage(key));
  },

  async listActive() {
    return (await PageBanner.listActive()).map(withBooleanStatus);
  },

  async listAdmin() {
    return (await PageBanner.listAdmin()).map(withBooleanStatus);
  },

  async create(input) {
    return withBooleanStatus(await PageBanner.create(validatedBanner(input)));
  },

  async update(id, input) {
    return withBooleanStatus(await PageBanner.update(routeId(id, "Banner not found."), validatedBanner(input)));
  },

  async setActive(id, input) {
    const bannerId = routeId(id, "Banner not found.");
    const state = parse(
      z.object({
        isActive: bannerSchema.shape.isActive,
      }),
      input,
    );
    return withBooleanStatus(await PageBanner.setActive(bannerId, state.isActive));
  },

  async delete(id) {
    await PageBanner.delete(routeId(id, "Banner not found."));
  },

  async uploadImage(file) {
    const imageType = inspectUpload(file);
    if (!imageType.mime.startsWith("image/")) {
      throw new HttpError(415, "Upload a JPG, PNG or WebP image.");
    }
    const saved = await saveUpload(BANNER_AREA, file);
    return { imageUrl: `/api/media/banners/${saved.storedName}` };
  },

  async readImage(storedName) {
    if (!/^[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(String(storedName))) {
      throw new HttpError(404, "Image not found.");
    }
    const contentType = {
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    }[storedName.split(".").pop()];
    return {
      buffer: await readUpload(BANNER_AREA, storedName),
      contentType,
      fileName: storedName,
    };
  },
};

export default PageBanners;
