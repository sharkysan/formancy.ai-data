import { Wait } from 'testcontainers'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { UnreadyInspection } from './unready.js'
import { logLines, reportingUnready, startedOnceMore, UnreadyContainerError, unreadyReport } from './unready.js'

/**
 * How a container that never became ready is reported (0082): the frames of
 * a log Docker answers unfollowed, the sentence Docker's state becomes, and
 * the timeout reaching the strategy that waits. Pure, over bytes laid out as
 * Docker's engine API documents its multiplexed stream and over states
 * shaped as `docker inspect` answers them. That a real container killed or
 * removed while it starts is reported so is unready.integration.test.ts's.
 */

/** One frame of Docker's multiplexed log: the stream (1 stdout, 2 stderr), three zero bytes, the length big-endian, the payload. */
function frame(stream: 1 | 2, text: string): Buffer {
  const payload = Buffer.from(text, 'utf8')
  const header = Buffer.alloc(8)
  header.writeUInt8(stream, 0)
  header.writeUInt32BE(payload.length, 4)
  return Buffer.concat([header, payload])
}

const IMAGE = 'mcr.microsoft.com/mssql/server:2025-latest'
const STATE: UnreadyInspection['State'] = {
  Status: 'exited',
  Running: false,
  ExitCode: 137,
  OOMKilled: true,
  Error: '',
  StartedAt: '2026-10-17T10:29:44.1Z',
  FinishedAt: '2026-10-17T10:29:51.9Z',
}

/** As Docker's inspect answers, as much of it as the report reads. */
const inspected = (state: Partial<UnreadyInspection['State']> = {}): UnreadyInspection => ({
  Id: '5f3805f3f3b4c0ffee',
  Config: { Image: IMAGE },
  State: { ...STATE, ...state },
})

describe('logLines', () => {
  // The header is eight bytes the reader must skip: read as text, each line
  // would start with a stream byte and a length, and a payload length taken
  // little-endian would swallow every frame after the first.
  test('reads the payloads of both streams in the order they were written, one line each', () => {
    const log = Buffer.concat([
      frame(1, 'SQL Server 2025 will run as non-root by default.\n'),
      frame(2, 'sqlservr: This program requires a machine with at least 2000 megabytes of memory.\n'),
      frame(1, 'done\n'),
    ])
    expect(logLines(log)).toEqual([
      'SQL Server 2025 will run as non-root by default.',
      'sqlservr: This program requires a machine with at least 2000 megabytes of memory.',
      'done',
    ])
  })

  // Docker frames a write, not a line: a line the server wrote in two
  // writes arrives in two frames, and cut at the frame it would read as two
  // lines, the second without its start.
  test('joins a line written in two frames, and drops the empty lines and the carriage returns', () => {
    const log = Buffer.concat([
      frame(1, '2026-10-17 10:29:50.11 Server      Setup step is copy'),
      frame(1, "ing system data file 'master.mdf'.\r\n\n"),
      frame(1, 'last'),
    ])
    expect(logLines(log)).toEqual(["2026-10-17 10:29:50.11 Server      Setup step is copying system data file 'master.mdf'.", 'last'])
  })

  // A log cut mid-frame -- the container killed while it wrote -- would
  // otherwise read past the buffer or throw where the report is made.
  test('reads what there is of a frame the buffer ends inside', () => {
    const whole = frame(1, 'complete line\n')
    const cut = frame(2, 'cut off here').subarray(0, 8 + 3)
    expect(logLines(Buffer.concat([whole, cut]))).toEqual(['complete line', 'cut'])
  })

  test('reads an empty log as no lines', () => {
    expect(logLines(Buffer.alloc(0))).toEqual([])
  })
})

describe('unreadyReport', () => {
  // The facts that tell an OOM kill from a crash from a stop: which
  // container of which image, whether it ran, how it exited, whether the
  // OOM killer stopped it, and when. A report that said "stopped" and
  // nothing else would leave the next CI occurrence as silent as the last.
  test('says how a stopped container ended, and quotes its last lines', () => {
    expect(unreadyReport(inspected(), ['first', 'last'])).toBe(
      `container 5f3805f3f3b4 of ${IMAGE} had stopped (exited): exit code 137, killed by the OOM killer, started 2026-10-17T10:29:44.1Z and finished 2026-10-17T10:29:51.9Z. Its last 2 log lines:\nfirst\nlast`,
    )
  })

  // Docker's own error is what it says when the runtime, not the process,
  // failed: a reader needs it verbatim. And a kill that was no OOM kill is
  // said to be none, so 137 alone is never read as memory.
  test("names Docker's error, and an exit the OOM killer did not cause", () => {
    expect(unreadyReport(inspected({ ExitCode: 1, OOMKilled: false, Error: 'cgroup: no such file' }), [])).toBe(
      `container 5f3805f3f3b4 of ${IMAGE} had stopped (exited): exit code 1, not killed by the OOM killer, Docker's error "cgroup: no such file", started 2026-10-17T10:29:44.1Z and finished 2026-10-17T10:29:51.9Z. It wrote no log.`,
    )
  })

  // A log stream that ended while the container ran is not the container
  // stopping, and a timeout leaves it running too: said as such, never as
  // an exit code 0 nobody exited with.
  test('says a container that is still running is still running', () => {
    expect(unreadyReport(inspected({ Status: 'running', Running: true, ExitCode: 0, OOMKilled: false, FinishedAt: '0001-01-01T00:00:00Z' }), ['only'])).toBe(
      `container 5f3805f3f3b4 of ${IMAGE} was still running (running), started 2026-10-17T10:29:44.1Z. Its last 1 log lines:\nonly`,
    )
  })
})

