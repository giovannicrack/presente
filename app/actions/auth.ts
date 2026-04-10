'use server'

import { redirect } from 'next/navigation'
import bcrypt from 'bcryptjs'
import { prisma } from '@/app/lib/db'
import { createSession, deleteSession } from '@/app/lib/session'

export type LoginState = {
  error?: string
} | undefined

export async function login(
  _state: LoginState,
  formData: FormData
): Promise<LoginState> {
  const username = formData.get('username') as string
  const password = formData.get('password') as string

  if (!username || !password) {
    return { error: 'Por favor ingrese usuario y contraseña.' }
  }

  const user = await prisma.user.findUnique({
    where: { username },
  })

  if (!user || !user.active) {
    return { error: 'Usuario o contraseña incorrectos.' }
  }

  const passwordMatch = await bcrypt.compare(password, user.password)
  if (!passwordMatch) {
    return { error: 'Usuario o contraseña incorrectos.' }
  }

  await createSession({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
  })

  if (user.role === 'gerente') {
    redirect('/gerente')
  } else {
    redirect('/operario')
  }
}

export async function logout(): Promise<void> {
  await deleteSession()
  redirect('/login')
}
