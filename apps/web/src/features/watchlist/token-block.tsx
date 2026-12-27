export function tokenNetworkLabel(chainCode: string): string {
  switch (chainCode) {
    case 'bsc':
      return 'BSC';
    case 'ethereum':
      return 'Ethereum';
    case 'tron':
      return 'Tron';
    case 'monad':
      return 'Monad';
    default:
      return chainCode ? chainCode.toUpperCase() : '—';
  }
}
