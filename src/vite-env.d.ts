/// <reference types="vite/client" />

interface Navigator {
  gpu?: {
    requestAdapter: () => Promise<unknown>;
  };
}

interface Window {
  google?: {
    accounts: {
      oauth2: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (response: { access_token?: string; error?: string; expires_in?: number }) => void;
        }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
      };
    };
  };
}
