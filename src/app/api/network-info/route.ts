import os from 'node:os';
import { NextRequest, NextResponse } from 'next/server';

interface InterfaceCandidate {
  address: string;
  name: string;
  priority: number;
}

function getLanCandidates(): InterfaceCandidate[] {
  const interfaces = os.networkInterfaces();
  const candidates: InterfaceCandidate[] = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    const lowerName = name.toLowerCase();
    // Turunkan prioritas adapter virtual (WSL, Hyper-V, VirtualBox, Docker, VMware)
    const isVirtual =
      lowerName.includes('vethernet') ||
      lowerName.includes('virtual') ||
      lowerName.includes('vmware') ||
      lowerName.includes('vbox') ||
      lowerName.includes('docker') ||
      lowerName.includes('wsl') ||
      lowerName.includes('tailscale');

    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      // Abaikan link-local 169.254.x.x
      if (entry.address.startsWith('169.254.')) continue;

      let priority = isVirtual ? 10 : 100;
      if (
        !isVirtual &&
        (lowerName.includes('wi-fi') ||
          lowerName.includes('wifi') ||
          lowerName.includes('wlan') ||
          lowerName.includes('ethernet'))
      ) {
        priority += 50;
      }
      if (entry.address.startsWith('192.168.')) {
        priority += 20;
      } else if (entry.address.startsWith('10.')) {
        priority += 10;
      }

      candidates.push({
        address: entry.address,
        name,
        priority,
      });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates;
}

export async function GET(request: NextRequest) {
  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const port = request.nextUrl.port || process.env.PORT || '3000';
  const candidates = getLanCandidates();

  const lanOrigins = candidates.map((c) => ({
    origin: `http://${c.address}${port === '80' ? '' : `:${port}`}`,
    name: c.name,
    address: c.address,
  }));

  const primaryOrigin =
    configuredAppUrl || lanOrigins[0]?.origin || request.nextUrl.origin;

  return NextResponse.json(
    {
      primaryOrigin,
      lanOrigins,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
