import AdminManagement from "../models/AdminManagement.js";
import PageBanners from "../services/pageBanners.js";
import HttpError from "../utils/HttpError.js";

const handle = (fn, status = () => 200) => async (req, res, next) => {
  try {
    const data = await fn(req);
    return res.status(status(req)).json({ success: true, data: data ?? null });
  } catch (error) {
    return next(error);
  }
};

export const activeBanner = handle((req) => PageBanners.activeForPage(req.params.pageKey));
export const activeBanners = handle(() => PageBanners.listActive());
export const adminBanners = handle(() => PageBanners.listAdmin());

export const createBanner = handle(async (req) => {
  const banner = await PageBanners.create(req.body);
  await AdminManagement.audit(req.admin.id, req, "create", "page_banner", banner.id, "Page banner created");
  return banner;
}, () => 201);

export const updateBanner = handle(async (req) => {
  const banner = await PageBanners.update(req.params.id, req.body);
  await AdminManagement.audit(req.admin.id, req, "update", "page_banner", banner.id, "Page banner updated");
  return banner;
});

export const setBannerStatus = handle(async (req) => {
  const banner = await PageBanners.setActive(req.params.id, req.body);
  await AdminManagement.audit(
    req.admin.id,
    req,
    "update",
    "page_banner",
    banner.id,
    `Page banner ${banner.isActive ? "activated" : "deactivated"}`,
  );
  return banner;
});

export const deleteBanner = handle(async (req) => {
  await PageBanners.delete(req.params.id);
  await AdminManagement.audit(req.admin.id, req, "delete", "page_banner", req.params.id, "Page banner deleted");
  return { id: req.params.id };
});

export const uploadBannerImage = handle(async (req) => {
  const file = req.files.find((item) => item.field === "image");
  if (!file) throw new HttpError(400, "Choose an image to upload.");
  const image = await PageBanners.uploadImage(file);
  await AdminManagement.audit(req.admin.id, req, "create", "page_banner_image", null, "Banner image uploaded");
  return image;
}, () => 201);

export async function bannerImage(req, res, next) {
  try {
    return res.sendFile(await PageBanners.readImage(req.params.name));
  } catch (error) {
    return next(error);
  }
}
