const express = require('express');
const crypto = require('crypto');

const router = express.Router();

function getSessionTokenHash(req) {
    return crypto
        .createHash('sha256')
        .update(req.sessionID)
        .digest('hex');
}

// Display cart page
router.get('/', (req, res) => {
    res.render('cart', {
        title: 'Shopping Cart'
    });
});

// Get current guest cart
router.get('/api', async (req, res, next) => {
    try {
        const db = req.app.locals.db;

        if (!req.session.cartId) {
            return res.json({ items: [] });
        }

        const [items] = await db.execute(
            `SELECT
                ci.id,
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
            [req.session.cartId, getSessionTokenHash(req)]
        );

        res.json({
            items: items.map(item => ({
                id: item.variant_id,
                variantId: item.variant_id,
                name: item.name,
                size: Number(item.size_ft),
                price: Number(item.price),
                quantity: item.quantity
            }))
        });

    } catch (error) {
        next(error);
    }
});

// Add item to cart
router.post('/api/items', async (req, res, next) => {
    let connection;

    try {
        const db = req.app.locals.db;
        const variantId = Number(req.body.variantId);
        const quantity = Number(req.body.quantity || 1);

        if (
            !Number.isSafeInteger(variantId) ||
            variantId <= 0 ||
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            quantity > 10
        ) {
            return res.status(400).json({
                message: 'Invalid product or quantity.'
            });
        }

        connection = await db.getConnection();

        await connection.beginTransaction();

        const [variants] = await connection.execute(
            `SELECT pv.id
             FROM product_variants pv
             JOIN products p ON p.id = pv.product_id
             WHERE pv.id = ?
             AND pv.is_active = TRUE
             AND p.is_active = TRUE
             LIMIT 1`,
            [variantId]
        );

        if (variants.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: 'Product variant not found.'
            });
        }

        const sessionTokenHash = getSessionTokenHash(req);
        let cartId = req.session.cartId;

        if (cartId) {
            const [carts] = await connection.execute(
                `SELECT id FROM carts
                 WHERE id = ?
                 AND session_token_hash = ?
                 AND expires_at > NOW()
                 LIMIT 1`,
                [cartId, sessionTokenHash]
            );

            if (carts.length === 0) {
                cartId = null;
            }
        }

        if (!cartId) {
            const [carts] = await connection.execute(
                `SELECT id FROM carts
                 WHERE session_token_hash = ?
                 AND expires_at > NOW()
                 LIMIT 1`,
                [sessionTokenHash]
            );

            if (carts.length > 0) {
                cartId = carts[0].id;
            }
        }

        if (!cartId) {
            const [result] = await connection.execute(
                `INSERT INTO carts
                    (session_token_hash, expires_at)
                 VALUES
                    (?, DATE_ADD(NOW(), INTERVAL 7 DAY))`,
                [sessionTokenHash]
            );

            cartId = result.insertId;
        }

        // Prevent total quantity exceeding 10
        const [existingItems] = await connection.execute(
            `SELECT quantity FROM cart_items
             WHERE cart_id = ? AND variant_id = ?
             FOR UPDATE`,
            [cartId, variantId]
        );

        const currentQuantity = existingItems.length
            ? existingItems[0].quantity
            : 0;

        if (currentQuantity + quantity > 10) {
            await connection.rollback();

            return res.status(400).json({
                message: 'Maximum quantity for this size is 10.'
            });
        }

        await connection.execute(
            `INSERT INTO cart_items
                (cart_id, variant_id, quantity)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE
                quantity = quantity + VALUES(quantity)`,
            [cartId, variantId, quantity]
        );

        await connection.commit();

        req.session.cartId = cartId;

        req.session.save(error => {
            if (error) return next(error);

            res.json({
                message: 'Item added to cart successfully.'
            });
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }

        next(error);

    } finally {
        if (connection) connection.release();
    }
});

// Update item quantity
router.patch('/api/items/:variantId', async (req, res, next) => {
    let connection;

    try {
        const variantId = Number(req.params.variantId);
        const quantity = Number(req.body.quantity);

        if (
            !Number.isSafeInteger(variantId) ||
            variantId <= 0 ||
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            quantity > 10
        ) {
            return res.status(400).json({
                message: 'Invalid quantity or product.'
            });
        }

        if (!req.session.cartId) {
            return res.status(404).json({
                message: 'Cart not found.'
            });
        }

        connection = await req.app.locals.db.getConnection();
        await connection.beginTransaction();

        const [carts] = await connection.execute(
            `SELECT id FROM carts
             WHERE id = ?
             AND session_token_hash = ?
             AND expires_at > NOW()
             LIMIT 1
             FOR UPDATE`,
            [req.session.cartId, getSessionTokenHash(req)]
        );

        if (carts.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: 'Cart not found.'
            });
        }

        const [result] = await connection.execute(
            `UPDATE cart_items
             SET quantity = ?
             WHERE cart_id = ?
             AND variant_id = ?`,
            [quantity, req.session.cartId, variantId]
        );

        if (result.affectedRows === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: 'Cart item not found.'
            });
        }

        await connection.commit();

        res.json({
            message: 'Cart quantity updated.'
        });

    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }

        next(error);

    } finally {
        if (connection) connection.release();
    }
});

// Remove item from cart
router.delete('/api/items/:variantId', async (req, res, next) => {
    try {
        const variantId = Number(req.params.variantId);

        if (!Number.isSafeInteger(variantId) || variantId <= 0) {
            return res.status(400).json({
                message: 'Invalid product.'
            });
        }

        if (!req.session.cartId) {
            return res.status(404).json({
                message: 'Cart not found.'
            });
        }

        const db = req.app.locals.db;

        const [result] = await db.execute(
            `DELETE ci FROM cart_items ci
             JOIN carts c ON c.id = ci.cart_id
             WHERE c.id = ?
             AND c.session_token_hash = ?
             AND c.expires_at > NOW()
             AND ci.variant_id = ?`,
            [
                req.session.cartId,
                getSessionTokenHash(req),
                variantId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: 'Cart item not found.'
            });
        }

        res.json({
            message: 'Item removed from cart.'
        });

    } catch (error) {
        next(error);
    }
});

module.exports = router;