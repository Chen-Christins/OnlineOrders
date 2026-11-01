let counter = 0

export function makeId(prefix = 'id'): string {
  counter += 1
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}${Math.random()
    .toString(36)
    .slice(2, 6)}`
}

export function makeOrderNo(tableNo: string, seq: number): string {
  return `${tableNo}-${String(seq).padStart(4, '0')}`
}
