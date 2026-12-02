require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const {
  Organization,
  User,
  Property,
  Floor,
  Room,
  Bed,
  Tenant,
  RegistrationLink,
  RentRecord,
  Announcement,
  StaffAssignment,
} = require('./models');

async function wipeAll() {
  const collections = await mongoose.connection.db.collections();
  for (const c of collections) await c.deleteMany({});
}

async function seedDemoOrg() {
  const org = await Organization.create({
    name: 'Cozy Nest Stays Demo',
    legalName: 'Cozy Nest Stays Demo',
    email: 'ops@cozyneststays.com',
    phone: '+91 98765 43210',
    address: 'Banjara Hills, Hyderabad',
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
      unitPrices: {
        studio: 12000,
        '1bhk': 18000,
        '2bhk': 25000,
        '3bhk': 35000,
        '4bhk': 45000,
        penthouse: 60000,
        other: 20000,
      },
      chatbot: { enabled: true, provider: 'auto' },
    },
  });

  const adminEmail = 'admin@cozyneststays.com';
  const adminPassword = 'CozyNest@2026';
  const admin = await User.create({
    organization: org._id,
    email: adminEmail,
    passwordHash: await User.hashPassword(adminPassword),
    fullName: 'Demo Admin',
    phone: '+91 90000 00001',
    role: 'org_admin',
  });

  const staff = await User.create({
    organization: org._id,
    email: 'staff@cozyneststays.com',
    passwordHash: await User.hashPassword('Staff@2026'),
    fullName: 'Ravi Maintenance',
    phone: '+91 90000 00002',
    role: 'maintenance_staff',
  });

  const flatTypes = ['1bhk', '2bhk', '3bhk'];
  const rentByType = { '1bhk': 18000, '2bhk': 25000, '3bhk': 35000 };
  const propertyDefs = [
    {
      name: 'Orchid Heights — Banjara Hills',
      code: 'ORC',
      address: 'Road No. 12, Banjara Hills, Hyderabad',
      defaultRentAmount: 18000,
      defaultDepositAmount: 36000,
      facilities: ['WiFi', 'Parking', 'CCTV', 'Power Backup', 'Lift'],
    },
    {
      name: 'Lakeview Residences — Madhapur',
      code: 'LVR',
      address: 'Near Cyber Towers, Madhapur, Hyderabad',
      defaultRentAmount: 25000,
      defaultDepositAmount: 50000,
      facilities: ['WiFi', 'Gym', 'CCTV', 'RO Water', 'Parking'],
    },
    {
      name: 'Skyline Towers — Gachibowli',
      code: 'SKY',
      address: 'Financial District Road, Gachibowli, Hyderabad',
      defaultRentAmount: 35000,
      defaultDepositAmount: 70000,
      facilities: ['WiFi', 'Parking', 'CCTV', 'Housekeeping', 'Clubhouse'],
    },
  ];

  const properties = [];
  for (const def of propertyDefs) {
    const property = await Property.create({
      organization: org._id,
      ...def,
      city: 'Hyderabad',
      state: 'Telangana',
      isActive: true,
    });
    properties.push(property);

    for (let level = 0; level <= 2; level++) {
      const floor = await Floor.create({
        organization: org._id,
        property: property._id,
        name: level === 0 ? 'Ground' : `Floor ${level}`,
        level,
      });

      for (let r = 1; r <= 3; r++) {
        const roomType = flatTypes[(r - 1) % flatTypes.length];
        const flatNumber = `${level}${String(r).padStart(2, '0')}`;
        const rentAmount = rentByType[roomType] || def.defaultRentAmount;
        const room = await Room.create({
          organization: org._id,
          property: property._id,
          floor: floor._id,
          roomNumber: flatNumber,
          roomType,
          capacity: 1,
          rentType: 'per_room',
          rentAmount,
          amenities: ['Fan', 'Cupboard', 'Kitchen'],
          isActive: true,
        });

        await Bed.create({
          organization: org._id,
          property: property._id,
          floor: floor._id,
          room: room._id,
          bedNumber: '1',
          label: `Flat ${flatNumber}`,
          status: 'available',
          rentAmount,
          isActive: true,
        });
      }
    }
  }

  await StaffAssignment.create({
    organization: org._id,
    user: staff._id,
    properties: properties.map((p) => p._id),
    role: 'maintenance_staff',
    permissions: { manageTickets: true, viewReports: false },
  });

  const tenantEmail = 'tenant@cozyneststays.com';
  const tenantPassword = 'Tenant@2026';
  const tenantUser = await User.create({
    organization: org._id,
    email: tenantEmail,
    passwordHash: await User.hashPassword(tenantPassword),
    fullName: 'Ananya Reddy',
    phone: '+91 98888 11111',
    role: 'tenant',
  });

  const pgA = properties[0];
  const bed = await Bed.findOne({ property: pgA._id, status: 'available' }).sort({
    createdAt: 1,
  });

  const tenant = await Tenant.create({
    organization: org._id,
    user: tenantUser._id,
    property: pgA._id,
    fullName: 'Ananya Reddy',
    email: tenantEmail,
    phone: '+91 98888 11111',
    emergencyContact: {
      name: 'Suresh Reddy',
      phone: '+91 98888 22222',
      relation: 'Father',
    },
    status: 'active',
    registrationStatus: 'approved',
    agreedRent: pgA.defaultRentAmount,
    securityDeposit: pgA.defaultDepositAmount,
    moveInDate: new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1),
  });

  const { assignTenantToBed } = require('./services/assignmentService');
  await assignTenantToBed({
    organizationId: org._id,
    tenantId: tenant._id,
    bedId: bed._id,
    moveInDate: tenant.moveInDate,
    rentAmount: pgA.defaultRentAmount,
    securityDepositAmount: pgA.defaultDepositAmount,
    createdBy: admin._id,
  });

  const now = new Date();
  await RentRecord.create({
    organization: org._id,
    tenant: tenant._id,
    property: pgA._id,
    periodMonth: now.getMonth() + 1,
    periodYear: now.getFullYear(),
    dueDate: new Date(now.getFullYear(), now.getMonth(), 5),
    amountDue: pgA.defaultRentAmount,
    amountPaid: 0,
    status: 'pending',
  });

  await RegistrationLink.create({
    organization: org._id,
    isMaster: true,
    label: 'Demo master registration',
    createdBy: admin._id,
    formConfig: {
      brandName: 'Cozy Nest Stays',
      title: 'Apply for a flat',
      subtitle: 'Demo registration form',
      ctaLabel: 'Submit application',
      successTitle: "You're in",
      successMessage: 'Demo account ready. Admin will assign your flat next.',
    },
  });

  await Announcement.create({
    organization: org._id,
    title: 'Welcome to Cozy Nest Stays Demo',
    body: 'This is demo data for exploring the platform.',
    category: 'general',
    scope: 'all',
    createdBy: admin._id,
  });

  return {
    org,
    accounts: [
      { role: 'Admin', email: adminEmail, password: adminPassword },
      { role: 'Tenant', email: tenantEmail, password: tenantPassword },
      { role: 'Staff', email: 'staff@cozyneststays.com', password: 'Staff@2026' },
    ],
  };
}

