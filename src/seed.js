require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Admin = require("./models/Admin");

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to MongoDB");

    // Check if admin exists
    const existingAdmin = await Admin.findOne({ role: "superadmin" });
    if (existingAdmin) {
      console.log("Super admin already exists:", existingAdmin.email);
      process.exit(0);
    }

    // Create super admin
    const passwordHash = await bcrypt.hash("admin123", 12);
    const admin = await Admin.create({
      email: "admin@hotel-table.com",
      passwordHash,
      role: "superadmin",
    });

    console.log("Super admin created successfully!");
    console.log("  Email:", admin.email);
    console.log("  Password: admin123");
    console.log("  ⚠️  Change this password immediately in production!");

    process.exit(0);
  } catch (err) {
    console.error("Seed error:", err);
    process.exit(1);
  }
}

seed();
