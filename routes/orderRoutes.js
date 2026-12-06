
const express = require('express');
const router = express.Router();

// Checkout page
router.get('/checkout', (req, res) => {
    res.render('checkout', {
        title: 'Checkout'
    });
});

// Order success page (placeholder for later)
router.get('/success', (req, res) => {
    res.render('order-success', {
        title: 'Order Confirmed'
    });
});

module.exports = router;
