import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { decrypt } from '@/app/lib/session'

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  const sessionCookie = request.cookies.get('session')?.value
  const session = await decrypt(sessionCookie)

  const isGerenteRoute = pathname.startsWith('/gerente')
  const isOperarioRoute = pathname.startsWith('/operario')
  const isLoginRoute = pathname === '/login'

  if (isGerenteRoute) {
    if (!session || session.role !== 'gerente') {
      return NextResponse.redirect(new URL('/login', request.url))
    }
  }

  if (isOperarioRoute) {
    if (!session || session.role !== 'operario') {
      return NextResponse.redirect(new URL('/login', request.url))
    }
  }

  if (isLoginRoute && session) {
    if (session.role === 'gerente') {
      return NextResponse.redirect(new URL('/gerente', request.url))
    }
    if (session.role === 'operario') {
      return NextResponse.redirect(new URL('/operario', request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
