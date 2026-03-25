const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database module:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        
        // Create matching tables
        db.serialize(() => {
            db.run(`CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL
            )`);

            db.run(`CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                user_id INTEGER,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )`);

            db.run(`CREATE TABLE IF NOT EXISTS expenses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                amount REAL NOT NULL,
                date TEXT NOT NULL,
                notes TEXT,
                category_id INTEGER,
                user_id INTEGER,
                FOREIGN KEY(category_id) REFERENCES categories(id),
                FOREIGN KEY(user_id) REFERENCES users(id)
            )`);
            
            // Insert default categories if not exists for user 0 (System)
            db.run(`INSERT OR IGNORE INTO users (id, username, password) VALUES (0, 'system', 'system')`);
            db.run(`INSERT OR IGNORE INTO categories (id, name, user_id) VALUES 
                (1, 'Food', 0), (2, 'Travel', 0), (3, 'Bills', 0), (4, 'Shopping', 0)`);
        });
    }
});

module.exports = db;
