import type { DropboxAccount } from "~/hooks/useDropboxStatus";

interface DropboxConnectProps {
  account: DropboxAccount | null;
  loading: boolean;
  error: string | null;
  connect: () => void;
  disconnect: () => void;
}

export function DropboxConnect({ account, loading, error, connect, disconnect }: DropboxConnectProps) {
  if (loading) {
    return <p className="text-[#626272] text-[12px]">Checking Dropbox…</p>;
  }

  if (account) {
    return (
      <div className="flex w-full flex-col gap-1 rounded-md border border-[#282830] bg-[#1c1c22] px-3 py-2">
        <p className="text-[11px] text-[#626272]">Dropbox</p>
        <p className="truncate text-[13px] font-medium text-[#f1f1f4]" title={account.email}>
          {account.name}
        </p>
        <button
          onClick={disconnect}
          className="self-start text-[12px] text-[#8a8a9a] hover:text-[#f1f1f4] transition-colors"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <button
        onClick={connect}
        className="w-full rounded-md bg-[#0061fe] px-3 py-2 text-[13px] font-medium text-white hover:bg-[#0057e5] transition-colors"
      >
        Connect Dropbox
      </button>
      {error && <p className="text-[12px] text-[#f08080]">{error}</p>}
    </div>
  );
}
