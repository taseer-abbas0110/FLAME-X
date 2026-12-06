const express = require('express');
const router = express.Router();

// Product details page
router.get('/', (req, res) => {
    res.render('product', {
        title: 'Our Premium Fireplace'
    });
});

module.exports = router;