async function seedSandeepEmptyOrg() {
  const email = 'sandeep@gmail.com';
  const password = 'Sandeep@2026';

  const org = await Organization.create({
    name: 'Sandeep Apartments',
    legalName: 'Sandeep Apartments',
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
      unitPrices: {
        studio: 12000,
        '1bhk': 18000,
        '2bhk': 25000,
        '3bhk': 35000,
        '4bhk': 45000,
        penthouse: 60000,
        other: 20000,
      },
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

  await RegistrationLink.create({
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
        'Your account is ready. Admin will assign your flat next.',
    },
  });

  return {
    org,
    accounts: [{ role: 'Admin', email, password }],
  };
}

async function main() {
  await connectDB();
  console.log('Setting up separated orgs: demo vs empty Sandeep...');
  await wipeAll();

  const demo = await seedDemoOrg();
  const sandeep = await seedSandeepEmptyOrg();

  console.log('\n────────────────────────────────────────');
  console.log('DEMO ORG (has sample data)');
  console.log('  Org:', demo.org.name);
  for (const a of demo.accounts) {
    console.log(`  ${a.role}: ${a.email} / ${a.password}`);
  }
  console.log('\nSANDEEP ORG (empty — no demo data)');
  console.log('  Org:', sandeep.org.name);
  for (const a of sandeep.accounts) {
    console.log(`  ${a.role}: ${a.email} / ${a.password}`);
  }
  console.log('────────────────────────────────────────\n');

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
