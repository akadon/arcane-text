import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const vault = join(homedir(), '.arcane-text', 'providers.dpapi.json');

// Both directions use anonymous pipes. No key is placed on a command line.
function windowsProtect(data, decrypt) {
  const operation = decrypt
    ? '$bytes = [Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($data), $null, "CurrentUser"); [Console]::Out.Write([Text.Encoding]::UTF8.GetString($bytes))'
    : '$bytes = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($data), $null, "CurrentUser"); [Console]::Out.Write([Convert]::ToBase64String($bytes))';
  const code = `
    $ErrorActionPreference = 'Stop'
    [void][Reflection.Assembly]::LoadWithPartialName("System.Security")
    $data = [Console]::In.ReadToEnd()
    ${operation}
  `;
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', code], {
    input: decrypt ? data : JSON.stringify(data), encoding: 'utf8', windowsHide: true, timeout: 15000,
  });
  if (result.status !== 0) throw new Error('Windows credential store unavailable.');
  if (!decrypt && /^[a-zA-Z0-9+/=]+$/.test(result.stdout)) return result.stdout;
  try { return JSON.parse(result.stdout); } catch { throw new Error('Windows credential store unreadable.'); }
}

function storedKeys() {
  if (process.platform !== 'win32' || !existsSync(vault)) return {};
  const data = windowsProtect(JSON.parse(readFileSync(vault, 'utf8')), true);
  if (!data || typeof data !== 'object') throw new Error('Unreadable credential file.');
  return data;
}

// Rotate one provider without discarding the other or persisting an env override.
export function saveKey(provider, value) {
  if (process.platform !== 'win32') throw new Error('Use server environment variables on this platform.');
  if (!['commandcode', 'openuncensored'].includes(provider) || !/^[!-~]{16,512}$/.test(value)) {
    throw new Error('Invalid provider or credential.');
  }
  const keys = { ...storedKeys(), [provider]: value };
  const encrypted = windowsProtect(keys, false);
  const check = windowsProtect(encrypted, true);
  if (Object.keys(keys).some(k => keys[k] !== check[k])) throw new Error('Credential verification failed.');
  mkdirSync(dirname(vault), { recursive: true, mode: 0o700 });
  const temp = `${vault}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(encrypted), { flag: 'wx', mode: 0o600 });
  renameSync(temp, vault);
}

export function readKeys() {
  const openuncensored = process.env.OPENUNCENSORED_API_KEY || process.env.OU_API_KEY;
  const commandcode = process.env.COMMAND_CODE_API_KEY || process.env.CMD_API_KEY;
  let stored = {};
  if (!openuncensored || !commandcode) {
    try { stored = storedKeys(); }
    catch { console.warn('Arcane Text could not unlock its credentials. Check the Windows account.'); }
  }
  return {
    openuncensored: openuncensored || stored.openuncensored,
    commandcode: commandcode || stored.commandcode,
  };
}
