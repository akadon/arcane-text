import { stdin, stdout } from 'node:process';
import { saveKey } from '../gateway/credentials.mjs';

const provider = process.argv[2] || 'openuncensored';
if (!['commandcode', 'openuncensored'].includes(provider)) {
  console.error('Choose commandcode or openuncensored.');
  process.exit(1);
}
const label = provider === 'commandcode' ? 'Command Code' : 'OpenUncensored';
if (!stdin.isTTY || process.platform !== 'win32') {
  console.error('Use a Windows terminal or set COMMAND_CODE_API_KEY and OPENUNCENSORED_API_KEY on the server.');
  process.exit(1);
}

let line = '';
function finish(message, code) {
  stdin.setRawMode(false);
  stdin.pause();
  stdout.write(`\n${message}\n`);
  process.exitCode = code;
}
stdin.setRawMode(true);
stdin.setEncoding('utf8');
stdout.write(`${label} key (hidden) > `);
stdin.on('data', chunk => {
  for (const ch of chunk.replace(/\r\n/g, '\r')) {
    if (ch === '\u0003' || ch === '\u001b') return finish('Cancelled.', 1);
    if (ch === '\b' || ch === '\x7f') line = line.slice(0, -1);
    else if (ch === '\r' || ch === '\n') {
      if (!/^[!-~]{16,512}$/.test(line.trim())) return finish('Invalid input. No changes saved.', 1);
      try { saveKey(provider, line.trim()); }
      catch { return finish('Could not protect the key. Check Windows account access.', 1); }
      return finish('Saved and verified your key for this Windows user. Restart the game server.', 0);
    } else line += ch;
  }
});
