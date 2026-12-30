export default {
  experimental: { proxyTimeout: 180000 },
  async rewrites() {
    return [
      {
        source: "/api/v1/analysis/:id/cancel",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/cancel",
      },
      {
        source: "/api/v1/analysis/:id/overview-files",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/overview-files",
      },
      {
        source: "/api/v1/analysis/:id/sandbox",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/sandbox",
      },
      {
        source: "/api/v1/analysis/:id/setup",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/setup",
      },
      {
        source: "/api/v1/analysis/:id/architecture",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/architecture",
      },
      {
        source: "/api/v1/analysis/:id/health",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/health",
      },
      {
        source: "/api/v1/analysis/:id/review",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/review",
      },
      {
        source: "/api/v1/analysis/:id/evolution",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/evolution",
      },
      {
        source: "/api/v1/analysis/:id/compare/:base",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/compare/:base",
      },
      {
        source: "/api/v1/runtime",
        destination: "http://127.0.0.1:8000/api/v1/runtime",
      },
      {
        source: "/api/v1/repositories",
        destination: "http://127.0.0.1:8000/api/v1/repositories",
      },
      {
        source: "/api/v1/analysis/:id/ask",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/ask",
      },
      {
        source: "/api/v1/analysis/:id/search",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/search",
      },
      {
        source: "/api/v1/analysis/:id/graph",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/graph",
      },
      {
        source: "/api/v1/analysis/:id/status",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/status",
      },
      {
        source: "/api/v1/analysis/:id/files/:index/chunks",
        destination:
          "http://127.0.0.1:8000/api/v1/analysis/:id/files/:index/chunks",
      },
      {
        source: "/api/v1/analysis/:id/files/:index",
        destination: "http://127.0.0.1:8000/api/v1/analysis/:id/files/:index",
      },
    ];
  },
};
