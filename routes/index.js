const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
    res.send('FlameLux is running!');
});

module.exports = router;