
const express = require('express');
const router = express.Router();

// Product details page
router.get('/', async (req, res, next) => {
    try {
        const db = req.app.locals.db;

        // Fetch the fireplace
        const [products] = await db.execute(
            'SELECT * FROM products WHERE slug = ? AND is_active = TRUE LIMIT 1',
            ['premium-3-sided-electric-fireplace']
        );

        if (products.length === 0) {
            return res.status(404).render('error', {
                message: 'Product not found',
                error: {}
            });
        }

        // Fetch available sizes and prices
        const [variants] = await db.execute(
            `SELECT id, size_ft, price, stock_quantity
             FROM product_variants
             WHERE product_id = ? AND is_active = TRUE
             ORDER BY size_ft ASC`,
            [products[0].id]
        );

        res.render('product', {
            title: 'Our Premium Fireplace',
            product: products[0],
            variants
        });

    } catch (error) {
        next(error);
    }
});

module.exports = router;
