
const crypto = require('crypto');

function adminCsrf(req, res, next) {
    if (!req.session) {
        return res.status(500).send('Session is unavailable.');
    }

    // Generate a unique token for this session.
    if (!req.session.csrfToken) {
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }

    // Make the token available to EJS views.
    res.locals.csrfToken = req.session.csrfToken;

    // Safe HTTP methods do not need CSRF validation.
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];

    if (safeMethods.includes(req.method)) {
        return next();
    }

    // Read the token submitted by the form or request header.
    const submittedToken =
        req.body?._csrf || req.get('X-CSRF-Token');

    if (
        typeof submittedToken !== 'string' ||
        !/^[a-f0-9]{64}$/.test(submittedToken)
    ) {
        return res.status(403).send('Invalid or missing security token.');
    }

    const expectedBuffer = Buffer.from(req.session.csrfToken, 'hex');
    const submittedBuffer = Buffer.from(submittedToken, 'hex');

    if (
        expectedBuffer.length !== submittedBuffer.length ||
        !crypto.timingSafeEqual(expectedBuffer, submittedBuffer)
    ) {
        return res.status(403).send('Invalid or missing security token.');
    }

    next();
}

module.exports = adminCsrf;
