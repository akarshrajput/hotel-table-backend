const nodemailer = require("nodemailer");

async function sendOtpEmail(email, otp, type) {
  let subject = "TableQ - Your Verification Code";
  let purpose = "";

  if (type === "register") {
    purpose = "register your restaurant owner account";
  } else if (type === "owner-login") {
    purpose = "log in to your restaurant dashboard";
  } else if (type === "admin-login") {
    purpose = "log in to the super admin panel";
  }

  // Fallback to console logging if SMTP environment variables are not configured
  if (!process.env.SMTP_EMAIL || !process.env.SMTP_PASSWORD) {
    console.log("\n--------------------------------------------------");
    console.log(`[DEV EMAIL MOCK] OTP for ${email}: ${otp}`);
    console.log(`Purpose: ${purpose}`);
    console.log("--------------------------------------------------\n");
    return;
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.SMTP_EMAIL,
      pass: process.env.SMTP_PASSWORD,
    },
  });

  const mailOptions = {
    from: `"TableQ" <${process.env.SMTP_EMAIL}>`,
    to: email,
    subject: subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #f0f0f0; border-radius: 8px;">
        <h2 style="color: #c9a84c; text-align: center; margin-bottom: 24px;">TableQ Verification</h2>
        <p>Hello,</p>
        <p>You requested a one-time password (OTP) to <strong>${purpose}</strong>.</p>
        <div style="background-color: #f9f9f9; padding: 18px; border-radius: 8px; text-align: center; margin: 24px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #111;">${otp}</span>
        </div>
        <p style="color: #666; font-size: 14px;">This OTP is valid for 10 minutes. Please do not share this code with anyone.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;" />
        <p style="color: #999; font-size: 12px; text-align: center;">This is an automated email. Please do not reply.</p>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
}

module.exports = {
  sendOtpEmail,
};
