// Packaged beside server.mjs, with all game projects as siblings of this directory.
import { homedir } from 'node:os';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLauncher, isLauncher } from './server.mjs';

export async function startArcade({
  port = 4780, ports, logs = join(homedir(), 'Library/Logs/Play Arcade')
} = {}) {
  const portable = { entry: join(import.meta.dirname, 'session.mjs'), logs };
  const server = createLauncher({ portable, ports });
  try {
    await new Promise((accept, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', accept);
    });
    return server;
  } catch (error) {
    if (error.code === 'EADDRINUSE') {
      if (await isLauncher(port)) return null;
      throw new Error('Another application is using port ' + port + '. Close it and reopen Arcade.');
    }
    throw error;
  }
}

export async function supervise(options) {
  try {
    const server = await startArcade(options);
    let closing = false;
    async function close() {
      if (closing) return;
      closing = true;
      process.stdin.destroy();
      await server?.shutdown();
    }
    // Native parent owns the write end. A force-quit also closes the pipe.
    process.stdin.once('end', close);
    process.stdin.resume();
    for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.once(signal, close);
    console.log(server ? 'READY' : 'REUSED');
  } catch (error) {
    console.log('ERROR ' + error.message);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  await supervise(process.argv.includes('--check-runtime') ? { port: 0 } : {});
}
