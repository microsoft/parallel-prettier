#!/usr/bin/env node

/*---------------------------------------------------------
 * Copyright (C) Microsoft Corporation. All rights reserved.
 *--------------------------------------------------------*/

import * as cluster from 'cluster';
import * as commander from 'commander';
import { cpus } from 'os';
import * as prettier from 'prettier';

const { version } = require('../package.json');

function startMaster() {
  const program = commander
    .option(
      '--check, --list-different',
      'Whether to list unformatted files, instead of writing them out',
    )
    .option('--write', 'Whether to write files to the output')
    .option('--concurrency [value]', 'Maximum concurrency', String(cpus().length))
    .option('-q, --quiet', 'If set, pprettier will not output progress')
    .option('--ignore-path [value]', 'Path to an ignore file', '.prettierignore')
    .option('--ignore-unknown', 'Ignore unknown options in config files')
    .version(`@mixer/parallel-prettier version ${version} / prettier version ${prettier.version}`)
    .parse(process.argv);

  const opts = program.opts();

  require('./master').spawnWorkers({
    check: opts.listDifferent,
    concurrency: opts.concurrency,
    files: program.args,
    quiet: opts.quiet,
    write: opts.write,
    ignorePath: opts.ignorePath,
    ignoreUnknown: opts.ignoreUnknown,
  });
}

if (module === require.main && cluster.isMaster) {
  startMaster();
} else if (cluster.isWorker) {
  require('./worker').startWorker();
}
