import * as XLSX from 'xlsx'

type AttendanceRow = {
  Nombre: string
  Usuario: string
  Fecha: string
  Entrada: string
  Salida: string
  Estado: string
}

export function generateExcel(rows: AttendanceRow[]): Buffer {
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Asistencias')

  const colWidths = [
    { wch: 25 },
    { wch: 15 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
  ]
  worksheet['!cols'] = colWidths

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
  return buffer
}

export function formatStatus(status: string): string {
  const map: Record<string, string> = {
    on_time: 'A tiempo',
    late: 'Tarde',
    absent: 'Ausente',
    pending: 'Pendiente',
  }
  return map[status] ?? status
}

export function formatDateTime(dt: Date | null): string {
  if (!dt) return '-'
  return new Date(dt).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })
}
