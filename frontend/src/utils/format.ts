export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '₹0';
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000;
    const formatted = cr.toFixed(2).replace(/\.?0+$/, '');
    return `₹${formatted} Cr`;
  }
  if (amount >= 100_000) {
    const lakh = amount / 100_000;
    const formatted = lakh.toFixed(2).replace(/\.?0+$/, '');
    return `₹${formatted} L`;
  }
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function getHostToken(roomId: string): string | null {
  return localStorage.getItem(`auction_host_token_${roomId.toUpperCase()}`);
}

export function setHostToken(roomId: string, token: string): void {
  localStorage.setItem(`auction_host_token_${roomId.toUpperCase()}`, token);
}

export function getTeamToken(roomId: string): string | null {
  return localStorage.getItem(`auction_team_token_${roomId.toUpperCase()}`);
}

export function setTeamToken(roomId: string, token: string): void {
  localStorage.setItem(`auction_team_token_${roomId.toUpperCase()}`, token);
}
