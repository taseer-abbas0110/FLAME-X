
const express = require('express');
const router = express.Router();

const requireAdmin = require('../middleware/adminAuth');

// Fetch and organize orders
async function fetchOrders(db, history = false) {
    const statusCondition = history
        ? `o.order_status IN ('delivered', 'cancelled', 'returned')`
        : `o.order_status NOT IN ('delivered', 'cancelled', 'returned')`;

    const [rows] = await db.execute(
        `SELECT
            o.id,
            o.order_number,
            o.customer_name,
            o.customer_email,
            o.customer_phone,
            o.province,
            o.city,
            o.delivery_address,
            o.payment_method,
            o.payment_status,
            o.order_status,
            o.supplier_status,
            o.subtotal,
            o.delivery_fee,
            o.deposit_amount,
            o.total_amount,
            o.created_at,
            oi.id AS item_id,
            oi.product_name,
            oi.size_ft,
            oi.unit_price,
            oi.quantity,
            oi.line_total
         FROM orders o
         LEFT JOIN order_items oi ON oi.order_id = o.id
         WHERE ${statusCondition}
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT 100`
    );

    const ordersMap = new Map();

    for (const row of rows) {
        if (!ordersMap.has(row.id)) {
            ordersMap.set(row.id, {
                id: row.id,
                orderNumber: row.order_number,
                customerName: row.customer_name,
                customerEmail: row.customer_email,
                customerPhone: row.customer_phone,
                province: row.province,
                city: row.city,
                deliveryAddress: row.delivery_address,
                paymentMethod: row.payment_method,
                paymentStatus: row.payment_status,
                orderStatus: row.order_status,
                supplierStatus: row.supplier_status,
                subtotal: Number(row.subtotal),
                deliveryFee: Number(row.delivery_fee),
                depositAmount: Number(row.deposit_amount),
                totalAmount: Number(row.total_amount),
                createdAt: row.created_at,
                items: []
            });
        }

        const order = ordersMap.get(row.id);

        if (row.item_id !== null) {
            order.items.push({
                productName: row.product_name,
                size: Number(row.size_ft),
                unitPrice: Number(row.unit_price),
                quantity: row.quantity,
                lineTotal: Number(row.line_total)
            });
        }
    }

    return Array.from(ordersMap.values());
}

// Display active orders
router.get('/', requireAdmin, async (req, res, next) => {
    try {
        const db = req.app.locals.db;

        const [statsRows] = await db.execute(
            `SELECT
                COUNT(*) AS totalOrders,
                COALESCE(SUM(
                    order_status IN (
                        'confirmed',
                        'processing',
                        'delivered'
                    )
                ), 0) AS acceptedOrders,
                COALESCE(SUM(
                    order_status = 'cancelled'
                ), 0) AS rejectedOrders
             FROM orders`
        );

        const orderStats = {
            total: Number(statsRows[0].totalOrders),
            accepted: Number(statsRows[0].acceptedOrders),
            rejected: Number(statsRows[0].rejectedOrders)
        };

        const orders = await fetchOrders(db);

        res.render('admin-orders', {
            title: 'Manage Orders',
            admin: req.session.admin,
            orders,
            orderStats,
            supplierMessage: req.query.supplier || null,
            orderMessage: req.query.order || null,
            paymentMessage: req.query.payment || null
        });

    } catch (error) {
        next(error);
    }
});

// Display completed and cancelled orders
router.get('/history', requireAdmin, async (req, res, next) => {
    try {
        const db = req.app.locals.db;
        const orders = await fetchOrders(db, true);

        res.render('admin-order-history', {
            title: 'Order History',
            admin: req.session.admin,
            orders
        });

    } catch (error) {
        next(error);
    }
});

