export type Grade = 'A' | 'B' | 'C' | 'D' | 'F'

export function gradeFor(score: number): Grade {
  if (score >= 90) return 'A'
  if (score >= 75) return 'B'
  if (score >= 60) return 'C'
  if (score >= 25) return 'D'
  return 'F'
}
