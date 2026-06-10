const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");
const Owner = require("../models/Owner");
const Restaurant = require("../models/Restaurant");
const { slugify, validateSlug } = require("../utils/slugify");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

// Generate JWT helper
function generateToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

// POST /api/auth/otp/send
router.post("/otp/send", async (req, res) => {
  try {
    const { email, type } = req.body;
    if (!email || !type) {
      return res.status(400).json({ message: "Email and type are required" });
    }

    const validTypes = ["register", "owner-login", "admin-login"];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ message: "Invalid verification type" });
    }

    if (type === "register") {
      const existingOwner = await Owner.findOne({ email: email.toLowerCase() });
      if (existingOwner) {
        return res.status(409).json({ message: "An account with this email already exists" });
      }
    } else if (type === "owner-login") {
      const existingOwner = await Owner.findOne({ email: email.toLowerCase() });
      if (!existingOwner) {
        return res.status(404).json({ message: "No owner account found with this email" });
      }
    } else if (type === "admin-login") {
      const existingAdmin = await Admin.findOne({ email: email.toLowerCase() });
      if (!existingAdmin) {
        return res.status(404).json({ message: "No admin account found with this email" });
      }
    }

    // Generate 6-digit OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60000); // 10 minutes

    // Save/Upsert OTP
    const Otp = require("../models/Otp");
    await Otp.findOneAndUpdate(
      { email: email.toLowerCase(), type },
      { otp: otpCode, expiresAt },
      { upsert: true, new: true }
    );

    // Send Email
    const { sendOtpEmail } = require("../services/email");
    await sendOtpEmail(email.toLowerCase(), otpCode, type);

    res.json({ message: "OTP sent to your email" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/auth/admin/login
router.post("/admin/login", async (req, res) => {
  try {
    const { email, password, otp } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Email and password are required" });
    }

    const admin = await Admin.findOne({ email: email.toLowerCase() });
    if (!admin) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, admin.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // If OTP is not provided, trigger sending of login OTP
    if (!otp) {
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 10 * 60000);

      const Otp = require("../models/Otp");
      await Otp.findOneAndUpdate(
        { email: email.toLowerCase(), type: "admin-login" },
        { otp: otpCode, expiresAt },
        { upsert: true, new: true }
      );

      const { sendOtpEmail } = require("../services/email");
      await sendOtpEmail(email.toLowerCase(), otpCode, "admin-login");

      return res.json({ requiresOtp: true, message: "OTP sent to your email" });
    }

    // Verify OTP
    const Otp = require("../models/Otp");
    const otpRecord = await Otp.findOne({
      email: email.toLowerCase(),
      type: "admin-login",
      otp,
    });

    if (!otpRecord || otpRecord.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Delete OTP
    await Otp.deleteOne({ _id: otpRecord._id });

    const token = generateToken({
      id: admin._id,
      role: "superadmin",
    });

    res.json({ token, user: { id: admin._id, email: admin.email, role: "superadmin" } });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/auth/owner/login
router.post("/owner/login", async (req, res) => {
  try {
    const { email, password, otp } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ message: "Email and password are required" });
    }

    const owner = await Owner.findOne({ email: email.toLowerCase() });
    if (!owner) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, owner.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const restaurant = await Restaurant.findById(owner.restaurantId);
    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    // If OTP is not provided, trigger sending of login OTP
    if (!otp) {
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 10 * 60000);

      const Otp = require("../models/Otp");
      await Otp.findOneAndUpdate(
        { email: email.toLowerCase(), type: "owner-login" },
        { otp: otpCode, expiresAt },
        { upsert: true, new: true }
      );

      const { sendOtpEmail } = require("../services/email");
      await sendOtpEmail(email.toLowerCase(), otpCode, "owner-login");

      return res.json({ requiresOtp: true, message: "OTP sent to your email" });
    }

    // Verify OTP
    const Otp = require("../models/Otp");
    const otpRecord = await Otp.findOne({
      email: email.toLowerCase(),
      type: "owner-login",
      otp,
    });

    if (!otpRecord || otpRecord.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Delete OTP
    await Otp.deleteOne({ _id: otpRecord._id });

    const token = generateToken({
      id: owner._id,
      role: "owner",
      restaurantId: owner.restaurantId,
      slug: restaurant.slug,
    });

    res.json({
      token,
      user: {
        id: owner._id,
        name: owner.name,
        email: owner.email,
        role: "owner",
        restaurantId: owner.restaurantId,
        slug: restaurant.slug,
      },
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/auth/owner/register
router.post("/owner/register", async (req, res) => {
  try {
    const {
      restaurantName,
      slug: rawSlug,
      description,
      logoUrl,
      coverImageUrl,
      ownerName,
      email,
      password,
      otp,
    } = req.body;

    // Validate required fields
    if (!restaurantName || !rawSlug || !ownerName || !email || !password || !otp) {
      return res.status(400).json({ message: "All required fields and OTP must be provided" });
    }

    // Validate and sanitize slug
    const slug = rawSlug.toLowerCase().trim();
    const slugValidation = validateSlug(slug);
    if (!slugValidation.valid) {
      return res.status(400).json({ message: slugValidation.message });
    }

    // Check slug uniqueness
    const existingRestaurant = await Restaurant.findOne({ slug });
    if (existingRestaurant) {
      return res.status(409).json({ message: "This slug is already taken" });
    }

    // Check email uniqueness
    const existingOwner = await Owner.findOne({ email: email.toLowerCase() });
    if (existingOwner) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    // Verify OTP
    const Otp = require("../models/Otp");
    const otpRecord = await Otp.findOne({
      email: email.toLowerCase(),
      type: "register",
      otp,
    });

    if (!otpRecord || otpRecord.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Delete OTP
    await Otp.deleteOne({ _id: otpRecord._id });

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create restaurant
    const restaurant = await Restaurant.create({
      name: restaurantName,
      slug,
      description: description || "",
      logoUrl: logoUrl || "",
      coverImageUrl: coverImageUrl || "",
      isActive: true,
    });

    // Create owner
    const owner = await Owner.create({
      name: ownerName,
      email: email.toLowerCase(),
      passwordHash,
      restaurantId: restaurant._id,
    });

    // Update restaurant with ownerId
    restaurant.ownerId = owner._id;
    await restaurant.save();

    // Generate token
    const token = generateToken({
      id: owner._id,
      role: "owner",
      restaurantId: restaurant._id,
      slug: restaurant.slug,
    });

    res.status(201).json({
      token,
      user: {
        id: owner._id,
        name: owner.name,
        email: owner.email,
        role: "owner",
        restaurantId: restaurant._id,
        slug: restaurant.slug,
      },
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  // Client-side token removal. Just acknowledge.
  res.json({ message: "Logged out successfully" });
});

// GET /api/auth/me
router.get("/me", verifyToken, async (req, res) => {
  try {
    if (req.user.role === "superadmin") {
      const admin = await Admin.findById(req.user.id).select("-passwordHash");
      if (!admin) return res.status(404).json({ message: "Admin not found" });
      return res.json({ user: { id: admin._id, email: admin.email, role: "superadmin" } });
    }

    if (req.user.role === "owner") {
      const owner = await Owner.findById(req.user.id).select("-passwordHash");
      if (!owner) return res.status(404).json({ message: "Owner not found" });
      const restaurant = await Restaurant.findById(owner.restaurantId);
      return res.json({
        user: {
          id: owner._id,
          name: owner.name,
          email: owner.email,
          role: "owner",
          restaurantId: owner.restaurantId,
          slug: restaurant?.slug,
        },
      });
    }

    res.status(400).json({ message: "Unknown role" });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

module.exports = router;
