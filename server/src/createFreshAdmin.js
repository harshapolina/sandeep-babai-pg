require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const { Organization, User, RegistrationLink } = require('./models');

async function main() {
  await connectDB();
  console.log('Wiping all data (no demo)...');

  const collections = await mongoose.connection.db.collections();
  for (const c of collections) {
    await c.deleteMany({});
  }

  const email = process.env.FRESH_ADMIN_EMAIL || 'sandeep@gmail.com';
  const password = process.env.FRESH_ADMIN_PASSWORD || 'Sandeep@2026';

  const org = await Organization.create({
    name: 'Cozy Nest Stays',
    legalName: 'Cozy Nest Stays',
    email,
    city: 'Hyderabad',
    state: 'Telangana',
    settings: {
      appName: 'Cozy Nest Stays',
      defaultRentDueDay: 5,
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      autoApproveRegistrations: true,
      ticketCategories: [
        'Plumbing',
        'Electrical',
        'Cleaning',
        'Furniture',
        'Internet',
        'Water supply',
        'Other',
      ],
      chatbot: { enabled: true, provider: 'auto' },
    },
  });

  const admin = await User.create({
    organization: org._id,
    email,
    passwordHash: await User.hashPassword(password),
    fullName: 'Sandeep',
    role: 'org_admin',
  });

  const link = await RegistrationLink.create({
    organization: org._id,
    isMaster: true,
    label: 'Master registration form',
    createdBy: admin._id,
    formConfig: {
      brandName: 'Cozy Nest Stays',
      title: 'Apply for a flat',
      subtitle: 'Pick a property and tell us about you.',
      ctaLabel: 'Submit application',
      successTitle: "You're in",
      successMessage:
        'Your account is ready. Admin will assign your room and bed next.',
    },
  });

  console.log('\nFresh empty account ready (no demo data).');
  console.log('Email:   ', email);
  console.log('Password:', password);
  console.log('Token:   ', link.token);

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
