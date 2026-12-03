const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');

const db = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: '',        // XAMPP default is empty; use your password if you set one
  database: 'arkila'
});

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/vehicles', async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM Vehicles WHERE status = 'available'");
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

app.post('/api/register', async (req, res) => {
  const { firstName, lastName, email, username, password } = req.body;
  try {
    const [existing] = await db.query(
      'SELECT user_id FROM Users WHERE username = ? OR email = ?', [username, email]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'Username or email is already used' });
    }
    const hash = await bcrypt.hash(password, 10);
    await db.query(
      `INSERT INTO Users (full_name, username, email, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, 'customer', 1)`,
      [firstName + ' ' + lastName, username, email, hash]);
    res.json({ message: 'Account created' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const [rows] = await db.query('SELECT * FROM Users WHERE username = ?', [username]);
    if (rows.length === 0 || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }
    const u = rows[0];
    res.json({ user_id: u.user_id, full_name: u.full_name, role: u.role });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

app.listen(3000, () => console.log('API running on http://localhost:3000'));