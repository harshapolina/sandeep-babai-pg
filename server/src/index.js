require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const { connectDB } = require('./config/db');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const { uploadRoot } = require('./middleware/upload');

const authRoutes = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const propertyRoutes = require('./routes/property.routes');
const roomRoutes = require('./routes/room.routes');
const householdRoutes = require('./routes/household.routes');
const registrationRoutes = require('./routes/registration.routes');
const tenantRoutes = require('./routes/tenant.routes');
const ticketRoutes = require('./routes/ticket.routes');
const paymentRoutes = require('./routes/payment.routes');
const staffRoutes = require('./routes/staff.routes');
const announcementRoutes = require('./routes/announcement.routes');
const notificationRoutes = require('./routes/notification.routes');
const reportRoutes = require('./routes/report.routes');
const tenantPortalRoutes = require('./routes/tenantPortal.routes');
const settingsRoutes = require('./routes/settings.routes');
const chatRoutes = require('./routes/chat.routes');
const { authenticate } = require('./middleware/auth');
const { AppError } = require('./utils/AppError');
const { reindexAll } = require('./services/ragIndexService');
const fs = require('fs');

const app = express();
const isVercel = Boolean(process.env.VERCEL);

function corsOrigin(origin, cb) {
  const raw = process.env.CLIENT_URL || 'http://localhost:5173';
  const allowed = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || allowed.includes('*') || allowed.includes(origin)) {
    return cb(null, true);
  }
  // Allow Vercel preview deployments of the frontend project
  if (/^https:\/\/[\w.-]+\.vercel\.app$/.test(origin)) {
    return cb(null, true);
  }
  return cb(null, false);
}

app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use(
  '/api/',
  rateLimit({
    windowMs: 60 * 1000,
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.get('/', (req, res) => {
  res.json({
    success: true,
    service: 'cozy-nest-stays-api',
    message: 'Cozy Nest Stays API is running',
    health: '/api/health',
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    service: 'cozy-nest-stays-api',
    emailConfigured: process.env.EMAIL_ENABLED === 'true',
    time: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/household', householdRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/tenant-portal', tenantPortalRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/chat', chatRoutes);

app.get(
  '/api/files/:key',
  authenticate,
  (req, res, next) => {
    const key = path.basename(req.params.key);
    const filePath = path.join(uploadRoot, 'private', key);
    if (!fs.existsSync(filePath)) {
      return next(new AppError('File not found', 404));
    }
    res.sendFile(filePath);
  }
);

app.use(notFound);
app.use(errorHandler);

async function migrateBranding() {
  try {
    const {
      Organization,
      RegistrationLink,
      Announcement,
      Notification,
      User,
      Tenant,
      KnowledgeChunk,
    } = require('./models');
    const brand = 'Cozy Nest Stays';

    const scrub = (text) => {
      if (typeof text !== 'string') return text;
      return text
        .replace(/hastracker\.com/gi, 'cozyneststays.com')
        .replace(/cozy\s+nest\s+stays\.com/gi, 'cozyneststays.com')
        .replace(/Has\s*Tracker\s*Demo/gi, brand)
        .replace(/Has\s*Tracker/gi, brand)
        .replace(/Apply for a bed/gi, 'Apply for a flat')
        .replace(/Welcome to Cozy Nest Stays Demo/gi, `Welcome to ${brand}`);
    };

    const orgs = await Organization.find({});
    for (const org of orgs) {
      org.name = brand;
      org.legalName = brand;
      if (!org.settings) org.settings = {};
      org.settings.appName = brand;
      if (org.email) org.email = scrub(org.email);
      org.markModified('settings');
      await org.save();
    }

    const links = await RegistrationLink.find({});
    for (const link of links) {
      const cfg = { ...(link.formConfig?.toObject?.() || link.formConfig || {}) };
      cfg.brandName = brand;
      cfg.title = 'Apply for a flat';
      cfg.subtitle =
        'One application for all our homes. Pick a property and tell us about you.';
      cfg.successMessage =
        'Your account is ready. Admin will assign your flat next. You can sign in anytime.';
      link.formConfig = cfg;
      link.markModified('formConfig');
      await link.save();
    }

    for (const doc of await Announcement.find({})) {
      const title = scrub(doc.title);
      const body = scrub(doc.body);
      if (title !== doc.title || body !== doc.body) {
        doc.title = title;
        doc.body = body;
        await doc.save();
      }
    }

    for (const doc of await Notification.find({})) {
      const title = scrub(doc.title);
      const body = scrub(doc.body);
      if (title !== doc.title || body !== doc.body) {
        doc.title = title;
        doc.body = body;
        await doc.save();
      }
    }

    for (const doc of await User.find({ email: /hastracker\.com/i })) {
      doc.email = scrub(doc.email);
      if (doc.fullName) doc.fullName = scrub(doc.fullName);
      await doc.save();
    }

    for (const doc of await Tenant.find({
      $or: [{ email: /hastracker\.com/i }, { fullName: /has\s*tracker/i }],
    })) {
      if (doc.email) doc.email = scrub(doc.email);
      if (doc.fullName) doc.fullName = scrub(doc.fullName);
      await doc.save();
    }

    // Force chatbot knowledge to rebuild under the new brand
    await KnowledgeChunk.deleteMany({
      $or: [
        { title: /has\s*tracker/i },
        { content: /has\s*tracker/i },
        { content: /hastracker\.com/i },
      ],
    });

    console.log('Branding migration: Cozy Nest Stays applied');
  } catch (err) {
    console.warn('Branding migration skipped:', err.message);
  }
}

async function startLocal() {
  const PORT = process.env.PORT || 5000;
  await connectDB();
  await migrateBranding();
  app.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`);
    if (process.env.EMAIL_ENABLED !== 'true') {
      console.log(
        'Email notifications: DISABLED (set EMAIL_ENABLED=true and SMTP_* to enable)'
      );
    }
  });

  const runIndex = () =>
    reindexAll()
      .then((r) => {
        if (!r.skipped) {
          console.log(
            `RAG index refreshed: ${(r.results || [])
              .map((x) => `${x.org}(${x.chunks})`)
              .join(', ')}`
          );
        }
      })
      .catch((err) => console.warn('RAG reindex failed:', err.message));

  setTimeout(runIndex, 2500);
  setInterval(runIndex, 10 * 60 * 1000);
}

if (!isVercel) {
  startLocal().catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
}

module.exports = app;