// Record supplier availability
router.post(
    '/:orderId/supplier-status',
    requireAdmin,
    async (req, res, next) => {
        let connection;

        try {
            const db = req.app.locals.db;
            const orderId = Number(req.params.orderId);
            const supplierStatus = req.body.supplierStatus;

            if (
                !Number.isSafeInteger(orderId) ||
                orderId <= 0 ||
                !['available', 'unavailable'].includes(supplierStatus)
            ) {
                return res.status(400).send('Invalid supplier status request.');
            }

            connection = await db.getConnection();
            await connection.beginTransaction();

            const [orders] = await connection.execute(
                `SELECT id, order_status
                 FROM orders
                 WHERE id = ?
                 LIMIT 1
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                await connection.rollback();
                return res.status(404).send('Order not found.');
            }

            if (orders[0].order_status !== 'pending') {
                await connection.rollback();

                return res.redirect(
                    '/admin/orders?supplier=order-locked'
                );
            }

            await connection.execute(
                `UPDATE orders
                 SET supplier_status = ?
                 WHERE id = ?`,
                [supplierStatus, orderId]
            );

            await connection.commit();

            res.redirect('/admin/orders?supplier=updated');

        } catch (error) {
            if (connection) {
                await connection.rollback().catch(() => {});
            }

            next(error);

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

// Confirm or reject a customer order
router.post(
    '/:orderId/decision',
    requireAdmin,
    async (req, res, next) => {
        let connection;

        try {
            const db = req.app.locals.db;
            const orderId = Number(req.params.orderId);
            const decision = req.body.decision;

            if (
                !Number.isSafeInteger(orderId) ||
                orderId <= 0 ||
                !['confirm', 'reject'].includes(decision)
            ) {
                return res.status(400).send('Invalid order decision.');
            }

            connection = await db.getConnection();
            await connection.beginTransaction();

            const [orders] = await connection.execute(
                `SELECT id, order_status, supplier_status
                 FROM orders
                 WHERE id = ?
                 LIMIT 1
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                await connection.rollback();
                return res.status(404).send('Order not found.');
            }

            const order = orders[0];

            if (order.order_status !== 'pending') {
                await connection.rollback();

                return res.redirect(
                    '/admin/orders?order=already-processed'
                );
            }

            let newStatus;

            if (decision === 'confirm') {
                if (order.supplier_status !== 'available') {
                    await connection.rollback();

                    return res.redirect(
                        '/admin/orders?order=supplier-not-available'
                    );
                }

                newStatus = 'confirmed';

            } else {
                if (order.supplier_status !== 'unavailable') {
                    await connection.rollback();

                    return res.redirect(
                        '/admin/orders?order=supplier-not-unavailable'
                    );
                }

                newStatus = 'cancelled';
            }

            await connection.execute(
                `UPDATE orders
                 SET order_status = ?
                 WHERE id = ?`,
                [newStatus, orderId]
            );

            await connection.commit();

            res.redirect(
                `/admin/orders?order=${decision === 'confirm' ? 'confirmed' : 'rejected'}`
            );

        } catch (error) {
            if (connection) {
                await connection.rollback().catch(() => {});
            }

            next(error);

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

// Mark a confirmed or processing order as delivered
router.post(
    '/:orderId/delivered',
    requireAdmin,
    async (req, res, next) => {
        let connection;

        try {
            const db = req.app.locals.db;
            const orderId = Number(req.params.orderId);

            if (
                !Number.isSafeInteger(orderId) ||
                orderId <= 0
            ) {
                return res.status(400).send('Invalid order ID.');
            }

            connection = await db.getConnection();
            await connection.beginTransaction();

            const [orders] = await connection.execute(
                `SELECT id, order_status
                 FROM orders
                 WHERE id = ?
                 LIMIT 1
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                await connection.rollback();

                return res.redirect(
                    '/admin/orders?order=not-found'
                );
            }

            const currentStatus = orders[0].order_status;

            if (!['confirmed', 'processing'].includes(currentStatus)) {
                await connection.rollback();

                return res.redirect(
                    '/admin/orders?order=delivery-not-eligible'
                );
            }

            await connection.execute(
                `UPDATE orders
                 SET order_status = 'delivered'
                 WHERE id = ?`,
                [orderId]
            );

            await connection.commit();

            res.redirect('/admin/orders?order=delivered');

        } catch (error) {
            if (connection) {
                await connection.rollback().catch(() => {});
            }

            next(error);

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

// Mark a verified bank transfer as paid
router.post(
    '/:orderId/payment-status',
    requireAdmin,
    async (req, res, next) => {
        let connection;

        try {
            const db = req.app.locals.db;
            const orderId = Number(req.params.orderId);

            if (
                !Number.isSafeInteger(orderId) ||
                orderId <= 0
            ) {
                return res.status(400).send('Invalid order ID.');
            }

            connection = await db.getConnection();
            await connection.beginTransaction();

            const [orders] = await connection.execute(
                `SELECT
                    id,
                    order_status,
                    payment_method,
                    payment_status
                 FROM orders
                 WHERE id = ?
                 LIMIT 1
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                await connection.rollback();

                return res.redirect(
                    '/admin/orders?payment=not-found'
                );
            }

            const order = orders[0];

            const acceptedStatuses = [
                'confirmed',
                'processing',
                'delivered'
            ];

            if (
                !acceptedStatuses.includes(order.order_status) ||
                order.payment_method !== 'bank_transfer' ||
                !['pending', 'deposit_paid'].includes(order.payment_status)
            ) {
                await connection.rollback();

                return res.redirect(
                    '/admin/orders?payment=not-eligible'
                );
            }

            await connection.execute(
                `UPDATE orders
                 SET payment_status = 'paid'
                 WHERE id = ?`,
                [orderId]
            );

            await connection.commit();

            res.redirect('/admin/orders?payment=updated');

        } catch (error) {
            if (connection) {
                await connection.rollback().catch(() => {});
            }

            next(error);

        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);

module.exports = router;
