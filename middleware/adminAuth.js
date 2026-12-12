
const ADMIN_IDLE_TIMEOUT = 30 * 60 * 1000; // 30 minutes
const ADMIN_MAX_SESSION_AGE = 8 * 60 * 60 * 1000; // 8 hours

async function requireAdmin(req, res, next) {
    try {
        if (!req.session || !req.session.admin) {
            return res.redirect('/admin/login');
        }

        const now = Date.now();
        const admin = req.session.admin;

        // Check the admin session's maximum lifetime.
        if (
            !admin.loginAt ||
            now - admin.loginAt > ADMIN_MAX_SESSION_AGE
        ) {
            return destroyAdminSession(req, res, next);
        }

        // Check inactivity timeout.
        if (
            !admin.lastActivityAt ||
            now - admin.lastActivityAt > ADMIN_IDLE_TIMEOUT
        ) {
            return destroyAdminSession(req, res, next);
        }

        // Revalidate the admin account against the database.
        const db = req.app.locals.db;

        const [admins] = await db.execute(
            `SELECT id, username, is_active
             FROM admins
             WHERE id = ?
             LIMIT 1`,
            [admin.id]
        );

        if (
            admins.length === 0 ||
            Number(admins[0].is_active) !== 1
        ) {
            return destroyAdminSession(req, res, next);
        }

        // Keep the displayed username synchronized with the database.
        req.session.admin.username = admins[0].username;

        // Update the last activity timestamp.
        req.session.admin.lastActivityAt = now;

        next();

    } catch (error) {
        next(error);
    }
}

function destroyAdminSession(req, res, next) {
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
}

module.exports = requireAdmin;
