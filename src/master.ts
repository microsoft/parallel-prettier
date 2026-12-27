/*---------------------------------------------------------
 * Copyright (C) Microsoft Corporation. All rights reserved.
 *--------------------------------------------------------*/

import * as globStream from 'glob-stream';
import ignore, { Ignore } from 'ignore';
import { Observable } from 'rxjs';
import { bufferCount, filter, mergeMap } from 'rxjs/operators';
import { promises as fs } from 'fs';

import { ProgressReporter } from './progress-reporter';
import { IDiscoveredFile, IOptions } from './protocol';
import { WorkerPool } from './worker-pool';
import { relative } from 'path';
import { getFileInfo } from 'prettier';

const bufferSize = 50;

function runGlobs(files: string[], ignore: Ignore) {
  const isCwd = (file: string) => file === '.' || file === './';
  const scanDirectory = files.some(isCwd);
  const patterns = files.map((file) => (isCwd(file) ? '**/*' : file));
  const matches = new Observable<IDiscoveredFile>((subscriber) => {
    const stream = globStream(patterns, {
      nodir: true,
      dot: true,
      ignore: scanDirectory ? ['**/{node_modules,.git,.hg,.svn,.jj}/**'] : [],
    });
    stream.addListener('data', (data) => {
      if (!ignore.ignores(relative(data.cwd, data.path))) {
        subscriber.next(data);
      }
    });
    stream.addListener('error', (err) => subscriber.error(err));
    stream.addListener('finish', () => subscriber.complete());
    stream.resume();
  });

  if (!scanDirectory) return matches;

  // A directory can contain unsupported files and links to files outside the project.
  return matches.pipe(
    mergeMap(async (file) => {
      if (!(await fs.lstat(file.path)).isFile()) return undefined;
      if (relative(file.path, await fs.realpath(file.path))) return undefined;
      const info = await getFileInfo(file.path, { resolveConfig: false });
      return info.inferredParser ? file : undefined;
    }, bufferSize),
    filter((file): file is IDiscoveredFile => file !== undefined),
  );
}

async function getIgnore(ignorePath: string) {
  try {
    return ignore().add(await fs.readFile(ignorePath, 'utf-8'));
  } catch (e) {
    return ignore();
  }
}

export async function spawnWorkers(options: IOptions) {
  const pool = new WorkerPool(options);
  const progress = new ProgressReporter(options.quiet, options.check);

  runGlobs(options.files, await getIgnore(options.ignorePath))
    .pipe(
      bufferCount(bufferSize),
      mergeMap((files) => pool.format(files), pool.maxSize * 2),
    )
    .subscribe(
      (result) => progress.update(result),
      (err) => {
        throw err;
      },
      () => {
        progress.complete();

        if ((progress.reformatted && options.check) || progress.failed) {
          process.exit(1);
        } else {
          process.exit(0);
        }
      },
    );
}
