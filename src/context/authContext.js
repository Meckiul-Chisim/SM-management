import { createContext } from 'react'

// Default value = accounts not set up: the app works as a local workspace, nobody is signed in.
export const authContext = createContext({
  configured: false,
  loading: false,
  user: null,
  getToken: async () => '',
  signIn: async () => ({ error: 'Accounts are not set up.' }),
  signUp: async () => ({ error: 'Accounts are not set up.' }),
  signInWithProvider: async () => ({ error: 'Accounts are not set up.' }),
  resetPassword: async () => ({ error: 'Accounts are not set up.' }),
  updatePassword: async () => ({ error: 'Accounts are not set up.' }),
  signOut: async () => {},
})
