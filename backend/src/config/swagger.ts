export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'LabSphere REST API',
    version: '1.0.0',
    description:
      'Smart Laboratory Inventory, Maintenance & Procurement Management System API. All protected endpoints require Bearer JWT authentication and enforce RBAC + laboratory-level data isolation.',
  },
  servers: [{ url: '/api/v1', description: 'LabSphere API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        summary: 'Health and database readiness probe',
        security: [],
        responses: { '200': { description: 'Service healthy' } },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate with email or employee ID',
        security: [],
        responses: { '200': { description: 'Access token issued + HttpOnly refresh cookie set' } },
      },
    },
    '/auth/refresh': {
      post: { summary: 'Rotate refresh token and issue new access token', security: [], responses: { '200': { description: 'Rotated' } } },
    },
    '/auth/logout': { post: { summary: 'Revoke refresh session and sign out', responses: { '200': { description: 'Signed out' } } } },
    '/departments': { get: { summary: 'List departments', responses: { '200': { description: 'Department list' } } } },
    '/laboratories': { get: { summary: 'List authorized laboratories', responses: { '200': { description: 'Laboratory list' } } } },
    '/inventory': {
      get: { summary: 'List laboratory inventory with computed physical & active balances', responses: { '200': { description: 'Paginated inventory' } } },
      post: { summary: 'Register opening stock / assets / consumable batch', responses: { '201': { description: 'Created' } } },
    },
    '/assets/qr/{token}': { get: { summary: 'Authorized QR asset lookup', responses: { '200': { description: 'Asset details' } } } },
    '/incidents': { get: { summary: 'List damage & missing incidents', responses: { '200': { description: 'Incident list' } } } },
    '/requests': {
      get: { summary: 'List purchase requests', responses: { '200': { description: 'Request list' } } },
      post: { summary: 'Create multi-line purchase request with duplicate detection', responses: { '201': { description: 'Created' } } },
    },
    '/requests/{id}/transition': { post: { summary: 'Enforce state machine transition & reserve budget on FINANCE_APPROVED', responses: { '200': { description: 'Transitioned' } } } },
    '/vendors': { get: { summary: 'Vendor directory', responses: { '200': { description: 'Vendor list' } } } },
    '/quotations/compare': { get: { summary: 'Compare vendor quotations highlighting lowest valid quote', responses: { '200': { description: 'Comparison table' } } } },
    '/purchase-orders': { get: { summary: 'List purchase orders', responses: { '200': { description: 'PO list' } } } },
    '/goods-receipts': { post: { summary: 'Process atomic GRN with Idempotency-Key and auto-update inventory', responses: { '201': { description: 'GRN recorded' } } } },
    '/budgets': { get: { summary: 'List budgets with computed availability & utilization', responses: { '200': { description: 'Budget list' } } } },
    '/invoices/{id}/verify': { post: { summary: 'Verify invoice and convert budget commitment to expenditure', responses: { '200': { description: 'Verified' } } } },
    '/reports/{type}': { get: { summary: 'Run filtered institutional report (inventory, damaged, missing, requests, procurement, vendors, budgets, stock-movements)', responses: { '200': { description: 'Report rows' } } } },
  },
};
