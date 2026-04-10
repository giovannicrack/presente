import { redirect } from 'next/navigation'
import { getSession } from '@/app/lib/session'

export default async function RootPage() {
  const session = await getSession()

  if (!session) {
    redirect('/login')
  }

  if (session.role === 'gerente') {
    redirect('/gerente')
  }

  redirect('/operario')
}
