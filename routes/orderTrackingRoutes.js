
const express = require('express');

const router = express.Router();

// Display order tracking page
router.get('/track-order', (req, res) => {
    res.render('track-order', {
        title: 'Track Your Order'
    });
});

// Verify order number and customer phone
router.post('/track-order/api', async (req, res, next) => {
    try {
        const db = req.app.locals.db;

        const { orderNumber, phone } = req.body;

        if (
            typeof orderNumber !== 'string' ||
            !/^FL-\d{8}-[A-F0-9]{12}$/i.test(orderNumber.trim())
        ) {
            return res.status(400).json({
                message: 'Please enter a valid order number.'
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

        const [orders] = await db.execute(
            `SELECT
                order_number,
                customer_phone,
                order_status,
                payment_status,
                payment_method,
                subtotal,
                delivery_fee,
                total_amount,
                created_at
             FROM orders
             WHERE order_number = ?
             AND customer_phone = ?
             LIMIT 1`,
            [
                orderNumber.trim().toUpperCase(),
                phone.trim()
            ]
        );

        if (orders.length === 0) {
            return res.status(404).json({
                message: 'We could not find an order matching those details. Please check your order number and phone number.'
            });
        }

        const order = orders[0];

        return res.json({
            order: {
                orderNumber: order.order_number,
                orderStatus: order.order_status,
                paymentStatus: order.payment_status,
                paymentMethod: order.payment_method,
                subtotal: Number(order.subtotal),
                deliveryFee: Number(order.delivery_fee),
                totalAmount: Number(order.total_amount),
                createdAt: order.created_at
            }
        });

    } catch (error) {
        next(error);
    }
});

module.exports = router;
