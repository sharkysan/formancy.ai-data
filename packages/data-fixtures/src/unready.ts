import type { WaitStrategy } from 'testcontainers'
import type { ServerCrash } from './servers.js'

/*
 * What a container that never became ready says about itself (0082), and
 * the one more start a container that crashed is given (0202).
 *
 * testcontainers stops and removes a container whose wait strategy fails,
 * then rethrows the strategy's own error, which for SQL Server is "Log
 * stream ended and message ... was not received": the log closed, and
 * nothing of why. On CI, where the container is gone with the runner, that
 * sentence was all two failed starts left. So the strategy is wrapped, and
 * before its error leaves, while the container still exists, Docker is
 * asked how it ended -- running or not, its exit code, whether the OOM
 * killer stopped it, when -- and for what it wrote. Of a container Docker
 * no longer knows, the report is Docker's own answer.
 */

/** The container a wait strategy is handed: dockerode's, as testcontainers' interface names it. */
type Waited = Parameters<WaitStrategy['waitUntilReady']>[0]

/** How many of its log lines a container that never became ready reports. */
const UNREADY_LOG_LINES = 40

/** As many of its last lines as Docker is asked for: a whole start of SQL Server's and its crash handler's some three hundred lines. */
const LOG_LINES_READ = 2000

/** The sentence SQL Server's own account of its crash begins with: the signal, the stack, the build. */
const FATAL = /^This program has encountered a fatal error/

/** As much of Docker's inspection of a container as says which it was and how it ended. */
export interface UnreadyInspection {
  Id: string
  Config: { Image: string }
  State: { Status: string; Running: boolean; ExitCode: number; OOMKilled: boolean; Error: string; StartedAt: string; FinishedAt: string }
}

/**
 * The lines of a log Docker answers unfollowed for a container without a
 * terminal, which is a run of frames: an eight-byte header -- the stream,
 * three zero bytes, the payload's length big-endian -- then the payload. A
 * frame is a write, not a line, so the payloads are joined before the text
 * is split; a frame the buffer ends inside is read as far as it goes.
 */
export function logLines(frames: Buffer): string[] {
  const payloads: Buffer[] = []
  for (let offset = 0; offset + 8 <= frames.length;) {
    const end = offset + 8 + frames.readUInt32BE(offset + 4)
    payloads.push(frames.subarray(offset + 8, end))
    offset = end
  }
  return Buffer.concat(payloads)
    .toString('utf8')
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line !== '')
}

/**
 * The lines a report quotes of all a container wrote: from SQL Server's
 * account of its crash where it gave one, and the last ones otherwise. After
 * that account its crash handler writes hundreds of its own, so that the
 * last lines of a crash say nothing of it.
 */
function quoted(lines: readonly string[]): { lines: readonly string[]; which: string } {
  const fatal = lines.findIndex((line) => FATAL.test(line))
  if (fatal === -1) {
    const last = lines.slice(-UNREADY_LOG_LINES)
    return { lines: last, which: `Its last ${last.length} log lines` }
  }
  const crash = lines.slice(fatal, fatal + UNREADY_LOG_LINES)
  return { lines: crash, which: `From its fatal error, ${crash.length} of its ${lines.length} log lines` }
}

/** One sentence: which container, how Docker says it ended, and the lines it wrote that say most. */
export function unreadyReport(inspection: UnreadyInspection, lines: readonly string[]): string {
  const state = inspection.State
  const which = `container ${inspection.Id.slice(0, 12)} of ${inspection.Config.Image}`
  const ended = state.Running
    ? `was still running (${state.Status}), started ${state.StartedAt}`
    : `had stopped (${state.Status}): exit code ${state.ExitCode}, ${state.OOMKilled ? 'killed' : 'not killed'} by the OOM killer, ${state.Error === '' ? '' : `Docker's error "${state.Error}", `}started ${state.StartedAt} and finished ${state.FinishedAt}`
  const quote = quoted(lines)
  return `${which} ${ended}. ${lines.length === 0 ? 'It wrote no log.' : `${quote.which}:\n${quote.lines.join('\n')}`}`
}