describe('the lines a report quotes', () => {
  const start = Array.from({ length: 60 }, (_, index) => `start ${String(index)}`)
  const fatal = ['This program has encountered a fatal error and cannot continue running at Wed Dec 23 13:20:52 2026', '         Signal: SIGABRT - Aborted (6)']
  const collector = Array.from({ length: 300 }, (_, index) => `find: '/proc/12/task/${String(index)}/fdinfo': Permission denied`)

  // SQL Server says why it crashed, and then its crash handler writes some
  // three hundred lines of its own: the last forty lines were the handler's
  // in every crash CI has met, and the reason was cut off each time.
  test('are the crash and what follows it where SQL Server says it crashed', () => {
    const report = unreadyReport(inspected({ ExitCode: 1, OOMKilled: false }), [...start, ...fatal, ...collector])
    expect(report).toContain(`. From its fatal error, 40 of its 362 log lines:\n${fatal.join('\n')}\n`)
    expect(report).not.toContain('start 59')
    expect(report.split('\n')).toHaveLength(1 + 40)
  })

  test('are the last forty of a container that said nothing of a crash', () => {
    const report = unreadyReport(inspected(), start)
    expect(report).toContain(`Its last 40 log lines:\n${start.slice(20).join('\n')}`)
    expect(report).not.toContain('start 19\n')
  })
})

describe('startedOnceMore', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  /** A start that failed with a container Docker says ended as `state` does. */
  const failed = (state: Partial<UnreadyInspection['State']>, said = 'it was not ready') =>
    new UnreadyContainerError(said, inspected({ ExitCode: 1, OOMKilled: false, ...state }), ['a line'], new Error('the log ended'))
  /** Starts that end one after the other as `ends` says: an error thrown, anything else answered. */
  const starts = (...ends: unknown[]) => {
    let made = 0
    return {
      start: async () => {
        const end = ends[made]
        made += 1
        if (end instanceof Error) throw end
        return end
      },
      made: () => made,
    }
  }

  // A SQL Server that crashed as it started failed its whole job, and the
  // next start of the same image passed. What it answers says the crash, so
  // that the run's report can: a start again nobody hears of is how a server
  // that crashes every other time would look healthy.
  test('starts a container that crashed once more, says so, and answers the crash', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { start, made } = starts(failed({}), 'the second')
    expect(await startedOnceMore(start)).toEqual({
      started: 'the second',
      crash: { exitCode: 1, startedAt: STATE.StartedAt, finishedAt: STATE.FinishedAt, lines: ['a line'] },
    })
    expect(made()).toBe(2)
    expect(warned.mock.calls.flat().join('\n')).toContain('it was not ready')
  })

  test('starts one that is ready once, and has no crash to answer', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { start, made } = starts('the first')
    expect(await startedOnceMore(start)).toEqual({ started: 'the first', crash: null })
    expect(made()).toBe(1)
    expect(warned).not.toHaveBeenCalled()
  })

  // Twice is no accident. A third start would make a server that no longer
  // starts a slow success, and the first crash alone, dropped, would hide
  // that there were two.
  test('fails with both when the second crashes too', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { start, made } = starts(failed({}, 'the first crash'), failed({}, 'the second crash'), 'a third')
    await expect(startedOnceMore(start)).rejects.toThrow(/the second crash[^]*the first crash/)
    expect(made()).toBe(2)
  })

  // Each of these says something about the machine or about who stopped the
  // container, which a second start would only hide: memory that ran out, a
  // stop or a kill from outside, a server too slow for its two minutes, a
  // container somebody removed, a daemon that is not there.
  test.each([
    ['the OOM killer stopped', failed({ ExitCode: 137, OOMKilled: true })],
    // The server process killed, and the one that watches it ending with 1.
    ['lost a process to the OOM killer', failed({ ExitCode: 1, OOMKilled: true })],
    ['was killed from outside', failed({ ExitCode: 137 })],
    ['was stopped from outside', failed({ ExitCode: 143 })],
    ['ended without an error', failed({ ExitCode: 0 })],
    ['still runs', failed({ Running: true, ExitCode: 0 })],
    ['Docker no longer knows', new UnreadyContainerError('gone', null, [], new Error('the log ended'))],
    ['was never made', new Error('Could not find a working container runtime strategy')],
  ])('starts nothing again when it was a container that %s', async (_, error) => {
    const { start, made } = starts(error, 'the second')
    await expect(startedOnceMore(start)).rejects.toBe(error)
    expect(made()).toBe(1)
  })
})

describe('reportingUnready', () => {
  // The module sets SQL Server's startup timeout, 120 s, on the strategy it
  // is given. Kept by the wrapper and not passed on, the log strategy would
  // wait its own default, 60 s, and a start slower than that would fail.
  test('passes the startup timeout to the strategy it reports for', () => {
    const inner = Wait.forLogMessage(/ready/, 1)
    const reporting = reportingUnready(inner)
    expect(reporting.isStartupTimeoutSet()).toBe(false)
    expect(reporting.withStartupTimeout(120_000)).toBe(reporting)
    expect({ inner: inner.getStartupTimeout(), set: inner.isStartupTimeoutSet(), reporting: reporting.getStartupTimeout() }).toEqual({
      inner: 120_000,
      set: true,
      reporting: 120_000,
    })
  })
})
