import 'dotenv/config'
import { PrismaClient } from '../app/generated/prisma/client'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'
import bcrypt from 'bcryptjs'
import path from 'path'

const DB_URL = process.env.DATABASE_URL?.replace('file:', '') ?? './prisma/dev.db'
const absoluteDbPath = path.isAbsolute(DB_URL)
  ? DB_URL
  : path.join(process.cwd(), DB_URL)

const adapter = new PrismaBetterSqlite3({ url: absoluteDbPath })
const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('Seeding database...')

  const gerentePassword = await bcrypt.hash('gerente123', 10)
  const operarioPassword = await bcrypt.hash('password123', 10)

  const gerente = await prisma.user.upsert({
    where: { username: 'gerente' },
    update: {},
    create: {
      name: 'Gerente',
      username: 'gerente',
      password: gerentePassword,
      role: 'gerente',
    },
  })
  console.log(`Created gerente: ${gerente.username}`)

  const operarios = [
    { name: 'Juan Pérez', username: 'operario1' },
    { name: 'María García', username: 'operario2' },
    { name: 'Carlos López', username: 'operario3' },
  ]

  for (const op of operarios) {
    const user = await prisma.user.upsert({
      where: { username: op.username },
      update: {},
      create: {
        name: op.name,
        username: op.username,
        password: operarioPassword,
        role: 'operario',
      },
    })
    console.log(`Created operario: ${user.username}`)
  }

  const config = await prisma.config.upsert({
    where: { id: 'main' },
    update: {},
    create: {
      id: 'main',
      entryTime: '09:00',
      exitTime: '18:00',
      lateMinutes: 10,
    },
  })
  console.log(`Config: entry=${config.entryTime}, exit=${config.exitTime}, grace=${config.lateMinutes}min`)

  console.log('\nSeed complete!')
  console.log('\nCredentials:')
  console.log('  gerente / gerente123')
  console.log('  operario1 / password123')
  console.log('  operario2 / password123')
  console.log('  operario3 / password123')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
