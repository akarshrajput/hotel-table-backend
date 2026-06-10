const express = require("express");
const multer = require("multer");
const { uploadImage } = require("../services/supabase");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// POST /api/upload/hotel-image
router.post(
  "/hotel-image",
  verifyToken,
  upload.single("image"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No image file provided" });
      }

      const fileName = `hotels/${Date.now()}-${req.file.originalname}`;
      const publicUrl = await uploadImage(
        "hotel-images",
        fileName,
        req.file.buffer,
        req.file.mimetype
      );

      res.json({ url: publicUrl });
    } catch (err) {
      res.status(500).json({ message: "Upload failed", error: err.message });
    }
  }
);

// POST /api/upload/menu-item-image
router.post(
  "/menu-item-image",
  verifyToken,
  upload.single("image"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No image file provided" });
      }

      const fileName = `menu-items/${Date.now()}-${req.file.originalname}`;
      const publicUrl = await uploadImage(
        "menu-item-images",
        fileName,
        req.file.buffer,
        req.file.mimetype
      );

      res.json({ url: publicUrl });
    } catch (err) {
      res.status(500).json({ message: "Upload failed", error: err.message });
    }
  }
);

module.exports = router;
