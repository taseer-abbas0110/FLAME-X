
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');

const router = express.Router();

const requireAdmin = require('../middleware/adminAuth');

// Limit repeated admin login attempts.
const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        error: 'Too many login attempts. Please try again after 15 minutes.'
    }
});

// Admin login page
router.get('/login', (req, res) => {
    if (req.session.admin) {
        return res.redirect('/admin/dashboard');
    }

    res.render('admin-login', {
        title: 'Admin Login',
        error: null
    });
});

// Process admin login
router.post('/login', adminLoginLimiter, async (req, res, next) => {
    try {
        const db = req.app.locals.db;

        const { username, password } = req.body;

        if (
            typeof username !== 'string' ||
            typeof password !== 'string' ||
            username.trim().length === 0 ||
            password.length === 0 ||
            username.length > 255 ||
            password.length > 72
        ) {
            return res.status(400).render('admin-login', {
                title: 'Admin Login',
                error: 'Please enter valid login details.'
            });
        }

        const identity = username.trim();

        const [admins] = await db.execute(
            `SELECT
                id,
                username,
                email,
                password_hash
             FROM admins
             WHERE (username = ? OR email = ?)
             AND is_active = TRUE
             LIMIT 1`,
            [identity, identity.toLowerCase()]
        );

        if (admins.length === 0) {
            return res.status(401).render('admin-login', {
                title: 'Admin Login',
                error: 'Invalid username/email or password.'
            });
        }

        const admin = admins[0];

        const passwordMatches = await bcrypt.compare(
            password,
            admin.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).render('admin-login', {
                title: 'Admin Login',
                error: 'Invalid username/email or password.'
            });
        }

        // Regenerate session to prevent session fixation.
        req.session.regenerate(error => {
            if (error) {
                return next(error);
            }

            const now = Date.now();

            req.session.admin = {
                id: admin.id,
                username: admin.username,
                loginAt: now,
                lastActivityAt: now
            };

            req.session.save(error => {
                if (error) {
                    return next(error);
                }

                res.redirect('/admin/dashboard');
            });
        });

    } catch (error) {
        next(error);
    }
});

// Protected admin dashboard
router.get('/dashboard', requireAdmin, (req, res) => {
    res.render('admin-dashboard', {
        title: 'Admin Dashboard',
        admin: req.session.admin
    });
});

// Admin logout
router.post('/logout', requireAdmin, (req, res, next) => {
    req.session.destroy(error => {
        if (error) {
            return next(error);
        }

        res.clearCookie('flamelux.sid', {
            path: '/',
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax'
        });

        res.redirect('/admin/login');
    });
});

module.exports = router;
