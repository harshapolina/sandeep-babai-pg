require('dotenv').config();
const mongoose = require('mongoose');

const BRAND = 'Cozy Nest Stays';

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;

  const orgRes = await db.collection('organizations').updateMany(
    {},
    {
      $set: {
        name: BRAND,
        legalName: BRAND,
        'settings.appName': BRAND,
      },
    }
  );

  const linkRes = await db.collection('registrationlinks').updateMany(
    {},
    {
      $set: {
        'formConfig.brandName': BRAND,
        'formConfig.title': 'Apply for a flat',
        'formConfig.subtitle':
          'One application for all our homes. Pick a property and tell us about you.',
        'formConfig.successMessage':
          'Your account is ready. Admin will assign your flat next. You can sign in anytime.',
      },
    }
  );

  console.log(`Updated orgs=${orgRes.modifiedCount} registration links=${linkRes.modifiedCount}`);

  const orgs = await db
    .collection('organizations')
    .find({})
    .project({ name: 1, 'settings.appName': 1 })
    .toArray();
  const links = await db
    .collection('registrationlinks')
    .find({})
    .project({ 'formConfig.brandName': 1, 'formConfig.title': 1 })
    .toArray();
  console.log(JSON.stringify({ orgs, links }, null, 2));

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
