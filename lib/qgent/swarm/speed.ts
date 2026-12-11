// Qgent's mobile report → findings of the Speed agent (rules in code, never a model). Pure.
import { speedIssues, type LabSpeed } from '../../mobile-speed.ts'
import type { SwarmFinding } from './model.ts'

export function speedFindings(lab: LabSpeed): SwarmFinding[] {
  return speedIssues(lab).map((i) => ({
    id: `s-${i.metric}`,
    agent: 'speed',
    layer: null,
    severity: i.severity,
    title: i.title,
    why: i.why,
    before: '',
    after: '',
    source: 'check' as const,
  }))
}
