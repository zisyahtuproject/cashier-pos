const RETRY_STEP_MS = 2000;
const RETRY_MAX_MS = 30000;

interface TicketedStreamOptions {
  /** Tiket SSE sekali pakai; diambil ulang di setiap sambungan. */
  getTicket: () => Promise<string>;
  url: (ticket: string) => string;
  events: Record<string, () => void>;
  onOpen: () => void;
  onDrop?: () => void;
  /** true = error tiket sudah ditangani (sesi habis), jangan sambung ulang. */
  isFatal?: (error: unknown) => boolean;
}

// SSE bertiket dengan sambung ulang. Mengembalikan fungsi penutup.
export function openTicketedStream({
  getTicket,
  url,
  events,
  onOpen,
  onDrop,
  isFatal,
}: TicketedStreamOptions): () => void {
  let stopped = false;
  let source: EventSource | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;

  const reconnect = () => {
    source?.close();
    if (stopped) return;
    failures += 1;
    onDrop?.();
    retry = setTimeout(
      connect,
      Math.min(RETRY_STEP_MS * failures, RETRY_MAX_MS)
    );
  };

  async function connect() {
    try {
      const ticket = await getTicket();
      if (stopped) return;
      source = new EventSource(url(ticket));
      source.onopen = () => {
        failures = 0;
        onOpen();
      };
      for (const [name, handler] of Object.entries(events)) {
        source.addEventListener(name, handler);
      }
      source.onerror = reconnect;
    } catch (error) {
      if (!isFatal?.(error)) reconnect();
    }
  }

  void connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    source?.close();
  };
}
