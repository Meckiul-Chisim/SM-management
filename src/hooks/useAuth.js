import { useContext } from 'react'
import { authContext } from '../context/authContext.js'

export const useAuth = () => useContext(authContext)