/** A start that failed because its container never became ready, with what Docker said of the container: null where it could not say. */
export class UnreadyContainerError extends Error {
  readonly inspection: UnreadyInspection | null
  readonly lines: readonly string[]

  constructor(message: string, inspection: UnreadyInspection | null, lines: readonly string[], cause: unknown) {
    super(message, { cause })
    this.name = 'UnreadyContainerError'
    this.inspection = inspection
    this.lines = lines
  }
}

/**
 * What Docker says of a container that never became ready, or, in Docker's
 * words, why it could not say: a 404 is a container removed while it
 * started, by Ryuk -- which removes a session's containers once every
 * connection to it has closed -- or by anything else that removes them.
 */
async function askDocker(container: Waited): Promise<{ says: string; inspection: UnreadyInspection | null; lines: readonly string[] }> {
  try {
    const [inspection, log] = await Promise.all([container.inspect(), container.logs({ stdout: true, stderr: true, follow: false, tail: LOG_LINES_READ })])
    const lines = logLines(log)
    return { says: unreadyReport(inspection, lines), inspection, lines }
  } catch (error) {
    return { says: `Docker could not say how container ${container.id.slice(0, 12)} ended: ${(error as Error).message}`, inspection: null, lines: [] }
  }
}

/**
 * `strategy`, and when it fails, its own error with Docker's account of the
 * container after it, asked before testcontainers removes the container.
 * The startup timeout the module sets is passed on to `strategy`, which is
 * the one that waits.
 */
export function reportingUnready(strategy: WaitStrategy): WaitStrategy {
  const reporting: WaitStrategy = {
    async waitUntilReady(container, boundPorts, startTime) {
      try {
        await strategy.waitUntilReady(container, boundPorts, startTime)
      } catch (error) {
        const { says, inspection, lines } = await askDocker(container)
        throw new UnreadyContainerError(`${(error as Error).message}; ${says}`, inspection, lines, error)
      }
    },
    withStartupTimeout(startupTimeoutMs) {
      strategy.withStartupTimeout(startupTimeoutMs)
      return reporting
    },
    isStartupTimeoutSet: () => strategy.isStartupTimeoutSet(),
    getStartupTimeout: () => strategy.getStartupTimeout(),
  }
  return reporting
}

/** A crash as Docker and the container say it: that somebody meant it, only its starter knows. */
type Ended = Omit<ServerCrash, 'provoked'>

/**
 * How the container of a failed start crashed, or null when it did not: it
 * ended by itself, with an exit code of its own. One a signal from outside
 * ended -- 137 a kill, the OOM killer's among them, 143 a stop -- did not
 * crash, nor did one that still runs or that Docker no longer knows.
 */
function crashOf(error: unknown): Ended | null {
  if (!(error instanceof UnreadyContainerError) || error.inspection === null) return null
  const { Running, OOMKilled, ExitCode, StartedAt, FinishedAt } = error.inspection.State
  if (Running || OOMKilled || ExitCode === 0 || ExitCode > 128) return null
  return { exitCode: ExitCode, startedAt: StartedAt, finishedAt: FinishedAt, lines: [...quoted(error.lines).lines] }
}

/**
 * What `start` answers, asked once more when its container crashed before it
 * was ready, with that crash; the crash is written to the log as it happens
 * and answered for the server's record, so that a run in which a server had
 * to be started twice says so (0202). A second crash fails with both, and
 * every other failure is the first one's own.
 */
export async function startedOnceMore<Started>(start: () => Promise<Started>): Promise<{ started: Started; crash: Ended | null }> {
  try {
    return { started: await start(), crash: null }
  } catch (error) {
    const crash = crashOf(error)
    if (crash === null) throw error
    const first = (error as Error).message
    console.warn(`A container crashed before it was ready and is started once more (0202): ${first}`)
    try {
      return { started: await start(), crash }
    } catch (second) {
      throw new Error(`${(second as Error).message}\nThat was its second start. The first container crashed before it was ready too: ${first}`, {
        cause: second,
      })
    }
  }
}
