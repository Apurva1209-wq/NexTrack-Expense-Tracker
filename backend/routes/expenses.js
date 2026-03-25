const express = require('express');
const db = require('../db');
const authMiddleware = require('../middleware/auth');
const router = express.Router();

router.use(authMiddleware);

// Get all expenses with optional filtering
router.get('/', (req, res) => {
    const userId = req.user.id;
    let query = `
        SELECT e.*, c.name as category_name 
        FROM expenses e
        LEFT JOIN categories c ON e.category_id = c.id
        WHERE e.user_id = ?
    `;
    const params = [userId];

    if (req.query.categoryId) {
        query += ` AND e.category_id = ?`;
        params.push(req.query.categoryId);
    }
    if (req.query.date) {
        query += ` AND e.date = ?`;
        params.push(req.query.date);
    }
    if (req.query.month) {
        // Expected format YYYY-MM
        query += ` AND e.date LIKE ?`;
        params.push(`${req.query.month}-%`);
    }

    query += ` ORDER BY e.date DESC`;

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: 'Database error', details: err.message });
        res.json(rows);
    });
});

// Get category summary (optional month filter)
router.get('/summary/monthly', (req, res) => {
    const userId = req.user.id;
    const { month } = req.query; // e.g. 'YYYY-MM'

    let query = `
        SELECT c.name as category, SUM(e.amount) as total
        FROM expenses e
        LEFT JOIN categories c ON e.category_id = c.id
        WHERE e.user_id = ?
    `;
    const params = [userId];

    if (month) {
        query += ` AND e.date LIKE ?`;
        params.push(`${month}-%`);
    }

    query += ` GROUP BY c.id`;
    
    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: 'Database error', details: err.message });
        res.json(rows);
    });
});

// Get all months summary (month-to-month comparison)
router.get('/summary/all-months', (req, res) => {
    const userId = req.user.id;
    const query = `
        SELECT substr(date, 1, 7) as month, SUM(amount) as total
        FROM expenses
        WHERE user_id = ?
        GROUP BY substr(date, 1, 7)
        ORDER BY month ASC
    `;
    
    db.all(query, [userId], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Database error', details: err.message });
        res.json(rows);
    });
});

// Create new expense
router.post('/', (req, res) => {
    const userId = req.user.id;
    const { title, amount, date, notes, category_id } = req.body;

    if (!title || !amount || !date || !category_id) {
        return res.status(400).json({ error: 'Missing required fields' });
    }
    if (parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'Amount must be greater than 0' });
    }

    db.run(
        `INSERT INTO expenses (title, amount, date, notes, category_id, user_id) VALUES (?, ?, ?, ?, ?, ?)`,
        [title, amount, date, notes, category_id, userId],
        function(err) {
            if (err) return res.status(500).json({ error: 'Database error', details: err.message });
            res.status(201).json({ id: this.lastID, title, amount, date, notes, category_id, user_id: userId });
        }
    );
});

// Update expense
router.put('/:id', (req, res) => {
    const userId = req.user.id;
    const expenseId = req.params.id;
    const { title, amount, date, notes, category_id } = req.body;

    if (!title || !amount || !date || !category_id) {
        return res.status(400).json({ error: 'Missing required fields' });
    }
    if (parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'Amount must be greater than 0' });
    }

    db.run(
        `UPDATE expenses SET title = ?, amount = ?, date = ?, notes = ?, category_id = ? WHERE id = ? AND user_id = ?`,
        [title, amount, date, notes, category_id, expenseId, userId],
        function(err) {
            if (err) return res.status(500).json({ error: 'Database error', details: err.message });
            if (this.changes === 0) return res.status(404).json({ error: 'Expense not found or unauthorized' });
            res.json({ message: 'Expense updated successfully' });
        }
    );
});

// Delete expense
router.delete('/:id', (req, res) => {
    const userId = req.user.id;
    const expenseId = req.params.id;

    db.run(`DELETE FROM expenses WHERE id = ? AND user_id = ?`, [expenseId, userId], function(err) {
        if (err) return res.status(500).json({ error: 'Database error', details: err.message });
        if (this.changes === 0) return res.status(404).json({ error: 'Expense not found or unauthorized' });
        res.json({ message: 'Expense deleted successfully' });
    });
});

module.exports = router;
