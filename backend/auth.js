// backend\auth.js
// Only password hashing + login/signup routes. YOU write db.js:
//   findUserByEmail(email) -> { id, name, role, passwordHash } | undefined
//   insertUser({ name, email, passwordHash, role })
// npm i express bcrypt
import express from 'express'
import bcrypt from 'bcrypt'
import { findUserByEmail, insertUser } from './db.js'

export const hashPassword = p => bcrypt.hash(p, 10)   // reuse when an admin adds a user

const router = express.Router()

router.post('/signup', async (req, res) => {
  const { name, email, password } = req.body
  await insertUser({ name, email, passwordHash: await hashPassword(password), role: 'Customer' })
  res.json({ ok: true })
})

router.post('/login', async (req, res) => {
  const u = await findUserByEmail(req.body.email)
  if (!u || !(await bcrypt.compare(req.body.password, u.passwordHash)))
    return res.status(401).json({ error: 'Wrong email or password' })
  res.json({ id: u.id, name: u.name, role: u.role })   // never send the hash back
})

export default router
