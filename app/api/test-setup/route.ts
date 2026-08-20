import { NextResponse } from 'next/server';
import { existsSync } from 'fs';
import { join } from 'path';

/**
 * Test setup API route
 * Verifies that data directories exist
 */
export async function GET() {
  const dataDir = join(process.cwd(), 'data');
  const authDir = join(dataDir, 'auth');
  const capabilitiesDir = join(dataDir, 'capabilities');
  const logsDir = join(dataDir, 'logs');

  const directoriesExist =
    existsSync(dataDir) &&
    existsSync(authDir) &&
    existsSync(capabilitiesDir) &&
    existsSync(logsDir);

  return NextResponse.json({
    directoriesExist,
    directories: {
      data: existsSync(dataDir),
      auth: existsSync(authDir),
      capabilities: existsSync(capabilitiesDir),
      logs: existsSync(logsDir),
    },
  });
}
