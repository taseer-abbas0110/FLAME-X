
const express = require('express');
const crypto = require('crypto');

const router = express.Router();

function getSessionTokenHash(req) {
    return crypto
        .createHash('sha256')
        .update(req.sessionID)
        .digest('hex');
}

function getIdempotencyHash(req, checkoutKey) {
    return crypto
        .createHash('sha256')
        .update(`${req.sessionID}:${checkoutKey}`)
        .digest('hex');
}

function formatAmount(cents) {
    return (Number(cents) / 100).toFixed(2);
}

function parseAmountToCents(amount) {
    const value = Number(amount);

    if (!Number.isFinite(value) || value < 0) {
        throw new Error('Invalid product price.');
    }

    return Math.round(value * 100);
}

function generateOrderNumber() {
    const date = new Date()
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');

    const random = crypto
        .randomBytes(6)
        .toString('hex')
        .toUpperCase();

    return `FL-${date}-${random}`;
}

function sendExistingOrder(req, res, order) {
    req.session.orderConfirmation = {
        orderNumber: order.order_number,
        paymentMethod: order.payment_method
    };

    req.session.save(error => {
        if (error) {
            console.error('Session save error:', error);

            return res.status(500).json({
                message: 'Your order already exists. Please contact FlameLux and provide this order number: ' + order.order_number
            });
        }

        return res.status(200).json({
            message: 'This order has already been submitted.',
            orderNumber: order.order_number,
            redirect: '/success'
        });
    });
}

// Checkout page
router.get('/checkout', async (req, res, next) => {
    try {
        const db = req.app.locals.db;
        let items = [];

        if (req.session.cartId) {
            const [cartItems] = await db.execute(
                `SELECT
                    ci.variant_id,
                    ci.quantity,
                    p.name,
                    pv.size_ft,
                    pv.price
                 FROM cart_items ci
                 JOIN carts c ON c.id = ci.cart_id
                 JOIN product_variants pv ON pv.id = ci.variant_id
                 JOIN products p ON p.id = pv.product_id
                 WHERE c.id = ?
                 AND c.session_token_hash = ?
                 AND c.expires_at > NOW()
                 AND p.is_active = TRUE
                 AND pv.is_active = TRUE
                 ORDER BY ci.id ASC`,
                [
                    req.session.cartId,
                    getSessionTokenHash(req)
                ]
            );

            items = cartItems.map(item => ({
                variantId: item.variant_id,
                name: item.name,
                size: Number(item.size_ft),
                price: Number(item.price),
                quantity: item.quantity,
                subtotal: Number(item.price) * item.quantity
            }));
        }

        const total = items.reduce(
            (sum, item) => sum + item.subtotal,
            0
        );

        const checkoutKey = crypto.randomBytes(32).toString('hex');

        res.render('checkout', {
            title: 'Checkout',
            items,
            total,
            checkoutKey
        });

    } catch (error) {
        next(error);
    }
});

