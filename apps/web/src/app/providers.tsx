'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { z } from 'zod';
import { Toaster } from '@/components/ui/toaster';

// Zod compiles its parsers with `new Function` where it may, and the page's Content-Security-Policy
// has no 'unsafe-eval': the browser would report a blocked eval on every page. Interpreting them
// costs nothing that matters at this size.
z.config({ jitless: true });

export function Providers({ children }: { readonly children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
