const express = require('express');
const db = require('../db');
const authMiddleware = require('../middleware/auth');
const router = express.Router();

router.use(authMiddleware);

// Get categories (system default + user specific)
router.get('/', (req, res) => {
    const userId = req.user.id;
    db.all(`SELECT * FROM categories WHERE user_id = 0 OR user_id = ?`, [userId], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(rows);
    });
});

// Create new category
router.post('/', (req, res) => {
    const { name } = req.body;
    const userId = req.user.id;
    if (!name) return res.status(400).json({ error: 'Category name required' });

    db.run(`INSERT INTO categories (name, user_id) VALUES (?, ?)`, [name, userId], function(err) {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.status(201).json({ id: this.lastID, name, user_id: userId });
    });
});

module.exports = router;
