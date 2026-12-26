import type { FastifyBaseLogger } from 'fastify'
import { describe, expect, test } from 'vitest'
import type { AuditEvent } from './audit.js'
import { auditKeyProblem, logAuditSink } from './audit.js'

describe('auditKeyProblem', () => {
  // A record's token is guessed in one try -- k1:42 -- so what keeps the
  // trail from naming it is the key alone; and the sentence, which goes to
  // the console, holds no part of it. In bytes, as the hash reads it.
  test('refuses a key of fewer than 32 bytes, and says nothing of it', () => {
    const short = 'hunter2-hunter2-hunter2-hunter2'
    expect(short).toHaveLength(31)
    expect(auditKeyProblem(short)).toMatch(/^FORMANCY_DATA_AUDIT_KEY names a key of fewer than 32 bytes/)
    expect(auditKeyProblem(short)).not.toContain('hunter2')
    expect(auditKeyProblem(`${short}3`)).toBeUndefined()
    expect(auditKeyProblem('ü'.repeat(16))).toBeUndefined()
  })
})

describe('logAuditSink', () => {
  // The default trail is a structured log line an operator's collector can
  // pick out by its message and field, one per event, carrying the event as
  // is -- for both planes alike, so the collector tells them apart by
  // `audit.plane` and by nothing the sink adds or drops (0033).
  test('writes each event as one structured info line, on either plane', async () => {
    const lines: Array<{ fields: unknown; message: unknown }> = []
    const log = { info: (fields: unknown, message: unknown) => lines.push({ fields, message }) } as unknown as FastifyBaseLogger
    const runtime: AuditEvent = {
      at: 't',
      plane: 'runtime',
      actor: 'a',
      operation: 'read',
      form: 'f',
      formVersion: 1,
      status: 200,
      outcome: 'ok',
      record: null,
      rows: null,
      moved: null,
    }
    const admin: AuditEvent = {
      at: 't',
      plane: 'admin',
      actor: 'a',
      operation: 'publish',
      connection: 'erp',
      form: 'f',
      formVersion: 2,
      expectedBase: 1,
      restoredFrom: null,
      draft: null,
      object: null,
      status: 201,
      outcome: 'ok',
    }
    await logAuditSink(log)(runtime)
    await logAuditSink(log)(admin)
    expect(lines).toEqual([
      { fields: { audit: runtime }, message: 'audit' },
      { fields: { audit: admin }, message: 'audit' },
    ])
  })
})
