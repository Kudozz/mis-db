// frontend\src\pages\Login.jsx
import { useState } from 'react'
import { Card, Form } from '../components.jsx'
import * as api from '../api.js'

export default function Login({ onLogin }) {
  const [signup, setSignup] = useState(false)
  const [err, setErr] = useState('')
    const go = v => {
    setErr('')
    const p = signup
      ? api.signup(v.name, v.email, v.password, v.cnic, v.phone)
      : api.login(v.email, v.password)
    p.then(onLogin).catch(e => setErr(api.errMsg(e)))
  }
  const fields = [{ name: 'email', type: 'email' }, { name: 'password', type: 'password' }]
  return (
    <div className="login">
      <Card className="loginSignupCard" style={{ backgroundColor: '#1e293b', color: '#ffffff' }} title={signup ? 'Sign up' : 'Log in'}>
               <Form key={signup}
          fields={signup ? [{ name: 'name' }, ...fields, { name: 'cnic' }, { name: 'phone' }] : fields}
          onSubmit={go} label={signup ? 'sign up' : 'log in'} />
        <p className="low">{err}</p>
        <button onClick={e => { e.preventDefault(); setErr(''); setSignup(!signup) }}>{signup ? 'log in' : 'sign up'}</button>
        {/* <a href="#" onClick={e => { e.preventDefault(); setErr(''); setSignup(!signup) }}>
          {signup ? 'log in' : 'sign up'}
        </a> */}
      </Card>
    </div>
  )
}
