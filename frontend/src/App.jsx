// frontend/src/App.jsx
import { useState } from 'react'
import { BrowserRouter, Link } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import * as api from './api.js'
import Login from './pages/Login.jsx'
import Customer from './pages/Customer.jsx'
import Sales from './pages/Sales.jsx'
import Workshop from './pages/Workshop.jsx'
import Inventory from './pages/Inventory.jsx'
import Finance from './pages/Finance.jsx'
import Admin from './pages/Admin.jsx'

// The role from the database decides which dashboard loads
const pages = {
  Customer, 'Sales Consultant': Sales, 'Workshop Manager': Workshop,
  'Inventory Manager': Inventory, 'Finance Officer': Finance, Administrator: Admin,
}

export default function App() {
  const [user, setUser] = useState(api.getSession())
  // save(user) keeps the session in sync; save(null) logs out (also clears the token)
  const save = u => {
    if (u) localStorage.setItem('user', JSON.stringify(u))
    else api.logout()
    setUser(u)
  }

  if (!user) return <Login onLogin={save} />
  const Page = pages[user.role]

  return (
    <ChakraProvider value={defaultSystem}>
      <BrowserRouter>
        <div className="nav">
          <Link to="/" className="brand"><b>Showroom</b></Link>
          <span>{user.name} ({user.role}) <button onClick={() => save(null)}>Logout</button></span>
        </div>
        <div className="wrap">
          {Page ? <Page user={user} onUserUpdate={save} /> : <p>No dashboard is defined for the role "{user.role}".</p>}
        </div>
      </BrowserRouter>
    </ChakraProvider>
  )
}