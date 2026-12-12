
require('dotenv').config();

const createError = require('http-errors');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('morgan');
const helmet = require('helmet');

const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);

const db = require('./config/database');

const adminCsrf = require('./middleware/adminCsrf');

const indexRouter = require('./routes/index');
const usersRouter = require('./routes/userRoutes');
const productRouter = require('./routes/productRoutes');
const cartRouter = require('./routes/cartRoutes');
const orderRouter = require('./routes/orderRoutes');
const orderTrackingRouter = require('./routes/orderTrackingRoutes');
const adminRouter = require('./routes/adminRoutes');
const adminOrderRouter = require('./routes/adminOrderRoutes');

const app = express();

// Ensure a session secret exists
if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET is missing from the .env file');
}

// Trust the HTTPS reverse proxy in production
if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
}

// Make database available to the application
app.locals.db = db;

// WhatsApp configuration
app.locals.whatsappNumber = (
    process.env.WHATSAPP_NUMBER || ''
).replace(/\D/g, '');

// MySQL session store
const sessionStore = new MySQLStore({}, db);

// Check session store initialization
sessionStore.onReady()
    .then(() => {
        console.log('MySQL session store ready!');
    })
    .catch(error => {
        console.error('MySQL session store error:', error);
    });

// View engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

// Security headers
app.use(helmet({
    // We'll configure a strict CSP after auditing existing scripts and styles.
    contentSecurityPolicy: false,

    // Avoid unexpectedly blocking external images or resources.
    crossOriginResourcePolicy: false,

    // Enable HSTS only when served through HTTPS in production.
    hsts: process.env.NODE_ENV === 'production'
        ? {
            maxAge: 15552000,
            includeSubDomains: true,
            preload: false
        }
        : false
}));

// General middleware
app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// Session middleware
app.use(session({
    name: 'flamelux.sid',
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,

    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
    }
}));

// Serves files from the public folder
app.use(express.static(path.join(__dirname, 'public')));

// Welcoming splash screen route
app.get('/welcome', function(req, res) {
    res.render('welcoming', {
        title: 'FlameLux | Experience Luxury. Feel the Warmth.'
    });
});

// CSRF protection for admin routes only.
// Customer checkout, cart and tracking routes are not affected.
app.use('/admin', adminCsrf);

// Admin routes
app.use('/admin', adminRouter);
app.use('/admin/orders', adminOrderRouter);

// Customer routes
app.use('/', indexRouter);
app.use('/users', usersRouter);
app.use('/product', productRouter);
app.use('/cart', cartRouter);
app.use('/', orderRouter);
app.use('/', orderTrackingRouter);

// 404 handler
app.use(function(req, res, next) {
    next(createError(404));
});

// Error handler
app.use(function(err, req, res, next) {
    res.locals.message = err.message;
    res.locals.error = req.app.get('env') === 'development' ? err : {};

    res.status(err.status || 500);
    res.render('error');
});

module.exports = app;
