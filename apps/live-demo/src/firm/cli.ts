/*
 * Writes one building services firm's SQL to standard output: `node
 * dist/firm/cli.mjs german > firm-german.sql`, as the image's build runs it
 * for each. A composition root, as data/cli.ts is: it fails, writing
 * nothing, on a firm there is none of and on data that breaks an invariant.
 */
import { firmNamed } from './firms.js'
import { firmSql } from './render.js'

process.stdout.write(firmSql(firmNamed(process.argv[2])))
