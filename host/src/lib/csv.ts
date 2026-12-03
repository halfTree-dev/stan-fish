// csv.ts

// csv 字段转义
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

// 将 string[][] 内层使用 , 拼接，外层使用 \r\n 拼接
export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => row.map(csvField).join(',')).join('\r\n')
}

export const CSV_BOM = '\ufeff'
