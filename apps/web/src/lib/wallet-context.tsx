import { fetchSwapConfig } from '@/lib/api';
import { useWalletConnect } from '@/lib/walletconnect';
import { useQuery } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { SendTransactionInput } from '@/lib/walletconnect';

export type WalletChain = 'bsc' | 'ethereum';

const CHAIN_IDS: Record<WalletChain, number> = {
  bsc: 56,
  ethereum: 1,
};

interface WalletContextValue {
  address: string | null;
  chainId: number | null;
  connecting: boolean;
  restoring: boolean;
  connected: boolean;
  error: string | null;
  projectId: string | null;
  chain: WalletChain;
  selectChain: (chain: WalletChain) => void;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  clearError: () => void;
  sendTransaction: (input: SendTransactionInput) => Promise<string>;
  waitForReceipt: (txHash: string, timeoutMs?: number) => Promise<unknown>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

/**
 * Local Playwright wallet stub. It only activates on loopback hosts when a test
 * explicitly injects `window.__NEXTER_E2E_WALLET__`; production hosts ignore it.
 */
function readLocalE2EWallet(): { address: string; chain: WalletChain } | null {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname;
  if (host !== '127.0.0.1' && host !== 'localhost') return null;
  const raw = (
    window as unknown as {
      __NEXTER_E2E_WALLET__?: { address?: unknown; chain?: unknown };
    }
  ).__NEXTER_E2E_WALLET__;
  if (!raw || typeof raw.address !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(raw.address)) {
    return null;
  }
  return { address: raw.address, chain: raw.chain === 'ethereum' ? 'ethereum' : 'bsc' };
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [e2eWallet] = useState(() => readLocalE2EWallet());
  const config = useQuery({
    queryKey: ['swap-config'],
    queryFn: fetchSwapConfig,
    staleTime: 5 * 60_000,
    retry: false,
    enabled: !e2eWallet,
  });
  const projectId = config.data?.walletConnectProjectId ?? null;
  const wallet = useWalletConnect(e2eWallet ? null : projectId);
  const [chain, setChain] = useState<WalletChain>(() => {
    try {
      return localStorage.getItem('nexter-wallet-chain') === 'ethereum' ? 'ethereum' : 'bsc';
    } catch {
      return 'bsc';
    }
  });
  const switchingChain = useRef(false);

  useEffect(() => {
    if (!wallet.connected || !wallet.chainId || switchingChain.current) return;
    const actual =
      wallet.chainId === CHAIN_IDS.ethereum
        ? 'ethereum'
        : wallet.chainId === CHAIN_IDS.bsc
          ? 'bsc'
          : null;
    if (actual && actual !== chain) setChain(actual);
  }, [wallet.connected, wallet.chainId, chain]);

  const selectChain = useCallback(
    (next: WalletChain) => {
      const previous = chain;
      switchingChain.current = true;
      setChain(next);
      try {
        localStorage.setItem('nexter-wallet-chain', next);
      } catch {
        // Storage may be unavailable; the current session still uses the chain.
      }
      if (wallet.connected && wallet.chainId !== CHAIN_IDS[next]) {
        void wallet.switchToChain(CHAIN_IDS[next]).then((switched) => {
          switchingChain.current = false;
          if (!switched) {
            setChain((current) => (current === next ? previous : current));
          }
        });
      } else {
        switchingChain.current = false;
      }
    },
    [chain, wallet.connected, wallet.chainId, wallet.switchToChain],
  );

  const value = useMemo<WalletContextValue>(
    () => ({
      address: e2eWallet?.address ?? wallet.address,
      chainId: e2eWallet ? (e2eWallet.chain === 'ethereum' ? 1 : 56) : wallet.chainId,
      connecting: e2eWallet ? false : wallet.connecting,
      restoring: e2eWallet ? false : wallet.restoring,
      connected: Boolean(e2eWallet) || wallet.connected,
      error: e2eWallet ? null : wallet.error,
      projectId: e2eWallet ? 'e2e-wallet' : projectId,
      chain,
      selectChain,
      connect: e2eWallet ? async () => undefined : wallet.connect,
      disconnect: e2eWallet ? async () => undefined : wallet.disconnect,
      clearError: e2eWallet ? () => undefined : wallet.clearError,
      sendTransaction: e2eWallet
        ? async () => {
            throw new Error('E2E wallet stub: signing unavailable');
          }
        : wallet.sendTransaction,
      waitForReceipt: e2eWallet ? async () => ({}) : wallet.waitForReceipt,
    }),
    [
      e2eWallet,
      wallet.address,
      wallet.chainId,
      wallet.connecting,
      wallet.restoring,
      wallet.connected,
      wallet.error,
      projectId,
      chain,
      selectChain,
      wallet.connect,
      wallet.disconnect,
      wallet.clearError,
      wallet.sendTransaction,
      wallet.waitForReceipt,
    ],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const value = useContext(WalletContext);
  if (!value) throw new Error('useWallet must be used inside WalletProvider');
  return value;
}

export function walletChainId(chain: WalletChain): number {
  return CHAIN_IDS[chain];
}
