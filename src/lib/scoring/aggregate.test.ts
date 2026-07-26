import { describe, expect, it } from 'vitest'
import type { CheckResult } from '../checks/types'
import { check } from '../checks/types'
import { scoreAsset, scoreCategory } from './aggregate'
import { gradeFor } from './grades'

function mk(id: string, status: CheckResult['status'], weight = 1, critical = false): CheckResult {
  return check(id, id, 'oracle', weight, status, `${id} ${status}`, [], critical)
}

describe('scoreCategory', () => {
  it('maps statuses to points with weights', () => {
    // weights 2+2: pass(1.0)*2 + fail(0)*2 = 2/4 = 50
    const s = scoreCategory('oracle', [mk('a', 'pass', 2), mk('b', 'fail', 2)])
    expect(s.score).toBe(50)
  })

  it('excludes skipped checks from numerator and denominator', () => {
    const s = scoreCategory('oracle', [mk('a', 'pass', 2), mk('b', 'skipped', 100)])
    expect(s.score).toBe(100)
  })

  it('returns null when all checks are skipped', () => {
    const s = scoreCategory('oracle', [mk('a', 'skipped', 2)])
    expect(s.score).toBeNull()
  })

  it('scores warn=0.5 and unknown=0.25', () => {
    const s = scoreCategory('oracle', [mk('a', 'warn', 1), mk('b', 'unknown', 1)])
    expect(s.score).toBe(Math.round(((0.5 + 0.25) / 2) * 100))
  })
})

describe('scoreAsset critical caps', () => {
  it('caps at 25 with one critical flag', () => {
    const checks = [
      mk('good1', 'pass', 3),
      mk('good2', 'pass', 3),
      mk('bad', 'fail', 1, true),
    ]
    const r = scoreAsset(checks)
    expect(r.rawScore).toBeGreaterThan(25)
    expect(r.overall).toBe(25)
    expect(r.grade).toBe('D')
    expect(r.criticalFlags).toHaveLength(1)
  })

  it('caps at 10 with two critical flags', () => {
    const checks = [
      mk('good1', 'pass', 10),
      mk('bad1', 'fail', 1, true),
      mk('bad2', 'fail', 1, true),
    ]
    const r = scoreAsset(checks)
    expect(r.overall).toBe(10)
    expect(r.grade).toBe('F')
  })

  it('a critical-capable check that passes raises no flag', () => {
    const r = scoreAsset([mk('a', 'pass', 1, true)])
    expect(r.criticalFlags).toHaveLength(0)
    expect(r.overall).toBe(100)
  })

  it('keeps overall below cap when raw score is already lower', () => {
    const r = scoreAsset([mk('bad', 'fail', 1, true), mk('bad2', 'fail', 1)])
    expect(r.rawScore).toBe(0)
    expect(r.overall).toBe(0)
  })
})

describe('gradeFor', () => {
  it('maps bands', () => {
    expect(gradeFor(95)).toBe('A')
    expect(gradeFor(90)).toBe('A')
    expect(gradeFor(75)).toBe('B')
    expect(gradeFor(60)).toBe('C')
    expect(gradeFor(59)).toBe('D')
    expect(gradeFor(25)).toBe('D')
    expect(gradeFor(24)).toBe('F')
  })
})
