/**
 * Amenity-specific Multer middleware wrapping the shared 5 MB image uploader.
 */
import upload from "../../../config/multer.js";

export const uploadAmenityImage = upload.single("image");