// Submit order
router.post('/checkout/api', async (req, res, next) => {
    let connection;

    try {
        const db = req.app.locals.db;

        const {
            fullName,
            phone,
            email,
            province,
            city,
            address,
            paymentMethod,
            checkoutKey
        } = req.body;

        // Validate checkout submission key
        if (
            typeof checkoutKey !== 'string' ||
            !/^[a-f0-9]{64}$/.test(checkoutKey)
        ) {
            return res.status(400).json({
                message: 'Invalid checkout request. Please refresh checkout and try again.'
            });
        }

        const idempotencyHash = getIdempotencyHash(
            req,
            checkoutKey
        );

        // Validate customer information
        if (
            typeof fullName !== 'string' ||
            fullName.trim().length < 3 ||
            fullName.trim().length > 100
        ) {
            return res.status(400).json({
                message: 'Please enter a valid full name.'
            });
        }

        if (
            typeof phone !== 'string' ||
            !/^03[0-9]{9}$/.test(phone.trim())
        ) {
            return res.status(400).json({
                message: 'Please enter a valid Pakistani mobile number.'
            });
        }

        if (
            email !== undefined &&
            email !== '' &&
            (
                typeof email !== 'string' ||
                email.length > 254 ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
            )
        ) {
            return res.status(400).json({
                message: 'Please enter a valid email address.'
            });
        }

        const allowedProvinces = [
            'Punjab',
            'Sindh',
            'Khyber Pakhtunkhwa',
            'Balochistan',
            'Islamabad Capital Territory',
            'Gilgit-Baltistan',
            'Azad Jammu and Kashmir'
        ];

        if (
            typeof province !== 'string' ||
            !allowedProvinces.includes(province)
        ) {
            return res.status(400).json({
                message: 'Please select a valid province or territory.'
            });
        }

        if (
            typeof city !== 'string' ||
            city.trim().length < 2 ||
            city.trim().length > 100
        ) {
            return res.status(400).json({
                message: 'Please enter a valid city.'
            });
        }

        if (
            typeof address !== 'string' ||
            address.trim().length < 10 ||
            address.trim().length > 500
        ) {
            return res.status(400).json({
                message: 'Please enter a complete delivery address.'
            });
        }

        // Validate payment method
        if (
            typeof paymentMethod !== 'string' ||
            !['bank_transfer', 'online_card', 'cod']
                .includes(paymentMethod)
        ) {
            return res.status(400).json({
                message: 'Please select a valid payment method.'
            });
        }

        if (paymentMethod === 'cod') {
            return res.status(400).json({
                message: 'Cash on Delivery is not available yet. It requires customer confirmation and an advance deposit.'
            });
        }

        if (!['bank_transfer', 'online_card'].includes(paymentMethod)) {
            return res.status(400).json({
                message: 'This payment method is not available.'
            });
        }

        // Check whether this checkout request already created an order.
        const [existingOrders] = await db.execute(
            `SELECT order_number, payment_method
             FROM orders
             WHERE idempotency_key = ?
             LIMIT 1`,
            [idempotencyHash]
        );

        if (existingOrders.length > 0) {
            return sendExistingOrder(
                req,
                res,
                existingOrders[0]
            );
        }

        if (!req.session.cartId) {
            return res.status(400).json({
                message: 'Your cart is empty.'
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        const sessionTokenHash = getSessionTokenHash(req);

        // Lock and verify the customer's cart
        const [carts] = await connection.execute(
            `SELECT id
             FROM carts
             WHERE id = ?
             AND session_token_hash = ?
             AND expires_at > NOW()
             LIMIT 1
             FOR UPDATE`,
            [
                req.session.cartId,
                sessionTokenHash
            ]
        );

        if (carts.length === 0) {
            await connection.rollback();

            return res.status(400).json({
                message: 'Your cart has expired. Please refresh your cart.'
            });
        }

        // Retrieve current product information and prices
        const [cartItems] = await connection.execute(
            `SELECT
                ci.variant_id,
                ci.quantity,
                p.name,
                p.is_active AS product_active,
                pv.size_ft,
                pv.price,
                pv.is_active AS variant_active
             FROM cart_items ci
             JOIN product_variants pv ON pv.id = ci.variant_id
             JOIN products p ON p.id = pv.product_id
             WHERE ci.cart_id = ?
             ORDER BY ci.id ASC
             FOR UPDATE`,
            [req.session.cartId]
        );

        if (cartItems.length === 0) {
            await connection.rollback();

            return res.status(400).json({
                message: 'Your cart is empty.'
            });
        }

        // Supplier availability is checked separately by the admin.
        for (const item of cartItems) {
            if (
                !item.product_active ||
                !item.variant_active ||
                !Number.isSafeInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 10
            ) {
                await connection.rollback();

                return res.status(400).json({
                    message: 'One or more cart items are no longer available. Please review your cart.'
                });
            }
        }

        // Calculate totals using database prices
        let subtotalCents = 0;

        const orderItems = cartItems.map(item => {
            const unitPriceCents =
                parseAmountToCents(item.price);

            const lineTotalCents =
                unitPriceCents * item.quantity;

            subtotalCents += lineTotalCents;

            return {
                variantId: item.variant_id,
                productName: item.name,
                size: item.size_ft,
                unitPrice: formatAmount(unitPriceCents),
                quantity: item.quantity,
                lineTotal: formatAmount(lineTotalCents)
            };
        });

        if (!Number.isSafeInteger(subtotalCents)) {
            throw new Error('Order total is too large.');
        }

        // Delivery fee and deposit remain zero until configured
        const deliveryFee = '0.00';
        const depositAmount = '0.00';
        const totalAmount = formatAmount(subtotalCents);

        const orderNumber = generateOrderNumber();

        // Save order as pending
        const [orderResult] = await connection.execute(
            `INSERT INTO orders (
                order_number,
                idempotency_key,
                user_id,
                customer_name,
                customer_email,
                customer_phone,
                province,
                city,
                delivery_address,
                payment_method,
                payment_status,
                order_status,
                subtotal,
                delivery_fee,
                deposit_amount,
                total_amount
            )
            VALUES (
                ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?,
                'pending', 'pending', ?, ?, ?, ?
            )`,
            [
                orderNumber,
                idempotencyHash,
                fullName.trim(),
                email ? email.trim() : null,
                phone.trim(),
                province,
                city.trim(),
                address.trim(),
                paymentMethod,
                formatAmount(subtotalCents),
                deliveryFee,
                depositAmount,
                totalAmount
            ]
        );

        const orderId = orderResult.insertId;

        // Save individual order items
        for (const item of orderItems) {
            await connection.execute(
                `INSERT INTO order_items (
                    order_id,
                    variant_id,
                    product_name,
                    size_ft,
                    unit_price,
                    quantity,
                    line_total
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    orderId,
                    item.variantId,
                    item.productName,
                    item.size,
                    item.unitPrice,
                    item.quantity,
                    item.lineTotal
                ]
            );
        }

        // Clear cart only after order and items are saved
        await connection.execute(
            'DELETE FROM cart_items WHERE cart_id = ?',
            [req.session.cartId]
        );

        await connection.commit();

        // Store confirmation details in the customer's session
        req.session.orderConfirmation = {
            orderNumber,
            paymentMethod
        };

        // Remove cart reference from current session
        req.session.cartId = null;

        // Save session before redirecting
        req.session.save(error => {
            if (error) {
                console.error(
                    'Session save error after order:',
                    error
                );

                return res.status(500).json({
                    message: 'Your order was received, but we could not load its confirmation page. Please contact FlameLux and provide this order number: ' + orderNumber
                });
            }

            return res.status(201).json({
                message: 'Your order request has been submitted.',
                orderNumber,
                redirect: '/success'
            });
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }

        // If another identical request inserted the order first,
        // return that existing order instead of creating another.
        if (error.code === 'ER_DUP_ENTRY') {
            try {
                const [existingOrders] = await req.app.locals.db.execute(
                    `SELECT order_number, payment_method
                     FROM orders
                     WHERE idempotency_key = ?
                     LIMIT 1`,
                    [getIdempotencyHash(req, req.body.checkoutKey)]
                );

                if (existingOrders.length > 0) {
                    return sendExistingOrder(
                        req,
                        res,
                        existingOrders[0]
                    );
                }
            } catch (lookupError) {
                return next(lookupError);
            }
        }

        next(error);

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// Order success page
router.get('/success', (req, res) => {
    const confirmation = req.session.orderConfirmation;

    delete req.session.orderConfirmation;

    res.render('order-success', {
        title: 'Order Received',
        orderNumber: confirmation
            ? confirmation.orderNumber
            : null,
        paymentMethod: confirmation
            ? confirmation.paymentMethod
            : null
    });
});

module.exports = router;
