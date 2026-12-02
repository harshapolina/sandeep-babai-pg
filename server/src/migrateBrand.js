require('dotenv').config();
const mongoose = require('mongoose');

const BRAND = 'Cozy Nest Stays';

function scrub(text) {
  if (typeof text !== 'string') return text;
  return text
    // Fix emails first (including broken spaced versions from earlier migration)
    .replace(/hastracker\.com/gi, 'cozyneststays.com')
    .replace(/cozy\s+nest\s+stays\.com/gi, 'cozyneststays.com')
    .replace(/Has\s*Tracker\s*Demo/gi, BRAND)
    .replace(/Has\s*Tracker/gi, BRAND)
    .replace(/Apply for a bed/gi, 'Apply for a flat')
    .replace(/Welcome to Cozy Nest Stays Demo/gi, `Welcome to ${BRAND}`);
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;

  await db.collection('organizations').updateMany(
    {},
    {
      $set: {
        name: BRAND,
        legalName: BRAND,
        'settings.appName': BRAND,
      },
    }
  );

  const orgs = await db.collection('organizations').find({}).toArray();
  for (const org of orgs) {
    const $set = {};
    if (org.email) $set.email = scrub(org.email);
    if (Object.keys($set).length) {
      await db.collection('organizations').updateOne({ _id: org._id }, { $set });
    }
  }

  await db.collection('registrationlinks').updateMany(
    {},
    {
      $set: {
        'formConfig.brandName': BRAND,
        'formConfig.title': 'Apply for a flat',
        'formConfig.subtitle':
          'One application for all our homes. Pick a property and tell us about you.',
        'formConfig.successTitle': "You're in",
        'formConfig.successMessage':
          'Your account is ready. Admin will assign your flat next. You can sign in anytime.',
      },
    }
  );

  for (const name of ['announcements', 'notifications', 'users', 'tenants']) {
    const docs = await db.collection(name).find({}).toArray();
    for (const doc of docs) {
      const $set = {};
      for (const field of ['title', 'body', 'email', 'fullName', 'name']) {
        if (typeof doc[field] === 'string') {
          const next = scrub(doc[field]);
          if (next !== doc[field]) $set[field] = next;
        }
      }
      if (Object.keys($set).length) {
        await db.collection(name).updateOne({ _id: doc._id }, { $set });
      }
    }
  }

  await db.collection('knowledgechunks').deleteMany({});

  console.log(
    JSON.stringify(
      {
        orgs: await db
          .collection('organizations')
          .find({})
          .project({ name: 1, email: 1, 'settings.appName': 1 })
          .toArray(),
        users: await db
          .collection('users')
          .find({})
          .project({ email: 1, fullName: 1 })
          .toArray(),
        announcements: await db
          .collection('announcements')
          .find({})
          .project({ title: 1 })
          .toArray(),
        links: await db
          .collection('registrationlinks')
          .find({})
          .project({ 'formConfig.brandName': 1 })
          .toArray(),
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
